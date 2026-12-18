'use strict';
const crypto = require('crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const { query } = require('./db');

const COOKIE = 'sg_session';
const MAX_AGE = 30 * 24 * 3600 * 1000;
let SECRET = process.env.SESSION_SECRET || process.env.JWT_SECRET;
if (!SECRET) {
  SECRET = crypto.randomBytes(32).toString('hex');
  console.warn('SESSION_SECRET is not set: using a temporary secret, so everyone is logged out when the server restarts. Set SESSION_SECRET to a long random string.');
}
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

const publicUser = u => ({ id: u.id, email: u.email, name: u.name, createdAt: u.created_at });

function setSession(req, res, user) {
  const token = jwt.sign({ sub: user.id, v: user.token_version }, SECRET, { expiresIn: '30d' });
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: req.secure, maxAge: MAX_AGE, path: '/' });
}

async function requireUser(req, res, next) {
  const token = req.cookies?.[COOKIE];
  if (!token) return res.status(401).json({ code: 'signed_out', message: 'Please log in.' });
  try {
    const p = jwt.verify(token, SECRET);
    const { rows } = await query('SELECT id, email, name, token_version, created_at FROM users WHERE id = $1', [p.sub]);
    const u = rows[0];
    if (!u || u.token_version !== p.v) throw new Error('stale');
    req.user = u;
    next();
  } catch {
    res.clearCookie(COOKIE, { path: '/' });
    res.status(401).json({ code: 'signed_out', message: 'Your session ended. Please log in again.' });
  }
}

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false, message: { code: 'rate_limited', message: 'Too many attempts. Wait a few minutes and try again.' } });

const router = express.Router();
const cleanName = s => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 40);
const cleanEmail = s => String(s || '').trim().toLowerCase();
const bad = (res, field, message) => res.status(400).json({ code: 'invalid', field, message });

router.post('/register', authLimiter, async (req, res, next) => {
  try {
    const name = cleanName(req.body?.name), email = cleanEmail(req.body?.email), password = String(req.body?.password || '');
    if (!name) return bad(res, 'name', 'Enter your name.');
    if (!EMAIL_RE.test(email)) return bad(res, 'email', 'Enter a valid email address.');
    if (password.length < 8) return bad(res, 'password', 'Use at least 8 characters.');
    if (password.length > 200) return bad(res, 'password', 'That password is too long.');
    const hash = await bcrypt.hash(password, 11);
    const id = crypto.randomUUID();
    const { rows } = await query('INSERT INTO users (id, email, name, password_hash) VALUES ($1, $2, $3, $4) ON CONFLICT (email) DO NOTHING RETURNING *', [id, email, name, hash]);
    if (!rows[0]) return bad(res, 'email', 'An account with this email already exists. Log in instead.');
    setSession(req, res, rows[0]);
    res.status(201).json({ user: publicUser(rows[0]) });
  } catch (e) { next(e); }
});

router.post('/login', authLimiter, async (req, res, next) => {
  try {
    const email = cleanEmail(req.body?.email), password = String(req.body?.password || '');
    const { rows } = await query('SELECT * FROM users WHERE email = $1', [email]);
    const u = rows[0];
    const ok = await bcrypt.compare(password, u ? u.password_hash : DUMMY_HASH);
    if (!u || !ok) return res.status(401).json({ code: 'bad_login', field: 'password', message: 'That email and password don’t match.' });
    setSession(req, res, u);
    res.json({ user: publicUser(u) });
  } catch (e) { next(e); }
});

router.post('/logout', (req, res) => { res.clearCookie(COOKIE, { path: '/' }); res.json({ ok: true }); });

router.get('/me', requireUser, (req, res) => res.json({ user: publicUser(req.user) }));

router.patch('/me', requireUser, async (req, res, next) => {
  try {
    const name = cleanName(req.body?.name);
    if (!name) return bad(res, 'name', 'Enter your name.');
    const { rows } = await query('UPDATE users SET name = $2 WHERE id = $1 RETURNING *', [req.user.id, name]);
    res.json({ user: publicUser(rows[0]) });
  } catch (e) { next(e); }
});

router.post('/password', requireUser, authLimiter, async (req, res, next) => {
  try {
    const cur = String(req.body?.current || ''), nxt = String(req.body?.next || '');
    const { rows } = await query('SELECT * FROM users WHERE id = $1', [req.user.id]);
    if (!(await bcrypt.compare(cur, rows[0].password_hash))) return bad(res, 'current', 'Your current password is not right.');
    if (nxt.length < 8) return bad(res, 'next', 'Use at least 8 characters.');
    const hash = await bcrypt.hash(nxt, 11);
    const r = await query('UPDATE users SET password_hash = $2, token_version = token_version + 1 WHERE id = $1 RETURNING *', [req.user.id, hash]);
    setSession(req, res, r.rows[0]);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

router.delete('/me', requireUser, authLimiter, async (req, res, next) => {
  try {
    const { rows } = await query('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
    if (!(await bcrypt.compare(String(req.body?.password || ''), rows[0].password_hash))) return bad(res, 'password', 'That password is not right.');
    await query('DELETE FROM users WHERE id = $1', [req.user.id]);
    res.clearCookie(COOKIE, { path: '/' });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

module.exports = { router, requireUser };
