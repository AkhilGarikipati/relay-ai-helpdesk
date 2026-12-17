// Entry point: loads env vars, connects to MongoDB, then starts the HTTP server.
require('dotenv').config();

const http = require('http');
const app = require('./src/app');
const connectDB = require('./src/config/db');
const { setupSocket } = require('./src/services/socket');

const PORT = process.env.PORT || 5000;

async function start() {
  await connectDB();

  // We create the HTTP server ourselves (instead of app.listen) so Socket.io
  // can attach to the same server later.
  const server = http.createServer(app);

  setupSocket(server);

  server.listen(PORT, () => {
    console.log(`API running at http://localhost:${PORT}/api`);
    console.log(`Swagger docs at http://localhost:${PORT}/docs`);
  });
}

start();
