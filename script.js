'use strict';
/* ===================== 1. Constants & helpers ===================== */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const CATS = ['Education','Work','Personal','Social Media','Finance','Shopping','Health','Reminders'];
const PRI = ['High','Medium','Low'];
const ICON = {Education:'🎓',Work:'💼',Personal:'🙂','Social Media':'💬',Finance:'💳',Shopping:'🛍️',Health:'🩺',Reminders:'⏰'};
const PCOL = {High:'var(--berry)',Medium:'var(--pink)',Low:'#b7a4d6'};
const fmt = iso => { const d = new Date(iso); return isNaN(d) ? 'Unknown date' : d.toLocaleString([], {dateStyle:'medium', timeStyle:'short'}); };
const dayKey = d => { d = new Date(d); return d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate(); };
const toIso = (date, time) => { const d = new Date(`${date}T${time}`); return isNaN(d) ? null : d.toISOString(); };
const split = iso => { const d = new Date(iso), p = n => String(n).padStart(2, '0'); return {date:`${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`, time:`${p(d.getHours())}:${p(d.getMinutes())}`}; };

/* ===================== 2. Analysis engine (RULE-BASED, not machine learning) =====================
   analyze(text) -> {category, priority, reason}. To plug in a real NLP model or API later,
   replace the body of Analyzer.analyze with a call that returns the same shape. */
const DEF_KW = {
  Education:['assignment','exam','timetable','lecture','class','college','university','semester','course','homework','syllabus','grade','result'],
  Work:['meeting','project','client','report','office','manager','interview','team','presentation'],
  Personal:['newsletter','birthday','family','friend','weekend','dinner'],
  'Social Media':['follow','liked','tagged','commented','instagram','facebook','twitter','story','friend request','mentioned'],
  Finance:['payment','bill','bank','credit','debit','transaction','balance','loan','emi','tax','salary','refund','invoice'],
  Shopping:['order','shipped','delivery','delivered','discount','sale','offer','cart','coupon','cashback'],
  Health:['doctor','appointment','medicine','prescription','hospital','checkup','vaccine','workout'],
  Reminders:['reminder','remember',"don't forget",'to-do','todo']
};
const DEF_URGENT = ['urgent','asap','immediately','deadline','overdue','exam','final notice','last day','security alert','expires'];
const DEF_PROMO = ['discount','sale','offer','newsletter','promo','coupon','deal','% off','subscribe','cashback'];
const TIME_WORDS = ['today','tomorrow','tonight','starts in','minutes','due'];
const CAT_DEFAULT = {Finance:'Medium', Health:'Medium', Shopping:'Medium', 'Social Media':'Low'};
const Analyzer = {
  analyze(text) {
    const t = String(text).toLowerCase(), st = S.settings, has = list => list.filter(k => k && t.includes(k));
    let best = null, hits = [];
    CATS.filter(c => !st.disabledCats.includes(c)).forEach(c => {
      const h = has(st.keywords[c] || []);
      if (h.length > hits.length) { best = c; hits = h; }
    });
    const category = best || 'Personal', strong = has(st.urgent), promo = has(st.promo), time = has(TIME_WORDS);
    let priority, why;
    if (strong.length) { priority = 'High'; why = `urgency words found (${strong.join(', ')})`; }
    else if (promo.length) { priority = 'Low'; why = `promotional wording (${promo.join(', ')})`; }
    else if (time.length && ['Education','Work','Finance','Health','Reminders'].includes(category)) { priority = 'High'; why = `time-sensitive wording (${time.join(', ')}) in a ${category} message`; }
    else if (time.length) { priority = 'Medium'; why = `time-sensitive wording (${time.join(', ')})`; }
    else if (CAT_DEFAULT[category]) { priority = CAT_DEFAULT[category]; why = `${category} updates default to ${priority}`; }
    else { priority = st.defPriority; why = 'no urgency signals, so your default priority applies'; }
    const cwhy = best ? `Matched ${category} keywords (${hits.join(', ')})` : 'No category keywords matched, so it was filed under Personal';
    return {category, priority, reason: `${cwhy}. Priority ${priority}: ${why}. (Keyword rules, not a trained AI model.)`};
  }
};

