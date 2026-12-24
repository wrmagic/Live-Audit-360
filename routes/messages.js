'use strict';
// Coach site → Messages: write a message to one participant, a group, all of your participants, everyone in a
// program, or everyone who's gone quiet. It shows on their Today screen (and can be emailed); you see who read it.
const { html, raw, dateFmt, dateTimeFmt } = require('../lib/html');
const { layout, icon, csrfField } = require('../lib/views');
const { HttpError } = require('../lib/http');
const M = require('../lib/messages');
const defs = require('../lib/defs');
const audit = require('../lib/audit');
const { baseUrl, str } = require('../lib/site');

const O = { coach: true };

module.exports = (r, { db }) => {
  const { summary } = require('./coach');

  /** The participants this coach can message (a head coach: everyone), with where they are in their program. */
  function people(ctx) {
    const head = ctx.user.role === 'head';
    const list = db.all(`SELECT * FROM users WHERE role='participant' AND active=1 ${head ? '' : 'AND coach_id=?'} ORDER BY is_test, name`, ...(head ? [] : [ctx.user.id]));
    return list.map((p) => summary(db, p));
  }
  const inProgram = (s) => s.pos && !s.pos.finished;

  /** Who a choice on the form means. */
  function resolve(ctx, b, all) {
    const to = String(b.to || 'pick');
    if (to === 'all') return { list: all.filter(inProgram).map((s) => s.p), audience: ctx.user.role === 'head' ? 'Everyone in a program now' : 'All my participants in a program now' };
    if (to === 'quiet') return { list: all.filter((s) => s.idle).map((s) => s.p), audience: 'Everyone quiet for 2+ days' };
    if (to.startsWith('program:')) {
      const pid = Number(to.slice(8));
      const pg = db.get('SELECT * FROM programs WHERE id=?', pid);
      return { list: all.filter((s) => inProgram(s) && s.D && s.D.programId === pid).map((s) => s.p), audience: `Everyone in ${pg ? pg.name : 'a program'}` };
    }
    const ids = (Array.isArray(b.people) ? b.people : b.people ? [b.people] : []).map(Number);
    const list = all.filter((s) => ids.includes(s.p.id)).map((s) => s.p);
    return { list, audience: list.length === 1 ? list[0].name : `${list.length} people picked` };
  }

  r.get('/messages', (ctx) => {
    M.ensureTables(db);
    const head = ctx.user.role === 'head';
    const sent = db.all(`SELECT m.*, s.name sender_name, (SELECT COUNT(*) FROM coach_message_to t WHERE t.message_id=m.id) n,
      (SELECT COUNT(*) FROM coach_message_to t WHERE t.message_id=m.id AND t.seen_at IS NOT NULL) seen
      FROM coach_messages m LEFT JOIN users s ON s.id=m.sender_id ${head ? '' : 'WHERE m.sender_id=?'} ORDER BY m.id DESC LIMIT 200`, ...(head ? [] : [ctx.user.id]));
    ctx.html(layout(ctx, { title: 'Messages', nav: 'messages', body: html`
<div class="page-head"><div><p class="eyebrow">${head ? 'All coaches' : 'Your clients'}</p><h1>Messages</h1><p class="muted">Messages show at the top of the participant’s Today screen until they tap “Got it”.</p></div>
<div class="head-actions"><a class="btn primary" href="/messages/new">${icon('plus')} New message</a></div></div>
${sent.length ? html`<section class="panel"><table class="list"><thead><tr><th>Message</th><th>To</th><th>Read</th><th>Sent</th></tr></thead><tbody>
${sent.map((m) => html`<tr data-href="/messages/${m.id}"><td><a href="/messages/${m.id}"><b>${m.title}</b></a><small>${m.body.slice(0, 90)}${m.body.length > 90 ? '…' : ''}</small></td>
<td>${m.audience || `${m.n} people`}${head && m.sender_id !== ctx.user.id ? html`<small>From ${m.sender_name || 'a coach'}</small>` : ''}</td>
<td><span class="pill ${m.seen === m.n ? 'done' : ''}">${m.seen} of ${m.n}</span></td><td>${dateTimeFmt(m.created_at, ctx.user.timezone)}${m.emailed ? html`<small>Also emailed</small>` : ''}</td></tr>`)}
</tbody></table></section>` : html`<div class="empty">${icon('notes')}<p>No messages yet. Send one to a participant, a group, or everyone.</p><a class="btn primary" href="/messages/new">New message</a></div>`}` }));
  }, O);

  r.get('/messages/new', (ctx) => {
    const all = people(ctx);
    const pre = String(ctx.query.to || '').split(',').map(Number).filter(Boolean);
    const progs = defs.activePrograms(db);
    const quiet = all.filter((s) => s.idle).length;
    const nowIn = all.filter(inProgram).length;
    const one = pre.length === 1 ? all.find((s) => s.p.id === pre[0]) : null;
    const choice = ctx.query.group || (pre.length ? 'pick' : 'pick');
    const radio = (v, label, n) => html`<label class="check"><input type="radio" name="to" value="${v}"${choice === v ? raw(' checked') : ''}> <span>${label}${n != null ? html` <small class="muted">(${n})</small>` : ''}</span></label>`;
    const where = (s) => (!s.pos ? 'No program' : !s.pos.started ? `Starts ${dateFmt(s.e.start_date)}` : s.pos.finished ? 'Finished' : `Day ${s.pos.day} of ${s.D.PROGRAM_DAYS}`);
    ctx.html(layout(ctx, { title: 'New message', nav: 'messages', body: html`
<div class="page-head"><div><p class="eyebrow"><a href="/messages">Messages</a></p><h1>${one ? `Message ${one.p.name}` : 'New message'}</h1></div></div>
<form method="post" action="/messages" class="msg-form">${csrfField(ctx)}
<div class="cols"><section class="panel"><h3>${icon('notes')} Message</h3>
<label class="fld"><span>Title <em>shown in bold</em></span><input name="title" required maxlength="100" placeholder="${one ? `Checking in, ${one.p.name.split(' ')[0]}` : 'e.g. Halfway there!'}"></label>
<label class="fld"><span>Message</span><textarea name="body" rows="7" required maxlength="3000" placeholder="Write it the way you’d say it."></textarea></label>
<label class="fld"><span>Link <em>optional, e.g. a video or article</em></span><input type="url" name="link" placeholder="https://…"></label>
<label class="check"><input type="checkbox" name="email" value="1"> Also email it to them</label>
<p class="hint">It appears at the top of their Today screen until they tap “Got it”, and stays in their Messages list.</p></section>
<section class="panel"><h3>${icon('people')} Send to</h3><div class="msg-to">
${radio('pick', 'People I pick below')}
${radio('all', ctx.user.role === 'head' ? 'Everyone in a program now' : 'All my participants in a program now', nowIn)}
${radio('quiet', 'Everyone quiet for 2+ days', quiet)}
${progs.length > 1 ? progs.map((pg) => radio(`program:${pg.id}`, `Everyone in ${pg.name}`, all.filter((s) => inProgram(s) && s.D && s.D.programId === pg.id).length)) : ''}</div>
<div class="pick-list" data-pick-people><p class="pick-tools"><button type="button" class="link" data-pick-all>Select all</button> · <button type="button" class="link" data-pick-none>Clear</button></p>
${all.length ? all.map((s) => html`<label class="check pick-person"><input type="checkbox" name="people[]" value="${s.p.id}"${pre.includes(s.p.id) ? raw(' checked') : ''}> <span><b>${s.p.name}</b>${s.p.is_test ? html` <span class="pill test">Test</span>` : ''}<small>${where(s)}${s.idle ? ' · quiet' : ''}</small></span></label>`) : html`<p class="muted">No participants yet.</p>`}</div></section></div>
<div class="form-actions"><button class="btn primary">${icon('check')} Send message</button> <a class="btn ghost" href="/messages">Cancel</a></div></form>` }));
  }, O);

  r.post('/messages', async (ctx) => {
    const b = ctx.body;
    const title = str(b.title, 100); const body = String(b.body || '').replace(/\r\n/g, '\n').trim().slice(0, 3000);
    const link = str(b.link, 500);
    const back = (msg) => { ctx.setFlash(msg, 'err'); ctx.redirect('/messages/new'); };
    if (!title || !body) return back('Add a title and a message.');
    if (link && !/^https?:\/\/\S+$/.test(link)) return back('Links need to start with https://.');
    const { list, audience } = resolve(ctx, b, people(ctx));
    if (!list.length) return back(String(b.to || 'pick') === 'pick' ? 'Tick at least one person to send it to.' : 'No one matches that choice right now.');
    const id = await M.send(db, { sender: ctx.user, title, body, link, audience, email: !!b.email, recipients: list, appUrl: baseUrl(ctx) });
    audit.log(db, ctx.user, 'message', null, `“${title}” to ${audience} (${list.length})`);
    ctx.setFlash(`Sent to ${list.length} ${list.length === 1 ? 'person' : 'people'}.`);
    ctx.redirect(`/messages/${id}`);
  }, O);

  function getMessage(ctx) {
    M.ensureTables(db);
    const m = db.get('SELECT m.*, s.name sender_name FROM coach_messages m LEFT JOIN users s ON s.id=m.sender_id WHERE m.id=?', Number(ctx.params.id));
    if (!m || (ctx.user.role !== 'head' && m.sender_id !== ctx.user.id)) throw new HttpError(404, 'That message wasn’t found.');
    return m;
  }

  r.get('/messages/:id', (ctx) => {
    const m = getMessage(ctx);
    const to = db.all('SELECT u.id, u.name, u.email, u.is_test, t.seen_at, t.emailed_at FROM coach_message_to t JOIN users u ON u.id=t.user_id WHERE t.message_id=? ORDER BY t.seen_at IS NULL DESC, u.name', m.id);
    const seen = to.filter((x) => x.seen_at).length;
    ctx.html(layout(ctx, { title: m.title, nav: 'messages', body: html`
<div class="page-head"><div><p class="eyebrow"><a href="/messages">Messages</a></p><h1>${m.title}</h1>
<p class="muted">From ${m.sender_name || 'a coach'} · ${dateTimeFmt(m.created_at, ctx.user.timezone)} · To ${m.audience}</p></div></div>
<div class="cols"><section class="panel"><h3>Message</h3><p class="prewrap">${m.body}</p>${m.link ? html`<p><a href="${m.link}" target="_blank" rel="noopener">${m.link}</a></p>` : ''}${m.emailed ? html`<p class="hint">Also emailed.</p>` : ''}
<form method="post" action="/messages/${m.id}/delete">${csrfField(ctx)}<button class="btn ghost danger small" data-confirm="Take this message off everyone’s phone?">Take it back</button></form></section>
<section class="panel"><h3>${icon('check')} Read by ${seen} of ${to.length}</h3><table class="list"><tbody>
${to.map((x) => html`<tr data-href="/participants/${x.id}"><td><a href="/participants/${x.id}"><b>${x.name}</b></a>${x.is_test ? html` <span class="pill test">Test</span>` : ''}${x.emailed_at ? html`<small>Emailed</small>` : ''}</td>
<td>${x.seen_at ? html`<span class="pill done">Read ${dateTimeFmt(x.seen_at, ctx.user.timezone)}</span>` : html`<span class="pill">Not yet</span>`}</td></tr>`)}</tbody></table>
<p><a class="btn small" href="/messages/new?to=${to.filter((x) => !x.seen_at).map((x) => x.id).join(',')}"${to.some((x) => !x.seen_at) ? '' : raw(' hidden')}>Message the ones who haven’t read it</a></p></section></div>` }));
  }, O);

  r.post('/messages/:id/delete', (ctx) => {
    const m = getMessage(ctx);
    db.run('DELETE FROM coach_messages WHERE id=?', m.id);
    audit.log(db, ctx.user, 'message', null, `took back “${m.title}”`);
    ctx.setFlash('Message taken back. It no longer shows on their phones.');
    ctx.redirect('/messages');
  }, O);
};
