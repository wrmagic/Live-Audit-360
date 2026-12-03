'use strict';
// Life lessons (Content Master, Nov 21 2026): each lesson is a content item of kind 'lesson' with the coach's
// lesson text (videos.description, paragraphs separated by blank lines) plus, in videos.lesson (JSON):
//   { num: '4.3', steps: [3 short steps], questions: [2 accountability questions], tracking, goal }
//
// Days 8-14 participants CHOOSE which actions to take on; nothing is required. For each action they set a
// status (Haven't started, In progress, Completed, Skip; Skip is a choice, not a failure) and, depending on
// how the lesson is tracked:
//   daily       a tick for each day it was done (Days 8-14 only)
//   weekly      sessions done against a weekly goal (e.g. 2 of 3)
//   situational a log entry each time the situation came up and they practiced (no opportunity = no failure)
//   relevant    the same, for "repeatable when relevant"
//   once        just the status (a one-time reflection or milestone)
// and they answer the two accountability questions with what actually happened.
const DATA = require('./lessons-data.json');

const TRACKING = {
  daily: { label: 'Daily action', hint: 'Tick each day you do it.' },
  weekly: { label: 'Weekly target', hint: 'Log each session you complete.' },
  situational: { label: 'When it comes up', hint: 'Log it when the situation comes up and you practice. No opportunity isn’t a failure.' },
  relevant: { label: 'Repeat when relevant', hint: 'Log it each time you use it.' },
  once: { label: 'One-time', hint: 'Mark it done when you’ve done it.' },
};
const STATUS = [['todo', 'Haven’t started'], ['doing', 'In progress'], ['done', 'Completed'], ['skip', 'Skip']];
const STATUS_LABEL = Object.fromEntries(STATUS);

function ensureTables(db) {
  db.raw.exec(`CREATE TABLE IF NOT EXISTS lesson_actions (
    enrollment_id INTEGER NOT NULL REFERENCES enrollments(id) ON DELETE CASCADE,
    video_id INTEGER NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'doing',   -- todo, doing, done, skip
    goal INTEGER,                           -- weekly target, if they changed it
    answers TEXT,                           -- JSON [answer 1, answer 2]
    chosen_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    done_at TEXT,
    PRIMARY KEY (enrollment_id, video_id)
  );
  CREATE TABLE IF NOT EXISTS lesson_log (
    id INTEGER PRIMARY KEY,
    enrollment_id INTEGER NOT NULL REFERENCES enrollments(id) ON DELETE CASCADE,
    video_id INTEGER NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
    day INTEGER NOT NULL,
    note TEXT,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS lesson_log_e ON lesson_log (enrollment_id, video_id);`);
}

