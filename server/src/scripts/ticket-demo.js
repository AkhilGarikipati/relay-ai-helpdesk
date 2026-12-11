const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const { MOCK_USER_IDS } = require('../constants');
const User = require('../models/User');

async function main() {
  process.env.JWT_SECRET = require('node:crypto').randomBytes(32).toString('hex');
  const password = require('node:crypto').randomBytes(12).toString('hex');
  process.env.NODE_ENV = 'development';
  delete process.env.RESEND_API_KEY;
  delete process.env.CLOUDINARY_API_KEY;
  const db = await MongoMemoryServer.create({ instance: { dbName: 'relay_ticket_demo' } });
  await mongoose.connect(db.getUri());
  await User.create([
    { _id: MOCK_USER_IDS.customer, name: 'Casey Customer', email: 'customer@relay.test', role: 'customer' },
    { _id: MOCK_USER_IDS.agent, name: 'Alex Agent', email: 'agent@relay.test', role: 'agent' },
    { _id: MOCK_USER_IDS.admin, name: 'Avery Admin', email: 'admin@relay.test', role: 'admin' },
  ].map((user) => ({ ...user, passwordHash: password })));
  const port = Number(process.env.PORT || 5000);
  const server = require('../app').listen(port, 'localhost', () => {
    console.log(`Local demo password for customer@relay.test, agent@relay.test and admin@relay.test: ${password}`);
    console.log(`Temporary ticket demo API: http://localhost:${port}/docs`);
  });
  async function stop() {
    server.close();
    await mongoose.disconnect();
    await db.stop();
  }
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
