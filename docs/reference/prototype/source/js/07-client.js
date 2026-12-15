/* ================= Client page ================= */
const ROs = [];
function observe(el, fn) { const ro = new ResizeObserver(() => fn()); ro.observe(el); ROs.push(ro); fn(); }
function cleanupObservers() { while (ROs.length) ROs.pop().disconnect(); }

function allocBar(c, lines) {
  const tot = c.total || 1;
  return `<div class="alloc" role="img" aria-label="Channel allocation">${lines.map(l => `<span style="width:${l.budget / tot * 100}%;background:${CHANNELS[l.ch].color}" title="${esc(CHANNELS[l.ch].name)} ${fmtMoney(l.budget)}"></span>`).join('')}</div>
  <div class="legend" style="margin-top:8px">${lines.map(l => `<span><i style="background:${CHANNELS[l.ch].color}"></i>${esc(CHANNELS[l.ch].name)} <b class="tnum">${fmtMoney(l.budget)}</b> <span class="muted">${fmtPct(l.budget / tot)}</span>${l.locked ? ' ' + ic('lock') : ''}</span>`).join('')}</div>`;
}
function flightList(l, compact) {
  const rows = [];
  if (l.flighted || l.flights.length > 1) l.flights.forEach(f => rows.push(`<li><b>${esc(f.name)}</b> <span class="muted">${f.start}–${f.end} Dec</span> · <span class="tnum">${fmtMoney(f.amount)}</span>${f.reason ? ` <span class="muted">— ${esc(compact ? shortReason(f.reason) : f.reason)}</span>` : ''}</li>`));
  else rows.push(`<li><b>BAU</b> <span class="muted">1–31 Dec, even spread</span> · <span class="tnum">${fmtMoney(l.bau)}</span>${l.rebase ? ` <span class="muted">— changed ${l.rebase.day} Dec (${fmtMoney(l.rebase.old)} → ${fmtMoney(l.bau)}); earlier spend kept, remainder spread</span>` : ''}</li>`);
  l.extras.forEach(x => rows.push(`<li><span class="tag co" style="margin-right:4px">Extra</span><b>${esc(x.name)}</b> <span class="muted">${x.start}–${x.end} Dec</span> · <span class="tnum">+${fmtMoney(x.amount)}</span>${x.closed ? ` <span class="pill grey nodot">Ended · ${fmtMoney(x.closed.unspent)} unspent${x.closed.separated ? '' : ' (combined)'}</span>` : ''}${x.reason ? ` <span class="muted">— ${esc(compact ? shortReason(x.reason) : x.reason)}</span>` : ''}</li>`));
  if (l.resplit) rows.push(`<li class="note warn" style="margin-top:6px">${ic('split')}<span>Channel budget changed to ${fmtMoney(l.resplit.to)} by ${esc(pname(l.resplit.who))} — flights still sum to ${fmtMoney(sum(l.flights.map(f => f.amount)))}. Old flights held for pacing; AM pinged to re-split.</span></li>`);
  return `<ul class="notes-list" style="list-style:none;padding:0">${rows.join('')}</ul>`;
}

