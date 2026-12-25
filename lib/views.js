'use strict';
// Page frames (coach desktop and participant phone), icons, and drawing the forms.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { html, raw } = require('./html');

// Cache-busting for static files (served with a long cache time)
const ver = (f) => { try { return crypto.createHash('md5').update(fs.readFileSync(path.join(__dirname, '..', 'public', f))).digest('hex').slice(0, 8); } catch { return '0'; } };
const CSS = `/static/app.css?v=${ver('app.css')}`;
const JS = `/static/app.js?v=${ver('app.js')}`;
const T = require('./themes');
const THEMES = `/themes.css?v=${crypto.createHash('md5').update(T.css()).digest('hex').slice(0, 8)}`;
const FONTS = 'https://fonts.googleapis.com/css2?family=Oswald:wght@500;600;700&family=Inter:wght@400;500;600;700&display=swap';

const ICONS = {
  brain: '<path d="M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 1V5a2 2 0 0 0-3-1Z"/><path d="M15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 1"/><path d="M12 9h-2M12 14h2M7 11h2M15 11h2"/>',
  shoe: '<path d="M3 16v-3l4-6 3 2 2 3 6 1a3 3 0 0 1 3 3v1H3Z"/><path d="M3 18h18"/><path d="M9 12l1-1M11 14l1-1"/>',
  dumbbell: '<path d="M6 8v8M18 8v8M3 10v4M21 10v4M6 12h12"/>',
  fork: '<path d="M7 3v8a2 2 0 0 0 2 2v8M5 3v5M9 3v5M17 3c-2 2-2 6 0 8v10"/>',
  drop: '<path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11Z"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
  bed: '<path d="M3 18V6M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5"/><circle cx="7" cy="11" r="1.6"/>',
  people: '<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.4"/><path d="M3 19a6 6 0 0 1 12 0M15 14.5a5 5 0 0 1 6 4.5"/>',
  notes: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h4"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0V4ZM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 21h8M9 17h6"/>',
  briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5h6v2M3 12h18"/>',
  mountain: '<path d="M2 20 9 8l4 6 2-3 7 9H2Z"/>',
  home: '<path d="M3 11 12 4l9 7M5 10v10h14V10"/>',
  chart: '<path d="M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6"/>',
  play: '<circle cx="12" cy="12" r="9"/><path d="M10 8.5v7l6-3.5-6-3.5Z"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4V8Z"/><circle cx="12" cy="13" r="3.5"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  check: '<path d="m5 12 4 4 10-10"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  logout: '<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>',
  video: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3"/>',
  alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5v.5"/>',
};
const icon = (name, cls = '') => raw(`<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ''}</svg>`);

