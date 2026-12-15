/* ================= System health ================= */
ROUTES.health = () => {
  if (!can('Admin')) return pageHead('System health', 'Loads, integrations, protections') + lockScreen('Admin');
  const enabled = val('channelsEnabled');
  const loads = CH_KEYS.map(k => { const accts = S.accounts.filter(a => a.ch === k && a.client && a.include && !a.ignored); const bad = accts.filter(a => a.spendY == null); return { k, accts, bad, rows: accts.length * (k === 'chatgpt' ? 2 : 38) + (hash(k) % 40) }; });
  const ai = S.ai; const cap = val('aiCap');
  const paused = S.cutoff;
  return `${pageHead('System health', 'Daily load, integrations and protections. Admins only.', `<span class="small muted">Checked ${fmtDT(S.clock)}</span>`)}
  ${paused ? `<div class="note crit" style="margin-bottom:14px">${ic('power')}<span><b>System paused by emergency cut-off.</b> Users signed out, API keys (Windsor, HubSpot, Slack, AI) disabled, schedules stopped. <button class="btn sm" data-act="resume">Resume system</button></span></div>` : ''}
  <div class="kpis">
    <div class="kpi ${paused ? 'crit' : loads.some(l => l.bad.length) ? 'warn' : 'ok'}"><div class="l">Windsor.ai daily load</div><div class="v" style="font-size:19px">${paused ? 'Paused' : '6:04 am · 10 Dec'}</div><div class="d">${sum(loads.map(l => l.accts.length))} accounts · reloads previous ${val('reloadDays')} days · ${sum(loads.map(l => l.bad.length))} with no data</div></div>
    <div class="kpi ${S.clients.some(c => c.hsSync === 'failed') ? 'warn' : 'ok'}"><div class="l">HubSpot sync ${coTag()}</div><div class="v" style="font-size:19px">${S.hubspot.connected && !paused ? 'Connected' : 'Off'}</div><div class="d">last ${fmtTime(S.hubspot.lastSync)} · queue ${S.hubspot.queue} · ${S.clients.filter(c => c.hsSync === 'failed').length} write failure(s) · ${S.pending.length} pending</div></div>
    <div class="kpi ${paused ? 'crit' : 'ok'}"><div class="l">Slack app</div><div class="v" style="font-size:19px">${paused ? 'Disabled' : 'Healthy'}</div><div class="d">${esc(pacingCh())} · ${esc(budgetCh())} · last post 9:01 am</div></div>
    <div class="kpi ${ai.spendToday / cap > .8 ? 'warn' : 'ok'}"><div class="l">AI spend today</div><div class="v">A$${ai.spendToday.toFixed(2)}<span class="muted" style="font-size:14px"> / A$${cap}</span></div><div class="d"><div class="pace" style="width:100%;margin-top:6px"><div class="fill" style="width:${Math.min(100, ai.spendToday / cap * 100)}%"></div></div>${ai.queries} /pacing ask queries</div></div>
  </div>
  <div class="grid2">
    <section class="card"><div class="card-h"><h3>Per-channel load</h3><span class="muted small">Windsor.ai · read-only</span></div><div class="scroll"><table class="t"><thead><tr><th>Channel</th><th>Enabled</th><th>Last load</th><th class="num">Accounts</th><th class="num">Rows</th><th>Status</th></tr></thead><tbody>
      ${loads.map(l => `<tr><td>${chBadge(l.k)}</td><td>${enabled.includes(l.k) ? 'Yes' : '<span class="muted">No</span>'}</td><td class="nowrap">${paused ? '—' : '10 Dec, 6:0' + (2 + hash(l.k) % 4) + ' am'}</td><td class="num">${l.accts.length}</td><td class="num">${fmtNum(l.rows)}</td>
        <td>${l.bad.length ? `<span class="pill crit">No data · ${l.bad.length}</span><div class="xs muted">${l.bad.map(a => esc(a.name)).join(', ')}</div>` : l.k === 'chatgpt' ? '<span class="pill warn">Campaign level only</span>' : '<span class="pill ok">OK</span>'}</td></tr>`).join('')}</tbody></table></div></section>
    <section class="card"><div class="card-h"><h3>HubSpot sync</h3>${coTag()}</div><div class="card-b stack"><dl class="kv"><dt>Mode</dt><dd>${esc(val('hsDirection'))} · webhook + poll every ${val('hsInterval')} min</dd><dt>Last sync</dt><dd>${fmtDT(S.hubspot.lastSync)}</dd><dt>Queue</dt><dd>${S.hubspot.queue} writes</dd><dt>Echo protection</dt><dd>App’s own writes are tagged and not treated as new HubSpot changes</dd><dt>Waiting for confirmation</dt><dd>${S.pending.length}</dd></dl>
      ${S.clients.filter(c => c.hsSync === 'failed').map(c => `<div class="note crit">${ic('alert')}<span><b>${esc(c.name)}</b> — ${esc(c.hsError)} <button class="btn sm" data-act="retry-sync" data-id="${c.id}">Retry</button></span></div>`).join('') || '<div class="note ok">' + ic('check') + '<span>No write failures</span></div>'}</div></section>
    <section class="card"><div class="card-h"><h3>Maintenance agent</h3><span class="muted small">alerts to ${esc(val('maintRecipients').map(pname).join(', '))}</span></div><div class="card-b"><ul class="notes-list" style="list-style:none;padding:0">
      ${[['ok', 'Load completeness check', '6:10 am — 45 of 46 lines loaded (Reddit · Larder Market missing → ND alert)'], ['ok', 'Loop fail-safe', 'No repeated sends; max 1 alert per issue'], ['ok', 'Regression set', '42 / 42 pacing calculations match expected'], ['ok', 'Backups', 'Last 2:00 am · 30-day retention · restore tested 1 Dec'], ['warn', 'Capacity', 'Windsor API quota at 61% (warn at ' + val('capacityWarn') + '%)'], ['ok', 'AI figures check', '7 of 7 answers verified by code today']].map(([s, t, d]) => `<li class="row nw" style="align-items:flex-start;margin-bottom:8px"><span class="status-dot ${s === 'ok' ? '' : 'warn'}" style="margin-top:6px"></span><span><b>${t}</b><br><span class="small muted">${d}</span></span></li>`).join('')}</ul></div></section>
    <section class="card"><div class="card-h"><h3>Protections</h3></div><div class="card-b stack">
      <div class="row">${sw(S.testMode, 'data-chg="test-mode" aria-label="Test mode"', '<b>Test mode</b>')}<span class="muted small">Messages go to #pacing-test; nobody tagged.</span></div>
      <div class="row"><span class="b">AI daily spend cap</span><span class="muted small">A$${cap} — <code>/pacing ask</code> stops when reached</span></div>
      <div class="row"><span class="b">Backups</span><span class="muted small">${esc(val('backupSched'))}</span></div>
      <hr class="sep">
      <div class="row"><div><b>Emergency cut-off</b><div class="small muted">Pauses the system, signs all users out and disables API keys. Admin can resume.</div></div><span class="sp"></span>
        ${paused ? '<button class="btn" data-act="resume">Resume system</button>' : `<button class="btn danger" data-act="cutoff">${ic('power')}Cut off system</button>`}</div></div></section>
  </div>`;
};
CHG['test-mode'] = el => { S.testMode = el.checked; logChange({ source: 'App', who: S.user, level: 'protection', old: el.checked ? 'Off' : 'On', new: 'Test mode ' + (el.checked ? 'on' : 'off'), status: 'applied', confirmedBy: S.user, confirmedAt: S.clock }); bump(); render(); toast('Test mode ' + (el.checked ? 'on' : 'off'), '', 'flask'); };
ACT['cutoff'] = () => openModal({ title: 'Emergency cut-off', sub: 'Use only if something is going wrong (e.g. alert storm, leaked key).',
  body: `<div class="note crit">${ic('alert')}<span>This will immediately: pause all schedules (loads, summaries, alerts), sign out every user, and disable the Windsor, HubSpot, Slack and AI keys. Nothing in ad platforms is affected (the system is read-only).</span></div>
  <form data-form="cutoff" id="co-form" class="f"><label for="co-in">Type <b>CUT OFF</b> to confirm</label><input class="in" id="co-in" autocomplete="off" data-inp="co"></form>`,
  foot: '<button class="btn" data-close>Cancel</button><button class="btn danger" type="submit" form="co-form" id="co-ok" disabled>Cut off now</button>' });
