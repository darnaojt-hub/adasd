'use strict';
// Owner-only site settings: lets the site owner add the Gemini API key from the website's Settings page
// (useful when you can't reach the hosting dashboard). The key is stored encrypted in the database.
const crypto = require('crypto');
const express = require('express');
const rateLimit = require('express-rate-limit');
const bcrypt = require('bcryptjs');
const { query } = require('./db');
const ai = require('./ai');

const SECRET = process.env.SESSION_SECRET || process.env.JWT_SECRET || '';
const OWNER_EMAIL = (process.env.OWNER_EMAIL || '').trim().toLowerCase();
const encKey = () => crypto.createHash('sha256').update('studygenius-settings:' + SECRET).digest();

function encrypt(text) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', encKey(), iv);
  const data = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), data].map(b => b.toString('base64')).join('.');
}
function decrypt(blob) {
  const [iv, tag, data] = String(blob).split('.').map(s => Buffer.from(s, 'base64'));
  const d = crypto.createDecipheriv('aes-256-gcm', encKey(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(data), d.final()]).toString('utf8');
}

async function loadSavedKey() {
  if (!SECRET) return;
  try {
    const { rows } = await query("SELECT value FROM app_settings WHERE key = 'gemini_api_key'");
    if (rows[0]) ai.setSavedKey(decrypt(rows[0].value));
  } catch (e) { console.warn('Could not load the saved AI key:', e.message); }
}

async function isOwner(user) {
  if (OWNER_EMAIL) return user.email === OWNER_EMAIL;
  const { rows } = await query('SELECT id FROM users ORDER BY created_at ASC, id ASC LIMIT 1');
  return rows[0]?.id === user.id;
}
async function requireOwner(req, res, next) {
  try { if (await isOwner(req.user)) return next(); res.status(403).json({ code: 'forbidden', message: 'Only the site owner can change this.' }); }
  catch (e) { next(e); }
}

const hint = k => k ? `${k.slice(0, 4)}…${k.slice(-4)}` : '';
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, keyGenerator: req => req.user.id, standardHeaders: 'draft-7', legacyHeaders: false, message: { code: 'rate_limited', message: 'Too many tries. Wait a few minutes.' } });

const router = express.Router();
router.get('/status', async (req, res, next) => {
  try {
    const owner = await isOwner(req.user);
    res.json({ owner, ai: ai.enabled(), keySource: ai.keySource(), keyHint: owner ? hint(ai.currentKey()) : '', model: ai.MODEL });
  } catch (e) { next(e); }
});
router.post('/gemini-key', limiter, requireOwner, async (req, res, next) => {
  try {
    const key = String(req.body?.key || '').trim();
    if (key.length < 20 || key.length > 300 || /\s/.test(key)) return res.status(400).json({ code: 'invalid', field: 'key', message: 'That doesn’t look like a Gemini API key.' });
    if (!SECRET) return res.status(500).json({ code: 'server_error', message: 'The server needs SESSION_SECRET set before it can store a key.' });
    const check = await ai.testKey(key);
    if (!check.ok) return res.status(400).json({ code: 'invalid', field: 'key', message: check.message });
    await query(`INSERT INTO app_settings (key, value, updated_at) VALUES ('gemini_api_key', $1, now())
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`, [encrypt(key)]);
    ai.setSavedKey(key);
    res.json({ ok: true, ai: ai.enabled(), keySource: ai.keySource(), keyHint: hint(ai.currentKey()) });
  } catch (e) { next(e); }
});
router.delete('/gemini-key', requireOwner, async (req, res, next) => {
  try {
    await query("DELETE FROM app_settings WHERE key = 'gemini_api_key'");
    ai.setSavedKey('');
    res.json({ ok: true, ai: ai.enabled(), keySource: ai.keySource() });
  } catch (e) { next(e); }
});

// Accounts on the site (owner only): list them, and remove other people's accounts with the owner's password.
router.get('/users', requireOwner, async (req, res, next) => {
  try {
    const { rows } = await query(`SELECT u.id, u.name, u.email, u.created_at, COUNT(d.id)::int AS items
      FROM users u LEFT JOIN docs d ON d.user_id = u.id GROUP BY u.id ORDER BY u.created_at ASC, u.id ASC LIMIT 1000`);
    res.json({ users: rows.map(r => ({ id: r.id, name: r.name, email: r.email, createdAt: r.created_at, items: r.items, you: r.id === req.user.id })) });
  } catch (e) { next(e); }
});
async function checkPassword(req, res) {
  const { rows } = await query('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
  if (await bcrypt.compare(String(req.body?.password || ''), rows[0].password_hash)) return true;
  res.status(400).json({ code: 'invalid', field: 'password', message: 'That password is not right.' });
  return false;
}
router.post('/users/remove-others', limiter, requireOwner, async (req, res, next) => {
  try {
    if (!(await checkPassword(req, res))) return;
    const r = await query('DELETE FROM users WHERE id <> $1', [req.user.id]);
    res.json({ ok: true, removed: r.rowCount });
  } catch (e) { next(e); }
});
router.post('/users/:id/remove', limiter, requireOwner, async (req, res, next) => {
  try {
    if (req.params.id === req.user.id) return res.status(400).json({ code: 'invalid', message: 'You can’t remove your own owner account here.' });
    if (!(await checkPassword(req, res))) return;
    const r = await query('DELETE FROM users WHERE id = $1', [req.params.id]);
    if (!r.rowCount) return res.status(404).json({ code: 'not_found', message: 'That account is already gone.' });
    res.json({ ok: true, removed: 1 });
  } catch (e) { next(e); }
});

module.exports = { router, loadSavedKey };
