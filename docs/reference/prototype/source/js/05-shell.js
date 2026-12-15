/* ================= Shell: nav, top bar, router, roles ================= */
const UI = { route: 'portfolio', param: null, f: { am: '', ch: '', st: '', band: '', q: '', sort: 'attention', dir: 1 }, clientTab: {}, expanded: new Set(), alertF: { type: '', sev: '', client: '', route: '', show: 'open' }, logF: { source: '', who: '', client: '', type: '', from: '', to: '' }, setSec: 'A', setScope: 'G', setTarget: '', slackCh: 'pacing', slackLocal: [], openThreads: new Set(['sum-joe']), winF: { client: '', level: '' }, perfF: { client: '', ch: '' }, mapF: '' };
const ROLE_RANK = { Viewer: 0, Editor: 1, Admin: 2 };
const can = need => ROLE_RANK[S.role] >= ROLE_RANK[need];
const gate = need => can(need) ? '' : ` disabled aria-disabled="true" title="${need === 'Admin' ? 'Admins only' : 'Editors only'}"`;
const gateHint = need => can(need) ? '' : `<span class="hint-lock">${ic('lock')}${need === 'Admin' ? 'Admins only' : 'Editors only'}</span>`;
const coTag = (t = 'CO') => t === 'CO' ? '<span class="tag co" title="Agreed after the SOW">Change order</span>' : t === 'PROP' ? '<span class="tag prop">Proposed</span>' : t === 'NTH' ? '<span class="tag nth" title="Nice to have — not core scope">Nice to have</span>' : '<span class="tag sow">SOW</span>';

const NAV = [
  { r: 'board', label: 'Pacing board', icon: 'grid' },
  { r: 'budget-changes', label: 'Budget changes', icon: 'inbox', cnt: () => waitingCount(), crit: () => waitingCount() > 0 },
  { r: 'winners', label: 'Winners', icon: 'trophy' },
  { h: 'Plan' },
  { r: 'budgets', label: 'Budgets & flights', icon: 'wallet' },
  { r: 'performance', label: 'KPI targets', icon: 'target' },
  { r: 'slack', label: 'Slack preview', icon: 'slack' },
  { h: 'Admin', group: 'admin' },
  { r: 'app-settings', label: 'Settings', icon: 'cog', need: 'Admin', g: 'admin' },
  { r: 'team', label: 'Team', icon: 'users', need: 'Admin', g: 'admin' },
  { r: 'clients', label: 'Clients & accounts', icon: 'link', g: 'admin', cnt: () => S.accounts.filter(a => !a.client && !a.ignored).length },
  { r: 'alerts-log', label: 'Alerts log', icon: 'bell', g: 'admin' },
  { r: 'health', label: 'System health', icon: 'pulse', need: 'Admin', g: 'admin' },
  { r: 'changelog', label: 'Change log', icon: 'history', g: 'admin' },
  { r: 'notes', label: 'Prototype notes', icon: 'note', g: 'admin' }
];
const waitingCount = () => S.pending.length + Object.values(S.lines).filter(l => l.resplit).length + S.clients.filter(c => c.hsSync === 'failed').length;
const ADMIN_ROUTES = NAV.filter(n => n.g === 'admin').map(n => n.r);
const ALIASES = { today: ['board'], overview: ['board'], portfolio: ['board'], 'clients-list': ['board'], inbox: ['board'], alerts: ['board'], analytics: ['board'], pending: ['budget-changes'] };
const DEMO_USERS = [['priya', 'Priya Nair (AM)'], ['rachel', 'Rachel Kim (Head of CS)'], ['joe', 'Joe Romeo (Admin)']];
const myClients = () => S.clients.filter(c => c.am === S.user || c.backup === S.user && false);
const isMine = c => c.am === S.user;
const mineOn = () => UI.mine != null ? UI.mine : person(S.user).am;