/** Initials in a circle: the way into My settings. */
function initials(name) {
  const w = String(name || '?').trim().split(/\s+/).filter(Boolean);
  return ((w[0] || '?')[0] + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase();
}
const avatar = (u) => html`<span class="avatar" aria-hidden="true">${initials(u.name)}</span>`;

const csrfField = (ctx) => html`<input type="hidden" name="_csrf" value="${ctx.csrf}">`;

/** The page head. user: the signed-in person, for their light/dark choice (signed-out pages use the default). */
function head(title, { manifest = false, user = null } = {}) {
  const tp = T.prefs(user);
  return html`<!doctype html><html lang="en" data-mode="${tp.mode}" data-light="${tp.light}" data-dark="${tp.dark}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${title ? `${title} · ` : ''}Life Audit 360</title>
<link rel="icon" href="/static/favicon.png"><link rel="apple-touch-icon" href="/static/icon-180.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="${FONTS}">
<link rel="stylesheet" href="${CSS}"><link rel="stylesheet" href="${THEMES}">
${manifest ? html`<link rel="manifest" href="/manifest.webmanifest">` : ''}${T.themeColor(tp).map(([c, m]) => (m ? html`<meta name="theme-color" content="${c}" media="${m}">` : html`<meta name="theme-color" content="${c}">`))}<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><meta name="apple-mobile-web-app-title" content="Life Audit 360">
</head>`;
}

const flashBox = (ctx) => (ctx.flash ? html`<p class="flash ${ctx.flash.kind}" role="status">${ctx.flash.msg}</p>` : '');

/** Coach / head coach desktop frame. */
function layout(ctx, { title, body, nav = '' }) {
  const u = ctx.user;
  const items = [
    ['/participants', 'Participants', 'people', 'people'],
    ['/messages', 'Messages', 'notes', 'messages'],
    ['/videos', 'Content', 'video', 'videos'],
    ...(u.role === 'head' ? [['/coaches', 'Coaches', 'user', 'coaches']] : []),
    ...(u.is_super ? [['/admin', 'Admin', 'gear', 'admin']] : []),
  ];
  return html`${head(title, { user: ctx.user })}<body class="coach">
<header class="topbar"><a class="brand" href="/participants"><span class="brand-word">LIFE AUDIT</span><span class="brand-num">360</span></a>
<nav>${items.map(([href, label, ic, key]) => html`<a href="${href}" class="${nav === key ? 'on' : ''}">${icon(ic)}<span>${label}</span></a>`)}</nav>
<a class="who${nav === 'settings' ? ' on' : ''}" href="/settings" title="My settings"><span>${u.name}<small>${u.is_super ? 'Super admin' : u.role === 'head' ? 'Head coach' : 'Coach'}</small></span>${avatar(u)}</a></header>
${require('../routes/testing').previewBar(ctx)}<main class="page">${flashBox(ctx)}${body}</main>
<script src="${JS}" defer></script></body></html>`;
}

/** Participant phone frame: top bar, content, bottom tabs. */
function phone(ctx, { title, back, body, tab = '', hero = false }) {
  const tabs = [['/m', 'Today', 'home', 'today'], ['/m/progress', 'Progress', 'chart', 'progress'], ['/m/videos', 'My plan', 'target', 'videos'], ['/m/store', 'Store', 'trophy', 'store'], ['/m/me', 'Me', 'user', 'me']];
  return html`${head(title, { manifest: true, user: ctx.user })}<body class="phone${hero ? ' has-hero' : ''}">
${hero ? '' : html`<header class="pbar">${back ? html`<a class="pback" href="${back}" aria-label="Back">${icon('back')}</a>` : html`<span class="pmark">LA<b>360</b></span>`}<h1>${title}</h1><span class="psave" data-savestate></span><a class="pavatar" href="/m/me" title="My settings">${avatar(ctx.user)}</a></header>`}
${hero ? html`<a class="pavatar floating" href="/m/me" title="My settings">${avatar(ctx.user)}</a>` : ''}
${require('../routes/testing').previewBar(ctx)}<main class="pmain">${flashBox(ctx)}${body}</main>
<nav class="ptabs">${tabs.map(([href, label, ic, key]) => html`<a href="${href}" class="${tab === key ? 'on' : ''}">${icon(ic)}<span>${label}</span></a>`)}</nav>
<script src="${JS}" defer></script></body></html>`;
}

/** Simple centered card page (sign in, set password). */
function bare(title, body) {
  return html`${head(title, { manifest: true })}<body class="bare"><main class="auth">
<div class="auth-hero" role="img" aria-label="Welcome to Life Audit 360"><h1 class="sr-only">Welcome to Life Audit 360</h1></div>
<div class="auth-card">${body}</div></main><script src="${JS}" defer></script></body></html>`;
}

// ---------------------------------------------------------------- Drawing a form to fill in

const opt = (type, name, value, checked, label, extra = '') => html`<label class="chip"><input type="${type}" name="${name}" value="${value}"${checked ? raw(' checked') : ''}${raw(extra)}><span>${label}</span></label>`;

// The Life Audit Rating Scale: the same two end labels on every rating
const ENDS = ['Very Poor', 'Excellent'];
const endsLine = () => html`<p class="scale-key"><span>1 = ${ENDS[0]}</span><span>5 = ${ENDS[1]}</span></p>`;

function scaleInput(name, value, cls = '', ends = false) {
  return html`<div class="scale ${cls}" role="radiogroup" data-rating>${[1, 2, 3, 4, 5].map((n) => html`<label><input type="radio" name="${name}" value="${n}"${value === n ? raw(' checked') : ''}><span>${n}</span></label>`)}</div>
${ends ? html`<div class="scale-ends"><span>1 = ${ENDS[0]}</span><span>5 = ${ENDS[1]}</span></div>` : ''}`;
}

function fieldInput(section, f, answers) {
  const name = `${section.key}.${f.key}`;
  const v = answers[name];
  const showIf = f.showIf ? raw(` data-showif="${section.key}.${f.showIf.key}" data-eq="${f.showIf.eq}"`) : '';
  const other = f.other ? html`<input class="other" type="text" name="${name}__other" value="${answers[name + '__other'] || ''}" placeholder="Other: write it here" maxlength="200" data-otherfor="${name}">` : '';
  let control;
  if (f.type === 'single') control = html`<div class="chips">${[...f.options, ...(f.other ? ['Other'] : [])].map((o) => opt('radio', name, o, v === o, o))}</div>${other}`;
  else if (f.type === 'multi') {
    const set = new Set(v || []);
    control = html`<div class="chips"${f.max ? raw(` data-max="${f.max}"`) : ''}>${[...f.options, ...(f.other ? ['Other'] : [])].map((o) => opt('checkbox', name + '[]', o, set.has(o), o, /^None/.test(o) ? ' data-none="1"' : ''))}</div>${other}`;
  } else if (f.type === 'yesno') control = html`<div class="chips yn">${['Yes', 'No'].map((o) => opt('radio', name, o, v === o, o))}</div>`;
  else if (f.type === 'scale') control = scaleInput(name, v, f.challenge ? 'challenge' : '', true);
  else if (f.type === 'time') control = html`<input type="time" name="${name}" value="${v || ''}" class="time">`;
  else if (f.type === 'text') control = html`<textarea name="${name}" rows="3" maxlength="4000">${v || ''}</textarea>`;
  else if (f.type === 'grid') return gridInput(section, f, answers);
  const hint = f.type === 'multi' ? (f.max ? `Pick up to ${f.max}` : 'Check all that apply') : '';
  return html`<fieldset class="q ${f.challenge ? 'is-challenge' : ''}"${showIf}><legend>${f.label}${hint ? html` <em>${hint}</em>` : ''}</legend>${f.hint ? html`<p class="hint">${f.hint}</p>` : ''}${control}</fieldset>`;
}

function gridInput(section, f, answers) {
  const base = `${section.key}.${f.key}`;
  if (f.cols.length === 1) {
    // End of Week Review: one 1-5 rating per row
    return html`<div class="rate-list">${endsLine()}${f.rows.map((r) => {
      const n = `${base}.${r.key}`;
      return html`<div class="rate-row"><span class="rate-label">${r.label}</span>${scaleInput(n, answers[n], 'mini')}</div>`;
    })}</div>`;
  }
  // Daily check-in: tabs for morning / midday / evening, 1-5 per row
  return html`<div class="tod" data-tod><div class="tod-tabs" role="tablist">${f.cols.map(([c, label]) => {
    const filled = f.rows.filter((r) => answers[`${base}.${r.key}.${c}`]).length;
    return html`<button type="button" role="tab" data-tab="${c}">${label}<small data-count="${c}">${filled}/${f.rows.length}</small></button>`;
  })}</div>
${f.cols.map(([c, label]) => html`<div class="tod-pane" data-pane="${c}"><p class="tod-title">${label}</p>${endsLine()}${f.rows.map((r) => {
    const n = `${base}.${r.key}.${c}`;
    return html`<div class="grid-row"><div class="grid-label"><b>${r.label}</b></div>${scaleInput(n, answers[n], 'mini')}</div>`;
  })}</div>`)}</div>`;
}

/**
 * A section answered at set times of day (When you awake / Mid day / End of day): one tab per time, holding every
 * question for that time; questions asked once a day come after the tabs.
 */
function timedSection(s, answers) {
  const TL = require('./forms').TIME_LABEL;
  const units = (t) => s.fields.flatMap((f) => {
    if (f.type === 'grid' && f.timed) {
      const base = `${s.key}.${f.key}`;
      return [html`${f.label ? html`<p class="tod-sub">${f.label}</p>` : ''}`, ...f.rows.map((r) => {
        const n = `${base}.${r.key}.${t}`;
        return html`<div class="grid-row" data-unit><div class="grid-label"><b>${r.label}</b></div>${scaleInput(n, answers[n], 'mini')}</div>`;
      })];
    }
    return f.time === t ? [html`<div data-unit>${fieldInput(s, f, answers)}</div>`] : [];
  });
  const count = (t) => {
    const names = s.fields.flatMap((f) => (f.type === 'grid' && f.timed ? f.rows.map((r) => `${s.key}.${f.key}.${r.key}.${t}`) : f.time === t ? [`${s.key}.${f.key}`] : []));
    return html`<small data-count="${t}">${names.filter((n) => answers[n] !== undefined && answers[n] !== '').length}/${names.length}</small>`;
  };
  const once = s.fields.filter((f) => !f.time && !(f.type === 'grid' && f.timed));
  return html`<div class="tod" data-tod><div class="tod-tabs" role="tablist" style="--n:${s.times.length}">${s.times.map((t) => html`<button type="button" role="tab" data-tab="${t}">${TL[t]}${count(t)}</button>`)}</div>
${s.times.map((t) => html`<div class="tod-pane" data-pane="${t}"><p class="tod-title">${TL[t]}</p>${s.fields.some((f) => f.type === 'grid' && f.timed) ? endsLine() : ''}${units(t)}</div>`)}</div>
${once.map((f) => fieldInput(s, f, answers))}`;
}

function sectionHead(s) {
  return html`<div class="sec-head"><span class="sec-icon">${icon(s.icon)}</span><h2>${s.num ? html`<span>${s.num}.</span> ` : ''}${s.title}</h2></div>`;
}

/** The whole form as a phone page body (posted to `action`). */
function formBody(ctx, form, answers, action, { readonly = false, D = null } = {}) {
  const levels = (D && D.scale) || [];
  const pri = D && D.priorities && D.priorities.enabled ? D.priorities : null;
  const legend = form.legend && levels.length ? html`<section class="legend-card"><h3>Life Audit Rating Scale</h3><ol>${levels.map((l) => html`<li><span class="dot d${l.n}">${l.n}</span><b>${l.label}</b><small>${l.desc || ''}</small></li>`)}</ol>
<p class="hint">1 is the least desirable outcome and 5 the most.${pri ? ` Anything rated ${pri.threshold} or lower can become a priority.` : ''}</p></section>` : '';
  return html`${legend}<form method="post" action="${action}" class="audit-form" data-autosave="${readonly ? '' : action}">${csrfField(ctx)}
${form.sections.map((s) => html`<section class="sec" id="s-${s.key}">${sectionHead(s)}${s.intro ? html`<p class="sec-intro">${s.intro}</p>` : ''}${s.times && s.times.length ? timedSection(s, answers) : s.fields.map((f) => fieldInput(s, f, answers))}</section>`)}
${form.kind === 'daily' ? dailyScoreBar(form, answers) : ''}
${readonly ? '' : html`<div class="savebar"><button class="btn primary wide">Save</button></div>`}</form>`;
}

/**
 * The Life Balance Index (running average of every Daily Life Audit Score so far) with each day's score as a bar.
 * bal: from scoring.balance(). who: 'Your' or a first name.
 */
function balancePanel(bal, D, who = 'Your') {
  if (bal.index == null) return '';
  const n = D.PROGRAM_DAYS <= 31 ? D.PROGRAM_DAYS : Math.max(...bal.daily.map((x) => x.day));
  const by = Object.fromEntries(bal.daily.map((x) => [x.day, x.score]));
  const days = Array.from({ length: n }, (_, i) => i + 1);
  return html`<div class="balance"><div class="balance-head"><b class="${levelClass(bal.index)}-text">${bal.index.toFixed(1)}</b><span><b>${bal.level}</b> · ${who} Life Balance Index</span></div>
<div class="balance-bars" style="--n:${n}">${days.map((d) => (by[d] != null ? html`<span class="bal-bar" style="height:${(by[d] / 5) * 100}%;background:var(--${levelClass(by[d])})" title="Day ${d}: ${by[d]}"></span>` : html`<span></span>`))}</div>
<div class="balance-days" style="--n:${n}">${days.map((d) => html`<span>${n > 14 && d % 5 ? '' : d}</span>`)}</div>
<p class="hint">The average of every Daily Life Audit Score so far. Each bar is one day’s score (1 = Very Poor, 5 = Excellent).</p></div>`;
}

/** The Daily Life Audit Score for this form, kept up to date by app.js as ratings are tapped. */
function dailyScoreBar(form, answers) {
  const names = require('./forms').questions(form).filter((q) => q.field.type === 'scale' || q.field.type === 'grid').map((q) => q.name);
  const vals = names.map((n) => answers[n]).filter((v) => typeof v === 'number');
  const avg = vals.length ? (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1) : '—';
  return html`<div class="dlas" data-dlas><span>Daily Life Audit Score</span><b><span data-dlas-score>${avg}</span> / 5</b><small data-dlas-count>${vals.length} of ${names.length} ratings answered</small></div>`;
}

// ---------------------------------------------------------------- Showing answers (coach view)

function answerText(f, answers, name) {
  const v = answers[name];
  if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) return null;
  const o = answers[name + '__other'];
  if (Array.isArray(v)) return v.map((x) => (x === 'Other' && o ? `Other: ${o}` : x)).join(', ');
  if (v === 'Other' && o) return `Other: ${o}`;
  if (f.type === 'time') return require('./html').time12(v);
  return String(v);
}

