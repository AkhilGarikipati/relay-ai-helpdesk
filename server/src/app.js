// Builds the Express app: global middleware, API routes, Swagger docs, error handling.
// Feature routes are NOT added here. Mount them in src/routes/index.js.
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const swaggerUi = require('swagger-ui-express');

const swaggerSpec = require('./config/swagger');
const routes = require('./routes');
const notFound = require('./middleware/notFound');
const errorHandler = require('./middleware/errorHandler');

const app = express();

app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173', credentials: true }));
app.use(express.json({ limit: '1mb' }));
if (process.env.NODE_ENV !== 'production') app.use(morgan('dev'));

// API documentation (required by the project guidelines, section 3.3)
app.use(
  '/docs',
  swaggerUi.serve,
  swaggerUi.setup(swaggerSpec, { swaggerOptions: { persistAuthorization: true } }),
);
app.get('/docs.json', (req, res) => res.json(swaggerSpec));

// All REST endpoints live under /api
app.use('/api', routes);

// These two must stay LAST
app.use(notFound);
app.use(errorHandler);

module.exports = app;