function renderSide() {
  const cur = UI.route.startsWith('client-') || UI.route === 'budgets' ? 'board' : UI.route;
  if (ADMIN_ROUTES.includes(cur)) UI.adminOpen = true;
  let inAdmin = false;
  $('#side').innerHTML = `<div class="brand"><span class="logo" role="img" aria-label="Aperitif (logo placeholder)">Aperitif</span><span class="lbl-p">Pacing</span>
    <button class="btn ghost icon sm menu-close" data-act="nav-close" aria-label="Close menu" style="margin-left:auto;display:none">${ic('x')}</button></div>
    <nav class="nav" aria-label="Sections">${NAV.map(n => {
      if (n.h) {
        if (n.group) { inAdmin = true; return `<button class="nav-h nav-grp" data-act="nav-admin" aria-expanded="${!!UI.adminOpen}">${n.h}${ic(UI.adminOpen ? 'chevd' : 'chev')}</button>`; }
        return `<div class="nav-h">${n.h}</div>`;
      }
      if (n.g === 'admin' && !UI.adminOpen) return '';
      const cnt = n.cnt ? n.cnt() : 0;
      const locked = n.need && !can(n.need);
      return `<a href="#${n.r}" class="${cur === n.r ? 'on' : ''}" ${cur === n.r ? 'aria-current="page"' : ''}>${ic(n.icon)}<span>${n.label}</span>${n.co ? '<span class="tag co" style="margin-left:auto;height:16px;font-size:9.5px">CO</span>' : ''}${locked ? ic('lock', 'lock') : cnt ? `<span class="cnt ${n.crit && n.crit() ? 'crit' : ''}" ${n.co ? 'style="margin-left:6px"' : ''}>${cnt}</span>` : ''}</a>`;
    }).join('')}</nav>
    <div class="side-foot"><span class="sample">${ic('db')} Sample data</span><span>Prototype v5 · Build 1, phase 1<br>SOW-2026-APE002 · Transpera AI</span>
    <button class="btn sm" data-act="reset-demo">${ic('restore')}Reset demo data</button></div>`;
  if (innerWidth <= 900) { const b = $('.menu-close'); if (b) b.style.display = 'inline-flex'; }
}