/* ===================== 3. Storage & validation ===================== */
const cleanNote = o => {
  if (!o || typeof o !== 'object') return null;
  const title = String(o.title || '').trim(), message = String(o.message || '').trim();
  if (!title || !message) return null;
  const at = new Date(o.at);
  return {id:String(o.id || uid()), title:title.slice(0,120), message:message.slice(0,1000), source:String(o.source || 'Manual').slice(0,60),
    category:CATS.includes(o.category) ? o.category : 'Personal', priority:PRI.includes(o.priority) ? o.priority : 'Medium',
    at:isNaN(at) ? new Date().toISOString() : at.toISOString(), read:!!o.read, star:!!o.star, demo:!!o.demo,
    reason:String(o.reason || 'Imported without analysis').slice(0,500)};
};
const cleanRem = o => {
  if (!o || typeof o !== 'object') return null;
  const title = String(o.title || '').trim(), at = new Date(o.at);
  if (!title || isNaN(at)) return null;
  return {id:String(o.id || uid()), title:title.slice(0,100), desc:String(o.desc || '').slice(0,400), at:at.toISOString(), done:!!o.done, alerted:!!o.alerted, demo:!!o.demo};
};
const cleanSettings = (x, b) => {
  x = x && typeof x === 'object' ? x : {};
  const L = a => Array.isArray(a) ? a.map(v => String(v).toLowerCase().trim()).filter(Boolean) : null;
  b.theme = x.theme === 'dark' ? 'dark' : 'light'; b.toasts = x.toasts !== false;
  if (PRI.includes(x.defPriority)) b.defPriority = x.defPriority;
  if (Array.isArray(x.disabledCats)) b.disabledCats = x.disabledCats.filter(c => CATS.includes(c));
  if (x.keywords && typeof x.keywords === 'object') CATS.forEach(c => { const l = L(x.keywords[c]); if (l) b.keywords[c] = l; });
  const u = L(x.urgent), p = L(x.promo); if (u) b.urgent = u; if (p) b.promo = p;
  return b;
};
const Store = {
  KEY: 'asnm.v1',
  blank: () => ({notes:[], rems:[], demo:false, welcomed:false,
    settings:{theme:'light', toasts:true, defPriority:'Medium', disabledCats:[], keywords:JSON.parse(JSON.stringify(DEF_KW)), urgent:[...DEF_URGENT], promo:[...DEF_PROMO]}}),
  merge(d) { // rebuild state from untrusted data
    const b = Store.blank(); d = d && typeof d === 'object' ? d : {};
    b.notes = (Array.isArray(d.notes) ? d.notes : []).map(cleanNote).filter(Boolean);
    b.rems = (Array.isArray(d.rems || d.reminders) ? (d.rems || d.reminders) : []).map(cleanRem).filter(Boolean);
    b.demo = b.notes.some(n => n.demo) || b.rems.some(r => r.demo); b.welcomed = !!d.welcomed;
    cleanSettings(d.settings, b.settings); return b;
  },
  load() { let raw = null; try { raw = JSON.parse(localStorage.getItem(Store.KEY)); } catch {} return raw ? Store.merge(raw) : seed(); },
  save() { try { localStorage.setItem(Store.KEY, JSON.stringify(S)); } catch { toast('Could not save: browser storage is full or blocked.', 'err'); } }
};
let S = Store.blank();
const UI = {view:'dashboard', filter:'all', sort:'newest', q:''};
const syncDemo = () => { S.demo = S.notes.some(n => n.demo) || S.rems.some(r => r.demo); };
const enabled = () => CATS.filter(c => !S.settings.disabledCats.includes(c));

/* First-launch demo data, classified by the same analyzer the app uses */
function seed() {
  S = Store.blank();
  const now = Date.now(), h = 36e5;
  [['Assignment deadline','Your assignment submission deadline is tomorrow.','Campus Portal',2,0],
   ['Exam timetable','Your examination timetable has been released.','University',5,0],
   ['Monthly newsletter','Your monthly newsletter is available.','Mailbox',30,1],
   ['Order shipped','Your order has been shipped.','ShopEasy',8,0],
   ['Meeting soon','Your meeting starts in 10 minutes.','Calendar',0.2,0],
   ['Special offer','Special discount available today.','StoreMail',26,1],
   ['Card payment','Your credit card payment is due in 2 days. Pay now to avoid a late fee.','Bank',50,0],
   ['New follower','Alex started to follow you.','Social app',60,1],
   ['Dental visit','Dental checkup appointment on Friday at 4 PM.','Clinic',72,0],
   ['Weekend plans','Dinner with friends this weekend?','Messages',96,1]
  ].forEach(([title, message, source, ago, read]) => {
    const a = Analyzer.analyze(title + ' ' + message);
    S.notes.push(cleanNote({title, message, source, ...a, at:new Date(now - ago * h).toISOString(), read:!!read, demo:true}));
  });
  S.rems.push(cleanRem({title:'Submit assignment', desc:'Upload the final PDF.', at:new Date(now + 20 * h).toISOString(), demo:true}),
              cleanRem({title:'Return library book', desc:'Late fees apply.', at:new Date(now - 20 * h).toISOString(), demo:true}));
  S.demo = true; return S;
}

