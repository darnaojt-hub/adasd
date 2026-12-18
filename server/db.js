'use strict';
const { Pool } = require('pg');

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is not set. Add a PostgreSQL database (on Railway: New → Database → PostgreSQL) and link its DATABASE_URL to this service.');
  process.exit(1);
}

// Railway's private network and local databases don't use SSL; public database URLs usually do.
const sslSetting = (process.env.PGSSL || '').toLowerCase();
const ssl = sslSetting === 'off' ? false
  : sslSetting === 'on' ? { rejectUnauthorized: false }
  : /localhost|127\.0\.0\.1|\.railway\.internal/.test(url) ? false : { rejectUnauthorized: false };

const pool = new Pool({ connectionString: url, ssl, max: Number(process.env.PG_POOL_MAX || 10) });
pool.on('error', err => console.error('Postgres pool error:', err.message));

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  token_version INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS docs (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  kind TEXT NOT NULL,
  data JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, id)
);
CREATE INDEX IF NOT EXISTS docs_user_kind ON docs (user_id, kind);
CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS ai_usage (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day DATE NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day)
);
`;

async function initDb() {
  for (let attempt = 1; ; attempt++) {
    try { await pool.query(SCHEMA); return; }
    catch (e) {
      if (attempt >= 8) throw e;
      console.warn(`Database not ready (${e.message}). Retrying in ${attempt * 2}s…`);
      await new Promise(r => setTimeout(r, attempt * 2000));
    }
  }
}

const query = (text, params) => pool.query(text, params);
module.exports = { pool, query, initDb };