function scoreDot(v) { return v ? html`<span class="dot d${v}">${v}</span>` : html`<span class="dot none">–</span>`; }

function answersView(form, answers) {
  return html`${form.sections.map((s) => html`<section class="ans-sec"><h3>${icon(s.icon)} ${s.num ? `${s.num}. ` : ''}${s.title}</h3>
${s.fields.map((f) => {
    if (f.type === 'grid') {
      const base = `${s.key}.${f.key}`;
      if (f.cols.length === 1) return html`<table class="ans-grid"><tbody>${f.rows.map((r) => html`<tr><th>${r.label}</th><td>${scoreDot(answers[`${base}.${r.key}`])}</td></tr>`)}</tbody></table>`;
      return html`<table class="ans-grid"><thead><tr><th></th>${f.cols.map(([, l]) => html`<th>${l}</th>`)}</tr></thead><tbody>${f.rows.map((r) => html`<tr><th>${r.label}</th>${f.cols.map(([c]) => html`<td>${scoreDot(answers[`${base}.${r.key}.${c}`])}</td>`)}</tr>`)}</tbody></table>`;
    }
    const name = `${s.key}.${f.key}`;
    if (f.showIf && answers[`${s.key}.${f.showIf.key}`] !== f.showIf.eq) return '';
    const t = answerText(f, answers, name);
    return html`<div class="ans ${f.challenge ? 'is-challenge' : ''}"><span class="ans-q">${f.fullLabel || f.label}</span><span class="ans-a">${f.type === 'scale' ? html`${scoreDot(answers[name])}<small>1 = ${ENDS[0]}, 5 = ${ENDS[1]}</small>` : t || html`<i>—</i>`}</span></div>`;
  })}</section>`)}`;
}

