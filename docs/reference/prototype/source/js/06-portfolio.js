/* ================= Portfolio ================= */
function lineFlags(l) {
  const c = clientById(l.client); const f = [];
  if (l.flighted) f.push(`<span class="flag bl" title="Flighted: ${esc(l.flights.map(x => x.name + ' ' + x.start + '–' + x.end).join(', '))}">${ic('flight')}</span>`);
  if (l.extras.some(x => !x.closed)) f.push(`<span class="flag pk" title="Extra on top of BAU: ${esc(l.extras.filter(x => !x.closed).map(x => x.name).join(', '))}">${ic('plus')}</span>`);
  if (c.split === 'Locked' || l.locked) f.push(`<span class="flag" title="${l.locked ? 'Channel locked (proposed)' : 'Channel split locked'}">${ic('lock')}</span>`);
  if (S.pending.some(p => p.client === c.id && p.changes.some(x => !x.ch || x.ch === l.ch))) f.push(`<span class="flag pk" title="Pending HubSpot change">${ic('inbox')}</span>`);
  if (l.resplit) f.push(`<span class="flag am" title="Re-split needed — old flights held">${ic('split')}</span>`);
  if (winners().some(w => w.line === l)) f.push(`<span class="flag am" title="Winner in Monday scan">${ic('trophy')}</span>`);
  return `<span class="row nw" style="gap:4px">${f.join('') || '<span class="muted">—</span>'}</span>`;
}