/* ===================== 4. UI primitives: toast, dialog ===================== */
const toast = (m, t = 'ok') => {
  if (t === 'ok' && !S.settings.toasts) return;
  const e = document.createElement('div'); e.className = 'toast ' + t; e.textContent = m;
  $('#toasts').append(e); setTimeout(() => e.remove(), 2800);
};
const dlg = $('#dlg'); let onYes = null;
const modal = h => { dlg.innerHTML = h; if (!dlg.open) dlg.showModal(); };
const closeModal = () => dlg.open && dlg.close();
const confirmBox = (msg, yes, label = 'Delete') => {
  onYes = yes;
  modal(`<div class="mb"><h3>Please confirm</h3><p>${esc(msg)}</p><div class="row end"><button class="btn ghost" data-close>Cancel</button><button class="btn danger" id="yes">${label}</button></div></div>`);
};
dlg.addEventListener('click', e => {
  if (e.target === dlg || e.target.closest('[data-close]')) closeModal();
  else if (e.target.id === 'yes') { closeModal(); if (onYes) onYes(); }
});

/* ===================== 5. Filtering, search, sorting ===================== */
const match = n => {
  const f = UI.filter;
  const ok = f === 'all' || f === n.priority || f === n.category || (f === 'read' && n.read) || (f === 'unread' && !n.read);
  return ok && (!UI.q || [n.title, n.message, n.category, n.source].some(x => x.toLowerCase().includes(UI.q)));
};
const SORT = {newest:(a,b) => new Date(b.at) - new Date(a.at), oldest:(a,b) => new Date(a.at) - new Date(b.at),
              priority:(a,b) => PRI.indexOf(a.priority) - PRI.indexOf(b.priority) || SORT.newest(a, b)};
const list = () => S.notes.filter(match).sort(SORT[UI.sort]);

/* ===================== 6. Rendering ===================== */
const empty = (e, t, p, b, d) => `<div class="empty"><div class="e">${e}</div><h3>${t}</h3><p>${p}</p>${b ? `<button class="btn" data-do="${d}" style="margin-top:1rem">${b}</button>` : ''}</div>`;
const card = n => `<article class="card note ${n.read ? '' : 'unread'}" data-id="${n.id}"><div class="ni">${ICON[n.category]}</div><div class="nb">
<div class="nt"><b>${esc(n.title)}</b><span class="badge p-${n.priority}">${n.priority}</span></div><p>${esc(n.message)}</p>
<div class="meta"><span>${esc(n.source)}</span><span>${n.category}</span><span>${fmt(n.at)}</span><span>${n.read ? 'Read' : 'Unread'}</span>${n.star ? '<span>★ Important</span>' : ''}</div>
<div class="acts"><button data-act="view">Details</button><button data-act="read">${n.read ? 'Mark unread' : 'Mark read'}</button><button data-act="star">${n.star ? '★ Unmark important' : '☆ Mark important'}</button><button data-act="edit">Edit</button><button data-act="del" class="danger">Delete</button></div></div></article>`;

/* Charts: lightweight CSS bars */
const hbars = items => { const m = Math.max(1, ...items.map(i => i.v)); return items.map(i => `<div class="hb"><span>${i.l}</span><div class="tr"><i style="width:${i.v / m * 100}%;background:${i.c || 'var(--pink)'}"></i></div><b>${i.v}</b></div>`).join(''); };
const catBars = () => hbars(CATS.map(c => ({l:ICON[c] + ' ' + c, v:S.notes.filter(n => n.category === c).length})));
const priBars = () => hbars(PRI.map(p => ({l:p, v:S.notes.filter(n => n.priority === p).length, c:PCOL[p]})));
const activity = days => {
  const out = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    out.push({l:days > 7 ? d.getDate() : d.toLocaleDateString([], {weekday:'short'}), v:S.notes.filter(n => dayKey(n.at) === dayKey(d)).length});
  }
  const m = Math.max(1, ...out.map(o => o.v));
  return `<div class="act">${out.map(o => `<div class="col" title="${o.v} notification(s)"><b>${o.v}</b><div class="bw"><i style="height:${o.v / m * 100}%"></i></div><span>${o.l}</span></div>`).join('')}</div>`;
};