function renderTop() {
  const me = person(S.user);
  const hsBad = S.clients.some(c => c.hsSync === 'failed' || c.hsSync === 'conflict');
  const hsPend = S.pending.length;
  $('#top').innerHTML = `<button class="btn ghost icon menu-btn" data-act="nav-open" aria-label="Open menu">${ic('menu')}</button>
    <div class="search" role="search">${ic('search')}<input id="gsearch" type="search" placeholder="Search clients, campaigns…" aria-label="Search clients and campaigns" autocomplete="off"><div id="gres"></div></div>
    <div class="sp"></div>
    <div class="chips">
      <a class="chip" href="#health" title="Windsor.ai daily load">${'<span class="dot"></span>'}Data to 9 Dec · 6:04 am</a>
      <a class="chip hide-sm ${hsBad ? 'crit' : hsPend ? 'warn' : ''}" href="#pending" title="HubSpot two-way budget sync">${'<span class="dot"></span>'}HubSpot ${hsBad ? 'issue' : hsPend ? hsPend + ' pending' : 'synced'} · ${fmtTime(S.hubspot.lastSync)}</a>
      ${S.testMode ? `<a class="chip test" href="#health">${ic('flask')} Test mode</a>` : ''}
      <select class="in sm user-sw" data-chg="user" aria-label="Demo user switcher" title="Demo only: who is using the app (sets greeting and default filters)">${DEMO_USERS.map(([id, l]) => `<option value="${id}" ${S.user === id ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
      <div class="role-sw" role="group" aria-label="Demo role switcher">${['Viewer', 'Editor', 'Admin'].map(r => `<button data-act="role" data-role="${r}" aria-pressed="${S.role === r}" title="Demo only: view as ${r}">${r}</button>`).join('')}</div>
      <button class="btn ghost icon" data-act="theme" aria-label="Toggle light / dark theme" title="Theme">${ic(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon')}</button>
      <button class="avatar" data-act="whoami" aria-label="Signed in as ${esc(me.name)} (${S.role})" title="${esc(me.name)} · ${S.role} (demo)">${initials(me.name)}</button>
    </div>`;
  const inp = $('#gsearch');
  inp.addEventListener('input', () => renderSearch(inp.value));
  inp.addEventListener('keydown', e => { if (e.key === 'Escape') { inp.value = ''; renderSearch(''); } if (e.key === 'ArrowDown') { const b = $('#gres button'); if (b) { e.preventDefault(); b.focus(); } } });
  inp.addEventListener('blur', () => setTimeout(() => { if (!$('#gres') || !$('#gres').contains(document.activeElement)) renderSearch(''); }, 150));
}
function renderSearch(q) {
  const box = $('#gres'); if (!box) return;
  q = q.trim().toLowerCase();
  if (!q) { box.innerHTML = ''; return; }
  const res = [];
  S.clients.forEach(c => { if (c.name.toLowerCase().includes(q) || pname(c.am).toLowerCase().includes(q)) res.push({ t: c.name, s: 'Client · ' + pname(c.am), h: '#client-' + c.id }); });
  Object.values(S.lines).forEach(l => { const walk = (n, path) => { if (n.name.toLowerCase().includes(q) && n.level === 0) res.push({ t: n.name, s: clientById(l.client).name + ' · ' + CHANNELS[l.ch].name, h: '#client-' + l.client, ch: l.ch, node: n.id }); (n.children || []).forEach(k => walk(k, path)); }; l.tree.forEach(n => walk(n, [])); });
  box.innerHTML = `<div class="search-res" role="listbox">${res.slice(0, 12).map(r => `<button role="option" data-act="go" data-href="${esc(r.h)}" ${r.ch ? `data-tab="${r.ch}"` : ''}>${ic(r.ch ? 'target' : 'building')}<span><b>${esc(r.t)}</b><br><span class="muted small">${esc(r.s)}</span></span></button>`).join('') || '<div class="empty">No matches</div>'}</div>`;
}

function renderBanners() {
  let h = '';
  if (S.cutoff) h += `<div class="banner crit" role="alert">${ic('power')}<b>Emergency cut-off active</b> — system paused, all users signed out, API keys disabled. Data loads, alerts and Slack messages are stopped.${can('Admin') ? ' <button class="btn sm" data-act="resume" style="margin-left:auto">Resume system</button>' : ''}</div>`;
  if (S.testMode) h += `<div class="banner warn">${ic('flask')}<b>Test mode</b> — messages go to #pacing-test and nobody is tagged.</div>`;
  $('#banners').innerHTML = h;
}

/* ----- routing ----- */
const ROUTES = {};
function parseHash() {
  const h = (location.hash || '#portfolio').slice(1);
  if (h.startsWith('client-')) return { route: h, base: 'client', param: h.slice(7) };
  if (ALIASES[h]) { const [r] = ALIASES[h]; return { route: r, base: r, param: null }; }
  return { route: ROUTES[h] ? h : 'board', base: ROUTES[h] ? h : 'board', param: null };
}
let lastRoute = null;
function render(keepScroll = true) {
  const r = parseHash();
  const same = lastRoute === r.route;
  const y = window.scrollY;
  UI.route = r.route; UI.param = r.param;
  cleanupObservers();
  renderSide(); renderTop(); renderBanners();
  const main = $('#main');
  const fn = r.base === 'client' ? ROUTES.client : ROUTES[r.base];
  try { main.innerHTML = fn(r.param); }
  catch (err) { console.error(err); main.innerHTML = `<div class="note crit">${ic('alert')}Something went wrong rendering this view: ${esc(err.message)}</div>`; }
  document.title = 'Aperitif PPC Pacing — prototype';
  if (same && keepScroll) window.scrollTo(0, y); else window.scrollTo(0, 0);
  lastRoute = r.route;
  store.set('view', location.hash || '#board');
  afterRender.forEach(f => f()); afterRender.length = 0;
}
const afterRender = [];
window.addEventListener('hashchange', () => { $('#app').classList.remove('nav-open'); const sc = $('.scrim'); if (sc) sc.remove(); closeAllModals(); render(false); const m = $('#main'); if (m) m.focus({ preventScroll: true }); });

/* ----- delegation ----- */
const ACT = {};
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el) {
    const row = e.target.closest('tr[data-href]');
    if (row && !e.target.closest('a,button,input,select,label')) location.hash = row.dataset.href;
    return;
  }
  if (el.disabled || el.getAttribute('aria-disabled') === 'true') return;
  const fn = ACT[el.dataset.act];
  if (fn) { e.preventDefault(); fn(el, e); }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Enter') { const row = e.target.closest && e.target.closest('tr[data-href]'); if (row && e.target === row) location.hash = row.dataset.href; }
});
const CHG = {};
document.addEventListener('change', e => { const el = e.target.closest('[data-chg]'); if (el && CHG[el.dataset.chg]) CHG[el.dataset.chg](el, e); });
const INP = {};
document.addEventListener('input', e => { const el = e.target.closest('[data-inp]'); if (el && INP[el.dataset.inp]) INP[el.dataset.inp](el, e); });
const SUB = {};
document.addEventListener('submit', e => { const f = e.target.closest('form[data-form]'); if (f) { e.preventDefault(); if (SUB[f.dataset.form]) SUB[f.dataset.form](f, e); } });

