/* ================= Slack preview ================= */
const dashLink = (h, t = 'View in dashboard') => val('dashLinks') ? ` <a class="sl-link" href="${h}">${t} ›</a>` : '';
const mention = id => S.testMode ? `<b>${esc(pname(id))}</b>` : `<span class="mention">@${esc(pname(id))}</span>`;
const pacingCh = () => S.testMode ? '#pacing-test' : val('pacingChannel');
const budgetCh = () => S.testMode ? '#pacing-test' : val('budgetChannel');
const BOT = { name: 'Pacing Bot', av: 'PB', col: '#1d6fd6', app: true };
function slackLine(p) {
  const s = statusLine(p);
  const cls = STATUS[p.status].cls;
  return `<li><span style="color:${cls === 'ok' ? '#2eb67d' : cls === 'warn' ? '#e8a400' : '#e01e5a'}">●</span> ${esc(s)}${dashLink('#client-' + p.client.id, 'more in the app')}</li>`;
}
function buildSlack() {
  const msgs = { pacing: [], budget: [] };
  const add = (ch, m) => msgs[ch].push(Object.assign({ id: uid('sm') }, BOT, m));
  const al = alerts();
  /* immediate pacing alerts */
  al.filter(a => a.route === 'immediate' && ['cover', 'stopped', 'nodata', 'nobudget'].includes(a.type)).forEach(a => {
    const p = pacing(a.line);
    add('pacing', { ts: a.first, color: a.sev === 'info' ? 'info' : 'crit', html: `<p><b>${esc(a.typeName)}</b> · <span class="kbd">${esc(a.ref)}</span> ${a.owner ? mention(a.owner) : ''}</p><div class="att crit"><p>${esc(statusLine(p))}</p><p style="color:#616061">${esc(a.detail)}</p>${dashLink('#client-' + a.client)}</div>` });
  });
  /* Monday 7 Dec summary with winners in threads */
  const ams = S.people.filter(p => p.am);
  const wins = winners();
  add('pacing', { ts: tsOf(7, 9, 0), html: `<p><b>Pacing summary · Mon 7 Dec</b> · data to 6 Dec</p><p>Weekly winners scan ran (last 14 days, brand campaigns excluded): <b>${wins.length}</b> winners across ${new Set(wins.map(w => w.client.id)).size} clients — see your thread.</p>`,
    thread: val('winnersThreads') ? ams.map(am => { const ws = wins.filter(w => w.client.am === am.id); return ws.length ? { who: BOT, ts: tsOf(7, 9, 1), html: `<p>${mention(am.id)} ★ Winners this week</p><ul>${ws.slice(0, 6).map(w => `<li>${esc(w.client.name)} · ${esc(CHANNELS[w.line.ch].name)} · ${esc(w.level)} “${esc(w.node.name)}” — ${KPIS[w.kpi].name} ${KPIS[w.kpi].fmt(w.value)}, +${fmtPct(w.uplift, 0)} ${esc(w.peer.startsWith('vs') ? w.peer : 'vs ' + w.peer)} · ${fmtNum(w.conv)} conv</li>`).join('')}</ul>${dashLink('#winners')}` } : null; }).filter(Boolean) : [], tid: 'sum-mon' });
  /* Today 9:00 summary */
  const ps = Object.values(S.lines).filter(l => l.include && clientById(l.client).status !== 'Churned').map(pacing);
  const att = ps.filter(p => needsAttention(p.status) && !al.some(a => a.key === p.status + '|' + p.line.id && a.status === 'known'));
  const since = tsOf(9, 9, 0);
  const confirmed = S.slackEvents.filter(e => e.kind === 'confirmed' && e.ts >= since);
  const ended = Object.values(S.lines).flatMap(l => l.extras.filter(x => x.closed).map(x => ({ l, x })));
  const pendN = S.pending.length;
  const sumHtml = `<p><b>Pacing summary · ${dowOf(tsOf(TODAY))} ${TODAY} Dec</b> · data to 9 Dec · loaded 6:04 am</p>
    <p><b>${new Set(att.map(p => p.client.id)).size}</b> clients need attention · <b>${ps.length - att.length}</b> lines on track · ${al.filter(a => a.route === 'immediate').length} immediate alerts open</p>
    ${confirmed.length ? `<div class="att ok"><p><b>Budget changes confirmed since last summary</b></p><ul>${confirmed.map(e => `<li>${esc(clientById(e.client).name)} · ${e.changes.map(x => (x.level === 'total' ? 'Total' : CHANNELS[x.ch].name) + ' ' + fmtMoney(x.old) + ' → ' + fmtMoney(x.new)).join(', ')} · ${e.source === 'HubSpot' ? 'from HubSpot, ' : ''}confirmed by ${esc(pname(e.who && e.who.startsWith('hs:') ? S.user : e.who))}${e.why ? ' — “' + esc(e.why) + '”' : ''}</li>`).join('')}</ul></div>` : ''}
    ${ended.filter(z => z.x.closed.at >= tsOf(TODAY - 4)).map(z => `<div class="att info"><p>Extra “${esc(z.x.name)}” ended · ${esc(clientById(z.l.client).name)} · ${esc(CHANNELS[z.l.ch].name)} · <b>${fmtMoney(z.x.closed.unspent)} underspent</b>${z.x.closed.separated ? '' : ' (combined)'} · not rolled into the normal budget${dashLink('#client-' + z.l.client, 'more in the app')}</p></div>`).join('')}
    ${pendN ? `<p>${pendN} budget change${pendN > 1 ? 's' : ''} waiting for confirmation in ${esc(budgetCh())}${dashLink('#pending', 'Review')}</p>` : ''}
    ${S.accounts.some(a => !a.client && !a.ignored) ? `<p>Unmapped accounts: ${S.accounts.filter(a => !a.client && !a.ignored).map(a => esc(a.name)).join(', ')}${dashLink('#clients', 'Map')}</p>` : ''}
    ${dashLink('#portfolio', 'Open portfolio')}`;
  const thread = val('amThreads') ? ams.map(am => {
    const mine = att.filter(p => p.client.am === am.id).sort((a, b) => STATUS[a.status].rank - STATUS[b.status].rank);
    const perf = al.filter(a => a.type === 'perf' && a.owner === am.id && a.status === 'open');
    const resplit = al.filter(a => a.type === 'resplit' && a.owner === am.id);
    const onT = ps.filter(p => p.client.am === am.id && !needsAttention(p.status)).length;
    return { who: BOT, ts: tsOf(TODAY, 9, 1), html: `<p>${mention(am.id)} — your clients (${onT} lines on track)</p>${mine.length ? `<ul>${mine.map(slackLine).join('')}</ul>` : '<p>Nothing needs attention.</p>'}
      ${perf.length ? `<p><b>Performance</b></p><ul>${perf.map(a => `<li>${esc(clientById(a.client).name)} · ${esc(CHANNELS[a.ch].name)} · ${esc(a.detail)} <span class="kbd">${esc(a.ref)}</span></li>`).join('')}</ul>` : ''}
      ${resplit.length ? `<p><b>Re-split needed</b></p><ul>${resplit.map(a => `<li>${esc(clientById(a.client).name)} · ${esc(CHANNELS[a.ch].name)} — ${esc(a.detail)}${dashLink('#client-' + a.client, 'Re-split in app')}</li>`).join('')}</ul>` : ''}` };
  }) : [];
  add('pacing', { ts: tsOf(TODAY, 9, 0), html: sumHtml + `<p class="xs" style="color:#616061">Live preview — regenerated from current app state</p>`, thread, tid: 'sum-today' });
  /* budget channel: pending, escalations, re-pings, resolutions */
  S.pending.concat(S.pendingHistory).forEach(p => {
    const c = clientById(p.client); const e = escalation(p); const end = p.resolvedAt || Infinity;
    const pr = pendingProposal(p);
    const chg = p.changes.map(x => `${x.level === 'total' ? 'Client total' : CHANNELS[x.ch].name} ${fmtMoney(x.old)} → <b>${fmtMoney(x.new)}</b>${x.app != null ? ` (app: ${fmtMoney(x.app)} by ${esc(pname(p.appUser))})` : ''}`).join('<br>');
    add('budget', { ts: p.detected, color: 'warn', html: `<p><b>Big budget change in HubSpot needs confirmation</b> · <span class="kbd">${esc(p.ref)}</span> ${mention(c.am)}</p>
      <div class="att warn"><p><b>${esc(c.name)}</b> · changed in HubSpot by ${esc(p.hsUser)}</p><p>${chg}</p><p style="color:#616061">Pacing keeps the current budget until an Editor confirms or keeps it.</p>${dashLink('#pending', 'Confirm in app')}</div>` });
    e.events.filter(ev => ev.ts < end && ev.ts <= S.clock).forEach(ev => {
      if (ev.kind === 'escalated') add('budget', { ts: ev.ts, color: 'crit', html: `<p><b>Escalation</b> · <span class="kbd">${esc(p.ref)}</span> still unconfirmed after ${val('escalateAfter')} h — ${val('escContacts').map(mention).join(' ')} please make sure an Editor confirms or rejects. ${mention(c.am)}${dashLink('#pending')}</p>` });
      if (ev.kind === 'reping') add('budget', { ts: ev.ts, color: 'crit', html: `<p><b>Re-ping ${ev.n}×</b> · <span class="kbd">${esc(p.ref)}</span> · ${esc(c.name)} budget change open for ${fmtAge(ev.ts - p.detected)}. ${val('escContacts').map(mention).join(' ')} ${mention(c.am)}${dashLink('#pending')}</p>` });
    });
    if (p.resolvedAt) add('budget', { ts: p.resolvedAt, color: p.outcome === 'rejected' ? 'crit' : 'ok', html: `<p><span class="kbd">${esc(p.ref)}</span> ${p.outcome === 'rejected' ? '<b>Kept the current budget</b>, HubSpot set back' : '<b>Confirmed</b>' + (p.outcome === 'scheduled' ? ' (scheduled)' : '') + ' — will be listed in the 9:00 summary'} by ${esc(pname(p.by))}${p.why ? ': “' + esc(p.why) + '”' : ''}</p>` });
  });
  S.clients.filter(c => c.hsSync === 'failed').forEach(c => add('budget', { ts: c.hsLast, color: 'crit', html: `<p><b>Budget out of sync</b> · <span class="kbd">${esc(S.alertRefs['sync|' + c.id] || alertRef('sync|' + c.id, 'sync'))}</span> ${mention(c.am)}</p><div class="att crit"><p>${esc(c.name)} — HubSpot write failed: ${esc(c.hsError)}</p><p style="color:#616061">Pacing uses the last confirmed app value.</p>${dashLink('#client-' + c.id)}</div>` }));
  S.slackEvents.filter(e => e.kind === 'hs-auto').forEach(e => add('budget', { ts: e.ts, color: 'info', html: `<p><b>FYI</b> · ${esc(clientById(e.client).name)} budget changed in HubSpot by ${esc(e.who)} and applied automatically (under the big-change threshold). ${mention(clientById(e.client).am)}</p><div class="att info"><p>${e.changes.map(x => `${x.level === 'total' ? 'Monthly budget' : CHANNELS[x.ch].name} ${fmtMoney(x.old)} → <b>${fmtMoney(x.new)}</b>`).join('<br>')}</p>${dashLink('#client-' + e.client, 'Open client')}</div>` }));
  S.slackEvents.filter(e => e.kind === 'sync-ok').forEach(e => add('budget', { ts: e.ts, color: 'ok', html: `<p>HubSpot write succeeded · ${esc(clientById(e.client).name)} back in sync.</p>` }));
  Object.values(S.lines).filter(l => l.resplit).forEach(l => add('budget', { ts: l.resplit.at, color: 'warn', html: `<p><b>Re-split needed</b> · <span class="kbd">${esc(S.alertRefs['resplit|' + l.id] || alertRef('resplit|' + l.id, 'resplit'))}</span> ${mention(clientById(l.client).am)}</p><div class="att warn"><p>${esc(clientById(l.client).name)} · ${esc(CHANNELS[l.ch].name)} budget changed ${fmtMoney(l.resplit.from)} → ${fmtMoney(l.resplit.to)} (BAU) mid-month. Flights still sum to ${fmtMoney(sum(l.flights.map(f => f.amount)))} — old flights held for pacing until you re-split.</p>${dashLink('#client-' + l.client, 'Re-split in app')}</div>` }));
  return msgs;
}
function renderMsg(m) {
  const open = UI.openThreads.has(m.tid);
  return `<div class="msg ${m.eph ? 'eph' : ''}"><div class="av" style="background:${m.col || '#1d6fd6'}">${esc(m.av || 'PB')}</div><div style="min-width:0;flex:1">
    ${m.eph ? '<div class="only">Only visible to you</div>' : ''}<div><span class="who">${esc(m.name)}</span>${m.app ? '<span class="sl-app">APP</span>' : ''}<span class="tm">${fmtTime(m.ts)}</span></div>
    <div class="tx">${m.html}</div>
    ${m.thread && m.thread.length ? `<button class="thread" data-act="sl-thread" data-id="${m.tid}" aria-expanded="${open}">${ic('chevd')} ${m.thread.length} ${m.thread.length === 1 ? 'reply' : 'replies'} ${open ? '· hide' : ''}</button>${open ? `<div class="replies">${m.thread.map(r => `<div class="msg"><div class="av" style="background:#1d6fd6;width:28px;height:28px;font-size:11px">PB</div><div style="min-width:0;flex:1"><div><span class="who">Pacing Bot</span><span class="sl-app">APP</span><span class="tm">${fmtTime(r.ts)}</span></div><div class="tx">${r.html}</div></div></div>`).join('')}</div>` : ''}` : ''}
  </div></div>`;
}
ROUTES.slack = () => {
  const view = UI.slackView || 'vs';
  const vtabs = `<div class="tabs" role="tablist" aria-label="Slack views" style="padding:0;margin-bottom:16px"><button role="tab" aria-selected="${view === 'vs'}" data-act="sl-view" data-k="vs">New vs current</button><button role="tab" aria-selected="${view === 'live'}" data-act="sl-view" data-k="live">Live channels &amp; commands</button></div>`;
  if (view === 'vs') return pageHead('Slack preview', 'What the team gets each morning — today versus the new tool.') + vtabs + slackVs();
  return pageHead('Slack preview', `Live preview from current app state · ${esc(pacingCh())} and ${esc(budgetCh())}`, `<span class="small muted">Demo clock: ${clockLabel()}</span>`) + vtabs + slackLive();
};
function slackLive() {
  const msgs = buildSlack();
  const chKey = UI.slackCh;
  const list = msgs[chKey].filter(m => m.ts <= Math.max(S.clock, tsOf(TODAY, 9, 2))).sort((a, b) => a.ts - b.ts);
  const feed = []; let lastDay = null;
  list.forEach(m => { const d = Math.floor(m.ts / DAY_MIN); if (d !== lastDay) { feed.push(`<div class="sl-day">${dowOf(m.ts)} ${fmtDate(m.ts)}</div>`); lastDay = d; } feed.push(renderMsg(m)); });
  UI.slackLocal.filter(m => m.ch === chKey).forEach(m => feed.push(renderMsg(m)));
  const bdg = { pacing: msgs.pacing.filter(m => m.ts >= tsOf(TODAY)).length, budget: msgs.budget.filter(m => m.ts >= tsOf(TODAY) && m.ts <= S.clock).length };
  afterRender.push(() => { const f = $('.sl-feed'); if (f) f.scrollTop = f.scrollHeight; });
  return `${S.cutoff ? `<div class="note crit" style="margin-bottom:12px">${ic('power')}<span>Emergency cut-off active — the bot is paused and posts nothing.</span></div>` : ''}
  <div class="slack"><nav class="sl-side" aria-label="Slack channels"><div class="sl-ws">Aperitif</div><h5>Channels</h5>
    <button class="${chKey === 'pacing' ? 'on' : ''}" data-act="sl-ch" data-ch="pacing"># ${esc(pacingCh().replace('#', ''))}${bdg.pacing ? `<span class="bdg">${bdg.pacing}</span>` : ''}</button>
    <button class="${chKey === 'budget' ? 'on' : ''}" data-act="sl-ch" data-ch="budget"># ${esc(budgetCh().replace('#', ''))}${bdg.budget ? `<span class="bdg">${bdg.budget}</span>` : ''}</button>
    <h5>Apps</h5><button disabled># Pacing Bot</button></nav>
  <div class="sl-main"><div class="sl-head"># ${esc((chKey === 'pacing' ? pacingCh() : budgetCh()).replace('#', ''))}<span style="font-weight:400;font-size:13px;color:#616061">${chKey === 'pacing' ? '9:00 summary, AM threads, immediate pacing alerts' : 'Budget changes: pending, escalations, reminders, HubSpot errors and FYIs'}</span></div>
    <div class="sl-feed" aria-live="polite">${feed.join('')}</div>
    <div class="sl-cmd"><form data-form="slack-cmd" autocomplete="off"><input id="sl-in" placeholder="Message #${esc((chKey === 'pacing' ? pacingCh() : budgetCh()).replace('#', ''))} — try /pacing" aria-label="Slack command"><button class="btn sm primary" aria-label="Send">${ic('send')}</button></form>
      <div class="hint">${['/pacing', '/pacing kettle', '/pacing priya', '/performance', '/pacing refresh larder', '/pacing ask which clients are overspending?', '/updatebudget kettle 50000'].map(c => `<button type="button" data-act="sl-try" data-c="${esc(c)}">${esc(c)}</button>`).join('')}</div></div></div></div>`;
};
ACT['sl-view'] = el => { UI.slackView = el.dataset.k; render(); };
ACT['sl-ch'] = el => { UI.slackCh = el.dataset.ch; render(); };
ACT['sl-thread'] = el => { const id = el.dataset.id; UI.openThreads.has(id) ? UI.openThreads.delete(id) : UI.openThreads.add(id); render(); };
ACT['sl-try'] = el => { const i = $('#sl-in'); i.value = el.dataset.c; runCmd(el.dataset.c); };
SUB['slack-cmd'] = f => { const v = $('#sl-in', f).value.trim(); if (v) runCmd(v); };

