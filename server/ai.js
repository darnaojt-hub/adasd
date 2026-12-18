'use strict';
// AI endpoint: forwards study requests to Google Gemini with the server's key.
// Without GEMINI_API_KEY the site runs in a clearly labelled demo mode (AI features off, offline tools on).
const express = require('express');
const rateLimit = require('express-rate-limit');
const { query } = require('./db');

const ENV_KEY = (process.env.GEMINI_API_KEY || '').trim();
let savedKey = '';
const currentKey = () => ENV_KEY || savedKey;
const keySource = () => ENV_KEY ? 'server' : savedKey ? 'settings' : 'none';
const setSavedKey = k => { savedKey = String(k || '').trim(); };
const MODEL = process.env.GEMINI_MODEL || 'gemini-3.8-flash';
const BASE = (process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/$/, '');
const DAILY = Number(process.env.AI_DAILY_LIMIT || 150);
const MAX_TEXT = 300 * 1024;
const enabled = () => !!currentKey();

const SYSTEM = 'You are the AI inside StudyGenius, a study app for students. Be accurate, clear and encouraging. Follow the requested output format exactly.';

const fail = (status, code, message) => Object.assign(new Error(message), { status, code });

function buildContents(input, images) {
  let turns = typeof input === 'string' ? [{ role: 'user', content: input }] : Array.isArray(input) ? input : null;
  if (!turns || !turns.length) throw fail(400, 'invalid_request', 'Nothing to ask.');
  const contents = [];
  for (const t of turns) {
    const role = t?.role === 'assistant' ? 'model' : 'user';
    const text = String(t?.content ?? '');
    if (!text.trim()) continue;
    const last = contents[contents.length - 1];
    if (last && last.role === role) last.parts[0].text += '\n\n' + text; else contents.push({ role, parts: [{ text }] });
  }
  if (!contents.length || contents[contents.length - 1].role !== 'user') throw fail(400, 'invalid_request', 'The conversation must end with a question.');
  if (contents[0].role !== 'user') contents.unshift({ role: 'user', parts: [{ text: '(continuing our study session)' }] });
  const size = contents.reduce((s, c) => s + Buffer.byteLength(c.parts[0].text), 0);
  if (size > MAX_TEXT) throw fail(413, 'prompt_too_large', 'That material is too long.');
  const imgs = Array.isArray(images) ? images.slice(0, 5) : [];
  for (const im of imgs) {
    if (!/^image\/(png|jpeg|webp)$/.test(im?.mime) || typeof im.data !== 'string' || im.data.length > 6e6) throw fail(400, 'image_rejected', 'Use JPEG, PNG or WebP photos under 4 MB.');
    contents[contents.length - 1].parts.push({ inline_data: { mime_type: im.mime, data: im.data } });
  }
  return contents;
}

function requestBody(contents, system, json) {
  const generationConfig = { temperature: json ? 0.4 : 0.7, maxOutputTokens: 24000 };
  if (json) generationConfig.responseMimeType = 'application/json';
  // Lighter thinking keeps answers fast and cheap; set GEMINI_THINKING_LEVEL=medium or high for deeper reasoning.
  if (/^gemini-2\.5-flash/.test(MODEL)) generationConfig.thinkingConfig = { thinkingBudget: Number(process.env.GEMINI_THINKING_BUDGET || 0) };
  else if (/^gemini-[3-9]/.test(MODEL)) generationConfig.thinkingConfig = { thinkingLevel: process.env.GEMINI_THINKING_LEVEL || 'low' };
  return { contents, systemInstruction: { parts: [{ text: system ? `${SYSTEM}\n\n${system}` : SYSTEM }] }, generationConfig };
}

async function upstreamError(r) {
  let msg = ''; try { msg = (await r.json())?.error?.message || ''; } catch { }
  if (r.status === 429) return fail(429, 'rate_limited', 'The AI is busy right now. Wait a moment and try again.');
  if (r.status === 400 && /api key|API_KEY/i.test(msg)) return fail(502, 'ai_config', 'The server’s Gemini API key is not valid.');
  if (r.status === 401 || r.status === 403) return fail(502, 'ai_config', 'The server’s Gemini API key was refused.');
  if (r.status === 404) return fail(502, 'ai_config', `The Gemini model “${MODEL}” was not found.`);
  if (r.status === 400) return fail(400, 'invalid_request', msg || 'The AI could not read that request.');
  return fail(502, 'upstream_error', 'The AI service had a problem. Try again in a moment.');
}