ROUTES.portfolio = () => {
  const clients = S.clients.filter(c => c.status !== 'Churned');
  const cps = clients.map(c => ({ c, cp: clientPacing(c) }));
  const attention = cps.filter(x => needsAttention(x.cp.status)).length;
  const budget = sum(clients.map(c => c.total)), spent = sum(cps.map(x => x.cp.spent)), expected = sum(cps.map(x => x.cp.expected)), forecast = sum(cps.map(x => x.cp.forecast));
  const al = alerts().filter(a => a.status === 'open');
  const imm = al.filter(a => a.route === 'immediate');
  const F = UI.f;
  let rows = Object.values(S.lines).filter(l => clientById(l.client).status !== 'Churned').map(pacing);
  rows = rows.filter(p => (!F.am || p.client.am === F.am) && (!F.ch || p.line.ch === F.ch) && (!F.st || (F.st === 'attention' ? needsAttention(p.status) : p.status === F.st)) && (!F.band || bandOf(p.client) === F.band) && (!F.q || (p.client.name + ' ' + CHANNELS[p.line.ch].name + ' ' + pname(p.client.am)).toLowerCase().includes(F.q.toLowerCase())));
  const sorters = { attention: (a, b) => STATUS[a.status].rank - STATUS[b.status].rank || Math.abs(b.variance) - Math.abs(a.variance), client: (a, b) => a.client.name.localeCompare(b.client.name), budget: (a, b) => a.budget - b.budget, spent: (a, b) => a.spent - b.spent, variance: (a, b) => (isFinite(a.variance) ? a.variance : 9) - (isFinite(b.variance) ? b.variance : 9), forecast: (a, b) => a.forecast / (a.pacingBudget || 1) - b.forecast / (b.pacingBudget || 1) };
  rows.sort((a, b) => sorters[F.sort](a, b) * F.dir);
  const th = (k, l, num) => `<th class="${num ? 'num' : ''}" aria-sort="${F.sort === k ? (F.dir > 0 ? 'ascending' : 'descending') : 'none'}"><button class="sort" data-act="sort" data-k="${k}">${l}${F.sort === k ? (F.dir > 0 ? ' ↑' : ' ↓') : ''}</button></th>`;
  const pend = S.pending;
  return `${pageHead('Portfolio', 'December 2026 · day 10 of 31 · figures to 9 Dec · all amounts AUD ex fees, ex GST', `<a class="btn" href="#slack">${ic('slack')}9:00 summary</a><a class="btn primary" href="#budgets">${ic('wallet')}Budgets</a>`)}
  <div class="kpis">
    <div class="kpi ${attention ? 'crit' : 'ok'}"><div class="l">Clients needing attention</div><div class="v">${attention}<span class="muted" style="font-size:15px"> / ${clients.length}</span></div><div class="d">${imm.length} immediate alert${imm.length === 1 ? '' : 's'} open</div></div>
    <div class="kpi"><div class="l">December budget</div><div class="v">${fmtMoney(budget)}</div><div class="d">${clients.length} clients · ${Object.keys(S.lines).length} channel lines</div></div>
    <div class="kpi"><div class="l">Spent to date</div><div class="v">${fmtMoney(spent)}</div><div class="d">${fmtPct(spent / budget)} of budget</div></div>
    <div class="kpi"><div class="l">Expected by now</div><div class="v">${fmtMoney(expected)}</div><div class="d">Flight-aware · ${fmtPct(spent / expected - 1, 1, true)} vs line</div></div>
    <div class="kpi ${forecast > budget * 1.02 ? 'warn' : ''}"><div class="l">Month-end forecast</div><div class="v">${fmtMoney(forecast)}</div><div class="d">${fmtPct(forecast / budget)} of budget · follows flight plans</div></div>
  </div>
  <div class="grid2" style="margin-bottom:16px">
    <section class="card"><div class="card-h"><h2>Open alerts</h2><span class="pill crit nodot">${al.length}</span><div class="sp"></div><a class="btn sm ghost" href="#alerts">View all ${ic('chev')}</a></div>
      <div class="card-b"><div class="strip">${al.slice(0, 6).map(alertTile).join('') || '<div class="muted">No open alerts</div>'}</div></div></section>
    <section class="card"><div class="card-h"><h2>Pending budget changes</h2>${coTag()}<span class="pill ${pend.length ? 'warn' : 'ok'} nodot">${pend.length}</span><div class="sp"></div><a class="btn sm ghost" href="#pending">Open inbox ${ic('chev')}</a></div>
      <div class="card-b"><div class="strip">${pend.map(pendingTile).join('') || '<div class="muted">Nothing waiting for confirmation</div>'}</div>
      <div class="note" style="margin-top:10px">${ic('info')}<span>Pacing keeps using the last confirmed, balanced budget until a person confirms. Every HubSpot-originated change needs confirmation.</span></div></div></section>
  </div>
  <section class="card">
    <div class="card-h"><h2>All clients × channels</h2><span class="muted small">${rows.length} lines</span><div class="sp"></div>
      <span class="legend"><span>${ic('flight')} flighted</span><span>${ic('plus')} Extra</span><span>${ic('lock')} split locked</span><span>${ic('inbox')} pending</span></span></div>
    <div class="filters" role="group" aria-label="Filters">
      <input class="in q" type="search" placeholder="Filter clients…" aria-label="Filter clients" value="${esc(F.q)}" data-inp="pf-q">
      ${sel([['', 'All AMs']].concat(S.people.filter(p => p.am).map(p => [p.id, p.name])), F.am, 'data-chg="pf" data-k="am" aria-label="Account manager"')}
      ${sel([['', 'All channels']].concat(CH_KEYS.map(k => [k, CHANNELS[k].name])), F.ch, 'data-chg="pf" data-k="ch" aria-label="Channel"')}
      ${sel([['', 'All statuses'], ['attention', 'Needs attention']].concat(Object.keys(STATUS).filter(k => k !== 'excluded').map(k => [k, STATUS[k].label])), F.st, 'data-chg="pf" data-k="st" aria-label="Status"')}
      ${sel([['', 'All size bands']].concat(S.bands.map(b => [b.id, b.name])), F.band, 'data-chg="pf" data-k="band" aria-label="Size band"')}
      ${(F.am || F.ch || F.st || F.band || F.q) ? '<button class="btn sm ghost" data-act="pf-clear">Clear</button>' : ''}
    </div>
    <div class="scroll"><table class="t" id="pf-table"><thead><tr>${th('client', 'Client')}<th>Channel</th><th>AM</th>${th('budget', 'Budget', 1)}${th('spent', 'Spent', 1)}<th>Pace <span class="muted" style="text-transform:none;letter-spacing:0">(tick = today)</span></th>${th('variance', 'vs line', 1)}${th('forecast', 'Forecast', 1)}${th('attention', 'Status')}<th>Flags</th></tr></thead>
    <tbody>${rows.map(p => `<tr class="click ${['critx'].includes(STATUS[p.status].cls) ? 'hl' : ''}" data-href="#client-${p.client.id}" tabindex="0" data-ch="${p.line.ch}">
      <td class="first nowrap"><a href="#client-${p.client.id}" data-act="go" data-href="#client-${p.client.id}" data-tab="${p.line.ch}" style="color:inherit;text-decoration:none">${esc(p.client.name)}</a> <span class="muted xs">${bandName(bandOf(p.client))}</span></td>
      <td>${chBadge(p.line.ch)}</td><td class="nowrap">${esc(pname(p.client.am))}</td>
      <td class="num">${fmtMoney(p.budget)}${p.line.resplit ? '<div class="xs muted">pacing on ' + fmtMoney(p.pacingBudget) + '</div>' : ''}</td><td class="num">${fmtMoney(p.spent)}</td>
      <td>${paceBar(p)}<div class="xs muted" style="margin-top:3px">${fmtPct(p.used)} used</div></td>
      <td class="num">${varCell(p)}</td><td class="num">${fmtMoney(p.forecast)}<div class="xs muted">${p.pacingBudget ? fmtPct(p.forecast / p.pacingBudget) : '—'}</div></td>
      <td>${statusPill(p.status)}</td><td>${lineFlags(p.line)}</td></tr>`).join('') || '<tr><td colspan="10" class="empty">No lines match these filters</td></tr>'}</tbody></table></div>
  </section>`;
};
function alertTile(a) {
  const c = a.client ? clientById(a.client) : null;
  const href = a.type === 'pending' ? '#pending' : a.type === 'unmapped' ? '#clients' : c ? '#client-' + c.id : '#alerts';
  const cls = { critx: 'crit', crit: 'crit', warn: 'warn', pk: 'pk', info: 'info' }[a.sev] || 'info';
  return `<a class="si ${cls}" href="${href}"><span class="ic">${ic(a.type === 'pending' || a.type === 'resplit' ? 'inbox' : a.type === 'unmapped' ? 'link' : a.type === 'nodata' ? 'db' : a.type === 'perf' ? 'target' : 'alert')}</span><span><span class="tt">${esc(a.typeName)} · ${c ? esc(c.name) : esc(a.acct ? a.acct.name : '')}${a.ch ? ' · ' + esc(CHANNELS[a.ch].name) : ''}</span><span class="ds"><span class="kbd">${esc(a.ref)}</span> ${a.route === 'immediate' ? 'Immediate' : a.route === 'summary' ? '9:00 summary' : a.route} · since ${fmtDate(a.first)}</span></span></a>`;
}
function pendingTile(p) {
  const c = clientById(p.client); const e = escalation(p);
  return `<a class="si pk" href="#pending"><span class="ic">${ic(p.kind === 'conflict' ? 'split' : 'hub')}</span><span><span class="tt">${esc(c.name)} · ${p.kind === 'conflict' ? 'Conflict (app vs HubSpot)' : 'HubSpot edit by ' + esc(p.hsUser)}</span><span class="ds">${p.changes.map(x => (x.level === 'total' ? 'Total' : CHANNELS[x.ch].name) + ' ' + fmtMoney(x.old) + ' → ' + fmtMoney(x.new)).join(' · ')}<br>${fmtAge(e.age)} old${e.escalated ? ' · escalated' + (e.repings ? ' · re-pinged ' + e.repings + '×' : '') : ''}</span></span></a>`;
}
CHG.pf = el => { UI.f[el.dataset.k] = el.value; render(); };
let pfT; INP['pf-q'] = el => { clearTimeout(pfT); pfT = setTimeout(() => { UI.f.q = el.value; render(); const i = $('[data-inp="pf-q"]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 200); };
ACT['pf-clear'] = () => { Object.assign(UI.f, { am: '', ch: '', st: '', band: '', q: '' }); render(); };
ACT['sort'] = el => { const k = el.dataset.k; if (UI.f.sort === k) UI.f.dir *= -1; else { UI.f.sort = k; UI.f.dir = 1; } render(); };
