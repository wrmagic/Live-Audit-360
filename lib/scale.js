'use strict';
// The Life Audit Rating Scale (Dec 2026): every rating is how well someone is doing, 1 = Very Poor … 5 = Excellent.
// Before it, most ratings measured how much of a challenge something was (1 = not a challenge, 5 = severe), with
// a "5 is good" flag on the few that already pointed the other way.
//
// upgradeDef(def) turns a program definition into the universal scale and says which saved answers have to flip.
// migrate(db) runs once per database: it flips saved answers (1↔5, 2↔4, 3 stays), converts every program
// definition and saved priority ranking, applies the approved wording to the 14-day program, and publishes that
// as a new version for everyone in it.

const LEVELS = [
  { n: 1, label: 'Very Poor', desc: 'Significantly struggling' },
  { n: 2, label: 'Poor', desc: 'Needs improvement' },
  { n: 3, label: 'Fair', desc: 'Managing, but could be better' },
  { n: 4, label: 'Good', desc: 'Doing well' },
  { n: 5, label: 'Excellent', desc: 'Thriving' },
];
const REVIEW_PROMPT = 'How well did you do with each of these over the past seven days?';

// The approved wording for the 14-day program ("Life Audit Rating Scale — Question Rewording", approved Dec 24
// 2026). Keyed by form → section → question (→ row for ratings tables). Keys never change, so answers stay put.
const WORDING = {
  day1: {
    checkin: { feel: { rows: { stress: 'How calm and relaxed you feel', anxiety: 'How emotionally at ease you feel', energy: 'How energized you feel' } } },
    movement: { challenge: 'How well did you fit movement into your day?' },
    nutrition: { challenge: 'How well did you eat today?' },
  },
  day2: {
    phone: { challenge: 'How well did you manage your phone and social media today?' },
    habits: { challenge: 'How well did you stick to your habits today?' },
    sleep: { challenge: 'How well did you take care of your sleep and rest today?' },
    environment: { challenge: 'How supportive were your surroundings and social situations today?' },
  },
  week1: {
    mental: { ratings: { rows: { stress: 'Managing stress', anxiety: 'Feeling at ease', mood: 'A steady, positive mood', overthinking: 'Keeping a clear, quiet mind', self_doubt: 'Believing in myself', motivation: 'Feeling motivated', overwhelmed: 'Keeping things manageable' } } },
    physical: { ratings: { rows: { energy: 'Energy levels', exercise: 'Getting enough exercise and movement', weight: 'Feeling good about my weight and body', health: 'Overall physical health', routine: 'Sticking to my routine' } } },
    nutrition: { ratings: { rows: { unhealthy: 'Making healthy food choices', overeating: 'Eating sensible portions', emotional: 'Eating for hunger, not emotions', consistency: 'Eating healthy consistently', water: 'Drinking enough water', alcohol: 'Keeping alcohol where I want it', caffeine: 'Keeping caffeine where I want it' } } },
    sleep: { ratings: { rows: { hours: 'Getting enough sleep', quality: 'Sleep quality', inconsistent: 'Keeping regular bed and wake times', rested: 'Feeling rested when I wake', crashes: 'Steady energy through the afternoon' } } },
  },
  week2: {
    phone: { ratings: { rows: { phone_time: 'Keeping phone time where I want it', social_time: 'Keeping social media time where I want it', scrolling: 'Using my phone with intention', distractions: 'Staying focused despite my phone', comparing: 'Feeling content without comparing', mood: 'My phone use left me feeling good', productivity: 'Phone use stayed out of my way' } } },
    work: { ratings: { rows: { time: 'Managing my time', procrastination: 'Getting things done without putting them off', focus: 'Staying focused', tasks: 'Completing important tasks', demands: 'Handling work / business demands', productive: 'Feeling productive', balance: 'Balancing work and personal life' } } },
    relationships: { ratings: { rows: { family: 'Quality time with family', relationships: 'Relationships with partner and friends', communication: 'Communication', supported: 'Feeling supported', negativity: 'Staying clear of negative influences', social: 'Balance in my social life', home: 'Feeling good in my home environment' } } },
    discipline: { ratings: { rows: { habits: 'Keeping my daily habits', goals: 'Following through on goals', disciplined: 'Staying disciplined', environment: 'Setting up my surroundings to help me', mindset: 'Keeping a positive mindset', self: 'Overall self-discipline' } } },
  },
};

const flipN = (v) => (typeof v === 'number' && v >= 1 && v <= 5 ? 6 - v : v);
const isUniversal = (def) => !!(def && def.scale && def.scale.universal);

/**
 * Convert a definition (in place) to the universal scale. Returns null if it already is, else
 * {form: [answer-name prefixes to flip]}: an answer is flipped when its name equals a prefix or starts with it + '.'.
 */