function textOf(data) {
  if (data?.promptFeedback?.blockReason) throw fail(422, 'refused', 'The AI declined this request.');
  const c = data?.candidates?.[0];
  const text = (c?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('');
  return { text, finish: c?.finishReason || '' };
}

function parseJson(text) {
  const tries = [text];
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/); if (fence) tries.push(fence[1]);
  const a = text.search(/[[{]/), b = Math.max(text.lastIndexOf('}'), text.lastIndexOf(']'));
  if (a >= 0 && b > a) tries.push(text.slice(a, b + 1));
  for (const t of tries) { try { return JSON.parse(t); } catch { } }
  throw fail(502, 'invalid_json', 'The AI reply came back in the wrong shape.');
}

async function refundUse(userId) {
  await query('UPDATE ai_usage SET count = GREATEST(count - 1, 0) WHERE user_id = $1 AND day = CURRENT_DATE', [userId]).catch(() => { });
}
async function countUse(userId) {
  const { rows } = await query(`INSERT INTO ai_usage (user_id, day, count) VALUES ($1, CURRENT_DATE, 1)
    ON CONFLICT (user_id, day) DO UPDATE SET count = ai_usage.count + 1 RETURNING count`, [userId]);
  if (rows[0].count > DAILY) throw fail(429, 'usage_limit', `You have used today’s ${DAILY} AI requests. It resets tomorrow.`);
}

const limiter = rateLimit({ windowMs: 60 * 1000, limit: Number(process.env.AI_PER_MINUTE || 20), keyGenerator: req => req.user.id, standardHeaders: 'draft-7', legacyHeaders: false, message: { code: 'rate_limited', message: 'Too many AI requests at once. Wait a moment.' } });

const router = express.Router();
router.post('/', limiter, async (req, res) => {
  const { input, system, json, stream, images } = req.body || {};
  const ctl = new AbortController();
  res.on('close', () => { if (!res.writableFinished) ctl.abort(); });
  try {
    if (!enabled()) throw fail(503, 'no_ai', 'AI is off: this site has no GEMINI_API_KEY (demo mode).');
    const contents = buildContents(input, images);
    await countUse(req.user.id);
    const body = JSON.stringify(requestBody(contents, typeof system === 'string' ? system.slice(0, 40000) : '', !!json));
    const headers = { 'Content-Type': 'application/json', 'x-goog-api-key': currentKey() };
    if (!stream) {
      const r = await fetch(`${BASE}/models/${encodeURIComponent(MODEL)}:generateContent`, { method: 'POST', headers, body, signal: ctl.signal });
      if (!r.ok) throw await upstreamError(r);
      const { text, finish } = textOf(await r.json());
      if (!text.trim()) throw fail(502, finish === 'SAFETY' ? 'refused' : 'empty_completion', 'The AI returned nothing.');
      if (json) return res.json({ value: parseJson(text) });
      return res.json({ text, truncated: finish === 'MAX_TOKENS' });
    }
    const r = await fetch(`${BASE}/models/${encodeURIComponent(MODEL)}:streamGenerateContent?alt=sse`, { method: 'POST', headers, body, signal: ctl.signal });
    if (!r.ok) throw await upstreamError(r);
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no', Connection: 'keep-alive' });
    const send = obj => res.write(`data: ${JSON.stringify(obj)}\n\n`);
    const decoder = new TextDecoder(); let buf = '', all = '', finish = '';
    try {
      for await (const chunk of r.body) {
        buf += decoder.decode(chunk, { stream: true });
        let i;
        while ((i = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
          if (!line.startsWith('data:')) continue;
          let data; try { data = JSON.parse(line.slice(5)); } catch { continue; }
          const t = textOf(data); if (t.finish) finish = t.finish;
          if (t.text) { all += t.text; send({ delta: t.text }); }
        }
      }
      if (!all.trim()) send({ error: { code: finish === 'SAFETY' ? 'refused' : 'empty_completion', message: 'The AI returned nothing.' } });
      else send({ done: true, truncated: finish === 'MAX_TOKENS' });
    } catch (e) {
      if (!ctl.signal.aborted) send({ error: { code: e.code || 'upstream_error', message: e.code ? e.message : 'The answer was interrupted.' } });
    }
    res.end();
  } catch (e) {
    if (ctl.signal.aborted) return;
    if (['upstream_error', 'ai_config', 'rate_limited', 'empty_completion', 'invalid_json'].includes(e.code) || !e.code) refundUse(req.user.id);
    const status = e.status || 500;
    if (!e.code) console.error('AI error:', e);
    if (res.headersSent) { res.write(`data: ${JSON.stringify({ error: { code: e.code || 'upstream_error', message: e.message } })}\n\n`); return res.end(); }
    res.status(status).json({ code: e.code || 'upstream_error', message: e.code ? e.message : 'The AI could not finish just now.' });
  }
});

async function testKey(key) {
  try {
    const r = await fetch(`${BASE}/models/${encodeURIComponent(MODEL)}`, { headers: { 'x-goog-api-key': key }, signal: AbortSignal.timeout(15000) });
    if (r.ok) return { ok: true };
    if (r.status === 404) return { ok: false, message: `The key works, but the model “${MODEL}” isn’t available to it.` };
    if (r.status === 429) return { ok: true };
    return { ok: false, message: 'Google didn’t accept that key. Check that you copied all of it.' };
  } catch { return { ok: false, message: 'Couldn’t reach Google to check the key. Try again in a moment.' }; }
}

module.exports = { router, enabled, MODEL, setSavedKey, keySource, currentKey, testKey };