ROUTES.client = id => {
  const c = clientById(id);
  if (!c) return `<div class="empty">Client not found. <a href="#board">Back to the board</a></div>`;
  const lines = clientLines(c.id);
  const cs = clientSummary(c);
  const ch = UI.clientTab[c.id] && lineOf(c.id, UI.clientTab[c.id]) ? UI.clientTab[c.id] : (cs.worst ? cs.worst.line.ch : lines[0].ch);
  const l = lineOf(c.id, ch);
  let tab = (UI.clientTab2 || {})[c.id] || 'pp'; if (tab === 'pacing' || tab === 'plan') tab = 'pp';
  const pend = S.pending.filter(p => p.client === c.id);
  if (tab === 'pp') afterRender.push(() => { const el = $('#pchart'); if (el) observe(el, () => drawChannelChart(el, l)); });
  const chPick = `<div class="ch-pick" role="group" aria-label="Channel">${lines.map(x => `<button class="btn sm ${x.ch === ch ? 'primary' : ''}" data-act="ctab" data-id="${c.id}" data-tab="${x.ch}" aria-pressed="${x.ch === ch}">${esc(CHANNELS[x.ch].name)}</button>`).join('')}</div>`;
  let body = '';
  if (tab === 'pp') body = clientPlanPacingTab(c, lines, l);
  else if (tab === 'campaigns') body = clientCampaignsTab(c, lines, l, chPick);
  else if (tab === 'kpis') body = clientKpisTab(c, lines, l, chPick);
  else if (tab === 'settings') body = clientSettingsTab(c, lines);
  else body = clientActivityTab(c, lines, l);
  const ps = lines.filter(x => x.include).map(pacing);
  const sx = { c, ps };
  const spT = sum(ps.map(p => p.spent)), exT = sum(ps.map(p => p.expected)), fcT = sum(ps.map(p => p.forecast));
  const ovv = exT > 0 ? spT / exT - 1 : null; const oc = ovCat(ovv);
  const issues = [];
  pend.forEach(p => issues.push(`<li>A big budget change in HubSpot is waiting for confirmation. Pacing uses the current budget until then. <a class="ap-link" href="#client-${c.id}" data-act="bc-review" data-id="${p.id}">Confirm</a></li>`));
  if (c.hsSync === 'failed') issues.push(`<li>The last budget change couldn’t be written to HubSpot, so HubSpot shows an old amount. Pacing uses the app’s budget. <a class="ap-link" href="#client-${c.id}" data-act="retry-sync" data-id="${c.id}"${gate('Editor')}>Retry HubSpot write</a></li>`);
  lines.filter(x => x.resplit).forEach(x => issues.push(`<li>${esc(CHANNELS[x.ch].name)} budget changed mid-month, so its flights no longer add up. Pacing uses the old flights until they’re re-split. <a class="ap-link" href="#client-${c.id}" data-act="open-planner" data-id="${c.id}" data-ch="${x.ch}" data-job="spread">Re-spread</a></li>`));
  const bc = breachCount(sx); const bl = breachList(sx);
  const hasK = ps.some(p => kpisOn(p.line)) || Object.keys((S.overallTargets || {})[c.id] || {}).length;
  const mc = (label, main, sub, free) => `<div class="card ap-metric cs-m"><div class="ap-metric-label">${label}</div><div class="cs-main">${main}</div><div class="small muted cs-sub${free ? ' cs-free' : ''}"${free ? '' : ` title="${esc(sub.replace(/<[^>]*>/g, ''))}"`}>${sub}</div></div>`;
  return `<div class="crumb"><a href="#board">Pacing board</a> / ${esc(c.name)}</div>
  <div class="cl-head"><div class="cl-id"><div class="ap-overline">Client</div>
      <div class="cl-title"><h1>${esc(c.name)}</h1>${clientPacePill(sx)}${clAlertPill(c)}</div>
      <div class="cl-meta small">${esc(pname(c.am))}<span class="dotsep">·</span>${bandName(bandOf(c))} band<span class="ap-badge cm-p">${ic(c.split === 'Locked' ? 'lock' : 'unlock')}${c.split} split</span>${c.pilot ? '<span class="ap-badge cm-p">Pilot client</span>' : ''}<a class="ap-link cm-hs" href="#client-${c.id}" data-act="hs-open" data-id="${c.id}">HubSpot #${esc(c.hs)} ${ic('ext')}</a></div></div>
    <div class="cl-btns"><button class="btn" data-act="open-planner" data-id="${c.id}" data-ch="${ch}">${ic('flight')}Flight planner</button><button class="btn primary" data-act="edit-budget" data-id="${c.id}"${gate('Editor')}>${ic('edit')}Edit budget</button></div></div>
  ${issues.length ? `<div class="ap-alert ap-alert--warning cl-alert" role="status">${ic('alert')}<div>${issues.length === 1 ? `<p class="ap-alert-body">${issues[0].slice(4, -5)}</p>` : `<p class="ap-alert-title">${issues.length} things need attention</p><ul>${issues.slice(0, 3).join('')}</ul>`}</div></div>` : ''}
  <div class="cl-sum">
    ${mc('Spent / budget', `<span class="ap-metric-value">${fmtMoney(spT)}</span> <span class="muted cs-of">/ ${fmtMoney(c.total)}</span>`, 'Month to date')}
    ${mc('Overall pace', pill(oc, (oc === 'on' ? 'On track' : PWORD[oc]) + ' ' + pctTxt(ovv), paceTip(exT, spT)), `Expected by today ${fmtMoney(exT)}`)}
    ${(() => { const diff = fcT - c.total; const pctF = c.total ? fcT / c.total : 0; const tol = c.total * .05;
      const sub = diff > tol ? `<span class="fc-bad">${ic('alert')}Heading ${fmtK(diff)} over budget by 31 Dec</span>` : diff < -tol ? `<span class="fc-under">Heading to underspend by ${fmtK(-diff)} by 31 Dec</span>` : `On track to spend ${fmtPct(pctF)} by 31 Dec`;
      return mc(`Month-end forecast ${qm('If spend continues at the recent rate and follows the flight plan.')}`, `<span class="ap-metric-value">${fmtK(fcT)}</span> <span class="muted cs-of">of ${fmtMoney(c.total)}</span>`, sub, true); })()}
    ${(() => { const mk = mainKpiCard(c, sx); return mc(mk.label, mk.value, mk.sub + (mk.more ? '<br>' + mk.more : ''), true); })()}
  </div>
  <section class="card"><div class="tabs" role="tablist" aria-label="Client sections">${[['pp', 'Plan & pacing', 'calendar-stats'], ['campaigns', 'Campaigns', 'layout-grid'], ['kpis', 'KPIs', 'target'], ['activity', 'Activity', 'history'], ['settings', 'Settings', 'cog']].map(([k, lb, i]) => `<button role="tab" aria-selected="${tab === k}" data-act="ctab2" data-id="${c.id}" data-k="${k}">${ic(i)}${lb}${k === 'activity' ? clAlertCount(c) : ''}</button>`).join('')}</div>
    <div class="card-b">${body}</div></section>`;
};
ACT['ctab2'] = el => { UI.clientTab2 = UI.clientTab2 || {}; UI.clientTab2[el.dataset.id] = el.dataset.k; render(); };
function clientPlanTabOld(c, lines, l) {
  const p = pacing(l); const ly = layers(l); const sumCh = sum(lines.map(x => x.budget));
  const pct = d => ((d - 1) / 31 * 100).toFixed(3) + '%', w = (a, b) => ((b - a + 1) / 31 * 100).toFixed(3) + '%';
  const lanes = lines.map(x => {
    const hasX = x.extras.length > 0;
    const rowsX = []; const xRow = x.extras.map(e => { let r = 0; while ((rowsX[r] || []).some(o => !(o.end < e.start || o.start > e.end))) r++; (rowsX[r] = rowsX[r] || []).push(e); return r; });
    const nR = rowsX.length;
    const blocks = (x.flighted || x.flights.length > 1 ? x.flights : [{ start: 1, end: 31, name: 'BAU', amount: x.bau, reason: x.rebase ? 'Changed ' + x.rebase.day + ' Dec: ' + fmtMoney(x.rebase.old) + ' → ' + fmtMoney(x.bau) : 'Even spread' }])
      .map(f => `<div class="lane-blk" style="left:${pct(f.start)};width:${w(f.start, f.end)}${hasX ? ';bottom:' + (4 + nR * 17) + 'px' : ''}" title="${esc(f.name)} · ${f.start}–${f.end} Dec · ${fmtMoney(f.amount)}${f.reason ? ' — ' + esc(f.reason) : ''}"><b>${esc(f.name)}</b> ${fmtK(f.amount)}</div>`).join('');
    const xs = x.extras.map((e, ei) => `<div class="lane-blk x ${e.closed ? 'closed' : ''}" style="left:${pct(e.start)};width:${w(e.start, e.end)};bottom:${3 + xRow[ei] * 17}px" title="Extra: ${esc(e.name)} · ${e.start}–${e.end} Dec · +${fmtMoney(e.amount)}${e.closed ? ' · ended, ' + fmtMoney(e.closed.unspent) + ' unspent' : ''}${e.reason ? ' — ' + esc(e.reason) : ''}">+ ${esc(e.name)} ${fmtK(e.amount)}${e.closed ? ' · ended' : ''}</div>`).join('');
    return `<div class="lane"><div class="row nw" style="justify-content:space-between">${chBadge(x.ch, false)}<span class="tnum small b">${fmtK(x.budget)}</span>${x.resplit ? `<span class="flag am" title="Re-split needed">${ic('split')}</span>` : ''}</div><div class="lane-track" style="height:${40 + (hasX ? nR * 17 : 0)}px">${blocks}${xs}<div class="lane-today" style="left:${pct(TODAY)}" title="Today"></div></div></div>`;
  }).join('');
  return `<div class="grid2 wl" style="gap:24px;margin-bottom:22px">
    <div><div class="row" style="margin-bottom:8px"><span class="lbl">Monthly total · fixed cap ${qm('Client total is a fixed cap agreed with the client. Channels must add up to it; flights add up to their channel.')}</span><span class="sp"></span><span class="pill ${Math.abs(sumCh - c.total) < .5 ? 'ok' : 'crit'}">${Math.abs(sumCh - c.total) < .5 ? 'Balanced' : 'Channels ' + fmtMoney(sumCh)}</span></div>
      <div style="font-size:28px;font-weight:700" class="tnum">${fmtMoney(c.total)}</div>${allocBar(c, lines)}</div>
    <div><div class="lbl" style="margin-bottom:8px">Month to date</div><dl class="kv"><dt>Spent</dt><dd class="tnum">${fmtMoney(sum(lines.map(x => pacing(x).spent)))}</dd><dt>Expected</dt><dd class="tnum">${fmtMoney(sum(lines.map(x => pacing(x).expected)))}</dd><dt>Forecast</dt><dd class="tnum">${fmtMoney(sum(lines.map(x => pacing(x).forecast)))} <span class="muted">${fmtPct(sum(lines.map(x => pacing(x).forecast)) / c.total)}</span></dd></dl></div></div>
  <div style="margin-bottom:22px"><div class="row" style="margin-bottom:8px"><h3>December plan</h3>${qm('One lane per channel. Blue blocks are BAU flights; pink strips are Extras on top of BAU. Hover a block for its reason.')}<span class="sp"></span><button class="btn sm ghost" data-act="open-planner" data-id="${c.id}" data-ch="${l.ch}">${ic('edit')}Edit plan</button></div>
    <div class="lanes">${lanes}<div class="lane-days"><span></span><div style="position:relative;height:14px">${[1, 8, 15, 22, 31].map(d => `<span style="position:absolute;left:${((d - .5) / 31 * 100).toFixed(2)}%;transform:translateX(-50%)">${d}${d === 31 ? ' Dec' : ''}</span>`).join('')}</div></div></div></div>
  <div><div class="seg ch-seg" role="group" aria-label="Channel for the pacing chart" style="margin-bottom:var(--space-4)">${lines.map(x => `<button data-act="ctab" data-id="${c.id}" data-tab="${x.ch}" aria-pressed="${x.ch === l.ch}">${chBadge(x.ch)}</button>`).join('')}</div><div class="row" style="margin-bottom:8px"><h3>Pacing · ${esc(CHANNELS[l.ch].name)}</h3><span class="sc ${CAT_META[CAT(p.status)].cls}">${ic(CAT_META[CAT(p.status)].icon)}${esc(STATUS[p.status].label)} ${isFinite(p.variance) && p.expected ? fmtPct(p.variance, 0, true) : ''}</span>${qm('Expected spend follows the flight plan (stacked BAU + Extras). Forecast = recent pace vs plan, applied to the rest of the plan.')}<span class="sp"></span>
      <span class="legend"><span><i style="background:var(--brand-tint);border:1px solid var(--border)"></i>Expected (BAU)</span>${l.extras.length ? '<span><i style="background:var(--gold-tint);border:1px solid var(--gold)"></i>Extra</span>' : ''}<span><i style="background:var(--ink-muted);height:2px"></i>Expected line</span><span><i style="background:var(--coral)"></i>Actual</span><span><i style="background:var(--gold);height:2px"></i>Forecast</span></span></div>
    <div class="chart" id="pchart" role="img" aria-label="Pacing chart"></div>
    ${l.extras.length ? `<div class="scroll" style="margin-top:12px"><table class="t"><thead><tr><th>Layer</th><th>Dates</th><th class="num">Planned</th><th class="num">Expected</th><th class="num">Actual</th><th>State</th></tr></thead><tbody>${ly.map(z => `<tr><td class="first">${z.kind === 'bau' ? esc(z.name) : '<span class="tag co">Extra</span> ' + esc(z.name)}</td><td class="nowrap small">${z.kind === 'bau' ? '1–31 Dec' : z.x.start + '–' + z.x.end + ' Dec'}</td><td class="num">${fmtMoney(z.budget)}</td><td class="num">${fmtMoney(z.expected)}</td><td class="num">${z.kind === 'extra' && z.x.closed ? fmtMoney(z.x.closed.spent) : z.actual == null ? '<span class="muted">combined</span>' : fmtMoney(z.actual)}</td><td>${z.status === 'closed' ? `<span class="pill grey nodot">Ended · ${fmtMoney(z.x.closed.unspent)} unspent</span>` : z.status === 'combined' ? '<span class="pill info nodot">Combined line</span>' : statusPill(z.status)}</td></tr>`).join('')}</tbody></table></div>` : ''}</div>`;
}
ACT['ctab'] = el => { UI.clientTab[el.dataset.id] = el.dataset.tab; if (el.dataset.tab === 'activity') { UI.clientTab2 = UI.clientTab2 || {}; UI.clientTab2[el.dataset.id] = 'activity'; } render(); };