ACT['nav-open'] = () => { $('#app').classList.add('nav-open'); const s = document.createElement('div'); s.className = 'scrim'; s.dataset.act = 'nav-close'; document.body.appendChild(s); renderSide(); const a = $('#side a'); if (a) a.focus(); };
ACT['nav-close'] = () => { $('#app').classList.remove('nav-open'); const s = $('.scrim'); if (s) s.remove(); };
ACT['go'] = el => { if (el.dataset.tab) { const cid = el.dataset.href.split('client-')[1]; UI.clientTab[cid] = el.dataset.tab; } $('#gres').innerHTML = ''; $('#gsearch').value = ''; location.hash = el.dataset.href; if (location.hash === el.dataset.href) render(); };
CHG['user'] = el => { S.user = el.value; UI.mine = null; if (UI.bd) { UI.bd.am = person(S.user).am ? S.user : ''; store.set('board-am', UI.bd.am); UI.bd.open = null; } store.set('user', S.user); render(); toast('Using the app as <b>' + esc(pname(S.user)) + '</b> (demo user switch — permissions follow the role)', '', 'user'); };
ACT['role'] = el => { S.role = el.dataset.role; store.set('role', S.role); render(); toast('Viewing as <b>' + S.role + '</b> (demo role switch)', '', 'user'); };
ACT['theme'] = () => { const r = document.documentElement; const dark = r.dataset.theme ? r.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; r.dataset.theme = dark ? 'light' : 'dark'; store.set('theme', r.dataset.theme); renderTop(); };
ACT['whoami'] = () => openModal({ title: 'Signed in', body: `<div class="row nw"><span class="avatar">${initials(pname(S.user))}</span><div><b>${esc(pname(S.user))}</b><div class="muted small">${esc(person(S.user).email)} · Google sign-in</div></div></div><div class="note">${ic('info')}<span>Role is <b>${S.role}</b>. The role switcher in the top bar is for the demo only — in the real app roles are assigned on the Team screen by an Admin.</span></div>`, foot: '<button class="btn" data-close>Close</button>' });
ACT['reset-demo'] = () => openModal({ title: 'Reset demo data?', body: '<p>All changes you made in this prototype (budgets, confirmations, settings, mappings) will be discarded and the sample data restored.</p>', foot: '<button class="btn" data-close>Cancel</button><button class="btn danger" data-act="reset-confirm">Reset demo data</button>' });
ACT['reset-confirm'] = () => { const role = S.role, u = S.user; S = seedState(); S.role = role; S.user = u; closeEndedExtras(); seedOverallTargets(); bump(); closeAllModals(); UI.slackLocal = []; render(); toast('Demo data reset'); };
ACT['resume'] = () => { S.cutoff = false; logChange({ source: 'App', who: S.user, level: 'protection', old: 'Emergency cut-off', new: 'System resumed', status: 'applied', confirmedBy: S.user, confirmedAt: S.clock }); bump(); render(); toast('System resumed — keys re-enabled, users can sign in again'); };
ACT['copy'] = async el => { try { await navigator.clipboard.writeText(el.dataset.text); toast('Copied'); } catch (e) { toast('Copy isn’t available in this browser. Select the text and copy it instead.', '', 'info'); } };

