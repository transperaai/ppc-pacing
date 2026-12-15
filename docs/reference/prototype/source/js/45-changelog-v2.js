/* ================= Change log v2: grouped by day, 5 columns, no sideways scrolling ================= */
const CL_STATUS = { pending: ['Waiting', 'pp-warn'], scheduled: ['Scheduled', 'pp-info'], rejected: ['Kept current', 'pp-grey'], restored: ['Restored', 'pp-grey'], conflict: ['Conflict', 'pp-danger'] };
const clDay = ts => act_dayLabel(ts);
function clWhat(e) {
  const lvl = LEVELS[e.level] || e.level;
  if (e.level === 'setting' && e.setting && SDK[e.setting.key]) return 'Setting: ' + sgName(e.setting.key);
  if (e.level === 'alert' && e.alertName) return 'Alert: ' + e.alertName;
  return lvl;
}
function clWho(e) {
  if (e.who === 'system') return '<span class="cl-wn">System</span><span class="small muted">Automatic</span>';
  if (e.who && e.who.startsWith('hs:')) return `<span class="cl-wn">${esc(e.who.slice(3))}</span><span class="small muted">in HubSpot</span>`;
  const conf = e.confirmedBy && e.confirmedBy !== e.who && e.confirmedBy !== 'auto' ? `<span class="small muted">Confirmed by ${esc(pname(e.confirmedBy).split(' ')[0])}</span>` : '';
  return `<span class="cl-wn">${esc(pname(e.who))}</span>${conf || '<span class="small muted">In the app</span>'}`;
}
function clRow(e, compact) {
  const c = e.client ? clientById(e.client) : null;
  const st = CL_STATUS[e.status];
  const eff = e.effective != null && fmtDate(e.effective) !== fmtDate(e.ts) && e.effective > S.clock ? `<span class="small muted">From ${fmtDate(e.effective)}</span>` : '';
  const whoTxt = e.who === 'system' ? 'System' : e.who && e.who.startsWith('hs:') ? e.who.slice(3) : pname(e.who);
  const whoSub = e.who === 'system' ? 'Automatic' : e.who && e.who.startsWith('hs:') ? 'in HubSpot' : 'In the app';
  return `<div class="cl-row${compact ? ' cmp' : ''}" data-act="cl-open" data-id="${e.id}" tabindex="0" role="button" aria-label="Details of ${esc(clWhat(e))}${c ? ' for ' + esc(c.name) : ''}">
    <span class="cl-2"><span>${fmtDate(e.ts)}</span><span class="small muted">${fmtTime(e.ts)}</span></span>
    ${compact ? '' : `<span class="cl-2"><span class="cl-cn">${c ? esc(c.name) : '<span class="muted">All clients</span>'}</span><span class="small muted">${e.ch ? esc(CHANNELS[e.ch].name) : '&nbsp;'}</span></span>`}
    <span class="cl-2"><b>${esc(clWhat(e))}</b><span class="cl-ov"><span class="muted">${fmtVal(e.old)}</span> → <span class="cl-new">${fmtVal(e.new)}</span></span></span>
    <span class="cl-2"><span>${esc(whoTxt)}</span><span class="small muted">${whoSub}</span></span>
    <span class="cl-st">${st ? `<span class="pp ${st[1]}">${st[0]}${e.status === 'scheduled' && e.effective != null ? ' ' + fmtDate(e.effective) : ''}</span>` : ''}</span>
    <span class="cl-act"><button class="btn sm" data-act="cl-open" data-id="${e.id}" tabindex="-1">View</button></span></div>`;
}
ACT['cl-open'] = (el, ev) => {
  const e = S.changelog.find(x => x.id === el.dataset.id); if (!e) return;
  const c = e.client ? clientById(e.client) : null; const st = CL_STATUS[e.status];
  const row = (l, v) => v ? `<div class="cl-dr"><span class="small muted">${l}</span><span>${v}</span></div>` : '';
  const whoTxt = e.who === 'system' ? 'System (automatic)' : e.who && e.who.startsWith('hs:') ? esc(e.who.slice(3)) + ' in HubSpot' : esc(pname(e.who)) + ' in the app';
  openModal({ title: `<span class="ap-overline fp-ov">${c ? esc(c.name) : 'All clients'}${e.ch ? ', ' + esc(CHANNELS[e.ch].name) : ''}</span><span class="fp-title">${esc(clWhat(e))}</span>`, drawer: true, label: 'Change details',
    body: `<div class="cl-dv"><div class="cl-dvo"><span class="small muted">Before</span><span>${fmtVal(e.old)}</span></div><div class="cl-dvn"><span class="small muted">After</span><b>${fmtVal(e.new)}</b></div></div>
      <div class="f"><label>Why</label>${e.note ? `<div class="cl-dwhy">${esc(e.note)}</div>` : '<div class="small muted">No reason recorded.</div>'}</div>
      <div class="f"><label>Details</label><div class="cl-dl">${row('When', fmtDT(e.ts))}${row('Who', whoTxt)}${e.confirmedBy && e.confirmedBy !== e.who ? row('Confirmed', (e.confirmedBy === 'auto' ? 'Applied automatically' : esc(pname(e.confirmedBy))) + (e.confirmedAt ? ', ' + fmtDT(e.confirmedAt) : '')) : ''}${row('Takes effect', e.effective != null ? fmtDate(e.effective) : '')}${row('Status', st ? `<span class="pp ${st[1]}">${st[0]}</span>` : 'Applied')}${row('Source', esc(e.source))}</div></div>
`,
    foot: `<div class="fp-foot">${c ? `<a class="btn" href="#client-${c.id}">${ic('building')}Open ${esc(c.name)}</a>` : ''}${e.setting && e.status !== 'restored' ? `<button class="btn" data-act="restore" data-id="${e.id}"${gate('Admin')}>${ic('restore')}Restore old value</button>` : ''}<span class="sp"></span><button class="btn primary" data-close>Close</button></div>`,
    onMount: m => m.classList.add('fp', 'cl-fp') });
};
document.addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.classList && ev.target.classList.contains('cl-row') && ev.target.dataset.act === 'cl-open') ACT['cl-open'](ev.target, ev); });
function changeTable(ents, compact) {
  if (!ents.length) return '<div class="sg-empty">No changes match</div>';
  const out = ents.map(e => clRow(e, compact)).join('');
  return `<div class="cl-list${compact ? ' cmp' : ''}"><div class="cl-row cl-h${compact ? ' cmp' : ''}" role="presentation"><span>When</span>${compact ? '' : '<span>Client</span>'}<span>Change</span><span>Who</span><span>Status</span><span></span></div>${out}</div>`;
}
ROUTES.changelog = () => {
  const F = UI.logF; if (F.period === undefined) Object.assign(F, { period: '', q: '' });
  const q = (F.q || '').trim().toLowerCase();
  const since = { today: tsOf(10), week: tsOf(4), month: tsOf(1) }[F.period];
  const ents = S.changelog.filter(e => (!F.source || e.source === F.source) && (!F.who || e.who === F.who) && (!F.type || e.level === F.type) && (!since || e.ts >= since) &&
    (!q || ((e.client && clientById(e.client) ? clientById(e.client).name : '') + ' ' + clWhat(e) + ' ' + (e.note || '') + ' ' + e.old + ' ' + e.new).toLowerCase().includes(q))).sort((a, b) => b.ts - a.ts);
  const whos = [...new Set(S.changelog.map(e => e.who))].filter(Boolean);
  const types = [...new Set(S.changelog.map(e => e.level))];
  return `${pageHead('Change log', 'Every change, with the old and new value, who made it and why. Nothing is overwritten.')}
  <div class="bc-bar"><div class="tabs" role="tablist" aria-label="Where the change came from">${[['', 'All'], ['App', 'App'], ['HubSpot', 'HubSpot'], ['System', 'System']].map(([k, l]) => `<button role="tab" aria-selected="${(F.source || '') === k}" data-act="lf-src" data-k="${k}">${l} <span class="bc-n">${S.changelog.filter(e => !k || e.source === k).length}</span></button>`).join('')}</div></div>
  <div class="al-f">
    ${sel([['', 'All change types']].concat(types.map(t => [t, LEVELS[t] || t])), F.type, 'data-chg="lf" data-k="type" aria-label="Change type"')}
    ${sel([['', 'Anyone']].concat(whos.map(w => [w, w === 'system' ? 'System' : w.startsWith('hs:') ? w.slice(3) + ' (HubSpot)' : pname(w)])), F.who, 'data-chg="lf" data-k="who" aria-label="Who"')}
    ${sel([['', 'Any time'], ['today', 'Today'], ['week', 'Last 7 days'], ['month', 'This month']], F.period, 'data-chg="lf" data-k="period" aria-label="When"')}
    <span class="sp"></span><span class="small muted">${ents.length} change${ents.length === 1 ? '' : 's'}</span>
    <button class="btn sm ghost" data-act="lf-csv">${ic('download')}Export CSV</button>
    <div class="search-s">${ic('search')}<input class="in" type="search" placeholder="Search client or note" aria-label="Search client or note" value="${esc(F.q || '')}" data-inp="lf-q"></div></div>
  ${changeTable(ents)}`;
};
ACT['lf-src'] = el => { UI.logF.source = el.dataset.k; render(); };
ACT['lf-csv'] = () => toast('Change log exported as CSV');
INP['lf-q'] = el => { UI.logF.q = el.value; const pos = el.selectionStart; render(); const i = document.querySelector('[data-inp="lf-q"]'); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch (e) { } } };
