// Tests for POST /api/chat/escalate and POST /api/chat/resolve. Owner: Akhil.
// Runs against an in-memory MongoDB and never calls an AI service:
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
  delete process.env.RESEND_API_KEY;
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
  const customers = ['customer', 'validator', 'validator2', 'other', 'limited', 'twin', 'repeat', 'reverse', 'pair1', 'pair2', 'order', 'loose', 'retry'];
  const roles = { ...Object.fromEntries(customers.map((key) => [key, 'customer'])), agent: 'agent', admin: 'admin' };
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
});
