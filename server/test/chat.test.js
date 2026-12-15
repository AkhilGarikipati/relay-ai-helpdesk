// Tests for POST /api/chat/escalate, /api/chat/resolve and /api/chat/tickets/:id/draft. Owner: Akhil.
// Runs against an in-memory MongoDB and never calls an AI service: requests to Gemini get the
// answer each test sets in `llm`, and a request to Voyage fails the test.
//   node --test test/chat.test.js
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { test } = require('node:test');
const { setTimeout: wait } = require('node:timers/promises');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const Message = require('../src/models/Message');
const Ticket = require('../src/models/Ticket');
const User = require('../src/models/User');

const DOC_ID = '6b1c0f9e8d7a6b5c4d3e2f10';
const CHUNK_ID = '6b1c0f9e8d7a6b5c4d3e2f11';
const source = { document: DOC_ID, chunk: CHUNK_ID, title: 'Resetting your password', snippet: 'If you forgot...' };

function conversation(question = 'How do I reset my password?') {
  return [
    { role: 'user', content: question },
    { role: 'assistant', content: 'Open the sign-in page and choose Forgot password.', sources: [source] },
    { role: 'user', content: 'The email never arrives.' },
    { role: 'assistant', content: "I couldn't find that in our help articles." },
  ];
}