/** The lesson parts of a content row (or null if it isn't a lesson). */
function parse(v) {
  if (!v || v.kind !== 'lesson') return null;
  let x = {};
  try { x = JSON.parse(v.lesson || '{}') || {}; } catch { x = {}; }
  const tracking = TRACKING[x.tracking] ? x.tracking : 'once';
  return {
    num: x.num || '', steps: Array.isArray(x.steps) ? x.steps : [], questions: Array.isArray(x.questions) ? x.questions : [],
    tracking, goal: tracking === 'weekly' ? Math.max(1, Number(x.goal) || 3) : null,
    paragraphs: String(v.description || '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean),
  };
}

/** Load the 44 lessons into a program's content once (the 14-day program on first start). */
function seed(db, programId, { force = false } = {}) {
  ensureTables(db);
  const S = require('./settings');
  const flag = `lessons_seeded_${programId}`;
  if (!force && S.get(db, flag)) return 0;
  const have = new Set(db.all("SELECT lesson FROM videos WHERE program_id=? AND kind='lesson'", programId).map((r) => { try { return JSON.parse(r.lesson).num; } catch { return null; } }));
  const t = new Date().toISOString();
  let n = 0;
  DATA.forEach((x, i) => {
    if (have.has(x.num)) return;
    db.insert('videos', {
      program_id: programId, kind: 'lesson', area: x.area, challenge: null, title: x.title, url: '',
      description: x.lesson.join('\n\n'), day: null, sort: i + 1, active: 1, created_at: t,
      lesson: JSON.stringify({ num: x.num, steps: x.steps, questions: x.questions, tracking: x.tracking, goal: x.goal || null }),
    });
    n++;
  });
  S.set(db, flag, t);
  return n;
}

/** Everything a participant has done on one lesson. */
function stateOf(db, enrollmentId, v) {
  ensureTables(db);
  const L = parse(v);
  const a = db.get('SELECT * FROM lesson_actions WHERE enrollment_id=? AND video_id=?', enrollmentId, v.id);
  const log = db.all('SELECT * FROM lesson_log WHERE enrollment_id=? AND video_id=? ORDER BY day, id', enrollmentId, v.id);
  let answers = [];
  try { answers = a && a.answers ? JSON.parse(a.answers) : []; } catch { answers = []; }
  const goal = L && L.tracking === 'weekly' ? (a && a.goal) || L.goal : null;
  return { L, chosen: !!a, status: a ? a.status : null, answers, log, days: [...new Set(log.map((x) => x.day))], goal, action: a };
}

function choose(db, enrollmentId, videoId, status = 'doing') {
  ensureTables(db);
  const t = new Date().toISOString();
  db.run(`INSERT INTO lesson_actions (enrollment_id, video_id, status, chosen_at, updated_at, done_at) VALUES (?,?,?,?,?,?)
    ON CONFLICT (enrollment_id, video_id) DO UPDATE SET status=excluded.status, updated_at=excluded.updated_at,
      done_at=CASE WHEN excluded.status='done' THEN COALESCE(lesson_actions.done_at, excluded.updated_at) ELSE NULL END`,
  enrollmentId, videoId, status, t, t, status === 'done' ? t : null);
}

/**
 * Totals for the plan summary (phone progress page, coach page): what was chosen, completed, in progress,
 * skipped; days ticked; sessions and practice logged; questions answered. Lessons are listed with their state.
 */
function summary(db, e, D) {
  ensureTables(db);
  const rows = db.all(`SELECT v.*, a.status, a.goal, a.answers, a.done_at, a.updated_at a_updated,
      (SELECT COUNT(*) FROM lesson_log l WHERE l.enrollment_id=a.enrollment_id AND l.video_id=v.id) logs,
      (SELECT COUNT(DISTINCT day) FROM lesson_log l WHERE l.enrollment_id=a.enrollment_id AND l.video_id=v.id) log_days
    FROM lesson_actions a JOIN videos v ON v.id=a.video_id WHERE a.enrollment_id=? ORDER BY v.area, v.sort, v.id`, e.id);
  const items = rows.map((r) => {
    const L = parse(r) || { tracking: 'once', questions: [], goal: null, num: '' };
    let answers = []; try { answers = r.answers ? JSON.parse(r.answers) : []; } catch { /* none */ }
    return { id: r.id, title: r.title, area: r.area, num: L.num, tracking: L.tracking, questions: L.questions, status: r.status,
      goal: L.tracking === 'weekly' ? r.goal || L.goal : null, logs: r.logs, days: r.log_days, answers, answered: answers.filter((x) => x && String(x).trim()).length };
  });
  const count = (s) => items.filter((i) => i.status === s).length;
  return {
    items,
    chosen: items.length, done: count('done'), doing: count('doing'), todo: count('todo'), skipped: count('skip'),
    dailyTicks: items.filter((i) => i.tracking === 'daily').reduce((n, i) => n + i.days, 0),
    sessions: items.filter((i) => i.tracking === 'weekly').reduce((n, i) => n + i.logs, 0),
    practiced: items.filter((i) => i.tracking === 'situational' || i.tracking === 'relevant').reduce((n, i) => n + i.logs, 0),
    reflections: items.filter((i) => i.answered).length,
    byArea: D.AREAS.map((a) => ({ ...a, items: items.filter((i) => i.area === a.key) })).filter((a) => a.items.length),
  };
}

/** One line describing progress on an action, e.g. "4 of 7 days", "2 of 3 sessions", "Practiced 3 times". */
function progressText(i) {
  if (i.tracking === 'daily') return i.days ? `${i.days} day${i.days === 1 ? '' : 's'} done` : '';
  if (i.tracking === 'weekly') return `${i.logs} of ${i.goal} session${i.goal === 1 ? '' : 's'}`;
  if (i.tracking === 'situational' || i.tracking === 'relevant') return i.logs ? `Practiced ${i.logs} time${i.logs === 1 ? '' : 's'}` : 'Not logged yet';
  return '';
}

module.exports = { DATA, TRACKING, STATUS, STATUS_LABEL, ensureTables, parse, seed, stateOf, choose, summary, progressText };