INP.co = el => { $('#co-ok').disabled = el.value.trim().toUpperCase() !== 'CUT OFF'; };
SUB.cutoff = () => { if ($('#co-ok').disabled) return; S.cutoff = true; logChange({ source: 'App', who: S.user, level: 'protection', old: 'Running', new: 'Emergency cut-off — paused, users signed out, keys disabled', status: 'applied', confirmedBy: S.user, confirmedAt: S.clock }); closeAllModals(); bump(); render(); toast('Emergency cut-off active (prototype: shows the paused state only)', '', 'power'); };

/* ================= Prototype notes ================= */
ROUTES.notes = () => `${pageHead('Prototype notes', 'Prototype v3 · Aperitif PPC Pacing Tool · Build 1, phase 1 · SOW-2026-APE002 · Transpera AI', `<span class="tag sample">Sample data</span>`)}
  <div class="grid2">
    <section class="card"><div class="card-h"><h3>Look and feel (v4)</h3></div><div class="card-b"><ul class="notes-list">
      <li>Re-skinned with the Aperitif UI kit: kit tokens (light and dark), Inter as the single typeface (JetBrains Mono for reference codes), Tabler icons, white side nav. No functional changes from v3.</li>
      <li>Logo is a placeholder; swap in assets/Logos/aperitif-logo.svg from the UI kit.</li>
      <li>Channel marks keep each ad platform’s own colours, and the Slack preview keeps Slack’s own look, because both show third-party products.</li></ul></div></section>
    <section class="card"><div class="card-h"><h3>What’s new in v3</h3></div><div class="card-b"><ul class="notes-list">
      <li>One home for everyone: the <a href="#board">Pacing board</a> — the Slack pacing message as a full board. Every client and every channel, on-track included, worst first</li>
      <li>Grouped by account manager when “All” is selected; the AM pills filter to one person’s clients (remembered; the user switcher sets the default)</li>
      <li>Each client row shows channel chips (pacing colour, plus a target icon if a KPI is breaching), spent / budget, worst variance and the main-KPI summary. Expand a row for per-channel expected, forecast, pace bar, KPI vs target and flight reason</li>
      <li>Rows with anything off pace or a KPI alert open by default; expand state is kept for the session</li>
      <li>One column grid shared by client and channel rows. KPIs appear only when a client is expanded: an “All channels · overall” line, then each channel, as KPI chips (Board KPI columns setting, default Conversions, CPA, ROAS, CTR)</li>
      <li><a href="#performance">KPI targets</a>: one row per client with coverage dots; edit in a side drawer (overall + per-channel targets in one grid, main KPI, alert rules)</li>
      <li><a href="#budget-changes">Budget changes</a>: big HubSpot changes waiting for confirmation and failed HubSpot writes, plus scheduled and done. Nav badge only when something is waiting</li>
      <li><a href="#winners">Winners</a> is its own screen; the alerts history moved to Admin → <a href="#alerts-log">Alerts log</a></li>
      <li>Removed: Today, Overview, Inbox, Clients list and Analytics (old links open the board)</li></ul></div></section>
    <section class="card"><div class="card-h"><h3>Sample book</h3><span class="tag sample">Sample data</span></div><div class="card-b"><ul class="notes-list">
      <li>67 clients, 5 account managers (about 13 each). Of these, 16 are detailed scenarios (flights, Extras, a big HubSpot change, out of sync, no data…); 51 are generated</li>
      </ul></div></section>
    <section class="card"><div class="card-h"><h3>In the signed SOW</h3>${coTag('SOW')}</div><div class="card-b"><ul class="notes-list">
      <li>Daily Windsor.ai load (8 channels, read-only), reload 2 days, “No data” checks, stale labels</li><li>Client & account register, mapping, unmapped flags</li><li>Budget register with flights and full change log</li>
      <li>Pacing engine & statuses; performance alerts; Monday winners; budget suggestions</li><li>Slack summary, AM threads, immediate alerts, <code>/pacing</code> & <code>/performance</code> commands, <code>/pacing ask</code></li>
      <li>Dashboard screens, settings, protections (AI cap, test mode, cut-off, backups)</li><li>Roles: Viewer / Editor / Admin with Google sign-in</li></ul></div></section>
    <section class="card"><div class="card-h"><h3>Agreed after the SOW</h3>${coTag()}</div><div class="card-b"><ul class="notes-list">
      <li>Three-level budgets (total → channels → flights), client total agreed with the client; Flexible / Locked split</li>
      <li>Two-way HubSpot sync; small HubSpot changes apply automatically with an FYI in Slack; big ones (by client band) wait for confirmation; latest change wins; out-of-sync alert; no echo loop</li>
      <li>Big-jump retype (paste disabled), effective dates, scheduled next-month writes</li>
      <li>Budget-change alerts in a channel (not DMs), 24 h escalation, 3-day re-pings</li>
      <li>Client size bands; layered settings (global → band → client → client+channel); alert routing per type</li>
      <li>Flights with name + reason; flights can go down; week-by-week split; commentary on every change; Slack status lines include flight / Extra name + reason</li>
      <li>Extras on top of the normal budget (stacked plan, combined pacing, unspent Extra money closed out at end date — not rolled into the normal budget)</li>
      <li>Flight-aware forecast (recent pace vs plan, applied to the rest of the plan)</li>
      <li>Client-level (overall) KPI targets, compared against blended figures across all channels (conversions can double count across platforms)</li>
      <li>Winners scan rules (tweak to D7): brand campaigns excluded by keyword; campaigns vs channel average, ad sets vs other ad sets in the campaign, ads vs other ads in the ad set; ads need ≥ 5 conversions or ≥ $250</li></ul></div></section>
    <section class="card"><div class="card-h"><h3>Proposed (not yet agreed)</h3>${coTag('PROP')}</div><div class="card-b"><ul class="notes-list">
      <li>Per-channel lock icon</li><li>Mute alerts until a date</li><li>Slack quiet hours</li><li>KPI templates (Lead gen, Ecommerce, Awareness)</li><li>Baseline-only KPIs (on with no target)</li><li>ChatGPT ads levels — to be confirmed in feasibility check, 18 Dec</li></ul></div></section>
    <section class="card"><div class="card-h"><h3>Nice to have</h3>${coTag('NTH')}</div><div class="card-b"><ul class="notes-list">
      <li>Link campaigns to an Extra (tick boxes) so each layer gets its own expected vs actual, and the Extra’s underspend is exact rather than combined</li>
      <li>Slack prompt in the AM thread when a new campaign appears while an Extra is running (“Link it to Extra ‘2027 launch’?”) and a matching dismissable banner on the client page</li>
      <li>Winner outcome tracking: “Scaled / Not now / Ignore” buttons per winner</li></ul></div></section>
    <section class="card"><div class="card-h"><h3>Open questions</h3></div><div class="card-b"><ul class="notes-list">
      <li>Exact campaign / ad set / ad levels per channel via Windsor (esp. ChatGPT ads, Reddit) — feasibility check 18 Dec</li>
      <li>HubSpot property names per channel and whether the token can write all eight</li>
      <li>Escalation contacts beyond Head of Client Services and PPC Director?</li>
      <li>Big-jump defaults per size band — confirm during UAT</li>
      <li>Do Extras ever span two months? (Currently: expire at end date; only the normal budget carries over)</li></ul></div></section>
    <section class="card"><div class="card-h"><h3>UAT notes</h3><span class="tag sample">UAT</span></div><div class="card-b"><ul class="notes-list">
      <li>Track alerts per AM per day (see Alerts → UAT tracking). If anyone gets more than ~5 a day, raise thresholds.</li>
      <li>Run in test mode first (#pacing-test), then switch to #pacing / #ppc-team.</li>
      <li>Check pacing maths against the regression set for 3 flighted clients (Saltbush Wines, W&amp;Co, Leaselab) and the Norte Solar Extra.</li></ul></div></section>
    <section class="card"><div class="card-h"><h3>Not in this build</h3></div><div class="card-b"><ul class="notes-list">
      <li>Making changes in ad platforms (the system is read-only; staff apply suggestions themselves)</li><li>AI diagnosis (phase 2)</li><li>Same-day automatic overspend checks</li><li>Weighted spend within a single flight (each flight is spread evenly)</li><li>Client-facing reports</li><li>Per-campaign budget entry in the app</li><li><code>/updatebudget</code> Slack command (rejected on purpose)</li></ul></div></section>
    <section class="card"><div class="card-h"><h3>How to demo</h3></div><div class="card-b"><ol class="notes-list">
      <li>As Priya: the <a href="#board">Pacing board</a> opens on her clients → expand a row → open a channel on the client page (Plan, then Campaigns for suggested budgets).</li>
      <li>Click “All” in the AM pills: one section per AM; click a count (e.g. critical) to filter.</li>
      <li><a href="#budget-changes">Budget changes</a> → Simulate a HubSpot edit → Advance clock → Confirm; check <a href="#slack">Slack</a> and <a href="#changelog">Change log</a>.</li>
      <li><a href="#slack">Slack preview</a> → compare Tina with the new post; “Open board” jumps to that AM’s clients.</li>
      <li>Switch role to Viewer: edit controls disable; Admin pages lock.</li></ol>
      <div class="row" style="margin-top:10px"><button class="btn sm" data-act="theme">${ic('moon')}Toggle dark mode</button><button class="btn sm" data-act="reset-demo">${ic('restore')}Reset demo data</button></div></div></section>
  </div>`;
