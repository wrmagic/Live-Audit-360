'use strict';
// Messages from a coach to participants: one person, a hand-picked group, all of a coach's participants,
// everyone in a program, or everyone who's gone quiet. A message shows at the top of each recipient's Today
// screen until they tap "Got it", stays in their Messages list, and can also be emailed.
const mail = require('./mail');

function ensureTables(db) {
  db.raw.exec(`CREATE TABLE IF NOT EXISTS coach_messages (
    id INTEGER PRIMARY KEY,
    sender_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    link TEXT,
    audience TEXT,            -- how the recipients were chosen, in words ("All my participants")
    emailed INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS coach_message_to (
    message_id INTEGER NOT NULL REFERENCES coach_messages(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    seen_at TEXT,
    emailed_at TEXT,
    PRIMARY KEY (message_id, user_id)
  );
  CREATE INDEX IF NOT EXISTS coach_message_to_user ON coach_message_to (user_id, seen_at);`);
}

/** Save a message for these participants (and email it if asked). Returns the new message id. */
async function send(db, { sender, title, body, link, audience, email, recipients, appUrl }) {
  ensureTables(db);
  const t = new Date().toISOString();
  const id = db.insert('coach_messages', { sender_id: sender.id, title, body, link: link || null, audience, emailed: email ? 1 : 0, created_at: t });
  for (const u of recipients) db.run('INSERT OR IGNORE INTO coach_message_to (message_id, user_id) VALUES (?,?)', id, u.id);
  if (email) {
    for (const u of recipients) {
      if (u.is_test || !u.email) continue;
      const ok = await mail.send({
        to: u.email, replyTo: sender.email, subject: title,
        text: `${body}${link ? `\n\n${link}` : ''}\n\n${sender.name}\n\nOpen Life Audit 360: ${appUrl}/m`,
      });
      if (ok) db.run('UPDATE coach_message_to SET emailed_at=? WHERE message_id=? AND user_id=?', new Date().toISOString(), id, u.id);
    }
  }
  return id;
}

/** Messages a participant hasn't dismissed yet, newest first. */
function unseenFor(db, userId) {
  ensureTables(db);
  return db.all(`SELECT m.*, t.seen_at, s.name sender_name FROM coach_message_to t JOIN coach_messages m ON m.id=t.message_id
    LEFT JOIN users s ON s.id=m.sender_id WHERE t.user_id=? AND t.seen_at IS NULL ORDER BY m.id DESC LIMIT 10`, userId);
}

/** Every message a participant has been sent, newest first. */
function allFor(db, userId) {
  ensureTables(db);
  return db.all(`SELECT m.*, t.seen_at, s.name sender_name FROM coach_message_to t JOIN coach_messages m ON m.id=t.message_id
    LEFT JOIN users s ON s.id=m.sender_id WHERE t.user_id=? ORDER BY m.id DESC LIMIT 100`, userId);
}

function markSeen(db, messageId, userId) {
  ensureTables(db);
  db.run('UPDATE coach_message_to SET seen_at=COALESCE(seen_at, ?) WHERE message_id=? AND user_id=?', new Date().toISOString(), messageId, userId);
}

module.exports = { ensureTables, send, unseenFor, allFor, markSeen };
