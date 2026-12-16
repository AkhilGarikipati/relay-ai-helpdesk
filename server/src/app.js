// Builds the Express app: global middleware, API routes, Swagger docs, error handling.
// Feature routes are NOT added here. Mount them in src/routes/index.js.
const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const swaggerUi = require('swagger-ui-express');

const swaggerSpec = require('./config/swagger');
const routes = require('./routes');
const notFound = require('./middleware/notFound');
const errorHandler = require('./middleware/errorHandler');

const isProduction = process.env.NODE_ENV === 'production';
const CLIENT_DIST = path.join(__dirname, '..', '..', 'client', 'dist');

// Paths the React app must never answer, so they keep their own handlers and the JSON 404.
const SERVER_ONLY_PATHS = /^\/(api|docs|socket\.io)(\/|$)|^\/docs\.json$/;

// Production only: serves the built React app (client/dist, made by `npm run build`) from this
// server, so the site, the API and Socket.io share one origin. In development Vite serves the
// client on port 5173 and proxies /api and /socket.io here, so this is not used.
function clientApp() {
  const router = express.Router();
  const indexHtml = path.join(CLIENT_DIST, 'index.html');

  if (!fs.existsSync(indexHtml)) {
    console.warn(`[client] No client build at ${CLIENT_DIST}, so only the API is served.`);
    return router; // empty: every request goes on to the 404 handler
  }

  router.use(
    express.static(CLIENT_DIST, {
      setHeaders(res, filePath) {
        if (path.relative(CLIENT_DIST, filePath).split(path.sep)[0] === 'assets') {
          // Vite puts a content hash in these file names, so a file never changes: cache it a year.
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        } else if (path.basename(filePath) === 'index.html') {
          // Always revalidate index.html so a new deploy shows up on the next page load.
          res.setHeader('Cache-Control', 'no-cache');
        }
      },
    }),
  );

  // React Router deep links such as /tickets/123 must load index.html after a refresh.
  router.use((req, res, next) => {
    if (!['GET', 'HEAD'].includes(req.method) || SERVER_ONLY_PATHS.test(req.path)) return next();
    res.set('Cache-Control', 'no-cache');
    return res.sendFile(indexHtml);
  });

  return router;
}

const app = express();

// The host's proxy forwards every request in production. Trust that one hop so req.ip (the
// rate limiter's fallback key) is the real client address instead of the proxy's.
if (isProduction) app.set('trust proxy', 1);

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

// Production only: the built React app and its deep links (see clientApp above)
if (isProduction) app.use(clientApp());

// These two must stay LAST
app.use(notFound);
app.use(errorHandler);

module.exports = app;