function channelPanel(c, l) {
  const p = pacing(l); const C = CHANNELS[l.ch];
  const ly = layers(l);
  const sg = suggestions(l);
  const stale = p.status === 'nodata';
  return `<div class="stack-lg">
  ${stale ? `<div class="note crit">${ic('db')}<span><b>No data for 9 Dec.</b> Windsor.ai returned no rows for this account. Figures below are to ${p.lastDay} Dec and are <b>out of date</b>. Alert ${esc(alerts().find(a => a.key === 'nodata|' + l.id)?.ref || '')} raised immediately.</span></div>` : ''}
  <div class="kpis" style="margin:0">
    <div class="kpi ${STATUS[p.status].cls === 'ok' ? 'ok' : STATUS[p.status].cls === 'warn' ? 'warn' : 'crit'}"><div class="l">Status</div><div class="v" style="font-size:18px">${STATUS[p.status].label}</div><div class="d">${isFinite(p.variance) ? fmtPct(p.variance, 1, true) + ' vs expected' : '—'}</div></div>
    <div class="kpi"><div class="l">Budget</div><div class="v">${fmtMoney(l.budget)}</div><div class="d">${l.resplit ? 'pacing on held flights ' + fmtMoney(p.pacingBudget) : l.extras.some(x => x.closed) ? 'pacing on ' + fmtMoney(p.pacingBudget) + ' (ended Extra closed)' : l.extras.length ? 'BAU + Extras' : 'monthly'}</div></div>
    <div class="kpi"><div class="l">Spent${stale ? ' (to ' + p.lastDay + ' Dec)' : ''}</div><div class="v">${fmtMoney(p.spent)}</div><div class="d">${fmtPct(p.used)} used · yday ${p.yday == null ? 'no data' : fmtMoney(p.yday)}</div></div>
    <div class="kpi"><div class="l">Expected by now</div><div class="v">${fmtMoney(p.expected)}</div><div class="d">flight-aware plan</div></div>
    <div class="kpi"><div class="l">Forecast</div><div class="v">${fmtMoney(p.forecast)}</div><div class="d">${fmtPct(p.forecast / (p.pacingBudget || 1))} · straight-line would be ${fmtMoney(p.straight)}</div></div>
  </div>
  <div><div class="row" style="margin-bottom:8px"><h3>Pacing</h3><span class="muted small">cumulative spend, ${C.name}</span><span class="sp"></span>
    <span class="legend"><span><i style="background:var(--brand-tint);border:1px solid var(--border)"></i>Expected BAU</span>${l.extras.length ? '<span><i style="background:var(--gold-tint);border:1px solid var(--gold)"></i>Expected Extra (stacked)</span>' : ''}<span><i style="background:var(--coral)"></i>Actual</span><span><i style="background:var(--gold);height:2px"></i>Forecast (dotted, follows plan)</span></span></div>
    <div class="chart" id="pchart" role="img" aria-label="Pacing chart for ${esc(C.name)}: expected vs actual cumulative spend"></div></div>
  ${l.extras.length ? `<div><div class="row" style="margin-bottom:8px"><h3>Layers</h3>${coTag()}<span class="muted small">Status is judged on the combined line; each layer shown for context</span></div>
    <div class="scroll"><table class="t"><thead><tr><th>Layer</th><th>Dates</th><th class="num">Planned</th><th class="num">Expected by now</th><th class="num">Actual</th><th class="num">vs line</th><th>State</th></tr></thead><tbody>
    ${ly.map(x => `<tr><td class="first">${x.kind === 'bau' ? 'BAU' + (x.name !== 'BAU' ? ' <span class="muted small">+ unlinked Extras</span>' : '') : '<span class="tag co">Extra</span> ' + esc(x.name)}</td><td class="nowrap">${x.kind === 'bau' ? '1–31 Dec' : x.x.start + '–' + x.x.end + ' Dec'}</td>
      <td class="num">${fmtMoney(x.budget)}</td><td class="num">${fmtMoney(x.expected)}</td>
      <td class="num">${x.kind === 'extra' && x.x.closed ? fmtMoney(x.x.closed.spent) + (x.x.closed.separated ? '' : ' <span class="muted xs">combined</span>') : x.actual == null ? '<span class="muted">not separated</span>' : fmtMoney(x.actual)}</td>
      <td class="num">${x.variance == null ? '—' : fmtPct(x.variance, 0, true)}</td>
      <td>${x.status === 'closed' ? `<span class="pill grey nodot">Ended ${x.x.end} Dec · ${fmtMoney(x.x.closed.unspent)} underspent</span>` : x.status === 'combined' ? '<span class="pill info nodot">Combined line</span>' : statusPill(x.status)}</td></tr>`).join('')}
    <tr><td class="first">Combined line</td><td>1–31 Dec</td><td class="num">${fmtMoney(l.budget)}</td><td class="num">${fmtMoney(p.expected)}</td><td class="num">${fmtMoney(p.spent)}</td><td class="num">${varCell(p)}</td><td>${statusPill(p.status)}</td></tr>
    </tbody></table></div>
    ${l.extras.some(x => x.closed) ? `<div class="note" style="margin-top:8px">${ic('info')}<span>Unspent Extra money is treated as <b>unspent</b>, not rolled into the normal budget. After an Extra ends, pacing for the rest of the month is judged against BAU (plus running Extras) — the shortfall isn’t carried forward. Without linked campaigns the shortfall is the <b>combined</b> figure: spend above the BAU and other Extras’ plan during the Extra’s dates.</span></div>` : ''}</div>` : ''}
  <div><div class="row" style="margin-bottom:8px"><h3>Plan</h3><span class="muted small">flights, Extras and the reasons behind them</span><span class="sp"></span><button class="btn sm" data-act="open-planner" data-id="${c.id}" data-ch="${l.ch}">${ic('flight')}Open flight planner</button></div>${flightList(l, false)}</div>
  <div><div class="row" style="margin-bottom:8px"><h3>KPIs vs targets</h3><span class="muted small">7-day window to ${p.lastDay} Dec · alert when &gt;20% worse ${val('consecDays', c.id, l.ch)} days in a row</span><span class="sp"></span><a class="btn sm ghost" href="#performance">Edit targets ${ic('chev')}</a></div>${kpiTiles(l)}</div>
  <div><div class="row" style="margin-bottom:8px"><h3>Campaigns</h3><span class="muted small">Levels: ${C.levels.join(' → ')} · budgets at ${esc(C.budgetAt)}</span>${C.tbc ? `<span class="tag prop">${esc(C.tbc)}</span>` : ''}<span class="sp"></span>
    ${sg.needed != null ? `<span class="small">Daily needed: <b class="tnum">${fmtMoney(sg.needed)}</b> <span class="muted">vs current ${fmtMoney(sg.currentTotal)}/day · follows plan</span></span>` : `<span class="muted small">${esc(sg.note)}</span>`}
    <button class="btn sm ghost" data-act="tree-all" data-id="${l.id}">Expand all</button></div>
    ${campaignTree(l)}
    <div class="note" style="margin-top:8px">${ic('info')}<span>Suggested budgets are for staff to apply in the ad platform — this tool is read-only and never changes anything in ad platforms. Daily needed = remaining budget spread over the days left following the flight plan; the difference from current active budgets is shared in proportion to their current budgets (rounded to $${val('roundTo', c.id, l.ch)}). Lifetime budgets: remaining ÷ days left in flight.</span></div></div>
  </div>`;
}

