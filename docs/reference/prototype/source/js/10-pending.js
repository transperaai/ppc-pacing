/* ================= Pending changes ================= */
const SIM_EDITS = [
  { client: 'wattle', hsUser: 'Kate Lowe', hsTeam: 'Account Sales', changes: [{ level: 'channel', ch: 'google', old: null, new: 18000 }] },
  { client: 'kettle', hsUser: 'Nina Park', hsTeam: 'Client Success', changes: [{ level: 'total', old: null, new: 41000 }, { level: 'channel', ch: 'meta', old: null, new: 17000 }] },
  { client: 'saltbush', hsUser: 'Tom Hale', hsTeam: 'Sales', changes: [{ level: 'channel', ch: 'meta', old: null, new: 16000 }] },
  { client: 'kinfolk', hsUser: 'Grace Liu', hsTeam: 'Client Success', changes: [{ level: 'channel', ch: 'meta', old: null, new: null, delta: 300 }] },
  { client: 'copper', hsUser: 'Grace Liu', hsTeam: 'Client Success', changes: [{ level: 'total', old: null, new: 6000 }, { level: 'channel', ch: 'meta', old: null, new: 3000 }] }
];
const clockLabel = () => `${dowOf(S.clock)} ${fmtDT(S.clock)}${S.clock !== BASE_CLOCK ? ` <span class="pill warn nodot">+${fmtAge(S.clock - BASE_CLOCK)}</span>` : ''}`;
const escNames = () => val('escContacts').map(id => '@' + pname(id)).join(', ');

