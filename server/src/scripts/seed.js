
require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const User = require('../models/User');
const { ROLES, MOCK_USER_IDS } = require('../constants');

const demoUsers = [
  {
    _id: MOCK_USER_IDS.customer,
    name: 'Casey Customer',
    email: 'customer@relay.test',
    role: ROLES.CUSTOMER,
  },
  {
    _id: MOCK_USER_IDS.agent,
    name: 'Alex Agent',
    email: 'agent@relay.test',
    role: ROLES.AGENT,
  },
  {
    _id: MOCK_USER_IDS.admin,
    name: 'Avery Admin',
    email: 'admin@relay.test',
    role: ROLES.ADMIN,
  },
];

async function seed() {
  const password = process.env.DEMO_PASSWORD;

  if (!password || password.length < 12 ||
      Buffer.byteLength(password, 'utf8') > 72) {
    throw new Error('Set DEMO_PASSWORD to a strong password (12-72 bytes)');
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error('Demo seeding is not allowed in production');
  }

  await connectDB();

  for (const data of demoUsers) {
    // Preserve existing user IDs for other modules.
    let user = await User.findById(data._id)
      .select('+passwordHash');

    if (!user) {
      user = new User(data);
    }

    // Set a password only if the account has none.
    if (!user.passwordHash) {
      user.passwordHash = password;
    }

    // Triggers the bcrypt pre-save hook.
    await user.save();

    console.log(`Ready: ${user.role} ${user.email}`);
  }

  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seeding failed:', err.message);
  process.exit(1);
});
