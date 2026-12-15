const { Server } = require('socket.io');
const mongoose = require('mongoose');
const User = require('../models/User');
const Ticket = require('../models/Ticket');
const { verifyToken } = require('./token.service');
const { ROLES, TICKET_STATUS } = require('../constants');

let io;

function setupSocket(server) {
  io = new Server(server, {
    cors: {
      origin: process.env.CLIENT_URL || 'http://localhost:5173',
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error('Authentication required'));

      const decoded = verifyToken(token);
      if (typeof decoded.sub !== 'string' || !mongoose.isValidObjectId(decoded.sub)) {
        return next(new Error('Invalid token'));
      }

      const user = await User.findById(decoded.sub);
      if (!user || !user.isActive) return next(new Error('Account unavailable'));

      socket.user = { id: user._id.toString(), role: user.role };
      next();
    } catch {
      next(new Error('Invalid or expired token'));
    }
  });

  io.on('connection', (socket) => {
    socket.on('ticket:join', async (ticketId, acknowledge) => {
      try {
        if (typeof ticketId !== 'string' || !mongoose.isValidObjectId(ticketId)) {
          return acknowledge?.({ ok: false, error: 'Invalid ticket' });
        }

        let query = { _id: ticketId };

        if (socket.user.role === ROLES.CUSTOMER) {
          query.customer = socket.user.id;
        } else if (socket.user.role === ROLES.AGENT) {
          query.$or = [
            { assignedAgent: socket.user.id },
            { assignedAgent: null, status: TICKET_STATUS.OPEN },
          ];
        } else if (socket.user.role !== ROLES.ADMIN) {
          return acknowledge?.({ ok: false, error: 'Access denied' });
        }

        const ticket = await Ticket.findOne(query).select('_id');
        if (!ticket) return acknowledge?.({ ok: false, error: 'Ticket unavailable' });

        socket.join(`ticket:${ticketId}`);

        if ([ROLES.AGENT, ROLES.ADMIN].includes(socket.user.role)) {
          socket.join(`ticket:${ticketId}:agents`);
        }

        acknowledge?.({ ok: true });
      } catch {
        acknowledge?.({ ok: false, error: 'Could not join ticket' });
      }
    });
  });

  return io;
}

function getIO() {
  return io;
}

module.exports = { setupSocket, getIO };