function budgetCell(l, n) {
  if (n.sharedWith) return `<span class="muted small">Shared with “${esc(n.sharedWith)}”</span>`;
  if (!n.budgetHolder) return '<span class="muted">—</span>';
  const where = l.ch === 'meta' ? (n.level === 0 ? 'CBO / Advantage+' : 'Ad set (ABO)') : (CHANNELS[l.ch].levels[n.level] || '') + ' level';
  const type = n.budgetType === 'lifetime' ? 'Lifetime' : n.sharedName ? 'Shared · ' + n.sharedName : 'Daily';
  const amt = n.budgetType === 'lifetime' ? fmtMoney(n.lifetimeBudget) : fmtMoney(n.currentBudget) + '<span class="muted xs">/day</span>';
  return `${n.status === 'Paused' ? '<span class="muted">' + amt + '</span>' : amt}<div class="xs muted">${esc(type)} · ${esc(where)}</div>`;
}
function kpiTiles(l) {
  const pe = perfEval(l);
  if (!kpisOn(l)) return `<div class="note">${ic('info')}<span><b>Pacing only</b> — no KPIs switched on for this client + channel, so only pacing alerts apply (SOW default). <a href="#performance">Set up KPIs</a></span></div>`;
  return `<div class="kpis" style="margin:0;grid-template-columns:repeat(auto-fit,minmax(150px,1fr))">${Object.values(pe).filter(x => x.state !== 'off').map(x => {
    const K = KPIS[x.k]; const cls = x.state === 'breach' ? 'crit' : x.state === 'watch' ? 'warn' : x.state === 'ok' ? 'ok' : '';
    return `<div class="kpi ${cls}"><div class="l">${K.name}${x.cfg.main ? ' <span class="tag sow">Main</span>' : ''}</div><div class="v" style="font-size:19px">${K.fmt(x.cur)}</div>
      <div class="d">${x.cfg.target == null ? 'Baseline only' : 'Target ' + K.fmt(x.cfg.target)} · 4-wk ${K.fmt(x.baseline)}</div>
      <div class="d" style="margin-top:4px">${x.state === 'breach' ? '<span class="pill crit">Alert · ' + x.N + ' days</span>' : x.state === 'watch' ? '<span class="pill warn">Watching · 1 of ' + x.N + '</span>' : x.state === 'low' ? '<span class="pill grey">Low volume</span>' : '<span class="pill ok">Within threshold</span>'}</div></div>`;
  }).join('')}</div>`;
}