function renderDash() {
  const N = S.notes, c = p => N.filter(n => n.priority === p).length, un = N.filter(n => !n.read).length;
  const hr = new Date().getHours(), g = hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
  const stat = (l, v, i) => `<div class="card stat"><span>${i} ${l}</span><b>${v}</b></div>`;
  const recent = [...N].sort(SORT.newest).slice(0, 5).map(n => `<div class="mini"><span>${ICON[n.category]} ${esc(n.title)}</span><span class="badge p-${n.priority}">${n.priority}</span></div>`).join('');
  $('#v-dashboard').innerHTML = `${S.demo ? '<div class="banner">You are viewing demo data. <button class="link" data-do="clearDemo">Clear demo data</button></div>' : ''}
<div class="hd"><div><h1>${g}!</h1><p class="mut">Here is what needs your attention across ${N.length} notification${N.length === 1 ? '' : 's'}.</p></div><button class="btn" data-do="add">+ Quick add</button></div>
<div class="stats">${stat('Total', N.length, '🔔')}${stat('High priority', c('High'), '🔥')}${stat('Medium priority', c('Medium'), '🌸')}${stat('Low priority', c('Low'), '🌙')}${stat('Unread', un, '📬')}</div>
<div class="grid2"><div class="card"><h3>Activity, last 7 days</h3>${activity(7)}</div><div class="card"><h3>Category distribution</h3>${catBars()}</div></div>
<div class="grid2"><div class="card"><h3>Priority distribution</h3>${priBars()}</div><div class="card"><h3>Recent notifications</h3>${recent || empty('📭', 'Nothing here yet', 'New notifications will appear here.')}</div></div>`;
}

