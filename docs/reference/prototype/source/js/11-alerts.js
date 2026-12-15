/* ================= Alerts ================= */
const routeLabel = r => ({ immediate: '<span class="pill critx nodot">Immediate</span>', summary: '<span class="pill info nodot">9:00 summary</span>', dashboard: '<span class="pill grey nodot">Dashboard only</span>', off: '<span class="pill grey nodot">Off</span>', muted: '<span class="pill grey nodot">Muted</span>' })[r] || esc(r);
const sevPill = s => `<span class="pill ${s === 'pk' ? 'violet' : s}">${sevLabel(s)}</span>`;
ROUTES.alerts = () => {
  const F = UI.alertF; const all = alerts();
  const list = all.filter(a => (F.show === 'all' || a.status === F.show) && (!F.type || (a.type === F.type)) && (!F.sev || a.sev === F.sev) && (!F.client || a.client === F.client) && (!F.route || a.route === F.route));
  const ams = S.people.filter(p => p.am);
  const perAm = ams.map(p => ({ p, n: all.filter(a => a.owner === p.id && ['immediate', 'summary'].includes(a.route) && a.status === 'open').length, today: all.filter(a => a.owner === p.id && a.first >= tsOf(10)).length }));
  const types = [...new Set(all.map(a => a.type))];
  return `${pageHead('Alerts log', 'Every alert with its reference ID — open, known and closed — plus UAT tracking.', gateHint('Editor'))}
  <div class="kpis">
    <div class="kpi crit"><div class="l">Immediate</div><div class="v">${all.filter(a => a.route === 'immediate').length}</div><div class="d">posted straight away ${qm("Critical overspend, spend stopped, no data, spend with no budget, pending budget change, budget out of sync")}</div></div>
    <div class="kpi"><div class="l">In 9:00 summary</div><div class="v">${all.filter(a => a.route === 'summary').length}</div><div class="d">thread per AM</div></div>
    <div class="kpi"><div class="l">Marked known</div><div class="v">${all.filter(a => a.status === 'known').length}</div><div class="d">still open, muted in summaries</div></div>
    <div class="kpi ok"><div class="l">Closed</div><div class="v">${S.closedAlerts.length}</div><div class="d">auto or by a person</div></div>
  </div>
  <section class="card"><div class="filters" role="group" aria-label="Alert filters">
    <div class="seg" role="group" aria-label="Show">${[['open', 'Open'], ['known', 'Known'], ['all', 'All open + known']].map(([k, l]) => `<button data-act="af-show" data-k="${k}" aria-pressed="${F.show === k}">${l}</button>`).join('')}</div>
    ${sel([['', 'All types']].concat(types.map(t => [t, t === 'perf' ? 'Performance' : (ALERT_TYPES[t] || STATUS[t] || { name: t }).name || STATUS[t].label])), F.type, 'data-chg="af" data-k="type" aria-label="Type"')}
    ${sel([['', 'All severities'], ['critx', 'Critical'], ['crit', 'High'], ['pk', 'Budget'], ['warn', 'Medium'], ['info', 'Info']], F.sev, 'data-chg="af" data-k="sev" aria-label="Severity"')}
    ${sel([['', 'All clients']].concat(S.clients.map(c => [c.id, c.name])), F.client, 'data-chg="af" data-k="client" aria-label="Client"')}
    ${sel([['', 'All routing'], ['immediate', 'Immediate'], ['summary', '9:00 summary'], ['dashboard', 'Dashboard only'], ['muted', 'Muted']], F.route, 'data-chg="af" data-k="route" aria-label="Routing"')}
    <span class="sp"></span><span class="muted small">${list.length} alerts</span></div>
    <div class="scroll"><table class="t"><thead><tr><th>Ref</th><th>Type</th><th>Client</th><th>Channel</th><th>Severity</th><th>Detail</th><th>First seen</th><th>Routing</th><th>Owner</th><th></th></tr></thead><tbody>
    ${list.map(a => { const c = a.client ? clientById(a.client) : null; return `<tr class="${a.sev === 'critx' ? 'hl' : ''}"><td><span class="kbd">${esc(a.ref)}</span>${a.status === 'known' ? '<div class="xs muted">known</div>' : ''}</td><td class="nowrap b">${esc(a.typeName)}</td>
      <td class="nowrap">${c ? `<a class="cl-link" href="#client-${c.id}">${esc(c.name)}</a>` : a.acct ? '<span class="muted">Unmapped</span>' : '—'}</td><td>${a.ch ? chBadge(a.ch, false) : '<span class="muted">—</span>'}</td><td>${sevPill(a.sev)}</td>
      <td class="small" style="min-width:220px;max-width:340px">${esc(a.detail.length > 90 ? a.detail.slice(0, 88) + '…' : a.detail)}${a.detail.length > 90 ? qm(a.detail) : ''}</td><td class="nowrap">${fmtDate(a.first)}<div class="xs muted">${fmtAge(S.clock - a.first)} open</div></td><td>${routeLabel(a.route)}</td><td class="nowrap">${a.owner ? who(a.owner) : '<span class="muted">Unassigned</span>'}</td>
      <td class="nowrap">${a.type === 'pending' ? `<a class="btn sm" href="#pending">Review</a>` : a.type === 'unmapped' ? `<a class="btn sm" href="#clients">Map</a>` : a.type === 'resplit' ? `<button class="btn sm" data-act="open-planner" data-id="${a.client}" data-ch="${a.ch}">Re-split</button>` : a.type === 'sync' ? `<button class="btn sm" data-act="retry-sync" data-id="${a.client}"${gate('Editor')}>Retry</button>` :
        `${a.status === 'open' ? `<button class="btn sm ghost" data-act="al-known" data-key="${esc(a.key)}"${gate('Editor')}>Mark known</button>` : ''}<button class="btn sm" data-act="al-resolve" data-key="${esc(a.key)}"${gate('Editor')}>Resolve</button>`}</td></tr>`; }).join('') || '<tr><td colspan="10" class="empty">No alerts match</td></tr>'}
    </tbody></table></div></section>
  <details class="more" open style="margin-top:16px"><summary class="btn sm ghost">Closed history &amp; UAT tracking</summary><div class="grid2" style="margin-top:12px">
    <section class="card"><div class="card-h"><h3>UAT tracking · alerts per AM</h3><span class="tag sample">UAT</span></div><div class="card-b stack">
      ${perAm.map(x => `<div class="row nw"><span style="width:120px" class="nowrap">${esc(x.p.name)}</span><div class="pace ${x.n > 5 ? 'crit' : x.n > 3 ? 'warn' : ''}" style="flex:1;width:auto;height:10px"><div class="fill" style="width:${Math.min(100, x.n / 8 * 100)}%"></div><div class="tick" style="left:${5 / 8 * 100}%" title="~5 per day"></div></div><span class="tnum b" style="width:28px;text-align:right">${x.n}</span></div>`).join('')}
      <div class="note">${ic('info')}<span>Open alerts routed to each AM (Slack immediate + 9:00 summary). During UAT we track alerts per AM per day; if anyone gets more than ~5 a day, raise thresholds (Settings → Pacing thresholds / Size bands).</span></div></div></section>
    <section class="card"><div class="card-h"><h3>Closed history</h3><span class="muted small">${S.closedAlerts.length}</span></div>
      <div class="scroll"><table class="t"><thead><tr><th>Ref</th><th>Type</th><th>Client</th><th>Open</th><th>Closed</th><th>By</th></tr></thead><tbody>
      ${S.closedAlerts.map(a => `<tr><td><span class="kbd">${esc(a.ref)}</span></td><td class="nowrap">${esc(a.type.startsWith('perf') ? 'Performance' : (ALERT_TYPES[a.type] || STATUS[a.type] || { name: a.type }).name || STATUS[a.type].label)}</td><td class="nowrap">${esc(clientById(a.client).name)}${a.ch ? ' · ' + esc(CHANNELS[a.ch].name) : ''}</td><td class="nowrap">${fmtDate(a.first)}</td><td class="nowrap">${fmtDate(a.closed)}</td><td class="small">${esc(a.by)}</td></tr>`).join('')}
      </tbody></table></div></section></div></details>`;
};
CHG.af = el => { UI.alertF[el.dataset.k] = el.value; render(); };
ACT['af-show'] = el => { UI.alertF.show = el.dataset.k; render(); };
ACT['al-known'] = el => { S.alertState[el.dataset.key] = { status: 'known', by: S.user, at: S.clock }; bump(); render(); toast('Marked as known — stays open, left out of summaries'); };
ACT['al-resolve'] = el => {
  const a = alerts().find(x => x.key === el.dataset.key); if (!a) return;
  S.alertState[a.key] = { status: 'resolved', by: S.user, at: S.clock };
  if (a.type === 'extraend') { const x = a.line.extras.find(z => a.key.endsWith(z.id)); if (x) x.closedAck = true; }
  S.closedAlerts.unshift({ ref: a.ref, type: a.type === 'perf' ? 'perf-' + a.kpi : a.type, client: a.client, ch: a.ch, first: a.first, closed: S.clock, by: pname(S.user) + ' — resolved', sev: a.sev });
  logChange({ source: 'App', who: S.user, client: a.client, ch: a.ch, level: 'alert', old: a.ref + ' open', new: 'Resolved', status: 'applied', confirmedBy: S.user, confirmedAt: S.clock, alertName: a.typeName, alertDetail: a.detail });
  bump(); render(); toast('Resolved ' + esc(a.ref));
};