ROUTES.pending = () => {
  const items = S.pending.slice().sort((a, b) => a.detected - b.detected);
  const failed = S.clients.filter(c => c.hsSync === 'failed');
  return `${pageHead('Budget changes', 'Waiting for a person: HubSpot edits, conflicts, out-of-sync writes and re-splits.', `${coTag()}${gateHint('Editor')}`)}
  <section class="card" style="margin-bottom:16px"><div class="card-h"><h3>Demo controls</h3><span class="tag sample">Prototype only</span><span class="sp"></span><span class="small">Demo clock: <b>${clockLabel()}</b></span></div>
    <div class="card-b row"><button class="btn" data-act="sim-hs">${ic('hub')}Simulate a HubSpot edit</button><button class="btn" data-act="clock" data-d="1">${ic('forward')}Advance clock 1 day</button><button class="btn ghost" data-act="clock" data-d="0" ${S.clock === BASE_CLOCK ? 'disabled' : ''}>Reset clock</button>
    <span class="muted small">Escalate after ${val('escalateAfter')} h to ${esc(escNames())} · re-ping every ${val('repingDays')} days · budget alerts post in ${esc(val('budgetChannel'))}</span></div></section>
  ${failed.map(c => `<div class="note crit" style="margin-bottom:12px">${ic('alert')}<span><b>Budget out of sync · ${esc(c.name)}</b> — ${esc(c.hsError)}. App value is confirmed and used for pacing; HubSpot still shows the old value. <span class="kbd">${esc(S.alertRefs['sync|' + c.id] || '')}</span> <button class="btn sm" data-act="retry-sync" data-id="${c.id}"${gate('Editor')}>Retry HubSpot write</button></span></div>`).join('')}
  <div class="stack">${items.map(pendingCard).join('') || `<div class="card empty">${ic('check')} Inbox zero — nothing waiting for confirmation.</div>`}</div>
  <div class="sec-h"><h2>Re-splits needed</h2><span class="muted small">${Object.values(S.lines).filter(l => l.resplit).length}</span></div>
  <section class="card" style="margin-bottom:8px">${Object.values(S.lines).filter(l => l.resplit).length ? `<div class="scroll"><table class="t"><tbody>${Object.values(S.lines).filter(l => l.resplit).map(l => `<tr><td class="first">${esc(clientById(l.client).name)}</td><td>${chBadge(l.ch)}</td><td class="small">BAU ${fmtMoney(l.resplit.from)} → ${fmtMoney(l.resplit.to)} · flights still sum to ${fmtMoney(sum(l.flights.map(f => f.amount)))} · old flights held for pacing</td><td class="small muted nowrap">${esc(pname(l.resplit.who))} · ${fmtDate(l.resplit.at)}</td><td class="num"><button class="btn sm primary" data-act="open-planner" data-id="${l.client}" data-ch="${l.ch}">Re-split</button></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">No re-splits needed.</div>'}</section>
  <div class="sec-h"><h2>Scheduled</h2><span class="muted small">${S.scheduled.length}</span></div>
  <section class="card" style="margin-bottom:8px">${S.scheduled.length ? `<div class="scroll"><table class="t"><tbody>${S.scheduled.map(x => `<tr><td class="first">${esc(clientById(x.client).name)}</td><td class="small">${x.level === 'total' ? 'Client total' : esc(CHANNELS[x.ch].name)}</td><td class="num">${fmtMoney(x.old)} → <b>${fmtMoney(x.new)}</b></td><td class="small">effective ${fmtDate(x.effective)}${x.effective >= tsOf(32) ? ' · written to HubSpot on the 1st' : ''}</td><td class="small muted">${esc(pname(x.who))}${x.why ? ' — ' + esc(x.why) : ''}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">Nothing scheduled.</div>'}</section>
  <div class="sec-h"><h2>Resolved</h2><span class="muted small">${S.pendingHistory.length}</span></div>
  <section class="card">${S.pendingHistory.length ? `<div class="scroll"><table class="t"><thead><tr><th>Ref</th><th>Client</th><th>Change</th><th>Source</th><th>Outcome</th><th>By</th><th>When</th><th>Why</th></tr></thead><tbody>${S.pendingHistory.slice().reverse().map(p => `<tr><td><span class="kbd">${esc(p.ref)}</span></td><td>${esc(clientById(p.client).name)}</td><td class="small">${p.changes.map(x => (x.level === 'total' ? 'Total' : CHANNELS[x.ch].name) + ' ' + fmtMoney(x.old) + ' → ' + fmtMoney(x.final != null ? x.final : x.new)).join('<br>')}</td><td>${p.kind === 'conflict' ? 'Conflict' : 'HubSpot · ' + esc(p.hsUser)}</td><td>${statusPillCL(p.outcome)}</td><td>${esc(pname(p.by))}</td><td class="nowrap">${fmtDT(p.resolvedAt)}</td><td class="small">${esc(p.why || '')}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">Nothing resolved yet in this session. Confirm or reject an item above.</div>'}</section>`;
};
function pendingCard(p) {
  const c = clientById(p.client); const e = escalation(p); const pr = pendingProposal(p);
  const jumps = p.changes.map(x => bigJump(c.id, x.old, x.new));
  return `<article class="card" aria-label="Pending change ${esc(p.ref)}"><div class="card-h"><span class="kbd">${esc(p.ref)}</span><h3>${esc(c.name)}</h3>
    ${p.kind === 'conflict' ? '<span class="pill crit">Conflict · app and HubSpot both changed</span>' : `<span class="pill warn">HubSpot edit</span>`}${jumps.some(j => j.big) ? '<span class="pill critx nodot">Big jump</span>' : ''}
    <span class="sp"></span><span class="small muted">Detected ${fmtDT(p.detected)} · ${fmtAge(e.age)} old</span></div>
    <div class="card-b grid2">
      <div class="stack">
        <div class="scroll"><table class="t"><thead><tr><th>Field</th><th class="num">Confirmed</th>${p.kind === 'conflict' ? '<th class="num">App</th>' : ''}<th class="num">HubSpot</th><th class="num">Change</th></tr></thead><tbody>
        ${p.changes.map((x, i) => `<tr><td>${x.level === 'total' ? 'Client total' : chBadge(x.ch)}</td><td class="num">${fmtMoney(x.old)}</td>${p.kind === 'conflict' ? `<td class="num">${fmtMoney(x.app)}<div class="xs muted">${esc(pname(p.appUser))} · ${fmtTime(p.appTs)}</div></td>` : ''}<td class="num b">${fmtMoney(x.new)}<div class="xs muted">${esc(p.hsUser)} · ${fmtTime(p.hsTs || p.detected - 6)}</div></td><td class="num">${fmtPct((x.new - x.old) / x.old, 0, true)}${jumps[i].big ? `<div class="xs" style="color:var(--crit-ink)">≥ ${val('bigJumpPct', c.id)}% & ${fmtK(val('bigJumpFloor', c.id))}</div>` : ''}</td></tr>`).join('')}
        </tbody></table></div>
        <div class="note ${pr.balanced && !pr.flightIssues.length ? 'ok' : 'warn'}">${ic(pr.balanced ? 'check' : 'alert')}<span><b>Balance check:</b> ${pr.balanced ? `channels sum to ${fmtMoney(pr.chSum)} = total ${fmtMoney(pr.total)}.` : `channels now sum to ${fmtMoney(pr.chSum)} vs total ${fmtMoney(pr.total)} — <b>re-split needed</b> before confirming.`}
          ${pr.flightIssues.map(l => `<br>${esc(CHANNELS[l.ch].name)} has ${l.flights.length} BAU flights — confirming today holds the old flights and pings ${esc(pname(c.am))} to re-split.`).join('')}</span></div>
      </div>
      <div class="stack">
        <dl class="kv"><dt>Source</dt><dd>HubSpot · ${esc(p.hsUser)} <span class="muted">(${esc(p.hsTeam || 'HubSpot user')})</span></dd>
          <dt>Posted</dt><dd>${esc(val('budgetChannel'))} · tagged ${esc('@' + pname(c.am))}</dd>
          <dt>Escalation</dt><dd>${e.escalated ? `<span class="pill crit nodot">Escalated</span> to ${esc(escNames())} ${fmtAge(S.clock - e.escalatedAt)} ago` : `<span class="pill grey nodot">Not yet</span> escalates ${fmtDT(e.nextAt)} (after ${val('escalateAfter')} h)`}</dd>
          <dt>Re-pings</dt><dd>${e.repings ? `<span class="pill warn nodot">Re-pinged ${e.repings}×</span>` : '<span class="muted">none</span>'}${e.escalated && e.nextAt ? ` <span class="muted small">next ${fmtDT(e.nextAt)}</span>` : ''}</dd>
          <dt>Pacing uses</dt><dd>Last confirmed: total ${fmtMoney(c.total)}</dd></dl>
        <div class="row">${p.kind === 'conflict' ? `<button class="btn primary" data-act="pc-conflict" data-id="${p.id}"${gate('Editor')}>${ic('split')}Resolve conflict</button>` : `<button class="btn primary" data-act="pc-confirm" data-id="${p.id}"${gate('Editor')}>${ic('check')}Confirm…</button>`}
          <button class="btn danger-o" data-act="pc-reject" data-id="${p.id}"${gate('Editor')}>${ic('x')}Reject &amp; revert HubSpot</button>${gateHint('Editor')}</div>
      </div></div></article>`;
}
ACT['sim-hs'] = () => {
  const t = SIM_EDITS[S.simIdx % SIM_EDITS.length]; S.simIdx++;
  const c = clientById(t.client);
  if (S.pending.some(p => p.client === c.id)) return toast(esc(c.name) + ' already has a pending change — confirm or reject it first', '', 'info');
  const changes = t.changes.map(x => ({ level: x.level, ch: x.ch, old: x.level === 'total' ? c.total : lineOf(c.id, x.ch).budget, new: x.delta != null ? (x.level === 'total' ? c.total : lineOf(c.id, x.ch).budget) + x.delta : x.new }));
  if (!hsNeedsConfirm(c.id, changes)) {   // small: apply straight away, log it, FYI in Slack
    const r = hsResolve(c.id, changes);
    applyBudgetValues(c, r.changes, { source: 'HubSpot', who: 'hs:' + t.hsUser, confirmedBy: 'auto', why: 'Applied automatically: under the big-change threshold' });
    S.slackEvents.push({ ts: S.clock, ch: 'budget', kind: 'hs-auto', client: c.id, who: t.hsUser, changes: r.changes });
    c.hsSync = 'synced'; c.hsLast = S.clock; bump(); render();
    return toast(`HubSpot change for <b>${esc(c.name)}</b> applied automatically (under the big-change threshold). FYI posted in ${esc(val('budgetChannel'))}`, 'ok', 'hub');
  }
  const id = 'pc-' + uid('');
  const ref = alertRef('pending|' + id, 'pending');
  const p = { id, client: c.id, kind: 'hubspot', hsUser: t.hsUser, hsTeam: t.hsTeam, changes, detected: S.clock, hsTs: S.clock - 7, status: 'pending', ref };
  S.pending.push(p); S.alertSeed['pending|' + id] = p.detected; c.hsSync = 'pending';
  changes.forEach(x => logChange({ ts: S.clock - 7, source: 'HubSpot', who: 'hs:' + t.hsUser, client: c.id, ch: x.ch, level: x.level, old: x.old, new: x.new, effective: null, status: 'pending', pendingId: id }));
  bump(); render();
  toast(`Big HubSpot change for <b>${esc(c.name)}</b>. Waiting for confirmation, posted in ${esc(val('budgetChannel'))}`, '', 'hub');
};
ACT['clock'] = el => { if (el.dataset.d === '0') S.clock = BASE_CLOCK; else S.clock += DAY_MIN * (+el.dataset.d); bump(); render(); toast('Demo clock: ' + dowOf(S.clock) + ' ' + fmtDT(S.clock), '', 'clock'); };

/* confirm flow */
let PC = null;
ACT['pc-confirm'] = el => openConfirm(S.pending.find(p => p.id === el.dataset.id));
function openConfirm(p, choice) {
  const c = clientById(p.client); const pr = pendingProposal(p, choice);
  PC = { id: p.id, choice, total: pr.total, ch: Object.assign({}, pr.chans), eff: 'today', custom: 15, why: '' };
  const ls = clientLines(c.id);
  openModal({ title: 'Confirm HubSpot change · ' + esc(c.name), sub: `${esc(p.ref)} · ${p.kind === 'conflict' ? 'resolved to ' + (choice === 'app' ? 'app value' : 'HubSpot value') : 'by ' + esc(p.hsUser) + ' in HubSpot'}`, wide: true,
    body: `<form data-form="pc" id="pc-form" class="stack">
      <div class="f"><span class="lbl">Effective from</span><div class="seg" role="group" aria-label="Effective date">${[['today', 'Today (10 Dec)'], ['next', '1st of next month'], ['custom', 'Custom date']].map(([k, l]) => `<button type="button" data-act="pc-eff" data-k="${k}" aria-pressed="${k === 'today'}">${l}</button>`).join('')}</div>
        <div id="pc-custom" hidden><select class="in" style="margin-top:6px;max-width:220px" aria-label="Custom day" data-chg="pc-day">${Array.from({ length: 21 }, (_, i) => i + 11).map(d => `<option value="${d}" ${d === 15 ? 'selected' : ''}>${d} Dec 2026</option>`).join('')}</select></div></div>
      <div class="grid2"><div class="f"><label for="pc-total">Client total</label><div class="money-w"><input class="in money" id="pc-total" value="${pr.total}" data-inp="pc" data-k="total"></div><div class="xs muted">Confirmed ${fmtMoney(c.total)}</div></div><div></div></div>
      <div class="scroll"><table class="t"><thead><tr><th>Channel</th><th class="num">Confirmed</th><th>New (re-split if needed)</th></tr></thead><tbody>
        ${ls.map(l => `<tr><td>${chBadge(l.ch)}${p.changes.some(x => x.ch === l.ch) ? ' <span class="pill warn nodot">changed in HubSpot</span>' : ''}</td><td class="num">${fmtMoney(l.budget)}</td><td><div class="money-w" style="max-width:180px"><input class="in money" value="${PC.ch[l.ch]}" data-inp="pc" data-k="${l.ch}" aria-label="${esc(CHANNELS[l.ch].name)}"></div></td></tr>`).join('')}
      </tbody></table></div>
      <div id="pc-left"></div>
      <div class="f"><label for="pc-why">Why? <span class="muted">(optional, visible to everyone)</span></label><textarea class="in" id="pc-why" rows="2" data-inp="pc-why" placeholder="e.g. Agreed with client on call 9 Dec"></textarea></div>
      <div id="pc-info"></div></form>`,
    foot: `<button class="btn" data-close>Cancel</button><button class="btn primary" type="submit" form="pc-form" id="pc-ok">Confirm change</button>`, onMount: () => pcRefresh() });
}
function pcChanges() {
  const p = S.pending.find(x => x.id === PC.id); const c = clientById(p.client); const out = [];
  if (Math.abs(PC.total - c.total) > .5) out.push({ level: 'total', old: c.total, new: PC.total, jump: bigJump(c.id, c.total, PC.total) });
  clientLines(c.id).forEach(l => { if (Math.abs(PC.ch[l.ch] - l.budget) > .5) out.push({ level: 'channel', ch: l.ch, old: l.budget, new: PC.ch[l.ch], jump: bigJump(c.id, l.budget, PC.ch[l.ch]), fromHs: true }); });
  return out;
}
function pcRefresh() {
  const left = PC.total - sum(Object.values(PC.ch));
  $('#pc-left').innerHTML = leftBar(left, PC.total);
  const chs = pcChanges();
  $('#pc-info').innerHTML = `<div class="note">${ic('info')}<span>${chs.map(x => `${x.level === 'total' ? 'Total' : esc(CHANNELS[x.ch].name)} ${fmtMoney(x.old)} → <b>${fmtMoney(x.new)}</b>${x.jump.big ? ' · <b>big jump</b>' + (x.jump.retype ? ' (retype)' : '') : ''}${x.level === 'channel' && !x.fromHs ? ' · re-split, written back to HubSpot' : ''}`).join('<br>') || 'No change versus confirmed values.'}</span></div>`;
  $('#pc-ok').disabled = Math.abs(left) >= .5;
}
INP['pc'] = el => { const v = parseMoney(el.value); if (el.dataset.k === 'total') PC.total = v; else PC.ch[el.dataset.k] = v; pcRefresh(); };
INP['pc-why'] = el => { PC.why = el.value; };
CHG['pc-day'] = el => { PC.custom = +el.value; };
ACT['pc-eff'] = el => { PC.eff = el.dataset.k; $$('[data-act="pc-eff"]').forEach(b => b.setAttribute('aria-pressed', b === el)); $('#pc-custom').hidden = PC.eff !== 'custom'; };
SUB['pc'] = () => {
  const chs = pcChanges();
  const needs = chs.filter(x => x.jump.retype).map(x => Object.assign({ cid: S.pending.find(p => p.id === PC.id).client }, x));
  ED = null; retypeChain(needs, () => finishConfirm(chs));
};
function finishConfirm(chs) {
  const p = S.pending.find(x => x.id === PC.id); const c = clientById(p.client);
  const why = PC.why.trim();
  if (PC.eff !== 'today') {
    const eff = PC.eff === 'next' ? tsOf(32) : tsOf(PC.custom);
    chs.forEach(x => { S.scheduled.push({ client: c.id, level: x.level, ch: x.ch, old: x.old, new: x.new, effective: eff, who: S.user, why }); });
    resolvePending(p, 'scheduled', why, chs);
    S.changelog.filter(e => e.pendingId === p.id).forEach(e => { e.status = 'scheduled'; e.effective = eff; e.confirmedBy = S.user; e.confirmedAt = S.clock; });
  } else {
    applyBudgetValues(c, chs.filter(x => !x.fromHs && x.level === 'channel'), { source: 'App', who: S.user, why: why || 'Re-split while confirming ' + p.ref });
    applyBudgetValues(c, chs.filter(x => x.fromHs || x.level === 'total'), { source: 'HubSpot', who: 'hs:' + p.hsUser, confirmedBy: S.user, why });
    S.changelog.filter(e => e.pendingId === p.id).forEach(e => { e.status = 'applied'; e.effective = tsOf(TODAY); e.confirmedBy = S.user; e.confirmedAt = S.clock; e.note = (e.note ? e.note + ' · ' : '') + 'Confirmed in app' + (why ? ': ' + why : ''); });
    resolvePending(p, 'applied', why, chs);
  }
  c.hsSync = S.pending.some(x => x.client === c.id) ? 'pending' : (c.hsSync === 'failed' ? 'failed' : 'synced'); c.hsLast = S.clock;
  closeAllModals(); bump(); render();
  toast(`Confirmed <b>${esc(p.ref)}</b> · ${PC.eff === 'today' ? 'pacing updated · Synced to HubSpot · just now' : 'scheduled'} · listed in tomorrow’s 9:00 summary`, 'ok', 'check');
}
function resolvePending(p, outcome, why, chs) {
  S.pending = S.pending.filter(x => x !== p);
  p.outcome = outcome; p.by = S.user; p.resolvedAt = S.clock; p.why = why;
  if (chs) p.changes.forEach(x => { const f = chs.find(y => y.level === x.level && y.ch === x.ch); x.final = f ? f.new : x.old; });
  S.pendingHistory.push(p);
  S.closedAlerts.unshift({ ref: p.ref, type: 'pending', client: p.client, ch: (p.changes.find(x => x.ch) || {}).ch, first: p.detected, closed: S.clock, by: pname(S.user) + ' — ' + (outcome === 'rejected' ? 'rejected, reverted in HubSpot' : outcome === 'scheduled' ? 'confirmed, scheduled' : 'confirmed'), sev: 'pk' });
  if (outcome === 'rejected') S.slackEvents.push({ ts: S.clock, ch: 'budget', kind: 'rejected', client: p.client, pending: p.id, who: S.user, why });
}
ACT['pc-reject'] = el => {
  const p = S.pending.find(x => x.id === el.dataset.id); const c = clientById(p.client);
  openModal({ title: 'Reject and revert in HubSpot?', sub: esc(c.name) + ' · ' + esc(p.ref),
    body: `<p>The app will write the confirmed values back to HubSpot:</p><ul class="notes-list">${p.changes.map(x => `<li>${x.level === 'total' ? 'Total' : esc(CHANNELS[x.ch].name)}: ${fmtMoney(x.new)} → <b>${fmtMoney(x.old)}</b></li>`).join('')}</ul>
      <div class="f"><label for="rj-why">Why? (optional)</label><textarea id="rj-why" class="in" rows="2" placeholder="e.g. Not agreed with client"></textarea></div>`,
    foot: `<button class="btn" data-close>Cancel</button><button class="btn danger" data-act="pc-reject-ok" data-id="${p.id}">Reject &amp; revert</button>` });
};
ACT['pc-reject-ok'] = el => {
  const p = S.pending.find(x => x.id === el.dataset.id); const c = clientById(p.client); const why = ($('#rj-why') || {}).value || '';
  S.changelog.filter(e => e.pendingId === p.id).forEach(e => { e.status = 'rejected'; e.confirmedBy = S.user; e.confirmedAt = S.clock; e.note = 'Rejected — old value written back to HubSpot' + (why ? ': ' + why : ''); });
  resolvePending(p, 'rejected', why);
  c.hsSync = S.pending.some(x => x.client === c.id) ? 'pending' : 'synced'; c.hsLast = S.clock; S.hubspot.lastSync = S.clock;
  closeAllModals(); bump(); render(); toast(`Rejected <b>${esc(p.ref)}</b> · old value written back to HubSpot`, 'ok', 'hub');
};
ACT['pc-conflict'] = el => {
  const p = S.pending.find(x => x.id === el.dataset.id); const c = clientById(p.client); const x = p.changes[0];
  openModal({ title: 'Resolve conflict · ' + esc(c.name), sub: 'Both the app and HubSpot changed ' + esc(CHANNELS[x.ch].name) + ' before a sync. Both were held — choose one.',
    body: `<div class="grid2">
      <button class="si info" data-act="pc-choose" data-id="${p.id}" data-v="app" style="flex-direction:column"><span class="tt">${ic('edit')} App value · ${fmtMoney(x.app)}</span><span class="ds">${esc(pname(p.appUser))} in the app · ${fmtDT(p.appTs)}</span><span class="ds">${esc((S.changelog.find(e => e.pendingId === p.id && e.source === 'App') || {}).note || '')}</span></button>
      <button class="si pk" data-act="pc-choose" data-id="${p.id}" data-v="hs" style="flex-direction:column"><span class="tt">${ic('hub')} HubSpot value · ${fmtMoney(x.new)}</span><span class="ds">${esc(p.hsUser)} in HubSpot · ${fmtDT(p.hsTs)}</span><span class="ds">${esc((S.changelog.find(e => e.pendingId === p.id && e.source === 'HubSpot') || {}).note || '')}</span></button></div>
      <div class="note">${ic('info')}<span>Confirmed value stays ${fmtMoney(x.old)} until you choose. The other value is discarded and logged; HubSpot is updated if the app value wins.</span></div>`,
    foot: '<button class="btn" data-close>Cancel</button>' });
};
ACT['pc-choose'] = el => {
  const p = S.pending.find(x => x.id === el.dataset.id); const v = el.dataset.v;
  closeAllModals();
  if (v === 'app') { p.hsUser = p.hsUser; }
  S.changelog.filter(e => e.pendingId === p.id && e.source === (v === 'app' ? 'HubSpot' : 'App')).forEach(e => { e.status = 'rejected'; e.note = (e.note ? e.note + ' · ' : '') + 'Discarded in conflict resolution by ' + pname(S.user); });
  const pc = Object.assign({}, p, { kind: 'hubspot', changes: p.changes.map(x => Object.assign({}, x, { new: v === 'app' ? x.app : x.new })) });
  const idx = S.pending.indexOf(p); S.pending[idx] = pc; pc.conflictChoice = v;
  openConfirm(pc);
};