function renderAll() {
  const L = list(), cap = f => f === 'all' ? 'All' : f[0].toUpperCase() + f.slice(1) + (PRI.includes(f) ? ' priority' : '');
  $('#v-all').innerHTML = `<div class="hd"><div><h1>All notifications</h1><p class="mut">${UI.q ? `Results for “${esc(UI.q)}”: ` : ''}${L.length} of ${S.notes.length} shown</p></div>
<div class="row"><button class="btn ghost" data-do="markAll">Mark all read</button><button class="btn ghost" data-do="clearAll">Clear all</button><button class="btn" data-do="add">+ Add</button></div></div>
<div class="chips">${['all', ...PRI, 'read', 'unread', ...enabled()].map(f => `<button class="chip ${UI.filter === f ? 'on' : ''}" data-filter="${f}">${cap(f)}</button>`).join('')}</div>
<div class="fld" style="max-width:220px;margin-bottom:1rem"><select id="sortSel" aria-label="Sort notifications">${[['newest','Newest first'],['oldest','Oldest first'],['priority','Priority']].map(([v, l]) => `<option value="${v}" ${UI.sort === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
${L.map(card).join('') || (S.notes.length ? empty('🔍', 'No matching notifications', 'Try a different search or filter.', 'Reset search and filters', 'reset') : empty('📭', 'No notifications yet', 'Add your first notification and it will be sorted for you.', '+ Add notification', 'add'))}`;
}

function renderImp() {
  const L = S.notes.filter(n => n.priority === 'High' || n.star).sort(SORT.newest);
  $('#v-important').innerHTML = `<div class="hd"><div><h1>Important</h1><p class="mut">High-priority and starred notifications. Mark or unmark any notification as important.</p></div></div>
${L.map(card).join('') || empty('⭐', 'Nothing important right now', 'High-priority and starred notifications show up here.')}`;
}

function renderCats() {
  $('#v-categories').innerHTML = `<div class="hd"><div><h1>Categories</h1><p class="mut">Select a category to see its notifications.</p></div></div><div class="cats">${CATS.map(c => {
    const N = S.notes.filter(n => n.category === c);
    return `<button class="card cat" data-cat="${c}"><div class="e">${ICON[c]}</div><b>${N.length}</b><span>${c}</span><p class="mut">${N.filter(n => !n.read).length} unread${S.settings.disabledCats.includes(c) ? ' · analyzer off' : ''}</p></button>`;
  }).join('')}</div>`;
}

const remStatus = r => r.done ? 'done' : new Date(r.at) < new Date() ? 'overdue' : 'upcoming';
const remCard = r => `<div class="card rem" data-id="${r.id}"><b>${esc(r.title)}</b>${r.desc ? `<p class="mut">${esc(r.desc)}</p>` : ''}<p class="meta">${remStatus(r) === 'overdue' ? '⚠️ Overdue · ' : ''}${fmt(r.at)}</p>
<div class="acts"><button data-ract="done">${r.done ? 'Mark not done' : 'Mark completed'}</button><button data-ract="edit">Edit</button><button data-ract="del" class="danger">Delete</button></div></div>`;
function renderRems() {
  const g = s => S.rems.filter(r => remStatus(r) === s).sort((a, b) => new Date(a.at) - new Date(b.at));
  const col = (t, s, e) => `<div><h3>${t} (${g(s).length})</h3>${g(s).map(remCard).join('') || `<p class="mut">${e}</p>`}</div>`;
  $('#v-reminders').innerHTML = `<div class="hd"><h1>Reminders</h1><button class="btn" data-do="addRem">+ New reminder</button></div>
<div class="banner">Reminders only alert you while this page is open in a browser tab. A browser-only app cannot guarantee notifications when the page or browser is closed.</div>
<div class="rcols">${col('Overdue', 'overdue', 'Nothing overdue.')}${col('Upcoming', 'upcoming', 'No upcoming reminders.')}${col('Completed', 'done', 'No completed reminders yet.')}</div>`;
}

function renderAna() {
  const N = S.notes, rd = N.filter(n => n.read).length, un = N.length - rd, pct = N.length ? Math.round(rd / N.length * 100) : 0;
  const stat = (l, v) => `<div class="card stat"><span>${l}</span><b>${v}</b></div>`;
  $('#v-analytics').innerHTML = `<div class="hd"><div><h1>Analytics</h1><p class="mut">Calculated from your stored notifications.</p></div></div>
<div class="stats">${stat('Total', N.length)}${stat('Read', rd)}${stat('Unread', un)}${stat('Read rate', pct + '%')}</div>
<div class="grid2"><div class="card"><h3>Activity, last 14 days</h3>${activity(14)}</div><div class="card"><h3>Read / unread ratio</h3>
<div class="stack"><i style="width:${pct}%;background:var(--berry)"></i></div><p class="mut">${rd} read · ${un} unread</p></div></div>
<div class="grid2"><div class="card"><h3>Category breakdown</h3>${catBars()}</div><div class="card"><h3>Priority breakdown</h3>${priBars()}</div></div>`;
}

function renderSet() {
  const st = S.settings;
  $('#v-settings').innerHTML = `<div class="hd"><h1>Settings</h1></div><div class="fld cfg">
<div class="card"><h3>Appearance</h3><label>Theme</label><select id="s-theme"><option value="light" ${st.theme === 'light' ? 'selected' : ''}>Light</option><option value="dark" ${st.theme === 'dark' ? 'selected' : ''}>Dark</option></select></div>
<div class="card"><h3>Preferences</h3><label><input type="checkbox" id="s-toasts" ${st.toasts ? 'checked' : ''}>Show toast messages</label><label>Default priority when no urgency signals are found</label><select id="s-pri">${PRI.map(p => `<option ${p === st.defPriority ? 'selected' : ''}>${p}</option>`).join('')}</select></div>
<div class="card"><h3>Categories</h3><p class="mut">Unchecked categories are skipped by the analyzer.</p>${CATS.map(c => `<label><input type="checkbox" data-catpref="${c}" ${st.disabledCats.includes(c) ? '' : 'checked'}>${ICON[c]} ${c}</label>`).join('')}</div>
<div class="card"><h3>Analysis rules</h3><p class="mut">Keyword rules, not a trained AI model. Comma-separated, case-insensitive.</p><label>Keywords for category</label><select id="s-kwcat">${CATS.map(c => `<option>${c}</option>`).join('')}</select>
<textarea id="s-kw" rows="3">${esc((st.keywords[CATS[0]] || []).join(', '))}</textarea><label>Urgency words (High priority)</label><textarea id="s-urgent" rows="2">${esc(st.urgent.join(', '))}</textarea>
<label>Promotional words (Low priority)</label><textarea id="s-promo" rows="2">${esc(st.promo.join(', '))}</textarea><div class="row end"><button class="btn" data-do="saveRules">Save rules</button></div></div>
<div class="card"><h3>Data management</h3><div class="row"><button class="btn ghost" data-do="export">Export JSON</button><label class="btn ghost" style="margin:0;text-align:center;color:var(--txt)">Import JSON<input type="file" id="s-import" accept="application/json,.json" hidden></label></div>
<div class="row" style="margin-top:.8rem"><button class="btn ghost" data-do="clearDemo">Clear demo data</button><button class="btn ghost" data-do="clearAll">Clear all notifications</button><button class="btn danger" data-do="resetAll">Reset everything</button></div></div></div>`;
}

const R = {dashboard:renderDash, all:renderAll, important:renderImp, categories:renderCats, reminders:renderRems, analytics:renderAna, settings:renderSet};
function render() { // re-renders only the visible view, plus the unread badge
  R[UI.view]();
  const u = S.notes.filter(n => !n.read).length, b = $('#badge'); b.hidden = !u; b.textContent = u > 99 ? '99+' : u;
}
function go(v) {
  UI.view = v;
  $$('.view').forEach(s => s.classList.toggle('on', s.id === 'v-' + v));
  $$('#nav button').forEach(b => b.classList.toggle('on', b.dataset.view === v));
  $('#side').classList.remove('open'); render(); scrollTo(0, 0);
}

/* ===================== 7. Forms & actions ===================== */
function noteForm(n) {
  const v = split(n ? n.at : new Date().toISOString());
  modal(`<form id="nf" class="mb fld" data-id="${n ? n.id : ''}"><h3>${n ? 'Edit' : 'Add'} notification</h3>
<label>Title</label><input name="title" required maxlength="120" pattern=".*\\S.*" value="${esc(n?.title)}">
<label>Message</label><textarea name="message" rows="3" required maxlength="1000">${esc(n?.message)}</textarea>
<div class="row"><div><label>Source</label><input name="source" maxlength="60" placeholder="e.g. Campus Portal" value="${esc(n?.source)}"></div>
<div><label>Category</label><select name="category"><option value="auto">Auto-detect</option>${CATS.map(c => `<option ${n && n.category === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
<div><label>Priority</label><select name="priority"><option value="auto">Auto-detect</option>${PRI.map(p => `<option ${n && n.priority === p ? 'selected' : ''}>${p}</option>`).join('')}</select></div></div>
<div class="row"><div><label>Date</label><input type="date" name="date" required value="${v.date}"></div><div><label>Time</label><input type="time" name="time" required value="${v.time}"></div></div>
<p class="why" id="prev">Type a title and message to preview the analysis.</p><p class="err"></p>
<div class="row end"><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn">${n ? 'Save changes' : 'Add notification'}</button></div></form>`);
}
function saveNote(f, d) {
  const title = d.title.trim(), message = d.message.trim(), at = toIso(d.date, d.time), old = S.notes.find(x => x.id === f.dataset.id);
  if (!title || !message || !at) return f.querySelector('.err').textContent = 'Title, message, date and time are required.';
  const a = Analyzer.analyze(title + ' ' + message);
  const category = d.category === 'auto' ? a.category : d.category, priority = d.priority === 'auto' ? a.priority : d.priority;
  const same = old && old.category === category && old.priority === priority;
  const reason = same ? old.reason : (d.category === 'auto' || d.priority === 'auto') ? a.reason : 'Category and priority were set manually.';
  const o = {title, message, source:d.source.trim() || 'Manual', category, priority, at, reason};
  if (old) { Object.assign(old, cleanNote({...old, ...o})); toast('Notification updated'); }
  else { S.notes.unshift(cleanNote({...o, id:uid()})); toast('Notification added'); }
  Store.save(); closeModal(); render();
}
function remForm(r) {
  const v = split(r ? r.at : new Date(Date.now() + 36e5).toISOString());
  modal(`<form id="rf" class="mb fld" data-id="${r ? r.id : ''}"><h3>${r ? 'Edit' : 'New'} reminder</h3>
<label>Title</label><input name="title" required maxlength="100" pattern=".*\\S.*" value="${esc(r?.title)}">
<label>Description</label><textarea name="desc" rows="2" maxlength="400">${esc(r?.desc)}</textarea>
<div class="row"><div><label>Date</label><input type="date" name="date" required value="${v.date}"></div><div><label>Time</label><input type="time" name="time" required value="${v.time}"></div></div>
<p class="err"></p><div class="row end"><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn">${r ? 'Save changes' : 'Add reminder'}</button></div></form>`);
}
function saveRem(f, d) {
  const title = d.title.trim(), at = toIso(d.date, d.time);
  if (!title || !at) return f.querySelector('.err').textContent = 'Title, date and time are required.';
  const old = S.rems.find(x => x.id === f.dataset.id), o = {title, desc:d.desc.trim(), at, alerted:new Date(at) < new Date()};
  if (old) { Object.assign(old, o); toast('Reminder updated'); } else { S.rems.push(cleanRem({...o, id:uid()})); toast('Reminder added'); }
  Store.save(); closeModal(); render();
}
dlg.addEventListener('submit', e => {
  e.preventDefault(); const f = e.target, d = Object.fromEntries(new FormData(f));
  if (f.id === 'nf') saveNote(f, d); else if (f.id === 'rf') saveRem(f, d);
});
dlg.addEventListener('input', e => { // live analysis preview inside the add/edit form
  const f = e.target.form; if (!f || f.id !== 'nf') return;
  const t = (f.title.value + ' ' + f.message.value).trim(), a = Analyzer.analyze(t);
  $('#prev').innerHTML = t ? `<b>Detected:</b> ${a.category} · ${a.priority} priority<br>${esc(a.reason)}` : 'Type a title and message to preview the analysis.';
});

const sv = () => { Store.save(); render(); };
const act = {
  view:n => modal(`<div class="mb"><h3>${esc(n.title)}</h3><p>${esc(n.message)}</p><p class="meta" style="margin-top:.6rem"><span>${ICON[n.category]} ${n.category}</span><span>${n.priority} priority</span><span>${esc(n.source)}</span><span>${fmt(n.at)}</span></p><div class="why"><b>Why this classification?</b><br>${esc(n.reason)}</div><div class="row end"><button class="btn" data-close>Close</button></div></div>`),
  read:n => { n.read = !n.read; sv(); toast(n.read ? 'Marked as read' : 'Marked as unread'); },
  star:n => { n.star = !n.star; sv(); toast(n.star ? 'Marked as important' : 'Removed from important'); },
  edit:n => noteForm(n),
  del:n => confirmBox(`Delete “${n.title}”?`, () => { S.notes = S.notes.filter(x => x !== n); syncDemo(); sv(); toast('Notification deleted'); })
};
const ract = {
  done:r => { r.done = !r.done; sv(); toast(r.done ? 'Reminder completed' : 'Reminder reopened'); },
  edit:r => remForm(r),
  del:r => confirmBox(`Delete reminder “${r.title}”?`, () => { S.rems = S.rems.filter(x => x !== r); syncDemo(); sv(); toast('Reminder deleted'); })
};

/* ===================== 8. Data management ===================== */
const importFile = file => {
  if (!file) return;
  const r = new FileReader();
  r.onerror = () => toast('Could not read that file.', 'err');
  r.onload = () => {
    let d; try { d = JSON.parse(r.result); } catch { return toast('Import failed: the file is not valid JSON.', 'err'); }
    const rn = Array.isArray(d) ? d : d && d.notes, rr = d && !Array.isArray(d) ? (d.reminders || d.rems) : [];
    if (!Array.isArray(rn) && !Array.isArray(rr)) return toast('Import failed: no notifications or reminders found.', 'err');
    const notes = (rn || []).map(cleanNote).filter(Boolean), rems = (rr || []).map(cleanRem).filter(Boolean);
    if (!notes.length && !rems.length) return toast('Import failed: no valid items in the file.', 'err');
    confirmBox(`Import ${notes.length} notification(s) and ${rems.length} reminder(s)? This replaces your current data.`, () => {
      S.notes = notes; S.rems = rems; if (d.settings) S.settings = cleanSettings(d.settings, Store.blank().settings);
      syncDemo(); applyTheme(); sv(); toast('Import complete');
    }, 'Import');
  };
  r.readAsText(file);
};
const DO = {
  add:() => noteForm(), addRem:() => remForm(),
  reset:() => { UI.filter = 'all'; UI.q = ''; $('#q').value = ''; $('#qClear').hidden = true; render(); },
  markAll:() => { S.notes.forEach(n => n.read = true); sv(); toast('All marked as read'); },
  clearDemo:() => confirmBox('Remove all demo notifications and reminders? Your own data stays.', () => { S.notes = S.notes.filter(n => !n.demo); S.rems = S.rems.filter(r => !r.demo); syncDemo(); sv(); toast('Demo data cleared'); }, 'Clear demo'),
  clearAll:() => S.notes.length ? confirmBox('Delete ALL notifications? This cannot be undone.', () => { S.notes = []; syncDemo(); sv(); toast('All notifications cleared'); }, 'Clear all') : toast('There is nothing to clear.', 'err'),
  resetAll:() => confirmBox('Reset the app? All notifications, reminders and settings are erased and demo data returns.', () => { localStorage.removeItem(Store.KEY); location.reload(); }, 'Reset'),
  export:() => {
    const blob = new Blob([JSON.stringify({app:'asnm', version:1, exported:new Date().toISOString(), notes:S.notes, reminders:S.rems, settings:S.settings}, null, 2)], {type:'application/json'});
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'notifications-export.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 500); toast('Export downloaded');
  },
  saveRules:() => {
    const L = v => v.split(',').map(x => x.trim().toLowerCase()).filter(Boolean), st = S.settings;
    st.keywords[$('#s-kwcat').value] = L($('#s-kw').value); st.urgent = L($('#s-urgent').value); st.promo = L($('#s-promo').value);
    Store.save(); toast('Analysis rules saved. They apply to new and edited notifications.');
  }
};

/* ===================== 9. Events ===================== */
document.addEventListener('click', e => {
  const t = e.target; let b;
  if ((b = t.closest('#nav [data-view]'))) return go(b.dataset.view);
  if ((b = t.closest('[data-do]'))) return DO[b.dataset.do]();
  if ((b = t.closest('[data-filter]'))) { UI.filter = b.dataset.filter; return render(); }
  if ((b = t.closest('[data-cat]'))) { UI.filter = b.dataset.cat; return go('all'); }
  if ((b = t.closest('[data-act]'))) { const n = S.notes.find(x => x.id === b.closest('[data-id]').dataset.id); return n && act[b.dataset.act](n); }
  if ((b = t.closest('[data-ract]'))) { const r = S.rems.find(x => x.id === b.closest('[data-id]').dataset.id); return r && ract[b.dataset.ract](r); }
  if (!t.closest('#side') && !t.closest('#menuBtn')) $('#side').classList.remove('open');
});
document.addEventListener('change', e => {
  const t = e.target, st = S.settings;
  if (t.id === 'sortSel') { UI.sort = t.value; return render(); }
  if (!t.closest('#v-settings')) return;
  if (t.id === 's-theme') { st.theme = t.value; applyTheme(); }
  else if (t.id === 's-toasts') st.toasts = t.checked;
  else if (t.id === 's-pri') st.defPriority = t.value;
  else if (t.dataset.catpref) st.disabledCats = t.checked ? st.disabledCats.filter(c => c !== t.dataset.catpref) : [...st.disabledCats, t.dataset.catpref];
  else if (t.id === 's-kwcat') { $('#s-kw').value = (st.keywords[t.value] || []).join(', '); return; }
  else if (t.id === 's-import') { importFile(t.files[0]); t.value = ''; return; }
  else return;
  Store.save(); toast('Settings saved');
});
$('#q').addEventListener('input', e => { UI.q = e.target.value.trim().toLowerCase(); $('#qClear').hidden = !UI.q; UI.view === 'all' ? render() : go('all'); });
$('#qClear').onclick = () => { DO.reset(); $('#q').focus(); };
$('#menuBtn').onclick = () => $('#side').classList.toggle('open');
$('#bell').onclick = () => { UI.filter = 'unread'; go('all'); };
$('#themeBtn').onclick = () => { S.settings.theme = S.settings.theme === 'dark' ? 'light' : 'dark'; applyTheme(); Store.save(); if (UI.view === 'settings') render(); };
$('#startBtn').onclick = () => { S.welcomed = true; Store.save(); $('#welcome').hidden = true; };
const applyTheme = () => { document.documentElement.dataset.theme = S.settings.theme; $('#themeBtn').textContent = S.settings.theme === 'dark' ? '☀️' : '🌙'; };

/* ===================== 10. Reminder checks (only while the page is open) ===================== */
setInterval(() => {
  let changed = false;
  S.rems.forEach(r => { if (!r.done && !r.alerted && new Date(r.at) <= new Date()) { r.alerted = true; changed = true; toast('⏰ Reminder due: ' + r.title, 'warn'); } });
  if (changed) { Store.save(); if (UI.view === 'reminders') render(); }
}, 15000);

/* ===================== 11. Start ===================== */
S = Store.load();
applyTheme(); Store.save(); go('dashboard');
const missed = S.rems.filter(r => !r.done && !r.alerted && new Date(r.at) < new Date());
missed.forEach(r => r.alerted = true);
setTimeout(() => {
  $('#loader').classList.add('out');
  if (!S.welcomed) $('#welcome').hidden = false;
  if (missed.length) toast(`You have ${missed.length} overdue reminder(s).`, 'warn');
}, 900);