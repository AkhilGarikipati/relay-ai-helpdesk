// Creates (or updates) the three demo users that mock auth signs in as.
// Run from the server folder: npm run seed
// Ziang: when real auth lands, give these users bcrypt passwords for the demo.
require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const User = require('../models/User');
const { ROLES, MOCK_USER_IDS } = require('../constants');

const demoUsers = [
  { _id: MOCK_USER_IDS.customer, name: 'Casey Customer', email: 'customer@relay.test', role: ROLES.CUSTOMER },
  { _id: MOCK_USER_IDS.agent, name: 'Alex Agent', email: 'agent@relay.test', role: ROLES.AGENT },
  { _id: MOCK_USER_IDS.admin, name: 'Avery Admin', email: 'admin@relay.test', role: ROLES.ADMIN },
];

async function seed() {
  await connectDB();
  for (const user of demoUsers) {
    await User.findByIdAndUpdate(user._id, user, { upsert: true, new: true, setDefaultsOnInsert: true });
    console.log(`Ready: ${user.role.padEnd(8)} ${user.email}`);
  }
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seeding failed:', err.message);
  process.exit(1);
});