/* ----- shared view helpers ----- */
const pageHead = (title, sub = '', actions = '', crumb = '') => `<div class="page-h"><div class="sp">${crumb ? `<div class="crumb">${crumb}</div>` : ''}<h1>${title}</h1>${sub ? `<div class="sub">${sub}</div>` : ''}</div><div class="row">${actions}</div></div>`;
const paceBar = p => {
  const used = clamp(p.pacingBudget ? p.spent / p.pacingBudget : 0, 0, 1.2);
  const exp = clamp(p.pacingBudget ? p.expected / p.pacingBudget : 0, 0, 1);
  const cls = { ok: '', warn: 'warn', crit: 'crit', critx: 'crit', grey: 'grey' }[STATUS[p.status].cls];
  return `<div class="pace ${cls}" role="img" aria-label="${fmtPct(used)} of budget used, ${fmtPct(exp)} expected by today"><div class="fill" style="width:${Math.min(100, used * 100)}%"></div><div class="tick" style="left:calc(${exp * 100}% - 1px)" title="Expected by today"></div></div>`;
};
const varCell = p => isFinite(p.variance) && p.expected > 0 ? `<span style="color:${p.variance > .05 ? 'var(--crit-ink)' : p.variance < -.1 ? 'var(--warn-ink)' : 'inherit'}">${fmtPct(p.variance, 0, true)}</span>` : '<span class="muted">—</span>';
const avatarSm = id => `<span class="avatar sm" aria-hidden="true">${initials(pname(id))}</span>`;
const who = id => id ? `<span class="row nw" style="gap:6px">${avatarSm(id)}<span>${esc(pname(id))}</span></span>` : '<span class="muted">—</span>';
const sel = (opts, cur, attrs = '') => `<select class="in" ${attrs}>${opts.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${String(v) === String(cur) ? 'selected' : ''}>${esc(l)}</option>`; }).join('')}</select>`;
const sw = (checked, attrs = '', label = '') => `<label class="switch"><input type="checkbox" ${checked ? 'checked' : ''} ${attrs}><span class="tr"></span>${label ? `<span>${label}</span>` : ''}</label>`;
const hsLink = c => `<a href="#client-${esc(c.id)}" data-act="hs-open" data-id="${esc(c.id)}" class="small">${ic('ext', '')}HubSpot #${esc(c.hs)}</a>`;
const syncPill = c => { const m = { synced: ['ok', 'Synced'], pending: ['warn', 'Waiting for confirmation'], failed: ['crit', 'Out of sync'], conflict: ['crit', 'Conflict'] }[c.hsSync] || ['grey', c.hsSync]; return `<span class="pill ${m[0]}">${m[1]}</span>`; };
ACT['hs-open'] = el => { const c = clientById(el.dataset.id); openModal({ title: 'HubSpot company record (simulated)', sub: esc(c.name) + ' · record #' + esc(c.hs), body: hubspotRecord(c), foot: '<button class="btn" data-close>Close</button>', wide: true }); };
function hubspotRecord(c) {
  const lines = clientLines(c.id);
  const hv = ch => (c.hsValues && c.hsValues[ch] != null) ? c.hsValues[ch] : (lineOf(c.id, ch) ? lineOf(c.id, ch).budget : 0);
  const pend = S.pending.filter(p => p.client === c.id);
  return `<div class="note info">${ic('hub')}<span>HubSpot holds the client monthly total + one field per channel for the <b>current month only</b>. Channel fields hold the full month amount (BAU + Extras).</span></div>
  <div class="scroll"><table class="t"><thead><tr><th>HubSpot field</th><th class="num">HubSpot value</th><th class="num">App (confirmed)</th><th>State</th></tr></thead><tbody>
  <tr><td><code>monthly_media_budget</code></td><td class="num">${fmtMoney(pend.length ? (pend[0].changes.find(x => x.level === 'total') || {}).new || c.total : c.total)}</td><td class="num">${fmtMoney(c.total)}</td><td>${syncPill(c)}</td></tr>
  ${CH_KEYS.map(ch => { const l = lineOf(c.id, ch); const pc = pend.flatMap(p => p.changes).find(x => x.ch === ch); const hsv = pc ? pc.new : hv(ch); const appv = l ? l.budget : 0; return `<tr><td><code>${CHANNELS[ch].field}</code></td><td class="num">${fmtMoney(hsv)}</td><td class="num">${fmtMoney(appv)}</td><td>${Math.abs(hsv - appv) > .5 ? '<span class="pill warn">Differs</span>' : '<span class="muted small">match</span>'}</td></tr>`; }).join('')}
  </tbody></table></div>`;
}

ACT['nav-admin'] = () => { UI.adminOpen = !UI.adminOpen; renderSide(); const b = $('[data-act="nav-admin"]'); if (b) b.focus(); };
