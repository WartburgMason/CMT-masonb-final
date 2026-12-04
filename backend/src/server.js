require('dotenv').config();
const express = require('express');
const path = require('path');
const cors = require('cors');
const session = require('express-session');
const PgSession = require('connect-pg-simple')(session);
const { pool, initializeDatabase } = require('./db');
const authRouter = require('./routes/auth');
const dataRouter = require('./routes/data');
const allowedOrigins = (process.env.FRONTEND_ORIGIN || '')
  .split(',')
  .map(origin => origin.trim())
  .filter(Boolean);

// CORS is only needed for local development.
// Render serves the frontend and backend from the same origin.
if (process.env.NODE_ENV !== 'production') {
  app.use(cors({
    origin: allowedOrigins,
    credentials: true
  }));
}
const app = express();
const port = Number(process.env.PORT) || 3000;

const production = process.env.NODE_ENV === 'production';
if (production && !process.env.SESSION_SECRET) throw new Error('SESSION_SECRET must be set in production.');
app.set('trust proxy', 1);
app.use(cors({
  origin: (origin, callback) => {
    // Allow requests without an Origin header (such as health checks).
    // Allow configured local development origins.
    // Same-origin requests do not require CORS approval.
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    return callback(new Error('Not allowed by CORS'));
  },
  credentials: true
}));
app.use(express.json({ limit: '2mb' }));
app.use(session({
  store: new PgSession({ pool, tableName: 'user_sessions', createTableIfMissing: true }),
  name: 'autocare.sid', secret: process.env.SESSION_SECRET || 'local-development-only-secret-change-me',
  resave: false, saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: production ? 'none' : 'lax', secure: production, maxAge: 7 * 24 * 60 * 60 * 1000 }
}));
app.get('/api/health', async (_req, res) => {
  try { await pool.query('SELECT 1'); res.json({ status: 'ok', database: 'postgresql' }); }
  catch (_error) { res.status(503).json({ status: 'error', database: 'unavailable' }); }
});
app.use('/api/auth', authRouter);
app.use(express.static(path.resolve(__dirname, '../../frontend')));
app.get('/', (_req, res) => res.sendFile(path.resolve(__dirname, '../../frontend/index.html')));
app.use('/api/data', dataRouter);
app.use((req, res) => res.status(404).json({ error: `Route not found: ${req.method} ${req.path}` }));
app.use((error, _req, res, _next) => { console.error(error); res.status(500).json({ error: 'An unexpected server error occurred.' }); });

let server;
initializeDatabase().then(() => {
  server = app.listen(port, () => console.log(`AutoCare API listening on port ${port}`));
}).catch(error => { console.error('Database initialization failed:', error); process.exit(1); });
async function shutdown() {
  if (server) await new Promise(resolve => server.close(resolve));
  await pool.end();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
module.exports = app;