// ---------------------------------------------------------------- Small pieces

const levelClass = (s) => (s == null ? 'none' : `l${Math.min(5, Math.max(1, Math.round(s)))}`);

/** Horizontal bars, one per area: score of 5. */
function areaBars(areas, { compareTo } = {}) {
  return html`<div class="bars">${areas.map((a) => {
    const prev = compareTo ? compareTo.find((x) => x.key === a.key) : null;
    return html`<div class="bar-row"><span class="bar-label">${icon(a.icon)}${a.short}</span>
<span class="bar-track">${prev && prev.score != null ? html`<span class="bar-prev" style="width:${(prev.score / 5) * 100}%"></span>` : ''}<span class="bar-fill ${levelClass(a.score)}" style="width:${a.score ? (a.score / 5) * 100 : 0}%"></span></span>
<span class="bar-val">${a.score != null ? a.score.toFixed(1) : '–'}</span></div>`;
  })}</div>`;
}

/** A little square per program day showing its status (rows of 7 for longer programs). */
function dayStrip(map, pos, { link } = {}) {
  const P = require('./program');
  const D = pos.D;
  const n = D.PROGRAM_DAYS;
  const starts = new Set(D.phases.slice(1).map((p) => p.from));
  return html`<ol class="strip" style="grid-template-columns: repeat(${n <= 14 ? n : 7}, minmax(0, 1fr))">${Array.from({ length: n }, (_, i) => {
    const d = i + 1;
    const st = pos && d <= pos.open ? ({ empty: 'missed' }[P.dayStatus(map, d, D)] || P.dayStatus(map, d, D)) : 'future';
    const cls = `${st}${pos && d === pos.day ? ' today' : ''}${n <= 14 && starts.has(d) ? ' wk2' : ''}`;
    const inner = html`<span>${d}</span>`;
    return html`<li class="${cls}" title="Day ${d}">${link && st !== 'future' ? html`<a href="${link(d)}">${inner}</a>` : inner}</li>`;
  })}</ol>`;
}

module.exports = { balancePanel, ENDS, initials, avatar, CSS, JS, icon, csrfField, layout, phone, bare, head, formBody, answersView, areaBars, dayStrip, scoreDot, levelClass, sectionHead };
