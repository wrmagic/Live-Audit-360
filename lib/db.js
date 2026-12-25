'use strict';
// Database layer: one SQLite file (Node's built-in node:sqlite, nothing to install).
// All SQL goes through the small helper API below (all/get/run/insert/update/tx).
const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const fs = require('node:fs');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);

-- Everyone who signs in. role: head (head coach, sees everything), coach, participant.
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('head','coach','participant')),
  name TEXT NOT NULL,
  email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  phone TEXT,
  password_hash TEXT,
  coach_id INTEGER REFERENCES users(id),         -- participants: their coach
  timezone TEXT NOT NULL DEFAULT 'America/Los_Angeles',
  active INTEGER NOT NULL DEFAULT 1,
  invite_hash TEXT,                              -- one-time link to set a password
  invite_expires TEXT,
  last_seen TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  flash TEXT
);

-- One 14-day program run. A participant can do the program again later (a new enrollment).
CREATE TABLE IF NOT EXISTS enrollments (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  start_date TEXT NOT NULL,                      -- Day 1 (YYYY-MM-DD, participant's own calendar)
  focus_areas TEXT,                              -- no longer used (replaced by the priorities table)
  created_at TEXT NOT NULL
);

-- Answers to one form on one program day, stored as JSON so forms can change without database changes.
CREATE TABLE IF NOT EXISTS responses (
  id INTEGER PRIMARY KEY,
  enrollment_id INTEGER NOT NULL REFERENCES enrollments(id) ON DELETE CASCADE,
  day INTEGER NOT NULL,
  form TEXT NOT NULL,
  answers TEXT NOT NULL,
  answered INTEGER NOT NULL DEFAULT 0,           -- questions answered
  total INTEGER NOT NULL DEFAULT 0,              -- questions on the form
  updated_at TEXT NOT NULL,
  UNIQUE (enrollment_id, day, form)
);

CREATE TABLE IF NOT EXISTS photos (
  id INTEGER PRIMARY KEY,
  enrollment_id INTEGER NOT NULL REFERENCES enrollments(id) ON DELETE CASCADE,
  day INTEGER NOT NULL,
  file TEXT NOT NULL,
  mime TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  caption TEXT,
  created_at TEXT NOT NULL
);

-- Coaching videos for Days 8-14, grouped by life area. day = unlock on that program day (null = from Day 8).
CREATE TABLE IF NOT EXISTS videos (
  id INTEGER PRIMARY KEY,
  area TEXT NOT NULL,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  description TEXT,
  day INTEGER,
  sort INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS video_views (
  enrollment_id INTEGER NOT NULL REFERENCES enrollments(id) ON DELETE CASCADE,
  video_id INTEGER NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
  watched_at TEXT NOT NULL,
  PRIMARY KEY (enrollment_id, video_id)
);

-- Private coach notes about a participant.
CREATE TABLE IF NOT EXISTS notes (
  id INTEGER PRIMARY KEY,
  participant_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  author_id INTEGER NOT NULL REFERENCES users(id),
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- Week 2 priorities (Hybrid Priority Recommendation System). One row per program, once confirmed.
-- ranking: snapshot of every review question's rating, category and eligibility, plus the category ranking.
-- recommended: what the system suggested. confirmed: the final choice. Kept separately for comparison.
CREATE TABLE IF NOT EXISTS priorities (
  enrollment_id INTEGER PRIMARY KEY REFERENCES enrollments(id) ON DELETE CASCADE,
  ranking TEXT NOT NULL,
  recommended TEXT NOT NULL,
  recommended_at TEXT NOT NULL,
  confirmed TEXT NOT NULL,
  confirmed_at TEXT NOT NULL,
  confirmed_by INTEGER REFERENCES users(id),
  confirmed_role TEXT
);

-- What admins did: log in as someone, change passwords, roles, backups… (kept for accountability)
CREATE TABLE IF NOT EXISTS admin_log (
  id INTEGER PRIMARY KEY,
  actor_id INTEGER,
  actor_name TEXT,
  action TEXT NOT NULL,
  target_id INTEGER,
  target_name TEXT,
  detail TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_admin_log_target ON admin_log(target_id);

-- The Store: programs (assigned by a coach when inviting) and add-ons (bought by participants in the app).
-- fee: one_time, monthly or free. trial_days: 0 or 7. Add-ons unlock unlock_text / unlock_url once owned.
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('program','addon')),
  name TEXT NOT NULL,
  description TEXT,
  image TEXT,
  fee TEXT NOT NULL CHECK (fee IN ('one_time','monthly','free')),
  price_cents INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'USD',
  trial_days INTEGER NOT NULL DEFAULT 0,
  unlock_text TEXT,
  unlock_url TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  sort INTEGER NOT NULL DEFAULT 0,
  paypal_product_id TEXT,        -- for monthly plans, per PayPal mode (sandbox/live), see paypal_plan_key
  paypal_plan_id TEXT,
  paypal_plan_key TEXT,          -- mode:price:currency:trial the plan was made for; a change makes a new plan
  created_at TEXT NOT NULL
);

-- What someone has: one row per program run or add-on. Access is decided by lib/store.js access().
CREATE TABLE IF NOT EXISTS purchases (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products(id),
  enrollment_id INTEGER REFERENCES enrollments(id) ON DELETE CASCADE,
  name TEXT NOT NULL,             -- the product name at the time
  fee TEXT NOT NULL,
  amount_cents INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'USD',
  status TEXT NOT NULL,           -- pending, trial, paid, active (subscription), free, comped, cancelled, expired, refunded
  trial_ends TEXT,
  paid_at TEXT,
  paid_through TEXT,              -- subscriptions: access continues until this time after cancelling
  paypal_order_id TEXT,
  paypal_capture_id TEXT,
  paypal_subscription_id TEXT,
  payer_email TEXT,
  last_checked TEXT,
  note TEXT,
  created_by INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_purchases_user ON purchases(user_id);
CREATE INDEX IF NOT EXISTS idx_purchases_enroll ON purchases(enrollment_id);

CREATE INDEX IF NOT EXISTS idx_users_coach ON users(coach_id);
CREATE INDEX IF NOT EXISTS idx_enroll_user ON enrollments(user_id);
CREATE INDEX IF NOT EXISTS idx_photos_enroll ON photos(enrollment_id, day);
CREATE INDEX IF NOT EXISTS idx_notes_participant ON notes(participant_id);
`;

function open(file) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const raw = new DatabaseSync(file);
  raw.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  raw.exec(SCHEMA);
  // Columns added after the first release (existing databases get them on the next start)
  const addColumn = (table, col, def) => {
    if (!raw.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === col)) raw.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
  };
  addColumn('users', 'invite_token', 'TEXT');            // the current sign-in link, so coaches can copy it again
  addColumn('users', 'is_test', 'INTEGER NOT NULL DEFAULT 0'); // test participants for trying the program
  addColumn('users', 'theme_mode', 'TEXT');                     // light, dark or auto
  addColumn('users', 'theme_light', 'TEXT');                    // which light palette
  addColumn('users', 'theme_dark', 'TEXT');                     // which dark palette
  addColumn('users', 'is_super', 'INTEGER NOT NULL DEFAULT 0');  // super admin: the Admin area
  addColumn('sessions', 'impersonated_by', 'INTEGER');        // set when an admin or coach is signed in as someone else
  addColumn('videos', 'kind', "TEXT NOT NULL DEFAULT 'video'");  // video, prompt or tool
  addColumn('videos', 'challenge', 'TEXT');                      // one review question this is for (null = the whole area)
  addColumn('videos', 'lesson', 'TEXT');                         // lessons: JSON {num, steps, questions, tracking, goal}
  const cache = new Map();
  const prep = (sql) => {
    let s = cache.get(sql);
    if (!s) { s = raw.prepare(sql); cache.set(sql, s); }
    return s;
  };
  const norm = (params) => params.map((p) => (p === undefined ? null : typeof p === 'boolean' ? (p ? 1 : 0) : p));
  let depth = 0;
  const db = {
    raw,
    file,
    all: (sql, ...p) => prep(sql).all(...norm(p)),
    get: (sql, ...p) => prep(sql).get(...norm(p)),
    run: (sql, ...p) => { const r = prep(sql).run(...norm(p)); return { id: Number(r.lastInsertRowid), changes: Number(r.changes) }; },
    insert(table, obj) {
      const keys = Object.keys(obj);
      return db.run(`INSERT INTO ${table} (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`, ...keys.map((k) => obj[k])).id;
    },
    update(table, id, obj) {
      const keys = Object.keys(obj);
      if (!keys.length) return 0;
      return db.run(`UPDATE ${table} SET ${keys.map((k) => k + '=?').join(',')} WHERE id=?`, ...keys.map((k) => obj[k]), id).changes;
    },
    tx(fn) {
      if (depth > 0) return fn();
      depth++;
      raw.exec('BEGIN IMMEDIATE');
      try { const r = fn(); raw.exec('COMMIT'); return r; }
      catch (e) { raw.exec('ROLLBACK'); throw e; }
      finally { depth--; }
    },
    close: () => raw.close(),
  };
  require('./defs').ensureBuiltin(db); // programs: the built-in 14-day program, and older data attached to it
  require('./scale').migrate(db); // the Life Audit Rating Scale: old answers and programs converted once
  require('./messages').ensureTables(db); // coach messages to participants
  { const L = require('./lessons'); L.ensureTables(db); L.seed(db, require('./defs').builtinId(db)); } // the 44 life lessons, once
  return db;
}

const now = () => new Date().toISOString();

module.exports = { open, now };