function campaignTree(l) {
  const C = CHANNELS[l.ch]; const sg = suggestions(l); const wins = winnerIds();
  const rows = [];
  const ecom = clientById(l.client).kind === 'ecom';
  const kpiOf = m => ({ ctr: m.impr ? m.clicks / m.impr : NaN, cpa: m.conv ? m.spend / m.conv : NaN, roas: ecom && m.spend ? m.value / m.spend : NaN });
  const walk = (n, depth) => {
    const kids = n.children || []; const open = UI.expanded.has(n.id); const k = kpiOf(n.m);
    const s = sg.perHolder[n.id];
    rows.push(`<tr class="${depth ? 'sub' : ''}"><td class="nm" style="padding-left:${12 + depth * 20}px">${kids.length ? `<button class="tw" data-act="tree" data-id="${n.id}" aria-expanded="${open}" aria-label="${open ? 'Collapse' : 'Expand'} ${esc(n.name)}">${ic('chev')}</button>` : '<span style="display:inline-block;width:26px"></span>'}<span class="lvl">${esc(C.levels[n.level] || '')}</span>${esc(n.name)} ${wins.has(n.id) ? '<span class="win" title="Winner — Monday scan 7 Dec">★ Winner</span>' : ''}</td>
      <td class="num">${fmtMoney(n.m.spend)}</td><td class="num">${fmtNum(n.m.impr)}</td><td class="num">${fmtNum(n.m.clicks)}</td><td class="num">${fmtPct(k.ctr, 2)}</td><td class="num">${fmtNum(n.m.conv)}</td><td class="num">${isFinite(k.cpa) ? fmtMoney(k.cpa, { cents: k.cpa < 100 }) : '—'}</td><td class="num">${isFinite(k.roas) && k.roas ? k.roas.toFixed(2) + '×' : '—'}</td>
      <td><span class="pill ${n.status === 'Active' ? (l.special === 'stopped' ? 'warn' : 'ok') : 'grey'}">${n.status === 'Active' && l.special === 'stopped' ? 'Active · no delivery 9 Dec' : n.status}</span></td>
      <td class="num">${budgetCell(l, n)}</td>
      <td class="num">${s ? `<b>${fmtMoney(s.value)}</b><span class="muted xs">/day</span>${s.lifetime ? '<div class="xs muted">to finish lifetime</div>' : (n.currentBudget ? `<div class="xs" style="color:${s.value > n.currentBudget ? 'var(--ok-ink)' : s.value < n.currentBudget ? 'var(--warn-ink)' : 'var(--muted)'}">${s.value === n.currentBudget ? 'no change' : fmtMoney(s.value - n.currentBudget, { sign: true })}</div>` : '')}` : '<span class="muted">—</span>'}</td></tr>`);
    if (open) kids.forEach(ch => walk(ch, depth + 1));
  };
  l.tree.forEach(n => walk(n, 0));
  const tot = { spend: sum(l.tree.map(n => n.m.spend)), impr: sum(l.tree.map(n => n.m.impr)), clicks: sum(l.tree.map(n => n.m.clicks)), conv: sum(l.tree.map(n => n.m.conv)), value: sum(l.tree.map(n => n.m.value)) };
  const tk = kpiOf(tot);
  return `<div class="scroll"><table class="t tree"><thead><tr><th>${esc(C.levels.join(' / '))}</th><th class="num">Spend MTD</th><th class="num">Impr.</th><th class="num">Clicks</th><th class="num">CTR</th><th class="num">Conv.</th><th class="num">CPA</th><th class="num">ROAS</th><th>Status</th><th class="num" title="Read-only — set in the ad platform">Platform budget <span style="text-transform:none;letter-spacing:0;font-weight:500">(set in platform)</span></th><th class="num">Suggested daily</th></tr></thead>
  <tbody>${rows.join('')}<tr><td class="first">Total</td><td class="num b">${fmtMoney(tot.spend)}</td><td class="num">${fmtNum(tot.impr)}</td><td class="num">${fmtNum(tot.clicks)}</td><td class="num">${fmtPct(tk.ctr, 2)}</td><td class="num">${fmtNum(tot.conv)}</td><td class="num">${isFinite(tk.cpa) ? fmtMoney(tk.cpa, { cents: tk.cpa < 100 }) : '—'}</td><td class="num">${isFinite(tk.roas) && tk.roas ? tk.roas.toFixed(2) + '×' : '—'}</td><td></td><td class="num">${fmtMoney(sg.currentTotal || 0)}<span class="muted xs">/day</span></td><td class="num">${sg.needed != null ? '<b>' + fmtMoney(sg.needed) + '</b><span class="muted xs">/day</span>' : '—'}</td></tr>
  <tr><td colspan="11" class="small" style="background:var(--surface-2)">${sg.needed != null ? `Active daily budgets total <b class="tnum">${fmtMoney(sg.currentTotal || 0)}</b>/day vs <b class="tnum">${fmtMoney(sg.needed)}</b>/day needed to land on plan <span class="muted">(${sg.currentTotal ? fmtPct(sg.needed / sg.currentTotal - 1, 0, true) : '—'})</span>` : 'No budget suggestion for this status'} · <span class="muted">Budgets are read-only here — set in the ad platform. No per-campaign budget entry in the app.</span></td></tr></tbody></table></div>`;
}
ACT['tree'] = el => { const id = el.dataset.id; UI.expanded.has(id) ? UI.expanded.delete(id) : UI.expanded.add(id); render(); const b = $(`[data-act="tree"][data-id="${CSS.escape(id)}"]`); if (b) b.focus(); };
ACT['tree-all'] = el => { const l = S.lines[el.dataset.id]; const ids = []; const w = n => { if (n.children && n.children.length) { ids.push(n.id); n.children.forEach(w); } }; l.tree.forEach(w); const allOpen = ids.every(i => UI.expanded.has(i)); ids.forEach(i => allOpen ? UI.expanded.delete(i) : UI.expanded.add(i)); render(); };

