'use strict';
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const cookieParser = require('cookie-parser');
const { initDb, pool } = require('./db');
const auth = require('./auth');
const docs = require('./docs');
const ai = require('./ai');
const admin = require('./admin');

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      fontSrc: ["'self'", 'data:'],
      imgSrc: ["'self'", 'data:', 'blob:'],
      connectSrc: ["'self'"],
      workerSrc: ["'self'", 'blob:'],
      objectSrc: ["'none'"],
      frameAncestors: ["'self'"],
      upgradeInsecureRequests: null,
    },
  },
  crossOriginEmbedderPolicy: false,
}));
app.use(compression({ filter: (req, res) => !String(res.getHeader('Content-Type') || '').includes('text/event-stream') && compression.filter(req, res) }));
app.use(cookieParser());

// Mutating API calls must come from the site's own scripts (blocks cross-site form posts).
app.use('/api', (req, res, next) => {
  if (req.method !== 'GET' && req.get('X-SG') !== '1') return res.status(403).json({ code: 'forbidden', message: 'Request blocked.' });
  res.set('Cache-Control', 'no-store');
  next();
});

app.get('/healthz', (req, res) => res.json({ ok: true }));
app.get('/api/config', (req, res) => res.json({ ai: ai.enabled(), model: ai.enabled() ? ai.MODEL : null, images: ai.enabled() }));
app.use('/api/auth', express.json({ limit: '50kb' }), auth.router);
const dataLimiter = rateLimit({ windowMs: 60 * 1000, limit: 600, keyGenerator: req => req.user.id, standardHeaders: 'draft-7', legacyHeaders: false, message: { code: 'rate_limited', message: 'Too many changes at once. Slow down a little.' } });
app.use('/api/docs', auth.requireUser, dataLimiter, express.json({ limit: '25mb' }), docs.router);
app.use('/api/ai', auth.requireUser, express.json({ limit: '24mb' }), ai.router);
app.use('/api/admin', auth.requireUser, express.json({ limit: '10kb' }), admin.router);
app.use('/api', (req, res) => res.status(404).json({ code: 'not_found', message: 'Not found.' }));

const pub = path.join(__dirname, '..', 'public');
app.use(express.static(pub, {
  index: false,
  setHeaders(res, file) { res.set('Cache-Control', /[\\/](vendor|fonts)[\\/]/.test(file) ? 'public, max-age=2592000, immutable' : /\.(js|css)$/.test(file) ? 'no-cache' : 'public, max-age=86400'); },
}));
app.get('*', (req, res) => { res.set('Cache-Control', 'no-cache'); res.sendFile(path.join(pub, 'index.html')); });

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') return res.status(413).json({ code: 'too_large', message: 'That is too large to send.' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ code: 'invalid', message: 'Bad request.' });
  console.error(err);
  res.status(500).json({ code: 'server_error', message: 'Something went wrong on the server.' });
});

const PORT = Number(process.env.PORT || 3000);
initDb().then(admin.loadSavedKey).then(() => {
  const server = app.listen(PORT, () => console.log(`StudyGenius is running on port ${PORT}${ai.enabled() ? ` with ${ai.MODEL}` : ' in demo mode (no Gemini key yet)'}`));
  // Finish in-flight requests before a redeploy stops the server.
  const stop = () => { server.close(() => pool.end().finally(() => process.exit(0))); setTimeout(() => process.exit(0), 10000).unref(); };
  process.on('SIGTERM', stop); process.on('SIGINT', stop);
}).catch(e => { console.error('Could not set up the database:', e.message); process.exit(1); });