function upgradeDef(def) {
  if (isUniversal(def)) return null;
  const flips = {};
  const flipped = new Set(); // "form|name" of 1-5 questions whose meaning flipped, for converting rules
  for (const f of def.forms || []) {
    const list = (flips[f.key] = []);
    for (const s of f.sections || []) {
      for (const q of s.fields || []) {
        const base = `${s.key}.${q.key}`;
        if (q.type === 'scale') {
          if (!q.good) { list.push(base); flipped.add(`${f.key}|${base}`); }
          delete q.good; delete q.lo; delete q.hi;
        } else if (q.type === 'grid') {
          for (const r of q.rows || []) {
            if (!r.good) { list.push(`${base}.${r.key}`); flipped.add(`${f.key}|${base}.${r.key}`); }
            delete r.good; delete r.lo; delete r.hi;
          }
          delete q.lo; delete q.hi;
        } else if (q.type === 'single' && q.optionScores) {
          for (const k of Object.keys(q.optionScores)) q.optionScores[k] = flipN(q.optionScores[k]);
        }
      }
      if (s.intro && /how much of a challenge/i.test(s.intro)) s.intro = REVIEW_PROMPT;
    }
  }
  // Results rules written for the old direction: "score at least 4" (a big challenge) becomes "at most 2"
  const res = def.results || {};
  const flipRule = (w) => {
    const numeric = w.value !== '' && w.value != null && !isNaN(Number(w.value));
    const turn = w.type === 'score' || (w.type === 'answer' && [...flipped].some((p) => `${w.form}|${w.question}` === p || `${w.form}|${w.question}`.startsWith(`${p}.`)));
    if (!turn || !numeric) return;
    w.value = String(6 - Number(w.value));
    if (w.op === '>=') w.op = '<='; else if (w.op === '<=') w.op = '>=';
  };
  for (const r of [...(res.alerts || []), ...(res.messages || [])]) if (r.when) flipRule(r.when);
  if (res.priorities && res.priorities.threshold) res.priorities.threshold = 6 - Number(res.priorities.threshold);
  def.scale = { universal: true, levels: LEVELS.map((l) => ({ ...l })) };
  return flips;
}

/** Flip one saved form's answers by the prefixes upgradeDef returned. */
function flipAnswers(answers, prefixes) {
  if (!prefixes || !prefixes.length) return false;
  let changed = false;
  for (const k of Object.keys(answers)) {
    if (typeof answers[k] !== 'number') continue;
    if (prefixes.some((p) => k === p || k.startsWith(`${p}.`))) { answers[k] = flipN(answers[k]); changed = true; }
  }
  return changed;
}

/** Put the approved wording into the 14-day program's definition (in place). */
function applyWording(def) {
  for (const f of def.forms || []) {
    const wf = WORDING[f.key]; if (!wf) continue;
    for (const s of f.sections || []) {
      const ws = wf[s.key]; if (!ws) continue;
      for (const q of s.fields || []) {
        const w = ws[q.key]; if (!w) continue;
        if (typeof w === 'string') q.label = w;
        else if (w.rows) for (const r of q.rows || []) if (w.rows[r.key]) r.label = w.rows[r.key];
      }
      if (f.kind === 'review' && s.fields.some((q) => q.rateAll)) s.intro = REVIEW_PROMPT;
    }
  }
  def.wording = 'universal-2026-12';
  return def;
}

/** Turn a saved priorities ranking (JSON) around: highest → lowest, ratings flipped. */
function flipRanking(rk) {
  if (!rk || rk.universal) return rk;
  for (const c of rk.categories || []) {
    if (c.highest !== undefined) { c.lowest = c.highest == null ? null : 6 - c.highest; delete c.highest; }
    for (const x of c.challenges || []) x.rating = flipN(x.rating);
    if (c.daily != null) c.daily = 6 - c.daily;
  }
  for (const i of rk.items || []) i.rating = flipN(i.rating);
  if (rk.threshold) rk.threshold = 6 - rk.threshold;
  rk.universal = true;
  return rk;
}

/** Once per database: everything over to the universal scale. */
function migrate(db) {
  const S = require('./settings');
  if (S.get(db, 'universal_scale')) return;
  const defs = require('./defs');
  db.raw.exec('BEGIN');
  try {
    // 1. Every published version, and the saved answers of everyone on it
    for (const v of db.all('SELECT * FROM program_versions')) {
      const def = JSON.parse(v.def);
      const flips = upgradeDef(def);
      if (!flips) continue;
      for (const r of db.all('SELECT r.id, r.form, r.answers FROM responses r JOIN enrollments e ON e.id=r.enrollment_id WHERE e.program_version_id=?', v.id)) {
        const a = JSON.parse(r.answers);
        if (flipAnswers(a, flips[r.form])) db.run('UPDATE responses SET answers=? WHERE id=?', JSON.stringify(a), r.id);
      }
      db.run('UPDATE program_versions SET def=? WHERE id=?', JSON.stringify(def), v.id);
    }
    // 2. Drafts (the 14-day program also gets the approved wording)
    for (const p of db.all('SELECT * FROM programs')) {
      const def = JSON.parse(p.draft);
      upgradeDef(def);
      if (p.builtin && def.wording !== 'universal-2026-12') applyWording(def);
      db.run('UPDATE programs SET draft=? WHERE id=?', JSON.stringify(def), p.id);
    }
    // 3. Saved priority rankings
    for (const r of db.all('SELECT enrollment_id, ranking FROM priorities WHERE ranking IS NOT NULL')) {
      try { db.run('UPDATE priorities SET ranking=? WHERE enrollment_id=?', JSON.stringify(flipRanking(JSON.parse(r.ranking))), r.enrollment_id); } catch { /* leave a broken snapshot alone */ }
    }
    // 4. Publish the reworded 14-day program for everyone in it
    const b = db.get('SELECT * FROM programs WHERE builtin=1');
    const latest = b && defs.latestVersion(db, b.id);
    if (b && latest && latest.def !== db.get('SELECT draft FROM programs WHERE id=?', b.id).draft) {
      defs.publish(db, b.id, { by: null, note: 'Life Audit Rating Scale: 1 = Very Poor … 5 = Excellent, with reworded questions', push: true });
    }
    S.set(db, 'universal_scale', new Date().toISOString());
    db.raw.exec('COMMIT');
  } catch (err) {
    db.raw.exec('ROLLBACK');
    throw err;
  }
}

module.exports = { LEVELS, WORDING, REVIEW_PROMPT, isUniversal, upgradeDef, flipAnswers, applyWording, flipRanking, migrate };