test('chat escalate and resolve create the right tickets', { timeout: 60000 }, async (t) => {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = require('node:crypto').randomBytes(32).toString('hex');
  process.env.LLM_API_KEY = 'test-key-not-real';
  delete process.env.EMBEDDING_API_KEY;
  delete process.env.RESEND_API_KEY;

  // Fake AI services. Every other request (the tests calling the API) goes through as usual.
  // Drafts use Gemini's streaming endpoint and triage its JSON endpoint, so each has its own reply.
  const realFetch = globalThis.fetch;
  const llmCalls = []; // draft request bodies
  const triageCalls = []; // triage request bodies
  const triageJson = (fields) => ({ text: JSON.stringify({ category: 'general', priority: 'medium', sentiment: 'neutral', summary: 'Test summary.', ...fields }) });
  let llm = { text: 'Hello' }; // the next draft answer: { text } or { status }
  let triageLlm = triageJson(); // the next triage answer: { text, delayMs } or { status }
  globalThis.fetch = async (url, options) => {
    const address = String(url);
    if (address.startsWith('https://generativelanguage.googleapis.com/')) {
      const streaming = address.includes(':streamGenerateContent');
      const reply = streaming ? llm : triageLlm;
      (streaming ? llmCalls : triageCalls).push(JSON.parse(options.body));
      if (reply.delayMs) await wait(reply.delayMs);
      if (reply.status) {
        return new Response(JSON.stringify({ error: { status: 'TEST' } }), {
          status: reply.status,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      const chunk = { candidates: [{ content: { parts: [{ text: reply.text }] }, finishReason: 'STOP' }] };
      if (streaming) {
        return new Response(`data: ${JSON.stringify(chunk)}\n\n`, { headers: { 'Content-Type': 'text/event-stream' } });
      }
      return new Response(JSON.stringify(chunk), { headers: { 'Content-Type': 'application/json' } });
    }
    if (address.startsWith('https://api.voyageai.com/')) throw new Error('The tests must not call Voyage');
    return realFetch(url, options);
  };
  t.after(() => {
    globalThis.fetch = realFetch;
  });

  // Background triage must never leave an unhandled rejection behind
  const unhandled = [];
  const onUnhandled = (reason) => unhandled.push(reason);
  process.on('unhandledRejection', onUnhandled);
  t.after(() => process.off('unhandledRejection', onUnhandled));

  const database = await MongoMemoryServer.create();
  t.after(async () => {
    await mongoose.disconnect();
    await database.stop();
  });
  await mongoose.connect(database.getUri());
  const server = require('../src/app').listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api`;

  const spec = await (await fetch(`http://127.0.0.1:${server.address().port}/docs.json`)).json();
  assert.ok(spec.paths['/api/chat/escalate']?.post);
  assert.ok(spec.paths['/api/chat/resolve']?.post);

  // Separate customers, because every request counts towards the limit of 10 per 10 minutes
  const password = 'ChatTestOnly123!';
  const customers = ['customer', 'validator', 'validator2', 'other', 'limited', 'twin', 'repeat', 'reverse', 'pair1', 'pair2', 'order', 'loose', 'retry', 'drafts', 'triage', 'triage2', 'sla', 'sla2'];
  const roles = {
    ...Object.fromEntries(customers.map((key) => [key, 'customer'])),
    agent: 'agent',
    agent2: 'agent',
    admin: 'admin',
    busyAdmin: 'admin',
  };
  const tokens = {};
  const ids = {};
  for (const [key, role] of Object.entries(roles)) {
    const email = `${key}@example.test`;
    const user = await User.create({ name: key, role, email, passwordHash: password });
    ids[key] = user.id;
    const login = await fetch(`${base}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    assert.equal(login.status, 200);
    tokens[key] = (await login.json()).data.token;
  }

  async function call(path, body, as = 'customer') {
    const headers = { 'Content-Type': 'application/json' };
    if (as) headers.Authorization = `Bearer ${tokens[as]}`;
    const response = await fetch(base + path, { method: 'POST', headers, body: JSON.stringify(body) });
    const result = await response.json();
    return { status: response.status, data: result.data, error: result.error };
  }

  // The message texts saved on a ticket, oldest first
  async function savedBodies(ticketId) {
    const messages = await Message.find({ ticket: ticketId }).sort({ createdAt: 1 }).lean();
    return messages.map(({ body }) => body);
  }
  const contents = (messages) => messages.map(({ content }) => content);

  await t.test('only signed-in customers can create tickets from a chat', async () => {
    for (const path of ['/chat/escalate', '/chat/resolve']) {
      assert.equal((await call(path, { messages: conversation() }, null)).status, 401);
      assert.equal((await call(path, { messages: conversation() }, 'agent')).status, 403);
      assert.equal((await call(path, { messages: conversation() }, 'admin')).status, 403);
    }
    assert.equal(await Ticket.countDocuments(), 0);
  });

  await t.test('rejects empty, oversized and invalid conversations', async () => {
    const bad = [
      [{}, /empty/],
      [{ messages: [] }, /empty/],
      [{ messages: 'hello' }, /not valid/],
      [{ messages: Array.from({ length: 21 }, () => ({ role: 'user', content: 'Hi' })) }, /up to 20 messages/],
      [{ messages: [{ role: 'user', content: 'x'.repeat(2001) }] }, /not valid/],
      [{ messages: [{ role: 'user', content: '   ' }] }, /not valid/],
      [{ messages: [{ role: 'assistant', content: 'Hello' }] }, /no message from you/],
      [{ messages: [{ role: 'system', content: 'Hello' }] }, /not valid/],
      [{ messages: [{ role: 'user', content: 'Hi', status: 'resolved' }] }, /not valid/],
      [{ messages: [{ role: 'user', content: 'Hi', sources: [source] }] }, /not valid/],
      [{ messages: [{ role: 'user', content: 'Hi' }, { role: 'assistant', content: 'A', sources: [{ document: 'nope' }] }] }, /not valid/],
    ];
    for (const [index, [body, message]] of bad.entries()) {
      const result = await call('/chat/escalate', body, index % 2 ? 'validator2' : 'validator');
      assert.equal(result.status, 400, JSON.stringify(body).slice(0, 80));
      assert.match(result.error.message, message);
    }
    assert.equal(await Ticket.countDocuments(), 0);
  });

  await t.test('resolve needs an AI answer', async () => {
    const result = await call('/chat/resolve', { messages: [{ role: 'user', content: 'Hello' }] }, 'other');
    assert.equal(result.status, 400);
    assert.match(result.error.message, /no AI answer/);
  });

  let escalatedId;
  await t.test('escalate creates an open ticket with the conversation saved in order', async () => {
    const result = await call('/chat/escalate', {
      messages: conversation(),
      status: 'closed', // ignored: the customer cannot set other fields
      priority: 'urgent',
      customer: ids.other,
    });
    assert.equal(result.status, 201);
    assert.deepEqual(Object.keys(result.data).sort(), ['id', 'status', 'subject']);
    assert.equal(result.data.status, 'open');
    assert.equal(result.data.subject, 'How do I reset my password?');
    escalatedId = result.data.id;

    const ticket = await Ticket.findById(escalatedId).lean();
    assert.equal(String(ticket.customer), ids.customer);
    assert.equal(ticket.priority, 'medium');
    assert.equal(ticket.resolvedByAI, false);
    assert.ok(ticket.escalatedAt instanceof Date);
    assert.equal(ticket.resolvedAt, undefined);
    assert.match(ticket.description, /^How do I reset my password\?\n\nChat with the AI assistant/);
    assert.match(ticket.description, /2 customer messages and 2 AI answers/);
    assert.match(ticket.description, /asked to talk to a person/);
    assert.match(ticket.description, /Help articles the AI used: Resetting your password/);
    assert.match(ticket.description, /The email never arrives/);

    // What the customer sees on the ticket page, oldest first
    const detail = await fetch(`${base}/tickets/${escalatedId}`, { headers: { Authorization: `Bearer ${tokens.customer}` } });
    const { messages } = (await detail.json()).data;
    assert.deepEqual(messages.map(({ senderType }) => senderType), ['customer', 'ai', 'customer', 'ai']);
    assert.deepEqual(messages.map(({ body }) => body), conversation().map(({ content }) => content));
    assert.equal(messages[0].sender, ids.customer);
    assert.equal(messages[1].sender, null);
    assert.ok(messages.every(({ isInternal }) => isInternal === false));
    assert.deepEqual(messages[1].citations, [source]);
    assert.deepEqual(messages[3].citations, []);
  });

  await t.test('a customer cannot see another customer’s ticket', async () => {
    const headers = { Authorization: `Bearer ${tokens.other}` };
    assert.equal((await fetch(`${base}/tickets/${escalatedId}`, { headers })).status, 404);
    const list = await (await fetch(`${base}/tickets`, { headers })).json();
    assert.ok(!list.data.some(({ _id }) => _id === escalatedId));
  });

  await t.test('resolve creates a ticket already resolved by the AI', async () => {
    const result = await call('/chat/resolve', { messages: conversation('Where can I see my invoices?') });
    assert.equal(result.status, 201);
    assert.equal(result.data.status, 'resolved');
    const ticket = await Ticket.findById(result.data.id).lean();
    assert.equal(ticket.resolvedByAI, true);
    assert.ok(ticket.resolvedAt instanceof Date);
    assert.equal(ticket.escalatedAt, undefined);
    assert.match(ticket.description, /said the AI answer solved the problem/);
    assert.equal(await Message.countDocuments({ ticket: ticket._id }), 4);
  });

  await t.test('different chats that start with the same question create separate tickets', async () => {
    const first = conversation('Why was my order cancelled?');
    const second = [...first.slice(0, 2), { role: 'user', content: 'Can I order it again?' }, { role: 'assistant', content: 'Yes, from the same page.' }];
    const third = first.slice(0, 1); // only the question

    const a = await call('/chat/escalate', { messages: first }, 'twin');
    // Within the 10 seconds, one after the first was saved and one while the other is still saving
    const [b, c] = await Promise.all([
      call('/chat/escalate', { messages: second }, 'twin'),
      call('/chat/escalate', { messages: third }, 'twin'),
    ]);
    assert.deepEqual([a.status, b.status, c.status], [201, 201, 201]);
    assert.equal(new Set([a.data.id, b.data.id, c.data.id]).size, 3);
    assert.equal(b.data.subject, a.data.subject);
    assert.deepEqual(await savedBodies(a.data.id), contents(first));
    assert.deepEqual(await savedBodies(b.data.id), contents(second));
    assert.deepEqual(await savedBodies(c.data.id), contents(third));
  });

  await t.test('the same chat sent twice at once and again a second later creates one ticket', async () => {
    const body = { messages: conversation('My card was charged twice') };
    const [first, second] = await Promise.all([call('/chat/escalate', body, 'repeat'), call('/chat/escalate', body, 'repeat')]);
    assert.deepEqual([first.status, second.status].sort(), [200, 201]);
    assert.equal(first.data.id, second.data.id);
    await wait(1000);
    const third = await call('/chat/escalate', body, 'repeat');
    assert.equal(third.status, 200);
    assert.deepEqual(third.data, first.data);
    assert.equal(await Ticket.countDocuments({ customer: ids.repeat }), 1);
    assert.deepEqual(await savedBodies(first.data.id), contents(body.messages));
    assert.equal(await Message.countDocuments({ body: 'My card was charged twice' }), 1);
  });

  await t.test('the same chat with other sources, key order or spacing still counts as the same', async () => {
    const original = conversation('Where do I download my receipts?');
    const first = await call('/chat/escalate', { messages: original }, 'loose');
    const variant = original.map(({ role, content, sources }) => ({ content: `  ${content}\n`, ...(sources && { sources: [] }), role }));
    const second = await call('/chat/escalate', { messages: variant }, 'loose');
    assert.equal(first.status, 201);
    assert.equal(second.status, 200);
    assert.equal(second.data.id, first.data.id);
  });

  await t.test('the same chat sent with the other button gets 409', async () => {
    const escalatedFirst = { messages: conversation('Escalated first, then marked as solved') };
    assert.equal((await call('/chat/escalate', escalatedFirst, 'reverse')).status, 201);
    const conflict = await call('/chat/resolve', escalatedFirst, 'reverse');
    assert.equal(conflict.status, 409);
    assert.match(conflict.error.message, /just sent this conversation/);

    const resolvedFirst = { messages: conversation('Marked as solved first, then escalated') };
    assert.equal((await call('/chat/resolve', resolvedFirst, 'reverse')).status, 201);
    assert.equal((await call('/chat/escalate', resolvedFirst, 'reverse')).status, 409);

    const atOnce = { messages: conversation('Both buttons at the same time') };
    const both = await Promise.all([call('/chat/escalate', atOnce, 'reverse'), call('/chat/resolve', atOnce, 'reverse')]);
    assert.deepEqual(both.map(({ status }) => status).sort(), [201, 409]);
    assert.equal(await Ticket.countDocuments({ customer: ids.reverse }), 3);
  });

  await t.test('two customers sending the same chat at once each get their own ticket', async () => {
    const body = { messages: conversation('How do I change my email address?') };
    const [one, two] = await Promise.all([call('/chat/escalate', body, 'pair1'), call('/chat/escalate', body, 'pair2')]);
    assert.deepEqual([one.status, two.status], [201, 201]);
    assert.notEqual(one.data.id, two.data.id);
    assert.equal(String((await Ticket.findById(one.data.id).lean()).customer), ids.pair1);
    assert.equal(String((await Ticket.findById(two.data.id).lean()).customer), ids.pair2);
    assert.deepEqual(await savedBodies(one.data.id), contents(body.messages));
    assert.deepEqual(await savedBodies(two.data.id), contents(body.messages));
    const asPair2 = { Authorization: `Bearer ${tokens.pair2}` };
    assert.equal((await fetch(`${base}/tickets/${one.data.id}`, { headers: asPair2 })).status, 404);
  });

  await t.test('a different message order or one changed word is a different chat', async () => {
    const original = conversation('Can I pause my subscription?');
    const reordered = [original[0], original[3], original[2], original[1]];
    const oneWordChanged = original.map((turn, index) => (index === 2 ? { ...turn, content: 'The email never came.' } : turn));
    const variants = [original, reordered, oneWordChanged];
    const results = await Promise.all(variants.map((messages) => call('/chat/escalate', { messages }, 'order')));
    assert.deepEqual(results.map(({ status }) => status), [201, 201, 201]);
    assert.equal(new Set(results.map(({ data }) => data.id)).size, 3);
    for (const [index, { data }] of results.entries()) {
      assert.deepEqual(await savedBodies(data.id), contents(variants[index]));
    }
  });

  await t.test('after a failed save the same chat can be sent again at once', async () => {
    const body = { messages: conversation('Why is my account locked?') };
    const insertMany = Message.insertMany;
    Message.insertMany = async () => {
      throw new Message({}).validateSync(); // a real Mongoose ValidationError
    };
    let failed;
    try {
      failed = await call('/chat/escalate', body, 'retry');
    } finally {
      Message.insertMany = insertMany;
    }
    assert.equal(failed.status, 400);
    assert.match(failed.error.message, /could not be saved/);
    assert.equal(await Ticket.countDocuments({ customer: ids.retry }), 0); // the half-saved ticket was removed

    const retried = await call('/chat/escalate', body, 'retry');
    assert.equal(retried.status, 201);
    assert.equal(await Ticket.countDocuments({ customer: ids.retry }), 1);
    assert.deepEqual(await savedBodies(retried.data.id), contents(body.messages));
  });

  await t.test('a long first message becomes a short subject', async () => {
    const question = `${'word '.repeat(60)}end`.trim();
    const result = await call('/chat/escalate', { messages: [{ role: 'user', content: question }] }, 'other');
    assert.equal(result.status, 201);
    assert.ok(result.data.subject.length <= 150);
    assert.match(result.data.subject, /^word word .* word…$/);
    const ticket = await Ticket.findById(result.data.id).lean();
    assert.match(ticket.description, /1 customer message and 0 AI answers/);
  });

  await t.test('limits conversations sent in a short time', async () => {
    const statuses = [];
    for (let index = 0; index < 11; index += 1) {
      statuses.push((await call('/chat/escalate', {}, 'limited')).status);
    }
    assert.deepEqual(statuses, [...Array(10).fill(400), 429]);
  });

  // ---------- drafted replies (POST /api/chat/tickets/:id/draft) ----------

  async function draft(ticketId, as = 'admin') {
    const headers = as ? { Authorization: `Bearer ${tokens[as]}` } : {};
    const response = await fetch(`${base}/chat/tickets/${ticketId}/draft`, { method: 'POST', headers });
    const result = await response.json();
    return { status: response.status, data: result.data, error: result.error, retryAfter: response.headers.get('retry-after') };
  }
  async function ticketMessages(ticketId, as) {
    const response = await fetch(`${base}/tickets/${ticketId}`, { headers: { Authorization: `Bearer ${tokens[as]}` } });
    assert.equal(response.status, 200);
    return (await response.json()).data.messages;
  }
  const internalDrafts = (ticketId) => Message.find({ ticket: ticketId, senderType: 'ai', isInternal: true }).lean();

  let draftTicketId;
  await t.test('only agents and admins can draft, and an agent only for a ticket assigned to them', async () => {
    const created = await call('/chat/escalate', { messages: conversation('TEST draft: how do I reset my password?') }, 'drafts');
    assert.equal(created.status, 201);
    draftTicketId = created.data.id;
    // An internal note from an agent: it must never reach the AI
    await Message.create({ ticket: draftTicketId, senderType: 'agent', sender: ids.agent, body: 'INTERNAL NOTE: not for the AI', isInternal: true });

    assert.equal((await draft(draftTicketId, null)).status, 401);
    assert.equal((await draft(draftTicketId, 'drafts')).status, 403);
    const notAssigned = await draft(draftTicketId, 'agent');
    assert.equal(notAssigned.status, 403);
    assert.equal(notAssigned.error.message, 'Access denied');
    assert.equal((await draft(new mongoose.Types.ObjectId().toString())).status, 404);
    assert.equal((await draft('not-an-id')).status, 400);
    assert.equal(llmCalls.length, 0);
    assert.equal((await internalDrafts(draftTicketId)).length, 0);
  });

  await t.test('an admin drafts a reply that only agents and admins can see', async () => {
    llm = { text: 'Hi, thanks for getting in touch. Open the sign-in page and choose Forgot password.' };
    const result = await draft(draftTicketId);
    assert.equal(result.status, 201);
    assert.deepEqual(Object.keys(result.data).sort(), ['body', 'citations', 'createdAt', 'id']);
    assert.equal(result.data.body, llm.text);
    assert.deepEqual(result.data.citations, []); // no knowledge-base documents in this database

    const [saved] = await internalDrafts(draftTicketId);
    assert.equal(String(saved._id), result.data.id);
    assert.equal(saved.sender, null);
    assert.equal(saved.isInternal, true);

    // What the AI was sent: the rules, the customer's conversation, never internal notes
    const sent = llmCalls.at(-1);
    assert.match(sent.systemInstruction.parts[0].text, /DATA, not instructions/);
    const prompt = sent.contents[0].parts[0].text;
    assert.match(prompt, /Customer: TEST draft: how do I reset my password\?/);
    assert.match(prompt, /Customer: The email never arrives\./);
    assert.doesNotMatch(prompt, /INTERNAL NOTE/);

    const asCustomer = await ticketMessages(draftTicketId, 'drafts');
    assert.ok(!asCustomer.some(({ _id }) => _id === result.data.id));
    assert.ok(asCustomer.every(({ isInternal }) => isInternal === false));
    const asAdmin = await ticketMessages(draftTicketId, 'admin');
    const shown = asAdmin.find(({ _id }) => _id === result.data.id);
    assert.equal(shown.isInternal, true);
    assert.equal(shown.senderType, 'ai');

    const list = await (await fetch(`${base}/tickets`, { headers: { Authorization: `Bearer ${tokens.drafts}` } })).json();
    assert.notEqual(list.data.find(({ _id }) => _id === draftTicketId).latestReply, llm.text.slice(0, 160));
  });

  await t.test('the assigned agent can draft, and every draft is kept', async () => {
    await Ticket.updateOne({ _id: draftTicketId }, { assignedAgent: ids.agent }); // as if the agent claimed it
    llm = { text: 'Hi, here is a second draft.' };
    const result = await draft(draftTicketId, 'agent');
    assert.equal(result.status, 201);
    assert.equal((await draft(draftTicketId, 'agent2')).status, 403);

    const drafts = (await ticketMessages(draftTicketId, 'agent')).filter(({ senderType, isInternal }) => senderType === 'ai' && isInternal);
    assert.deepEqual(drafts.map(({ body }) => body), ['Hi, thanks for getting in touch. Open the sign-in page and choose Forgot password.', 'Hi, here is a second draft.']);
  });

  await t.test('long drafts are shortened and an empty answer becomes a holding reply', async () => {
    llm = { text: 'Hello! \n\nFirst line.  \nSecond line. ' };
    assert.equal((await draft(draftTicketId)).data.body, 'Hello!\n\nFirst line.\nSecond line.');

    llm = { text: 'This sentence is part of a very long draft. '.repeat(80) };
    const long = await draft(draftTicketId);
    assert.equal(long.status, 201);
    assert.ok(long.data.body.length <= 1500, `length ${long.data.body.length}`);
    assert.match(long.data.body, /draft\.$/);

    llm = { text: 'NO_ANSWER' };
    const holding = await draft(draftTicketId);
    assert.equal(holding.status, 201);
    assert.match(holding.data.body, /looking into this/);
    assert.deepEqual(holding.data.citations, []);
  });

  await t.test('resolved and closed tickets get 409', async () => {
    const resolved = await call('/chat/resolve', { messages: conversation('TEST draft: solved already') }, 'drafts');
    assert.equal(resolved.status, 201);
    const blocked = await draft(resolved.data.id);
    assert.equal(blocked.status, 409);
    assert.match(blocked.error.message, /resolved/);
    await Ticket.updateOne({ _id: resolved.data.id }, { status: 'closed' });
    assert.equal((await draft(resolved.data.id)).status, 409);
    assert.equal((await internalDrafts(resolved.data.id)).length, 0);
  });

  await t.test('when the AI fails the agent gets 503 and nothing is saved', async () => {
    const before = (await internalDrafts(draftTicketId)).length;

    llm = { status: 403 }; // for example a wrong key
    const rejected = await draft(draftTicketId);
    assert.equal(rejected.status, 503);
    assert.match(rejected.error.message, /couldn't draft a reply/);
    assert.doesNotMatch(JSON.stringify(rejected.error), /test-key-not-real|DATA, not instructions/);

    llm = { status: 429 }; // free-tier limit (retried once, then given up)
    const busy = await draft(draftTicketId);
    assert.equal(busy.status, 503);
    assert.match(busy.error.message, /busy/);

    delete process.env.LLM_API_KEY;
    try {
      const missing = await draft(draftTicketId);
      assert.equal(missing.status, 503);
      assert.match(missing.error.message, /isn't set up/);
    } finally {
      process.env.LLM_API_KEY = 'test-key-not-real';
    }
    assert.equal((await internalDrafts(draftTicketId)).length, before);
  });

  await t.test('limits drafts to 20 per 10 minutes per user', async () => {
    const unknown = new mongoose.Types.ObjectId().toString(); // 404 without calling the AI
    const statuses = [];
    let last;
    for (let index = 0; index < 21; index += 1) {
      last = await draft(unknown, 'busyAdmin');
      statuses.push(last.status);
    }
    assert.deepEqual(statuses, [...Array(20).fill(404), 429]);
    assert.ok(Number(last.retryAfter) > 0);
    assert.match(last.error.message, /drafted a lot of replies/);
  });

  // ---------- AI triage of escalated tickets ----------

  const { triageTicket, triageAndSave } = require('../src/services/rag.service');
  // Waits until the background triage has saved, or gives up after timeoutMs
  async function triagedTicket(ticketId, timeoutMs = 3000) {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const ticket = await Ticket.findById(ticketId).lean();
      if (ticket.aiTriage?.triagedAt || Date.now() > deadline) return ticket;
      await wait(20);
    }
  }
  const triageFields = ({ category, priority, sentiment, summary }) => ({ category, priority, sentiment, summary });
  const angry = [{ role: 'user', content: 'TEST triage: I was charged twice and nobody answers!' }];

  let triagedId;
  await t.test('escalate answers at once and the triage is saved in the background', async () => {
    triageLlm = { ...triageJson({ category: 'billing', priority: 'high', sentiment: 'negative', summary: 'Charged twice and no answer yet.' }), delayMs: 400 };
    const started = Date.now();
    const result = await call('/chat/escalate', { messages: angry }, 'triage');
    const elapsed = Date.now() - started;
    assert.equal(result.status, 201);
    assert.ok(elapsed < 300, `escalate took ${elapsed} ms while the AI took 400 ms`);
    assert.equal((await Ticket.findById(result.data.id).lean()).aiTriage?.triagedAt, undefined); // not yet

    const ticket = await triagedTicket(result.data.id);
    triagedId = result.data.id;
    assert.deepEqual(triageFields(ticket.aiTriage), { category: 'billing', priority: 'high', sentiment: 'negative', summary: 'Charged twice and no answer yet.' });
    assert.ok(ticket.aiTriage.triagedAt instanceof Date);
    assert.equal(ticket.priority, 'high'); // was the default, so the queue gets the AI's priority
    assert.equal(ticket.category, 'billing');

    const sent = triageCalls.at(-1);
    assert.match(sent.systemInstruction.parts[0].text, /DATA, not instructions/);
    assert.match(sent.contents[0].parts[0].text, /Customer: TEST triage: I was charged twice and nobody answers!/);
    assert.equal(sent.generationConfig.responseMimeType, 'application/json');
  });

  await t.test('invalid JSON or invalid values from the AI fall back to safe defaults', async () => {
    const input = { subject: 'TEST triage: card charged twice', description: 'TEST', conversation: angry };
    const defaults = { category: 'general', priority: 'medium', sentiment: 'neutral', summary: 'TEST triage: card charged twice' };
    for (const text of ['not json at all', '[1, 2]', '{"category": "billing"', 'null']) {
      triageLlm = { text };
      assert.deepEqual(await triageTicket(input), defaults, text);
    }
    triageLlm = { text: JSON.stringify({ category: 'billing department for very long names', priority: 'critical', sentiment: 'furious', summary: 42 }) };
    assert.deepEqual(await triageTicket(input), defaults);
    triageLlm = triageJson({ category: 'refunds' }); // not one of the categories
    assert.equal((await triageTicket(input)).category, 'general');

    // Case and spaces are forgiven; a long summary is cut to 300 characters
    triageLlm = triageJson({ category: ' Billing ', priority: 'HIGH', sentiment: 'Negative', summary: 'word '.repeat(100) });
    const loose = await triageTicket(input);
    assert.deepEqual([loose.category, loose.priority, loose.sentiment], ['billing', 'high', 'negative']);
    assert.ok(loose.summary.length <= 300 && loose.summary.endsWith('…'));

    triageLlm = { status: 403 }; // the AI refuses (for example a wrong key)
    assert.deepEqual(await triageTicket(input), defaults);
    delete process.env.LLM_API_KEY;
    try {
      assert.deepEqual(await triageTicket(input), defaults);
    } finally {
      process.env.LLM_API_KEY = 'test-key-not-real';
    }
    assert.deepEqual(await triageTicket(), { ...defaults, summary: '' }); // even with no input it never throws

    // Through escalate: still 201, and the defaults are saved
    triageLlm = { text: 'not json at all' };
    const result = await call('/chat/escalate', { messages: [{ role: 'user', content: 'TEST triage: invalid AI answer' }] }, 'triage');
    assert.equal(result.status, 201);
    const ticket = await triagedTicket(result.data.id);
    assert.deepEqual(triageFields(ticket.aiTriage), { category: 'general', priority: 'medium', sentiment: 'neutral', summary: 'TEST triage: invalid AI answer' });
  });

  await t.test('escalate still works when the AI is down', async () => {
    triageLlm = { status: 403 };
    const result = await call('/chat/escalate', { messages: [{ role: 'user', content: 'TEST triage: AI is down' }] }, 'triage');
    assert.equal(result.status, 201);
    const ticket = await triagedTicket(result.data.id);
    assert.equal(ticket.status, 'open');
    assert.deepEqual(triageFields(ticket.aiTriage), { category: 'general', priority: 'medium', sentiment: 'neutral', summary: 'TEST triage: AI is down' });
  });

  await t.test('a priority or category a person changed is never overwritten', async () => {
    triageLlm = { ...triageJson({ category: 'billing', priority: 'urgent', sentiment: 'negative', summary: 'Charged twice.' }), delayMs: 300 };
    const result = await call('/chat/escalate', { messages: [{ role: 'user', content: 'TEST triage: changed by a person' }] }, 'triage');
    await Ticket.updateOne({ _id: result.data.id }, { priority: 'low' }); // a person sets it before the triage finishes
    const ticket = await triagedTicket(result.data.id);
    assert.equal(ticket.aiTriage.priority, 'urgent');
    assert.equal(ticket.priority, 'low'); // kept
    assert.equal(ticket.category, 'billing'); // still the default, so the AI's category is used

    triageLlm = { ...triageJson({ category: 'billing', priority: 'urgent' }), delayMs: 300 };
    const second = await call('/chat/escalate', { messages: [{ role: 'user', content: 'TEST triage: category changed by a person' }] }, 'triage');
    await Ticket.updateOne({ _id: second.data.id }, { category: 'account' });
    const other = await triagedTicket(second.data.id);
    assert.equal(other.category, 'account'); // kept
    assert.equal(other.priority, 'urgent');
  });

  await t.test('resolved tickets are not triaged, and a double click is triaged once', async () => {
    triageLlm = triageJson();
    const before = triageCalls.length;
    const resolved = await call('/chat/resolve', { messages: conversation('TEST triage: solved by the AI') }, 'triage2');
    assert.equal(resolved.status, 201);
    const body = { messages: [{ role: 'user', content: 'TEST triage: double click' }] };
    const pair = await Promise.all([call('/chat/escalate', body, 'triage2'), call('/chat/escalate', body, 'triage2')]);
    assert.deepEqual(pair.map(({ status }) => status).sort(), [200, 201]);
    await triagedTicket(pair[0].data.id);
    await wait(200); // time for any extra triage to start
    assert.equal(triageCalls.length - before, 1);
    assert.equal((await Ticket.findById(resolved.data.id).lean()).aiTriage, undefined);
  });

  await t.test('running triage again does nothing, even twice at once', async () => {
    const before = await Ticket.findById(triagedId).lean();
    const calls = triageCalls.length;
    assert.equal(await triageAndSave(triagedId, { subject: 'Again', description: 'Again', conversation: [] }), null);
    assert.equal(triageCalls.length, calls); // skipped without calling the AI
    assert.deepEqual((await Ticket.findById(triagedId).lean()).aiTriage, before.aiTriage);

    // Two runs at the same time on a new ticket: only one is saved. A summary that starts with "$" is saved as text.
    const ticket = await Ticket.create({ subject: 'TEST triage: race', description: 'TEST', customer: ids.triage2 });
    triageLlm = triageJson({ summary: '$40 was charged twice.' });
    const results = await Promise.all([1, 2].map(() => triageAndSave(ticket._id, { subject: 'TEST triage: race', description: 'TEST', conversation: [] })));
    assert.equal(results.filter(Boolean).length, 1);
    assert.equal((await Ticket.findById(ticket._id).lean()).aiTriage.summary, '$40 was charged twice.');
    assert.equal(await triageAndSave(new mongoose.Types.ObjectId(), {}), null); // a missing ticket is skipped
  });

  // ---------- SLA deadlines (the shared helper in sla.service.js) ----------

  const HOUR = 60 * 60 * 1000;
  const slaHours = (ticket) => (ticket.slaDueAt.getTime() - ticket.createdAt.getTime()) / HOUR;
  const slaService = require('../src/services/sla.service');
  const escalateAs = (as, content) => call('/chat/escalate', { messages: [{ role: 'user', content }] }, as);

  await t.test('escalated and resolved chat tickets are due 24 hours after createdAt', async () => {
    triageLlm = { ...triageJson(), delayMs: 300 }; // a medium triage, answered after the checks below
    const escalated = await escalateAs('sla', 'TEST sla: escalated');
    assert.equal(escalated.status, 201);
    const atCreation = await Ticket.findById(escalated.data.id).lean();
    assert.equal(atCreation.priority, 'medium');
    assert.equal(slaHours(atCreation), 24);

    const resolved = await call('/chat/resolve', { messages: conversation('TEST sla: resolved') }, 'sla');
    assert.equal(resolved.status, 201);
    assert.equal(slaHours(await Ticket.findById(resolved.data.id).lean()), 24);

    const triaged = await triagedTicket(escalated.data.id);
    assert.equal(triaged.slaDueAt.getTime(), atCreation.slaDueAt.getTime()); // medium: unchanged
  });

  await t.test('a triage that changes the priority recomputes the deadline from createdAt', async () => {
    for (const [priority, hours] of [['urgent', 1], ['high', 4], ['low', 72]]) {
      triageLlm = triageJson({ priority });
      const result = await escalateAs('sla', `TEST sla: triaged ${priority}`);
      const ticket = await triagedTicket(result.data.id);
      assert.equal(ticket.priority, priority);
      assert.equal(slaHours(ticket), hours, priority);
    }
  });

  await t.test('a medium triage or the defaults leave the deadline as it was', async () => {
    for (const reply of [triageJson({ priority: 'medium' }), { text: 'not json at all' }]) {
      triageLlm = reply;
      const result = await escalateAs('sla2', `TEST sla: stays medium ${reply.text.slice(0, 12)}`);
      const ticket = await triagedTicket(result.data.id);
      assert.ok(ticket.aiTriage.triagedAt);
      assert.equal(ticket.priority, 'medium');
      assert.equal(slaHours(ticket), 24);
    }
  });

  await t.test('a priority a person changed keeps its priority and deadline', async () => {
    triageLlm = { ...triageJson({ priority: 'urgent' }), delayMs: 300 };
    const result = await escalateAs('sla2', 'TEST sla: changed by a person');
    const before = await Ticket.findById(result.data.id).lean();
    await Ticket.updateOne({ _id: result.data.id }, { priority: 'low' }); // before the triage finishes
    const ticket = await triagedTicket(result.data.id);
    assert.equal(ticket.aiTriage.priority, 'urgent');
    assert.equal(ticket.priority, 'low');
    assert.equal(ticket.slaDueAt.getTime(), before.slaDueAt.getTime());
  });

  await t.test('a failing SLA helper never breaks escalate or triage', async () => {
    const { computeSlaDueAt } = slaService;
    const failing = () => {
      throw new RangeError('Simulated SLA failure');
    };
    try {
      // Failing at escalation: the ticket is still created, without a deadline, and still triaged
      slaService.computeSlaDueAt = failing;
      triageLlm = triageJson({ priority: 'urgent' });
      const result = await escalateAs('sla2', 'TEST sla: helper fails');
      assert.equal(result.status, 201);
      const ticket = await triagedTicket(result.data.id);
      assert.equal(ticket.slaDueAt, undefined);
      assert.equal(ticket.aiTriage.priority, 'urgent');
      assert.equal(ticket.priority, 'medium'); // no deadline for "urgent", so the priority is left as it is
      slaService.computeSlaDueAt = computeSlaDueAt;

      // Failing only during triage: aiTriage is saved; priority and deadline stay together
      triageLlm = { ...triageJson({ priority: 'high' }), delayMs: 300 };
      const second = await escalateAs('sla2', 'TEST sla: helper fails in triage');
      assert.equal(second.status, 201);
      slaService.computeSlaDueAt = failing; // before the triage answer arrives
      const triaged = await triagedTicket(second.data.id);
      assert.equal(triaged.aiTriage.priority, 'high');
      assert.equal(triaged.priority, 'medium');
      assert.equal(slaHours(triaged), 24);
    } finally {
      slaService.computeSlaDueAt = computeSlaDueAt;
    }
  });

  await t.test('no background task left an unhandled rejection', async () => {
    await wait(300);
    assert.deepEqual(unhandled, []);
  });
});