function lev(a, b) { const m = a.length, n = b.length; const d = Array.from({ length: m + 1 }, (_, i) => [i]); for (let j = 1; j <= n; j++) d[0][j] = j; for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[m][n]; }
function fuzzy(q, items, name) {
  const n = s => s.toLowerCase().replace(/[^a-z0-9 ]/g, '');
  const qq = n(q); if (!qq) return null;
  let best = null, bs = 99;
  items.forEach(it => { const nm = n(name(it)); let s = 99;
    if (nm.includes(qq)) s = 0; else nm.split(' ').forEach(w => { s = Math.min(s, lev(qq, w.slice(0, Math.max(qq.length, 3))), lev(qq, w)); });
    if (s < bs) { bs = s; best = it; } });
  return bs <= 2 ? best : null;
}
function runCmd(raw) {
  const user = { name: pname(S.user), av: initials(pname(S.user)), col: avColor(S.user) };
  const push = html => { UI.slackLocal.push(Object.assign({ id: uid('l'), ch: UI.slackCh, ts: S.clock, eph: true }, BOT, { html })); };
  UI.slackLocal.push(Object.assign({ id: uid('l'), ch: UI.slackCh, ts: S.clock }, user, { html: `<code>${esc(raw)}</code>` }));
  const parts = raw.trim().split(/\s+/); const cmd = parts[0].toLowerCase(); const rest = parts.slice(1).join(' ');
  const ps = Object.values(S.lines).filter(l => l.include).map(pacing).sort((a, b) => STATUS[a.status].rank - STATUS[b.status].rank);
  const listFor = arr => `<ul>${arr.map(slackLine).join('')}</ul>`;
  if (S.cutoff) push('The pacing bot is paused (emergency cut-off). An Admin can resume it in System health.');
  else if (cmd === '/updatebudget') push(`Sorry — budgets can’t be changed from Slack. That’s deliberate: budget changes need the extra friction of the app (balanced channels, effective date, retype for big changes, full change log). ${dashLink('#budgets', 'Edit budgets in the app')}`);
  else if (cmd === '/pacing' || cmd === '/performance') {
    const perfMode = cmd === '/performance';
    const sub = parts[1] ? parts[1].toLowerCase() : '';
    if (!perfMode && sub === 'ask') {
      if (!val('askOn')) push('<code>/pacing ask</code> is turned off in Settings → AI.');
      else if (S.ai.spendToday >= val('aiCap')) push(`AI daily spend cap reached (A$${val('aiCap')}). Try again tomorrow or use <code>/pacing</code>.`);
      else { S.ai.spendToday = round(S.ai.spendToday + .04, 2); S.ai.queries++;
        const q = parts.slice(2).join(' ').toLowerCase();
        const over = ps.filter(p => ['cover', 'over'].includes(p.status)), under = ps.filter(p => ['under', 'cunder', 'stopped'].includes(p.status));
        let ans;
        if (/under|behind|slow/.test(q)) ans = `${under.length} lines are behind plan. Biggest gap: ${esc(under.sort((a, b) => a.variance - b.variance)[0] ? statusLine(under[0]) : '—')}. Expected by now ${fmtMoney(under[0] ? under[0].expected : 0)}, spent ${fmtMoney(under[0] ? under[0].spent : 0)}.`;
        else if (/extra|launch|flight/.test(q)) { const xs = Object.values(S.lines).flatMap(l => l.extras.map(x => ({ l, x }))); ans = `${xs.length} Extras this month. ` + xs.map(z => `${esc(clientById(z.l.client).name)} ${esc(CHANNELS[z.l.ch].name)}: “${esc(z.x.name)}” ${fmtMoney(z.x.amount)} ${z.x.start}–${z.x.end} Dec${z.x.closed ? ` (ended, ${fmtMoney(z.x.closed.unspent)} underspent)` : ''}`).join('; ') + '.'; }
        else ans = `${over.length} lines are ahead of plan: ` + over.map(p => `${esc(p.client.name)} ${esc(CHANNELS[p.line.ch].name)} ${fmtPct(p.variance, 0, true)} (forecast ${fmtMoney(p.forecast)} of ${fmtMoney(p.pacingBudget)})`).join('; ') + '. Kettle & Co Meta is the only critical overspend.';
        push(`<p>${ans}</p><p style="color:#2eb67d;font-size:12px"><b>✓ figures checked</b> by code against the pacing tables · read-only · ${esc(val('aiModel'))} · A$${S.ai.spendToday.toFixed(2)} of A$${val('aiCap')} today</p>`); }
    } else if (!perfMode && sub === 'refresh') {
      const c = fuzzy(parts.slice(2).join(' '), S.clients, c => c.name);
      if (!c) push('Which client? Try <code>/pacing refresh larder</code>.');
      else { const ls = clientLines(c.id); const R = rng(hash(c.id + S.clock));
        push(`<p>Refreshed <b>${esc(c.name)}</b> (limit ${val('refreshLimit')} client at a time). <b>Today so far</b> — shown separately, may be up to 6 h old:</p><ul>${ls.map(l => { const p = pacing(l); const td = p.plan[TODAY - 1] * (.25 + R() * .2) * (l.special === 'stopped' ? 0 : 1); return `<li>${esc(CHANNELS[l.ch].name)}: ${fmtMoney(td)} today (as of ${fmtTime(S.clock - 120 - Math.floor(R() * 200))}) · month to 9 Dec ${fmtMoney(p.spent)}</li>`; }).join('')}</ul><p style="color:#616061">Pacing status still uses complete days only.</p>`); }
    } else {
      const amM = sub ? fuzzy(rest, S.people.filter(p => p.am), p => p.name) : null;
      const cM = sub && !amM ? fuzzy(rest, S.clients, c => c.name) : null;
      const pick = amM ? ps.filter(p => p.client.am === amM.id) : cM ? ps.filter(p => p.client.id === cM.id) : ps;
      const title = amM ? esc(amM.name) + '’s clients' : cM ? esc(cM.name) : 'All clients — attention first';
      if (sub && !amM && !cM) push(`No client or manager matches “${esc(rest)}”. Try a client (e.g. <code>/pacing saltbush</code>) or a manager (<code>/pacing mia</code>).`);
      else if (perfMode) {
        const rows = pick.map(p => ({ p, pe: Object.values(perfEval(p.line)).filter(x => x.state === 'breach' || x.state === 'watch' || (cM && x.cfg.main)) })).filter(r => r.pe.length);
        push(`<p><b>Performance · ${title}</b></p>${rows.length ? `<ul>${rows.map(r => `<li>${esc(r.p.client.name)} · ${esc(CHANNELS[r.p.line.ch].name)} · ${r.pe.map(x => `${KPIS[x.k].name} ${KPIS[x.k].fmt(x.cur)} vs ${x.cfg.target == null ? '4-wk avg ' + KPIS[x.k].fmt(x.baseline) : 'target ' + KPIS[x.k].fmt(x.cfg.target)} — ${x.state === 'breach' ? 'alert' : x.state === 'watch' ? 'watching' : 'ok'}`).join('; ')}</li>`).join('')}</ul>` : '<p>No performance alerts.</p>'}${dashLink('#performance')}`);
      } else {
        const attn = pick.filter(p => needsAttention(p.status)); const ok = pick.filter(p => !needsAttention(p.status));
        push(`<p><b>Pacing · ${title}</b> · data to 9 Dec</p>${attn.length ? listFor(attn.slice(0, 12)) : '<p>Nothing needs attention.</p>'}${attn.length > 12 ? `<p>…and ${attn.length - 12} more</p>` : ''}${cM ? listFor(ok) : `<p style="color:#616061">${ok.length} lines on track</p>`}${dashLink(cM ? '#client-' + cM.id : '#portfolio')}`);
      }
    }
  } else push(`Unknown command <code>${esc(cmd)}</code>. Try <code>/pacing</code>, <code>/pacing [client]</code>, <code>/pacing [manager]</code>, <code>/performance</code>, <code>/pacing refresh [client]</code> or <code>/pacing ask [question]</code>.`);
  render();
  const i = $('#sl-in'); if (i) { i.value = ''; i.focus(); }
}
