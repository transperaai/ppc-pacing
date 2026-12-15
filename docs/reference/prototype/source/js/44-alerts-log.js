/* ================= Alerts log v2: same pattern as Budget changes, no sideways scrolling ================= */
const AL_SENT = { immediate: 'Sent straight away', summary: 'In the 9:00 summary', dashboard: 'App only', muted: 'Muted', off: 'Off' };
const alTypeName = t => t.startsWith('perf') ? 'Performance' : ((ALERT_TYPES[t] || STATUS[t] || { name: t }).name || (STATUS[t] && STATUS[t].label) || t);
const alDot = s => ['critx', 'crit'].includes(s) ? 'crit' : s === 'info' || s === 'ok' ? 'grey' : '';
ROUTES['alerts-log'] = () => {
  const F = UI.alertF; if (!F.tab) Object.assign(F, { tab: 'open', who: 'all', q: '', ch: '' });
  const all = alerts();
  const mine = a => F.who !== 'mine' || a.owner === S.user || (a.client && clientById(a.client) && clientById(a.client).am === S.user);
  const qq = F.q.trim().toLowerCase();
  const pass = a => mine(a) && (!F.type || a.type === F.type) && (!F.ch || a.ch === F.ch) && (!F.route || a.route === F.route) &&
    (!qq || ((a.client && clientById(a.client) ? clientById(a.client).name : '') + ' ' + a.ref + ' ' + (a.typeName || alTypeName(a.type))).toLowerCase().includes(qq));
  const open = all.filter(a => a.status === 'open'), known = all.filter(a => a.status === 'known');
  const closed = S.closedAlerts.map(a => Object.assign({ owner: a.client && clientById(a.client) ? clientById(a.client).am : null, route: '' }, a));
  const src = F.tab === 'known' ? known : F.tab === 'closed' ? closed : open;
  const order = { critx: 0, crit: 1, pk: 2, warn: 3, info: 4, ok: 5 };
  const list = src.filter(pass).sort((a, b) => F.tab === 'closed' ? b.closed - a.closed : (order[a.sev] - order[b.sev]) || (a.first - b.first));
  const types = [...new Set(all.map(a => a.type))];
  const chs = [...new Set(all.map(a => a.ch).filter(Boolean))];
  const n = arr => arr.filter(mine).length;
  const action = a => {
    if (F.tab === 'closed') return `<span class="small muted al-by">Closed ${fmtDate(a.closed)}<br>${esc(a.by)}</span>`;
    if (a.type === 'pending') return `<button class="btn sm" data-act="bc-review" data-id="${a.pending ? a.pending.id : ''}">Confirm</button>`;
    if (a.type === 'unmapped') return `<a class="btn sm" href="#clients">Map account</a>`;
    if (a.type === 'sync') return `<button class="btn sm" data-act="retry-sync" data-id="${a.client}"${gate('Editor')}>Retry</button>`;
    return `${a.status === 'open' ? `<button class="btn sm ghost" data-act="al-known" data-key="${esc(a.key)}"${gate('Editor')} title="Stays open but leaves the 9:00 summary">Mark known</button>` : ''}<button class="btn sm" data-act="al-resolve" data-key="${esc(a.key)}"${gate('Editor')}>Resolve</button>`;
  };
  const row = a => {
    const c = a.client ? clientById(a.client) : null; const am = c ? c.am : a.owner;
    const name = a.typeName || alTypeName(a.type);
    return `<div class="bc-row al-row"${c ? ` data-go="${c.id}" data-key="${esc(a.key || '')}" tabindex="0" title="Open ${esc(c.name)}"` : ''}><span class="bc-dot ${alDot(a.sev)}" title="${esc(sevLabel(a.sev) || '')}"></span>
      <div class="bc-who">${c ? `<a class="bc-c" href="#client-${c.id}">${esc(c.name)}</a>` : `<span class="bc-c">${a.acct ? 'Unmapped account' : 'All clients'}</span>`}<span class="small muted">${am ? esc(pname(am)) : 'Unassigned'}</span></div>
      <div class="bc-t"><span class="al-n">${a.ch ? chBadge(a.ch, false) : ''}<b>${esc(name)}</b><span class="al-ref">${esc(a.ref)}</span>${a.sev === 'critx' ? '<span class="pp pp-danger al-sev">Critical</span>' : ''}</span>${a.detail ? `<span class="small muted al-d" title="${esc(a.detail)}">${esc(a.detail)}</span>` : ''}</div>
      <div class="al-when"><span class="small">${F.tab === 'closed' ? 'Open ' + fmtDate(a.first) : esc(AL_SENT[a.route] || '')}</span><span class="small muted">${F.tab === 'closed' ? '' : fmtAge(S.clock - a.first) + ' open'}</span></div>
      <div class="al-act">${action(a)}</div></div>`;
  };
  const ams = S.people.filter(p => p.am && p.active);
  const perAm = ams.map(p => ({ p, n: open.filter(a => (a.owner === p.id || (a.client && clientById(a.client) && clientById(a.client).am === p.id)) && ['immediate', 'summary'].includes(a.route)).length }));
  const tab = (k, l, c) => `<button role="tab" aria-selected="${F.tab === k}" data-act="al-tab" data-k="${k}">${l} <span class="bc-n">${c}</span></button>`;
  return `${pageHead('Alerts log', 'Every alert with its reference ID. Open, known and closed.', gateHint('Editor'))}
  <div class="bc-bar"><div class="tabs" role="tablist" aria-label="Alerts">${tab('open', 'Open', n(open))}${tab('known', 'Known', n(known))}${tab('closed', 'Closed', n(closed))}</div><span class="sp"></span>
    <div class="seg" role="group" aria-label="Whose alerts">${[['mine', 'Mine'], ['all', 'All AMs']].map(([k, l]) => `<button data-act="al-who" data-k="${k}" aria-pressed="${F.who === k}">${l}</button>`).join('')}</div></div>
  <div class="al-f">
    ${sel([['', 'All alert types']].concat(types.map(t => [t, alTypeName(t)])), F.type, 'data-chg="af" data-k="type" aria-label="Alert type"')}
    ${sel([['', 'All channels']].concat(chs.map(k => [k, CHANNELS[k].name])), F.ch, 'data-chg="af" data-k="ch" aria-label="Channel"')}
    ${F.tab === 'closed' ? '' : sel([['', 'Sent any way'], ['immediate', 'Sent straight away'], ['summary', 'In the 9:00 summary'], ['dashboard', 'App only'], ['muted', 'Muted']], F.route, 'data-chg="af" data-k="route" aria-label="How it was sent"')}
    <span class="sp"></span><span class="small muted">${list.length} alert${list.length === 1 ? '' : 's'}</span>
    <div class="search-s">${ic('search')}<input class="in" type="search" placeholder="Search client or ref" aria-label="Search client or reference" value="${esc(F.q)}" data-inp="al-q"></div></div>
  ${list.length ? `<div class="bc-list"><div class="bc-row al-row al-h" role="presentation"><span></span><span>Client</span><span>Alert</span><span>${F.tab === 'closed' ? 'Opened' : 'Sent'}</span><span>${F.tab === 'closed' ? 'Closed' : ''}</span></div>${list.map(row).join('')}</div>` : `<div class="bc-empty">${ic('check')}${F.tab === 'open' ? 'No open alerts match.' : F.tab === 'known' ? 'Nothing marked as known.' : 'No closed alerts match.'}</div>`}
  <details class="card al-uat"><summary>${ic('chev')}Alerts per AM <span class="muted small">UAT check: aim for about 5 a day or fewer</span></summary>
    <div class="al-uat-b">${perAm.map(x => `<div class="al-am"><span>${esc(x.p.name)}</span><div class="al-bar"><div class="${x.n > 5 ? 'hi' : ''}" style="width:${Math.min(100, x.n / 10 * 100)}%"></div><i style="left:50%"></i></div><b class="tnum">${x.n}</b></div>`).join('')}
    <p class="small muted">Open alerts going to each AM in Slack. If someone gets more than about 5 a day, raise the thresholds in Settings, Pacing.</p></div></details>`;
};
ACT['al-tab'] = el => { UI.alertF.tab = el.dataset.k; render(); };
ACT['al-who'] = el => { UI.alertF.who = el.dataset.k; render(); };
INP['al-q'] = el => { UI.alertF.q = el.value; const pos = el.selectionStart; render(); const i = document.querySelector('[data-inp="al-q"]'); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch (e) { } } };
/* ----- link alerts to the client page ----- */
const clOpenAlerts = c => alerts().filter(a => a.client === c.id);
function clAlertPill(c) {
  const al = clOpenAlerts(c); if (!al.length) return '';
  const bad = al.some(a => ['critx', 'crit'].includes(a.sev));
  return `<button class="cl-alerts${bad ? ' bad' : ''}" data-act="cl-al" data-id="${c.id}">${ic('bell')}${al.length} open alert${al.length === 1 ? '' : 's'}</button>`;
}
function clAlertCount(c) {
  const al = clOpenAlerts(c); if (!al.length) return '';
  return `<span class="tab-n${al.some(a => ['critx', 'crit'].includes(a.sev)) ? ' bad' : ''}" aria-label="${al.length} open alerts">${al.length}</span>`;
}
const goAlert = (cid, key) => {
  UI.clientTab2 = UI.clientTab2 || {}; UI.clientTab2[cid] = 'activity'; UI.alertFocus = key || null;
  const go = () => { const f = document.getElementById('act-focus') || document.querySelector('.act_card'); if (f) f.scrollIntoView({ block: 'center' }); setTimeout(() => { UI.alertFocus = null; const x = document.getElementById('act-focus'); if (x) { x.classList.remove('act_focus'); x.removeAttribute('id'); } }, 2500); };
  if (location.hash === '#client-' + cid) { render(false); go(); } else { afterRender.push(go); location.hash = '#client-' + cid; }
};
ACT['cl-al'] = el => goAlert(el.dataset.id);
document.addEventListener('click', e => {
  const r = e.target.closest('.al-row[data-go]');
  if (!r || e.target.closest('a,button,input,select,label')) return;
  goAlert(r.dataset.go, r.dataset.key);
});
document.addEventListener('keydown', e => { if (e.key !== 'Enter') return; const r = e.target.closest && e.target.closest('.al-row[data-go]'); if (r && e.target === r) goAlert(r.dataset.go, r.dataset.key); });
/* KPI alert counts everywhere = the KPI alerts in the Alerts log (channel KPIs off target for the set number of days) */
function breachCount(x) { const id = (x.c || x).id; return alerts().filter(a => a.client === id && a.type === 'perf').length; }