function clientActivity(c) {
  const ents = S.changelog.filter(e => e.client === c.id).sort((a, b) => b.ts - a.ts);
  return `<div class="stack"><div class="muted small">Every budget, flight, Extra, mapping and settings change for ${esc(c.name)} — with the reason given. Visible to everyone.</div>${changeTable(ents, true)}</div>`;
}

/* ----- pacing chart ----- */
function drawPacingChart(el, l) {
  if (!l) return;
  const p = pacing(l); const ly = layers(l);
  const W = Math.max(280, el.clientWidth), H = el.clientHeight || 280;
  const m = { l: 56, r: 14, t: 26, b: 30 };
  const iw = W - m.l - m.r, ih = H - m.t - m.b;
  const maxY = Math.max(p.expCum[30], p.fcCum.length ? p.fcCum[p.fcCum.length - 1] : 0, p.actCum[p.actCum.length - 1] || 0, l.budget) * 1.06 || 1;
  const x = d => m.l + (d - .5) / MONTH_DAYS * iw, y = v => m.t + ih - v / maxY * ih;
  const pts = (arr, off = 1) => arr.map((v, i) => `${x(i + off).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  /* stacked expected: BAU base + each Extra */
  let base = p.bauCum.slice();
  /* bauCum includes rebase; extras stacked using effective plan */
  const bands = [];
  bands.push({ lo: p.bauCum.map(() => 0), hi: base.slice(), col: 'var(--brand-tint)', name: 'BAU' });
  let accum = base.slice();
  l.extras.forEach((xx, i) => { let s = 0; const cum = []; for (let d = 1; d <= MONTH_DAYS; d++) { s += extraEff(xx, d); cum.push(s); } const hi = accum.map((v, j) => v + cum[j]); bands.push({ lo: accum, hi, col: 'var(--gold-tint)', stroke: 'var(--gold)', name: xx.name }); accum = hi; });
  const area = b => `<polygon points="${pts(b.hi)} ${b.lo.map((v, i) => `${x(i + 1).toFixed(1)},${y(v).toFixed(1)}`).reverse().join(' ')}" fill="${b.col}" ${b.stroke ? `stroke="${b.stroke}" stroke-width="1"` : ''}/>`;
  const ticks = []; const step = maxY > 40000 ? 10000 : maxY > 16000 ? 5000 : maxY > 6000 ? 2000 : maxY > 2500 ? 1000 : 500;
  for (let v = 0; v <= maxY; v += step) ticks.push(v);
  const xt = [1, 5, 10, 15, 20, 25, 31];
  const sepBau = ly.find(z => z.kind === 'extra' && z.separated);
  let bauAct = null;
  if (sepBau) { let s = 0; bauAct = []; for (let d = 1; d <= p.lastDay; d++) { let lk = 0; l.extras.forEach(xx => { if (xx.campaigns.length && d >= xx.start && d <= xx.end) xx.campaigns.forEach(cid => { lk += (l.campDaily[cid] || [])[d - 1] || 0; }); }); s += (l.daily[d - 1] || 0) - lk; bauAct.push(s); } }
  const flightMarks = (l.flighted ? l.flights.slice(1).map(f => f.start) : []).concat(l.extras.flatMap(xx => [xx.start > 1 ? xx.start : null, xx.end < 31 ? xx.end + 1 : null]).filter(Boolean));
  el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true">
    <g class="axis">${ticks.map(v => `<line class="gridl" x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}"/><text x="${m.l - 8}" y="${y(v) + 4}" text-anchor="end">${fmtK(v)}</text>`).join('')}
    ${xt.map(d => `<text x="${x(d)}" y="${H - 8}" text-anchor="middle">${d} Dec</text>`).join('')}</g>
    ${bands.map(area).join('')}
    ${[...new Set(flightMarks)].map(d => `<line x1="${x(d - .5)}" x2="${x(d - .5)}" y1="${m.t}" y2="${m.t + ih}" stroke="var(--border-2)" stroke-dasharray="2 3"/>`).join('')}
    ${l.flighted ? l.flights.map(f => `<text x="${x((f.start + f.end) / 2)}" y="${m.t - 8}" text-anchor="middle" font-size="10.5" fill="var(--muted)" font-family="var(--font-sans)">${esc(f.name.length > 22 && (f.end - f.start) < 9 ? f.name.slice(0, 12) + '…' : f.name)}</text>`).join('') : ''}
    <polyline points="${pts(accum)}" fill="none" stroke="var(--ink-muted)" stroke-width="1.5" stroke-dasharray="5 4"/>
    <line x1="${x(TODAY - .5)}" x2="${x(TODAY - .5)}" y1="${m.t}" y2="${m.t + ih}" stroke="var(--brand-ink)" stroke-width="1.5"/>
    <text x="${x(TODAY - .5) + 4}" y="${m.t + 12}" font-size="11" fill="var(--brand-ink)" font-weight="600" font-family="var(--font-sans)">Today</text>
    <line x1="${x(DATA_DAY)}" x2="${x(DATA_DAY)}" y1="${m.t}" y2="${m.t + ih}" stroke="transparent"/>
    ${l.budget ? `<line x1="${m.l}" x2="${W - m.r}" y1="${y(l.budget)}" y2="${y(l.budget)}" stroke="var(--muted)" stroke-dasharray="6 4" opacity=".6"/><text x="${m.l + 6}" y="${y(l.budget) - 5}" text-anchor="start" font-size="11" fill="var(--muted)" font-family="var(--font-sans)">Budget ${fmtMoney(l.budget)}</text>` : ''}
    ${p.fcCum.length ? `<polyline points="${x(p.lastDay)},${y(p.spent)} ${pts(p.fcCum, p.lastDay + 1)}" fill="none" stroke="var(--gold)" stroke-width="2.5" stroke-dasharray="2 4" stroke-linecap="round"/>` : ''}
    ${bauAct ? `<polyline points="${pts(bauAct)}" fill="none" stroke="var(--warn)" stroke-width="2"/>` : ''}
    <polyline points="${pts(p.actCum)}" fill="none" stroke="var(--coral)" stroke-width="2.5" stroke-linejoin="round"/>
    ${p.actCum.map((v, i) => `<circle cx="${x(i + 1)}" cy="${y(v)}" r="2.5" fill="var(--coral)"/>`).join('')}
    <rect x="${m.l}" y="${m.t}" width="${iw}" height="${ih}" fill="transparent" class="hit"/>
  </svg><div class="tip" hidden></div>`;
  const svg = el.querySelector('svg'), tip = el.querySelector('.tip');
  svg.addEventListener('mousemove', ev => {
    const r = svg.getBoundingClientRect(); const d = clamp(Math.round((ev.clientX - r.left - m.l) / iw * MONTH_DAYS + .5), 1, 31);
    const a = d <= p.lastDay ? p.actCum[d - 1] : null; const f = d > p.lastDay ? p.fcCum[d - p.lastDay - 1] : null;
    tip.hidden = false; tip.style.left = x(d) + 'px'; tip.style.top = y(Math.max(accum[d - 1], a || f || 0)) + 'px';
    tip.innerHTML = `<b>${d} Dec</b><br>Expected ${fmtMoney(accum[d - 1])}${l.extras.length ? ` <span style="opacity:.7">(BAU ${fmtMoney(p.bauCum[d - 1])})</span>` : ''}<br>${a != null ? 'Actual ' + fmtMoney(a) : f != null ? 'Forecast ' + fmtMoney(f) : ''}`;
  });
  svg.addEventListener('mouseleave', () => { tip.hidden = true; });
}
