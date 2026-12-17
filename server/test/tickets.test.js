const assert = require('node:assert/strict');
const { once } = require('node:events');
const { test } = require('node:test');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { MOCK_USER_IDS } = require('../src/constants');
const { computeSlaDueAt } = require('../src/services/sla.service');
const Message = require('../src/models/Message');
const TicketFile = require('../src/models/TicketFile');
const User = require('../src/models/User');

test('computeSlaDueAt uses the supplied start time without changing it', () => {
  const from = new Date('2026-12-31T23:00:00Z');
  const expected = {
    urgent: '2027-01-01T00:00:00.000Z',
    high: '2027-01-01T03:00:00.000Z',
    medium: '2027-01-01T23:00:00.000Z',
    low: '2027-01-03T23:00:00.000Z',
  };
  for (const [priority, deadline] of Object.entries(expected)) {
    assert.equal(computeSlaDueAt(priority, from).toISOString(), deadline);
  }
  assert.equal(from.toISOString(), '2026-12-31T23:00:00.000Z');
  assert.throws(() => computeSlaDueAt('unknown', from), RangeError);
});

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGMAAQAABQABDQottAAAAABJRU5ErkJggg==', 'base64');

test('customer tickets, role boundaries, status history, image storage, rating and deletion', { timeout: 60000 }, async (t) => {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = require('node:crypto').randomBytes(32).toString('hex');
  for (const key of ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET', 'RESEND_API_KEY']) {
    delete process.env[key];
  }
  const database = await MongoMemoryServer.create();
  t.after(async () => { await mongoose.disconnect(); await database.stop(); });
  await mongoose.connect(database.getUri());
  const server = require('../src/app').listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const apiRoot = `http://127.0.0.1:${server.address().port}/api`;
  const root = `${apiRoot}/tickets`;
  const spec = await (await fetch(`http://127.0.0.1:${server.address().port}/docs.json`)).json();
  assert.ok(spec.paths['/api/tickets']?.post);
  assert.ok(spec.paths['/api/tickets/{id}/attachments/{fileId}']?.get);

  const password = 'TicketTestOnly123!';
  const sessions = {};
  const roles = { customer: 'customer', otherCustomer: 'customer', agent: 'agent', otherAgent: 'agent', admin: 'admin' };
  for (const [key, role] of Object.entries(roles)) {
    const email = key.toLowerCase() + '@example.test';
    await User.create({ _id: MOCK_USER_IDS[key], name: key, role, email, passwordHash: password });
    const login = await fetch(`${apiRoot}/auth/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }),
    });
    assert.equal(login.status, 200);
    sessions[key] = (await login.json()).data.token;
  }

  async function call(method, path = '', { role = 'customer', body } = {}) {
    const headers = {};
    if (role) headers.Authorization = `Bearer ${sessions[role]}`;
    if (body && !(body instanceof FormData)) headers['Content-Type'] = 'application/json';
    const response = await fetch(root + path, {
      method, headers, body: body instanceof FormData ? body : body && JSON.stringify(body),
    });
    const content = response.headers.get('content-type') || '';
    const result = content.includes('json') ? await response.json() : Buffer.from(await response.arrayBuffer());
    return { status: response.status, data: result.data, meta: result.meta, result };
  }

  assert.equal((await call('GET', '', { role: null })).status, 401);
  assert.equal((await call('POST', '', { body: { subject: ' ' } })).status, 400);
  await t.test('SLA deadlines use the creation time and persist across reads and edits', async () => {
    const fields = { subject: 'Delivery question', description: 'When will my order arrive?' };
    for (const priority of ['unknown', null, ['urgent']]) {
      assert.equal((await call('POST', '', { body: { ...fields, priority } })).status, 400);
    }
    for (const [priority, hours] of Object.entries({ urgent: 1, high: 4, medium: 24, low: 72 })) {
      const body = { ...fields, priority, slaDueAt: '2000-01-01T00:00:00Z' };
      const { status, data } = await call('POST', '', { body });
      assert.equal(status, 201);
      assert.equal(data.priority, priority);
      assert.equal(Date.parse(data.slaDueAt) - Date.parse(data.createdAt), hours * 3_600_000);
      const path = '/' + data._id;
      assert.equal((await call('GET', '')).data.find((row) => row._id === data._id).slaDueAt, data.slaDueAt);
      const edited = await call('PATCH', path, { body: { subject: 'Updated delivery question' } });
      assert.equal(edited.status, 200);
      assert.equal((await call('GET', path)).data.ticket.slaDueAt, data.slaDueAt);
      assert.equal((await call('DELETE', path)).status, 204);
    }
  });

  const created = await call('POST', '', {
    body: { subject: 'Billing question', description: 'I need help with a receipt.', escalate: true },
  });
  assert.equal(created.status, 201);
  assert.equal(created.data.customer, MOCK_USER_IDS.customer);
  assert.ok(created.data.escalatedAt);
  assert.equal(created.data.priority, 'medium');
  assert.equal(Date.parse(created.data.slaDueAt) - Date.parse(created.data.createdAt), 24 * 3_600_000);
  const path = '/' + created.data._id;
  assert.equal((await call('GET', path, { role: 'otherCustomer' })).status, 404);
  assert.equal((await call('GET', path, { role: 'agent' })).status, 200);
  assert.equal((await call('GET', '?status=closed')).data.length, 0);
  assert.equal((await call('GET', '?status=open')).meta.total, 1);
  assert.equal((await call('GET', '/invalid')).status, 400);
  assert.equal((await call('PATCH', path, { body: { subject: 'Receipt question' } })).data.subject, 'Receipt question');
  assert.equal((await call('PATCH', path, { body: { status: 'in_progress' } })).status, 403);
  assert.equal((await call('POST', path + '/rating', { body: { score: 5 } })).status, 409);

  assert.equal((await call('PATCH', path, { body: { status: 'resolved' } })).status, 403);
  assert.equal((await call('PATCH', path, { role: 'admin', body: { status: 'resolved' } })).status, 409);

  const invalid = new FormData();
  invalid.set('file', new Blob(['test data'], { type: 'image/png' }), 'invalid.png');
  assert.equal((await call('POST', path + '/attachments', { body: invalid })).status, 400);
  const image = new FormData();
  image.set('file', new Blob([png], { type: 'image/png' }), 'receipt.png');
  const uploaded = await call('POST', path + '/attachments', { body: image });
  assert.equal(uploaded.status, 201);
  const attachmentPath = uploaded.data.attachments[0].url.slice('/api/tickets'.length);
  assert.deepEqual((await call('GET', attachmentPath)).result, png);
  assert.equal((await call('GET', attachmentPath, { role: 'otherCustomer' })).status, 404);

  await Message.create([
    { ticket: created.data._id, senderType: 'agent', body: 'I found your receipt.' },
    { ticket: created.data._id, senderType: 'agent', body: 'Internal note', isInternal: true },
  ]);
  assert.equal((await call('GET', path)).data.messages.length, 1);
  assert.equal((await call('GET', '')).data[0].latestReply, 'I found your receipt.');
  for (const status of ['in_progress', 'resolved']) {
    assert.equal((await call('PATCH', path, { role: 'admin', body: { status } })).data.status, status);
  }
  assert.equal((await call('GET', path)).data.messages.filter((m) => m.senderType === 'system').length, 2);
  assert.equal((await call('POST', path + '/rating', { body: { score: 6 } })).status, 400);
  assert.equal((await call('POST', path + '/rating', { body: { score: 5, comment: 'Thank you!' } })).data.rating.score, 5);
  assert.equal((await call('POST', path + '/rating', { body: { score: 4 } })).status, 409);
  assert.equal((await call('DELETE', path)).status, 409);
  assert.equal((await call('DELETE', path, { role: 'admin' })).status, 204);
  assert.equal((await call('GET', path)).status, 404);
  assert.equal(await TicketFile.countDocuments(), 0);
  assert.equal(await Message.countDocuments(), 0);

  await t.test('only the claiming agent can still open the ticket after a claim', async () => {
    const ticket = await call('POST', '', { body: { subject: 'Queue access', description: 'Check agent visibility.' } });
    assert.equal(ticket.status, 201);
    const ticketPath = '/' + ticket.data._id;
    assert.equal((await call('GET', ticketPath, { role: 'otherAgent' })).status, 200);
    const claim = await fetch(`${apiRoot}/queue${ticketPath}/claim`, {
      method: 'POST', headers: { Authorization: `Bearer ${sessions.agent}` },
    });
    assert.equal(claim.status, 200);
    assert.equal((await call('GET', ticketPath, { role: 'agent' })).status, 200);
    assert.equal((await call('GET', ticketPath, { role: 'otherAgent' })).status, 404);
    assert.equal((await call('DELETE', ticketPath, { role: 'admin' })).status, 204);
  });

  process.env.RESEND_API_KEY = 'test-only';
  process.env.TICKET_EMAIL_FROM = 'test@example.test';
  const nativeFetch = global.fetch;
  const outgoing = [];
  let finishDelivery, confirmBoth;
  const delivery = new Promise((resolve) => { finishDelivery = resolve; });
  const receivedBoth = new Promise((resolve) => { confirmBoth = resolve; });
  const stub = t.mock.method(global, 'fetch', (url, options) => {
    if (url !== 'https://api.resend.com/emails') return nativeFetch(url, options);
    outgoing.push(JSON.parse(options.body));
    if (outgoing.length === 2) confirmBoth();
    return delivery;
  });
  try {
    const notified = await call('POST', '', { body: { subject: 'Email demo', description: 'Testing notifications' } });
    assert.equal(notified.status, 201);
    assert.equal((await call('PATCH', '/' + notified.data._id, { body: { status: 'closed' } })).status, 200);
    await Promise.race([receivedBoth, require('node:timers/promises').setTimeout(3000, null, { ref: false }).then(() => { throw new Error('Emails were not dispatched'); })]);
    assert.deepEqual(outgoing.map(({ subject }) => subject).sort(), ['Relay ticket created', 'Relay ticket updated']);
    assert.ok(outgoing.every(({ to }) => to[0] === 'customer@example.test'));
  } finally {
    finishDelivery(new Response('{}', { status: 200 }));
    stub.mock.restore();
    delete process.env.RESEND_API_KEY;
    delete process.env.TICKET_EMAIL_FROM;
  }
});
