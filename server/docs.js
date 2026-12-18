'use strict';
// Each user's study data is a set of JSON documents (subjects, notes, decks, quizzes, chats, daily activity, settings).
const express = require('express');
const { query, pool } = require('./db');

const KINDS = new Set(['settings', 'sub', 'note', 'deck', 'quiz', 'act', 'chat']);
const ID_RE = /^[A-Za-z0-9_\-.~:@+]{1,120}$/;
const MAX_DOC_BYTES = 300 * 1024;
const MAX_DOCS = Number(process.env.MAX_DOCS_PER_USER || 20000);

function check(id, body) {
  if (!ID_RE.test(id) || id === '.' || id === '..') return 'That item id is not valid.';
  if (!body || typeof body !== 'object' || Array.isArray(body)) return 'The item must be an object.';
  if (!KINDS.has(body.k)) return 'Unknown item type.';
  if (Buffer.byteLength(JSON.stringify(body)) > MAX_DOC_BYTES) return 'too_large';
  return null;
}

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const { rows } = await query('SELECT data FROM docs WHERE user_id = $1 ORDER BY updated_at', [req.user.id]);
    res.json({ docs: rows.map(r => r.data) });
  } catch (e) { next(e); }
});

router.put('/:id', async (req, res, next) => {
  try {
    const id = req.params.id; const body = { ...req.body, id };
    const err = check(id, body);
    if (err === 'too_large') return res.status(413).json({ code: 'too_large', message: 'This item is too large to save. Split it into smaller parts.' });
    if (err) return res.status(400).json({ code: 'invalid', message: err });
    const r = await query(
      `INSERT INTO docs (user_id, id, kind, data, updated_at)
       SELECT $1, $2, $3, $4, now()
       WHERE EXISTS (SELECT 1 FROM docs WHERE user_id = $1 AND id = $2) OR (SELECT count(*) FROM docs WHERE user_id = $1) < $5
       ON CONFLICT (user_id, id) DO UPDATE SET kind = EXCLUDED.kind, data = EXCLUDED.data, updated_at = now()
       RETURNING id`, [req.user.id, id, body.k, body, MAX_DOCS]);
    if (!r.rowCount) return res.status(409).json({ code: 'quota_exceeded', message: 'Your storage is full. Delete some old items first.' });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

router.delete('/:id', async (req, res, next) => {
  try { await query('DELETE FROM docs WHERE user_id = $1 AND id = $2', [req.user.id, req.params.id]); res.json({ ok: true }); }
  catch (e) { next(e); }
});

router.post('/import', async (req, res, next) => {
  const docs = Array.isArray(req.body?.docs) ? req.body.docs.slice(0, 5000) : [];
  const client = await pool.connect();
  let saved = 0;
  try {
    await client.query('BEGIN');
    const { rows } = await client.query('SELECT count(*)::int AS n FROM docs WHERE user_id = $1', [req.user.id]);
    if (rows[0].n >= MAX_DOCS) { await client.query('ROLLBACK'); return res.status(409).json({ code: 'quota_exceeded', message: 'Your storage is full. Delete some old items first.' }); }
    for (const d of docs) {
      const id = String(d?.id || '');
      if (check(id, d)) continue;
      await client.query(`INSERT INTO docs (user_id, id, kind, data, updated_at) VALUES ($1, $2, $3, $4, now())
        ON CONFLICT (user_id, id) DO UPDATE SET kind = EXCLUDED.kind, data = EXCLUDED.data, updated_at = now()`, [req.user.id, id, d.k, d]);
      saved++;
    }
    await client.query('COMMIT');
    res.json({ ok: true, saved });
  } catch (e) { await client.query('ROLLBACK').catch(() => { }); next(e); }
  finally { client.release(); }
});

router.delete('/', async (req, res, next) => {
  try { await query('DELETE FROM docs WHERE user_id = $1', [req.user.id]); res.json({ ok: true }); }
  catch (e) { next(e); }
});

module.exports = { router };
