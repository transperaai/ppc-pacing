/* ================= Budgets, edit flow, flight planner ================= */
ROUTES.budgets = () => {
  const rows = S.clients.map(c => {
    const ls = clientLines(c.id); const pend = S.pending.filter(p => p.client === c.id).length;
    return `<tr class="click" data-href="#client-${c.id}" tabindex="0"><td class="first nowrap">${esc(c.name)}<div class="xs muted">${esc(pname(c.am))}</div></td>
      <td class="num b">${fmtMoney(c.total)}</td>
      <td style="min-width:180px"><div class="alloc" style="height:10px">${ls.map(l => `<span style="width:${l.budget / (c.total || 1) * 100}%;background:${CHANNELS[l.ch].color}" title="${esc(CHANNELS[l.ch].name)} ${fmtMoney(l.budget)}"></span>`).join('')}</div>
        <div class="xs muted" style="margin-top:4px">${ls.map(l => esc(CHANNELS[l.ch].short) + ' ' + fmtK(l.budget)).join(' · ')}</div></td>
      <td class="num">${sum(ls.map(l => l.flighted ? l.flights.length : 0)) || '<span class="muted">—</span>'}</td>
      <td class="num">${sum(ls.map(l => l.extras.length)) ? sum(ls.map(l => l.extras.length)) + (ls.some(l => l.extras.some(x => x.closed)) ? ' <span class="muted xs">(1 ended)</span>' : '') : '<span class="muted">—</span>'}</td>
      <td><span class="pill ${c.split === 'Locked' ? 'warn' : 'info'} nodot">${c.split}</span></td>
      <td>${bandName(bandOf(c))}${c.bandOverride ? ' <span class="muted xs">override</span>' : ''}</td>
      <td>${syncPill(c)}</td><td class="num">${pend ? `<a href="#pending" class="pill warn nodot">${pend} pending</a>` : '<span class="muted">—</span>'}</td>
      <td class="nowrap"><button class="btn sm" data-act="edit-budget" data-id="${c.id}"${gate('Editor')}>${ic('edit')}Edit</button> <button class="btn sm ghost" data-act="open-planner" data-id="${c.id}" data-ch="${ls[0] ? ls[0].ch : ''}">${ic('flight')}Flights</button></td></tr>`;
  }).join('');
  return `${pageHead('Budgets & flights', 'Client total → channels → flights & Extras · two-way HubSpot sync', `${gateHint('Editor')}<a class="btn" href="#pending">${ic('inbox')}Pending (${S.pending.length})</a>`)}
  <div class="small muted" style="margin:-10px 0 14px">Monthly media budgets, ex fees, ex GST · channel = normal budget + Extras ${coTag()} ${qm('A channel budget = BAU (can have replace-type flights, e.g. weekly or a wind-down) + zero or more Extras on top. HubSpot holds the client total + one field per channel (full amount, current month only).')}</div>
  <section class="card"><div class="card-h"><h2>December 2026 budget register</h2><span class="muted small">${S.clients.length} clients · ${fmtMoney(sum(S.clients.map(c => c.total)))}</span><span class="sp"></span>${coTag()}</div>
    <div class="scroll"><table class="t"><thead><tr><th>Client</th><th class="num">Total</th><th>Channel allocation</th><th class="num">Periods</th><th class="num">Extras</th><th>Split</th><th>Size band</th><th>HubSpot</th><th class="num">Pending</th><th></th></tr></thead><tbody>${rows}</tbody></table></div></section>
  <div class="grid2" style="margin-top:16px">
    <section class="card"><div class="card-h"><h3>Scheduled changes</h3>${coTag()}</div><div class="card-b">${S.scheduled.length ? `<ul class="notes-list">${S.scheduled.map(s => `<li><b>${esc(clientById(s.client).name)}</b> · ${s.level === 'total' ? 'Total' : esc(CHANNELS[s.ch].name)} ${fmtMoney(s.old)} → ${fmtMoney(s.new)} · effective ${fmtDate(s.effective)} · by ${esc(pname(s.who))}${s.why ? ` <span class="muted">— ${esc(s.why)}</span>` : ''}</li>`).join('')}</ul><div class="muted small" style="margin-top:8px">Next-month changes are held in the app and written to HubSpot on the 1st. Extras expire at their end date; on 1 Jan the app writes normal-budget amounts only unless new Extras exist.</div>` : '<div class="muted">No scheduled changes</div>'}</div></section>
    <section class="card"><div class="card-h"><h3>How edits work</h3></div><div class="card-b small"><div class="row" style="gap:16px"><span>In the app ${qm('Amounts must balance (left to allocate reaches $0), big jumps need retyping, then written to HubSpot immediately.')}</span><span>In HubSpot ${qm('Detected within ~15 min, held as Pending and posted in the budget channel; an Editor confirms or rejects. Pacing keeps the last confirmed version.')}</span><span>Mid-month on flights ${qm('Old flights are held for pacing and the AM is pinged to re-split.')}</span><span>No /updatebudget ${qm('Friction on purpose: budgets cannot be changed from Slack.')}</span></div></div></section>
  </div>`;
};

/* ---------- Edit budget modal ---------- */
let ED = null;
ACT['edit-budget'] = el => {
  if (!can('Editor')) return;
  const c = clientById(el.dataset.id); const ls = clientLines(c.id);
  ED = { cid: c.id, total: c.total, ch: Object.fromEntries(ls.map(l => [l.ch, l.budget])), orig: { total: c.total, ch: Object.fromEntries(ls.map(l => [l.ch, l.budget])) }, eff: val('gEffective') === 'Today' ? 'today' : 'next', custom: 15, why: '', agreed: false };
  openModal({ title: 'Edit budget · ' + esc(c.name), sub: `December 2026 · ${c.split} split · ${bandName(bandOf(c))} band · big jump ≥ ${val('bigJumpPct', c.id)}% and ≥ ${fmtMoney(val('bigJumpFloor', c.id))}`, wide: true,
    body: `<form data-form="edit-budget" id="ed-form" class="stack" novalidate>
      <div class="grid2"><div class="f"><label for="ed-total">Client monthly total (fixed cap)</label><div class="money-w"><input class="in money" id="ed-total" inputmode="decimal" value="${c.total}" data-inp="ed" data-k="total"></div><div class="xs muted">Was ${fmtMoney(c.total)}</div></div>
        <div class="f"><span class="lbl">Effective from</span><div class="seg" role="group" aria-label="Effective date">${[['today', 'Today (10 Dec)'], ['next', '1st of next month'], ['custom', 'Custom date']].map(([k, l]) => `<button type="button" data-act="ed-eff" data-k="${k}" aria-pressed="${ED.eff === k}">${l}</button>`).join('')}</div>
        <div id="ed-custom" ${ED.eff === 'custom' ? '' : 'hidden'}><select class="in" style="margin-top:6px" aria-label="Custom effective day" data-chg="ed-day">${Array.from({ length: 21 }, (_, i) => i + 11).map(d => `<option value="${d}" ${d === 15 ? 'selected' : ''}>${d} Dec 2026</option>`).join('')}</select></div></div></div>
      <div class="scroll"><table class="t"><thead><tr><th>Channel</th><th class="num">Current</th><th>New amount</th><th>Composition</th><th title="Per-channel lock (proposed)">Lock ${coTag('PROP')}</th></tr></thead><tbody>
      ${ls.map(l => `<tr><td>${chBadge(l.ch)}</td><td class="num">${fmtMoney(l.budget)}</td><td style="min-width:140px"><div class="money-w"><input class="in money" inputmode="decimal" value="${l.budget}" data-inp="ed" data-k="${l.ch}" aria-label="${esc(CHANNELS[l.ch].name)} new amount" ${l.locked ? 'disabled' : ''}></div></td>
        <td class="small muted">${l.extras.length ? 'BAU ' + fmtMoney(l.bau) + ' + Extras ' + fmtMoney(sum(l.extras.map(x => x.amount))) + '<br>changes apply to BAU' : l.flighted ? l.flights.length + ' BAU flights — change triggers re-split' : 'BAU, even spread'}</td>
        <td><button type="button" class="btn sm icon ghost" data-act="ed-lock" data-ch="${l.ch}" aria-pressed="${l.locked}" aria-label="${l.locked ? 'Unlock' : 'Lock'} ${esc(CHANNELS[l.ch].name)}" title="${l.locked ? 'Locked — agreed with client' : 'Unlocked'}">${ic(l.locked ? 'lock' : 'unlock')}</button></td></tr>`).join('')}
      </tbody></table></div>
      <div id="ed-left"></div>
      ${c.split === 'Locked' ? `<div id="ed-locked"></div>` : ''}
      <div class="f"><label for="ed-why">Why? <span class="muted">(${val('gCommentReq').toLowerCase()} — visible to everyone in the change log)</span></label><textarea class="in" id="ed-why" rows="2" placeholder="e.g. Client approved extra $2k for Boxing Day sale" data-inp="ed-why"></textarea></div>
      <div id="ed-jumps"></div>
    </form>`,
    foot: `<span class="muted small" style="margin-right:auto">${ic('hub')} Saves to the app and writes to HubSpot</span><button class="btn" data-close>Cancel</button><button class="btn primary" type="submit" form="ed-form" id="ed-save">Save &amp; sync</button>`,
    onMount: () => edRefresh() });
};
function edChanges() {
  const out = []; const c = clientById(ED.cid);
  if (Math.abs(ED.total - ED.orig.total) > .5) out.push({ level: 'total', old: ED.orig.total, new: ED.total, jump: bigJump(c.id, ED.orig.total, ED.total) });
  Object.keys(ED.ch).forEach(ch => { if (Math.abs(ED.ch[ch] - ED.orig.ch[ch]) > .5) out.push({ level: 'channel', ch, old: ED.orig.ch[ch], new: ED.ch[ch], jump: bigJump(c.id, ED.orig.ch[ch], ED.ch[ch]) }); });
  return out;
}
function leftBar(left, total) {
  const cls = Math.abs(left) < .5 ? 'good' : left > 0 ? 'bad' : 'over';
  const pct = total ? clamp(1 - Math.abs(left) / total, 0, 1) : 0;
  return `<div class="left-bar ${cls}" role="status" aria-live="polite">${ic(Math.abs(left) < .5 ? 'check' : 'alert')}<span>${Math.abs(left) < .5 ? 'Fully allocated — $0 left to allocate' : left > 0 ? fmtMoney(left) + ' left to allocate' : fmtMoney(-left) + ' over-allocated'}</span><span class="meter"><span style="width:${pct * 100}%"></span></span></div>`;
}
function edRefresh() {
  if (!ED) return; const c = clientById(ED.cid);
  const left = ED.total - sum(Object.values(ED.ch));
  $('#ed-left').innerHTML = leftBar(left, ED.total);
  const chs = edChanges();
  const ls = clientLines(c.id);
  const bad = ls.filter(l => ED.ch[l.ch] < sum(l.extras.filter(x => !x.closed).map(x => x.amount)));
  const movedOnly = chs.length && !chs.some(x => x.level === 'total');
  if ($('#ed-locked')) $('#ed-locked').innerHTML = movedOnly || chs.some(x => x.level === 'channel') ? `<label class="note warn" style="cursor:pointer">${ic('lock')}<span><b>Locked split.</b> Channel amounts were agreed with the client — moving money between channels is a budget change. <span class="row" style="margin-top:6px"><input type="checkbox" id="ed-agree" data-chg="ed-agree" ${ED.agreed ? 'checked' : ''}> <span>I confirm the client agreed the new channel split</span></span></span></label>` : '';
  $('#ed-jumps').innerHTML = (chs.length ? `<div class="note ${chs.some(x => x.jump.big) ? 'warn' : ''}">${ic('info')}<span>${chs.map(x => `${x.level === 'total' ? 'Total' : esc(CHANNELS[x.ch].name)}: ${fmtMoney(x.old)} → <b>${fmtMoney(x.new)}</b> (${fmtPct(x.old ? x.jump.diff / x.old : 1, 0, true)})${x.jump.big ? ' — <b>big jump</b>' + (x.jump.retype ? ', retype required' : '') : ''}`).join('<br>')}
    ${ls.some(l => l.flighted && chs.some(x => x.ch === l.ch)) && ED.eff === 'today' ? '<br>Flighted channel changed mid-month → old flights held for pacing and the AM is pinged to re-split.' : ''}</span></div>` : '') +
    (bad.length ? `<div class="note crit">${ic('alert')}<span>${bad.map(l => esc(CHANNELS[l.ch].name)).join(', ')}: amount can’t be below its running Extras. Remove the Extra in the flight planner first.</span></div>` : '');
  const ok = Math.abs(left) < .5 && chs.length && !bad.length && (!$('#ed-locked') || !$('#ed-locked').innerHTML || ED.agreed) && (val('gCommentReq') !== 'Required' || ED.why.trim());
  const b = $('#ed-save'); if (b) { b.disabled = !ok; b.title = !chs.length ? 'No changes yet' : Math.abs(left) >= .5 ? 'Left to allocate must reach $0' : ''; }
}
INP['ed'] = el => { const v = parseMoney(el.value); if (el.dataset.k === 'total') ED.total = v; else ED.ch[el.dataset.k] = v; el.classList.toggle('err', v < 0); edRefresh(); };
INP['ed-why'] = el => { ED.why = el.value; edRefresh(); };
CHG['ed-agree'] = el => { ED.agreed = el.checked; edRefresh(); };
CHG['ed-day'] = el => { ED.custom = +el.value; };
ACT['ed-eff'] = el => { ED.eff = el.dataset.k; $$('[data-act="ed-eff"]').forEach(b => b.setAttribute('aria-pressed', b === el)); $('#ed-custom').hidden = ED.eff !== 'custom'; edRefresh(); };
ACT['ed-lock'] = el => { if (!can('Editor')) return; const c = clientById(ED.cid); const l = lineOf(c.id, el.dataset.ch); l.locked = !l.locked; logChange({ source: 'App', who: S.user, client: c.id, ch: l.ch, level: 'split', old: l.locked ? 'Unlocked' : 'Locked', new: l.locked ? 'Channel locked' : 'Channel unlocked', status: 'applied', confirmedBy: S.user, confirmedAt: S.clock, note: 'Per-channel lock (proposed)' }); bump();
  el.setAttribute('aria-pressed', l.locked); el.innerHTML = ic(l.locked ? 'lock' : 'unlock'); const inp = $(`[data-inp="ed"][data-k="${l.ch}"]`); if (inp) inp.disabled = l.locked; toast(esc(CHANNELS[l.ch].name) + (l.locked ? ' locked' : ' unlocked')); };
SUB['edit-budget'] = () => {
  const chs = edChanges(); if (!chs.length) return;
  const needs = chs.filter(x => x.jump.retype);
  retypeChain(needs, () => { applyBudgetEdit(chs); });
};
function retypeChain(list, done) {
  if (!list.length) return done();
  const x = list[0]; const c = clientById(ED ? ED.cid : x.cid);
  const label = (x.level === 'total' ? 'client total' : CHANNELS[x.ch].name + ' budget');
  openModal({ title: 'Confirm a big change', sub: `${esc(c.name)} · ${label}`, body: `<div class="note warn">${ic('alert')}<span>${fmtMoney(x.old)} → <b>${fmtMoney(x.new)}</b> is a ${fmtPct(Math.abs(x.jump.rel), 0)} change (${fmtMoney(Math.abs(x.jump.diff))}). The ${bandName(bandOf(c))} band flags changes of ≥ ${val('bigJumpPct', c.id)}% and ≥ ${fmtMoney(val('bigJumpFloor', c.id))}.</span></div>
    <form data-form="retype" id="rt-form" class="f"><label for="rt-in">Type the new amount to confirm (paste is disabled)</label><div class="money-w"><input class="in money" id="rt-in" inputmode="decimal" autocomplete="off" placeholder="${x.new.toLocaleString('en-AU')}" data-inp="rt"></div><div class="xs muted" id="rt-msg">Must match ${fmtMoney(x.new)} exactly.</div></form>`,
    foot: `<button class="btn" data-close>Back</button><button class="btn primary" type="submit" form="rt-form" id="rt-ok" disabled>Confirm ${fmtMoney(x.new)}</button>`,
    onMount: m => { const i = $('#rt-in', m); ['paste', 'drop'].forEach(ev => i.addEventListener(ev, e => { e.preventDefault(); $('#rt-msg').textContent = 'Paste is disabled — please type the amount.'; })); } });
  RT = { x, rest: list.slice(1), done };
}
let RT = null;
INP['rt'] = el => { const ok = Math.abs(parseMoney(el.value) - RT.x.new) < .005 && el.value.trim() !== ''; $('#rt-ok').disabled = !ok; el.classList.toggle('err', !ok && el.value.length >= String(Math.round(RT.x.new)).length); };
SUB['retype'] = () => { if ($('#rt-ok').disabled) return; const r = RT; closeModal(); retypeChain(r.rest, r.done); };

function applyBudgetEdit(chs) {
  const c = clientById(ED.cid); const why = ED.why.trim();
  const flexMove = !chs.some(x => x.level === 'total');
  if (ED.eff !== 'today') {
    const eff = ED.eff === 'next' ? tsOf(32) : tsOf(ED.custom);
    chs.forEach(x => { S.scheduled.push({ client: c.id, level: x.level, ch: x.ch, old: x.old, new: x.new, effective: eff, who: S.user, why }); logChange({ source: 'App', who: S.user, client: c.id, ch: x.ch, level: x.level, old: x.old, new: x.new, effective: eff, confirmedBy: S.user, confirmedAt: S.clock, status: 'scheduled', note: why || (ED.eff === 'next' ? 'Written to HubSpot on 1 Jan' : 'Scheduled for ' + fmtDate(eff)) }); });
    closeAllModals(); ED = null; bump(); render();
    toast(`Scheduled for ${fmtDate(eff)} · ${ED === null && eff >= tsOf(32) ? 'written to HubSpot on the 1st' : 'applied on that date'}`, 'ok', 'clock');
    return;
  }
  applyBudgetValues(c, chs, { source: 'App', who: S.user, why, level: flexMove && chs.length > 1 ? 'split' : null });
  closeAllModals(); ED = null; bump(); render();
  if (c.hsSync === 'failed') toast('Saved in the app. The HubSpot write is still failing — retry it in System health.', '', 'alert');
  else toast('Saved · <b>Synced to HubSpot · just now</b>', 'ok', 'hub');
}
/* shared by app edits and confirmations */
function applyBudgetValues(c, chs, o) {
  if (!chs.length) return;
  const resplits = [];
  chs.forEach(x => {
    if (x.level === 'total') c.total = x.new;
    else {
      const l = lineOf(c.id, x.ch); if (!l) return;
      const extras = sum(l.extras.map(e => e.amount));
      const newBau = Math.max(0, x.new - extras);
      if (l.flighted || l.flights.length > 1) { spreadIntoPeriods(l, newBau, TODAY); l.bau = newBau; l.resplit = null; }
      else { l.rebase = { day: TODAY, old: l.bau }; l.bau = newBau; l.flights[0].amount = newBau; }
      l.budget = x.new;
    }
  });
  const split = o.level === 'split' && c.split === 'Flexible';
  chs.forEach(x => logChange({ source: o.source, who: o.who, client: c.id, ch: x.ch, level: split ? 'split' : x.level, old: x.old, new: x.new, effective: tsOf(TODAY), confirmedBy: o.confirmedBy || o.who, confirmedAt: S.clock, status: 'applied',
    note: (o.why || '') + (x.ch && lineOf(c.id, x.ch) && lineOf(c.id, x.ch).flighted ? (o.why ? ' · ' : '') + 'Mid-month: change spread across its periods from 10 Dec' : (x.ch ? (o.why ? ' · ' : '') + 'Mid-month: earlier spend kept, remainder spread over 10–31 Dec' : '')) }));
  if (o.source === 'App' && c.hsSync !== 'failed') { c.hsSync = S.pending.some(p => p.client === c.id) ? 'pending' : 'synced'; c.hsLast = S.clock; S.hubspot.lastSync = S.clock; }
  resplits.forEach(l => { S.alertSeed['resplit|' + l.id] = S.clock; S.slackEvents.push({ ts: S.clock, ch: 'budget', kind: 'resplit', client: c.id, line: l.id }); });
  S.slackEvents.push({ ts: S.clock, ch: 'budget', kind: 'confirmed', client: c.id, changes: chs.map(x => ({ level: x.level, ch: x.ch, old: x.old, new: x.new })), who: o.confirmedBy || o.who, source: o.source, why: o.why });
}

ACT['retry-sync'] = el => { const c = clientById(el.dataset.id); c.hsSync = S.pending.some(p => p.client === c.id) ? 'pending' : 'synced'; c.hsError = null; c.hsValues = null; c.hsLast = S.clock; S.hubspot.failures = 0; S.hubspot.lastSync = S.clock;
  logChange({ source: 'App', who: S.user, client: c.id, level: 'sync', old: 'Out of sync', new: 'HubSpot write retried · succeeded', status: 'applied', confirmedBy: S.user, confirmedAt: S.clock });
  S.slackEvents.push({ ts: S.clock, ch: 'budget', kind: 'sync-ok', client: c.id }); bump(); render(); toast('HubSpot write succeeded · <b>Synced to HubSpot · just now</b>', 'ok', 'hub'); };

/* ---------- Flight planner ---------- */
let PL = null;
ACT['open-planner'] = el => {
  const c = clientById(el.dataset.id); const l = lineOf(c.id, el.dataset.ch) || clientLines(c.id)[0];
  PL = { lid: l.id, bau: l.resplit ? l.resplit.to : l.bau, flights: JSON.parse(JSON.stringify(l.flights)), extras: JSON.parse(JSON.stringify(l.extras)), why: '', sel: null, linkQ: {} };
  if (!l.flighted && PL.flights.length === 1) PL.flights[0].amount = PL.bau;
  const ro = !can('Editor');
  openModal({ title: 'Flight planner · ' + esc(c.name), sub: `${CHANNELS[l.ch].name} · December 2026 · channel budget = BAU + Extras ${ro ? '· <b>read-only (Editors can change)</b>' : ''}`, wide: true,
    body: `<div class="row">${clientLines(c.id).map(x => `<button class="btn sm ${x.id === l.id ? 'primary' : ''}" data-act="open-planner-sw" data-id="${c.id}" data-ch="${x.ch}">${esc(CHANNELS[x.ch].name)}</button>`).join('')}</div>
      <div id="pl-tl"></div><div id="pl-sum"></div>
      <div class="row"><h3>BAU flights</h3><span class="muted small">replace BAU for their dates · must sum to BAU</span><span class="sp"></span>
        <div class="f" style="grid-auto-flow:column;align-items:center;gap:8px"><label for="pl-bau">BAU amount</label><div class="money-w" style="width:130px"><input id="pl-bau" class="in money sm" inputmode="decimal" value="${PL.bau}" data-inp="pl-bau" ${ro ? 'disabled' : ''}></div></div></div>
      <div class="row"><button class="btn sm" data-act="pl-add"${gate('Editor')}>${ic('plus')}Add flight</button><button class="btn sm" data-act="pl-weeks"${gate('Editor')}>${ic('split')}Split month into weeks</button><button class="btn sm ghost" data-act="pl-even"${gate('Editor')}>Use one even flight</button></div>
      <div id="pl-flights"></div>
      <div class="row"><h3>Extras on top of BAU</h3>${coTag()}<span class="muted small">named layers, spread evenly across their dates; may overlap</span><span class="sp"></span><button class="btn sm" data-act="pl-xadd"${gate('Editor')}>${ic('plus')}Add Extra</button></div>
      <div id="pl-extras"></div>
      <div class="f"><label for="pl-why">Why? <span class="muted">(visible to everyone; stored in the change log)</span></label><textarea id="pl-why" class="in" rows="2" placeholder="e.g. Front-loading spend in Dec until Christmas" data-inp="pl-why" ${ro ? 'disabled' : ''}></textarea></div>
      <div><div class="lbl" style="margin-bottom:6px">Preview · expected cumulative spend</div><div id="pl-prev" class="chart" style="height:150px"></div></div>`,
    foot: `<span class="muted small" id="pl-note" style="margin-right:auto"></span><button class="btn" data-close>Close</button><button class="btn primary" data-act="pl-save" id="pl-save"${gate('Editor')}>Save plan</button>`,
    onMount: () => { plRows(); plRefresh(); },
    onClose: () => { PL = null; }
  });
};
ACT['open-planner-sw'] = el => { closeModal(); ACT['open-planner'](el); };
function plRows() {
  const ro = !can('Editor') ? 'disabled' : '';
  const l = S.lines[PL.lid];
  $('#pl-flights').innerHTML = `<div class="scroll"><table class="t"><thead><tr><th>Name</th><th>Reason / commentary</th><th>Start</th><th>End</th><th class="num">Amount</th><th class="num">Per day</th><th></th></tr></thead><tbody>
    ${PL.flights.map((f, i) => `<tr data-i="${i}"><td><input class="in sm" value="${esc(f.name)}" data-inp="pl-f" data-i="${i}" data-k="name" aria-label="Flight name" style="min-width:130px" ${ro}></td>
      <td><input class="in sm" value="${esc(f.reason || '')}" data-inp="pl-f" data-i="${i}" data-k="reason" aria-label="Reason" style="min-width:200px" placeholder="Why this flight?" ${ro}></td>
      <td>${dayPick(f.start, `data-chg="pl-f" data-i="${i}" data-k="start" aria-label="Start day" ${ro}`)}</td><td>${dayPick(f.end, `data-chg="pl-f" data-i="${i}" data-k="end" aria-label="End day" ${ro}`)}</td>
      <td><div class="money-w" style="min-width:110px"><input class="in sm money" inputmode="decimal" value="${f.amount}" data-inp="pl-f" data-i="${i}" data-k="amount" aria-label="Amount" ${ro}></div></td>
      <td class="num muted" data-perday="${i}">${fmtMoney(f.amount / (f.end - f.start + 1))}</td>
      <td class="nowrap"><button class="btn sm icon ghost" data-act="pl-split" data-i="${i}" aria-label="Split flight ${esc(f.name)}" title="Split in two"${gate('Editor')}>${ic('split')}</button><button class="btn sm icon ghost" data-act="pl-del" data-i="${i}" aria-label="Delete flight ${esc(f.name)}" title="Delete"${gate('Editor')} ${PL.flights.length < 2 ? 'disabled' : ''}>${ic('trash')}</button></td></tr>`).join('')}
    </tbody></table></div>`;
  $('#pl-extras').innerHTML = PL.extras.length ? PL.extras.map((x, i) => `<div class="card" style="padding:12px;margin-bottom:10px;box-shadow:none">
    <div class="grid3" style="grid-template-columns:minmax(0,1.2fr) minmax(0,2fr) auto">
      <div class="f"><label>Name</label><input class="in sm" value="${esc(x.name)}" data-inp="pl-x" data-i="${i}" data-k="name" ${ro || (x.closed ? 'disabled' : '')}></div>
      <div class="f"><label>Reason</label><input class="in sm" value="${esc(x.reason || '')}" data-inp="pl-x" data-i="${i}" data-k="reason" placeholder="Why this extra money?" ${ro || (x.closed ? 'disabled' : '')}></div>
      <div class="row" style="align-items:flex-end;flex-wrap:nowrap"><div class="f"><label>Start</label>${dayPick(x.start, `data-chg="pl-x" data-i="${i}" data-k="start" ${ro || (x.closed ? 'disabled' : '')}`)}</div><div class="f"><label>End</label>${dayPick(x.end, `data-chg="pl-x" data-i="${i}" data-k="end" ${ro || (x.closed ? 'disabled' : '')}`)}</div>
        <div class="f"><label>Amount</label><div class="money-w" style="width:110px"><input class="in sm money" inputmode="decimal" value="${x.amount}" data-inp="pl-x" data-i="${i}" data-k="amount" ${ro || (x.closed ? 'disabled' : '')}></div></div>
        <button class="btn sm icon ghost" data-act="pl-xdel" data-i="${i}" aria-label="Remove Extra ${esc(x.name)}"${gate('Editor')} ${x.closed ? 'disabled' : ''}>${ic('trash')}</button></div></div>
    ${x.closed ? `<div class="note" style="margin-top:8px">${ic('check')}<span>Ended ${x.end} Dec · spent ${fmtMoney(x.closed.spent)} of ${fmtMoney(x.amount)} · <b>${fmtMoney(x.closed.unspent)} underspent</b> ${x.closed.separated ? '(linked campaigns — exact)' : '(combined — no campaigns linked)'}. Not rolled into BAU.</span></div>` : ''}
    <details style="margin-top:10px" ${PL.linkOpen === i ? 'open' : ''}><summary class="small" style="cursor:pointer;min-height:32px;display:flex;align-items:center;gap:6px">Link campaigns (optional) ${coTag('NTH')} <span class="muted">${x.campaigns.length ? x.campaigns.length + ' linked' : 'none linked — paced on the combined line'}</span></summary>
      <div class="stack" style="margin-top:8px">
        <div class="note">${ic('info')}<span>Nice to have, not core scope. When campaigns are ticked, spend on them during the Extra’s dates counts towards the Extra and all other spend counts towards BAU — each layer then gets its own expected vs actual, and the underspend at the end is exact. Ticking none is fine: pacing stays on the combined line. A later option would prompt the AM in Slack when a new campaign appears while an Extra is running (“Link it to Extra ‘${esc(x.name)}’?”).</span></div>
        <div class="row"><input class="in sm" style="max-width:240px" type="search" placeholder="Filter campaigns…" aria-label="Filter campaigns" value="${esc(PL.linkQ[i] || '')}" data-inp="pl-lq" data-i="${i}"><button class="btn sm" data-act="pl-lall" data-i="${i}"${gate('Editor')}>Select all matching</button><button class="btn sm ghost" data-act="pl-lnone" data-i="${i}"${gate('Editor')}>Clear</button></div>
        <div class="scroll"><table class="t"><thead><tr><th></th><th>Campaign</th><th>Status</th><th class="num">Spend MTD</th></tr></thead><tbody>
        ${l.tree.filter(cp => !PL.linkQ[i] || cp.name.toLowerCase().includes(PL.linkQ[i].toLowerCase())).map(cp => `<tr><td><input type="checkbox" aria-label="Link ${esc(cp.name)}" data-chg="pl-link" data-i="${i}" data-cid="${cp.id}" ${x.campaigns.includes(cp.id) ? 'checked' : ''} ${ro || (x.closed ? 'disabled' : '')}></td><td>${esc(cp.name)}${cp.firstSeen ? ` <span class="pill info nodot">New ${cp.firstSeen} Dec</span>` : ''}</td><td><span class="pill ${cp.status === 'Active' ? 'ok' : 'grey'}">${cp.status}</span></td><td class="num">${fmtMoney(cp.m.spend)}</td></tr>`).join('')}
        </tbody></table></div></div></details></div>`).join('') : '<div class="muted small">No Extras. Add one for a promo or launch on top of BAU — it raises the channel budget and the client total, so big-jump rules and HubSpot sync apply.</div>';
}
const dayPick = (v, attrs) => `<select class="in sm" ${attrs}>${Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}" ${i + 1 === v ? 'selected' : ''}>${i + 1} Dec</option>`).join('')}</select>`;
function plIssues() {
  const iss = []; const fs = PL.flights.slice().sort((a, b) => a.start - b.start);
  fs.forEach((f, i) => { if (f.end < f.start) iss.push(`“${f.name}” ends before it starts`); if (i && f.start <= fs[i - 1].end) iss.push(`“${f.name}” overlaps “${fs[i - 1].name}”`); });
  PL.extras.forEach(x => { if (x.end < x.start) iss.push(`Extra “${x.name}” ends before it starts`); if (!x.name.trim()) iss.push('An Extra needs a name'); if (x.amount <= 0) iss.push(`Extra “${x.name}” needs an amount`); });
  const covered = new Set(); fs.forEach(f => { for (let d = f.start; d <= f.end; d++) covered.add(d); });
  const gaps = 31 - covered.size;
  return { iss, gaps, left: PL.bau - sum(PL.flights.map(f => f.amount)) };
}
function plRefresh() {
  if (!PL) return; const l = S.lines[PL.lid]; const c = clientById(l.client);
  const { iss, gaps, left } = plIssues();
  const newCh = PL.bau + sum(PL.extras.map(x => x.amount));
  const delta = newCh - l.budget;
  /* timeline */
  const pctL = d => ((d - 1) / 31 * 100).toFixed(3) + '%', pctW = (a, b) => ((b - a + 1) / 31 * 100).toFixed(3) + '%';
  $('#pl-tl').innerHTML = `<div class="tl" role="img" aria-label="Flight timeline for December"><div class="tl-days">${Array.from({ length: 31 }, (_, i) => `<span class="${i + 1 === TODAY ? 'today' : ''}">${(i + 1) % 2 || i + 1 === TODAY ? i + 1 : ''}</span>`).join('')}</div>
    ${PL.extras.map((x, i) => `<div class="tl-track" style="height:34px;margin-bottom:4px"><button class="tl-blk" data-act="pl-xfocus" data-i="${i}" style="left:${pctL(x.start)};width:${pctW(x.start, x.end)};background:var(--gold-tint);border-color:var(--gold);color:var(--gold-ink)${x.closed ? ';border-style:dashed' : ''}" title="${esc(x.name)}: ${fmtMoney(x.amount)} ${x.start}–${x.end} Dec"><b>+ ${esc(x.name)}</b> · ${fmtK(x.amount)}${x.closed ? ' · ended' : ''}</button></div>`).join('')}
    <div class="tl-track">${PL.flights.map((f, i) => `<button class="tl-blk ${f.end < f.start ? 'bad' : ''}" data-act="pl-ffocus" data-i="${i}" style="left:${pctL(f.start)};width:${pctW(f.start, Math.max(f.start, f.end))}" title="${esc(f.name)}: ${fmtMoney(f.amount)} ${f.start}–${f.end} Dec${f.reason ? ' — ' + esc(f.reason) : ''}"><b>${esc(f.name)}</b><br>${fmtK(f.amount)} · ${fmtMoney(f.amount / Math.max(1, f.end - f.start + 1))}/d</button>`).join('')}</div>
    <div class="tl-today" style="left:calc(8px + (100% - 16px) * ${(TODAY - 1) / 31})"></div>
    <div class="xs muted" style="margin-top:6px">Base band = BAU flights · stacked blocks above = Extras on top of BAU</div></div>`;
  $('#pl-sum').innerHTML = `${leftBar(left, PL.bau).replace('left to allocate', 'of BAU left to allocate to flights').replace('Fully allocated — $0', 'BAU fully allocated to flights — $0')}
    <div class="row small" style="margin-top:8px"><span>Channel budget: <b class="tnum">${fmtMoney(l.budget)}</b>${delta ? ` → <b class="tnum">${fmtMoney(newCh)}</b> (BAU ${fmtMoney(PL.bau)} + Extras ${fmtMoney(sum(PL.extras.map(x => x.amount)))})` : ''}</span>
    ${delta ? `<span class="pill warn nodot">Client total ${fmtMoney(c.total)} → ${fmtMoney(c.total + delta)} · budget change · writes to HubSpot</span>` : ''}${gaps ? `<span class="pill grey nodot">${gaps} day${gaps > 1 ? 's' : ''} with no BAU flight</span>` : ''}</div>
    ${iss.length ? `<div class="note crit" style="margin-top:8px">${ic('alert')}<span>${iss.map(esc).join('<br>')}</span></div>` : ''}`;
  const save = $('#pl-save'); if (save && can('Editor')) { save.disabled = Math.abs(left) >= .5 || iss.length > 0; save.title = Math.abs(left) >= .5 ? 'Flights must sum to the BAU amount' : ''; }
  $('#pl-note').textContent = l.resplit ? 'Re-split needed: flights must sum to the new BAU ' + fmtMoney(l.resplit.to) : '';
  /* preview */
  const el = $('#pl-prev');
  const tmp = { flights: PL.flights, rebase: null, flighted: true, bau: PL.bau, groups: { bau: [] } };
  let s = 0, bs = 0; const cum = [], bcum = [];
  for (let d = 1; d <= 31; d++) { const b = bauPlanned(tmp, d); bs += b; s += b + sum(PL.extras.map(x => x.closed ? extraEff(x, d) : extraPlanned(x, d))); cum.push(s); bcum.push(bs); }
  const W = Math.max(260, el.clientWidth || 600), H = 150, m = { l: 50, r: 10, t: 8, b: 22 }, iw = W - m.l - m.r, ih = H - m.t - m.b, mx = Math.max(1, s, l.budget) * 1.05;
  const X = d => m.l + (d - .5) / 31 * iw, Y = v => m.t + ih - v / mx * ih;
  const P = a => a.map((v, i) => `${X(i + 1).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
  el.innerHTML = `<svg width="${W}" height="${H}" aria-hidden="true"><g class="axis">${[0, mx / 2, mx / 1.05].map(v => `<line class="gridl" x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${m.l - 6}" y="${Y(v) + 4}" text-anchor="end">${fmtK(Math.round(v / 100) * 100)}</text>`).join('')}${[1, 10, 20, 31].map(d => `<text x="${X(d)}" y="${H - 6}" text-anchor="middle">${d} Dec</text>`).join('')}</g>
    <polygon points="${P(bcum)} ${X(31)},${Y(0)} ${X(1)},${Y(0)}" fill="var(--brand-tint)"/><polygon points="${P(cum)} ${bcum.map((v, i) => `${X(i + 1).toFixed(1)},${Y(v).toFixed(1)}`).reverse().join(' ')}" fill="var(--gold-tint)" stroke="var(--gold)" stroke-width="1"/>
    <polyline points="${P(cum)}" fill="none" stroke="var(--ink-muted)" stroke-width="1.5" stroke-dasharray="5 4"/><line x1="${X(TODAY - .5)}" x2="${X(TODAY - .5)}" y1="${m.t}" y2="${m.t + ih}" stroke="var(--brand-ink)"/></svg>`;
}
INP['pl-bau'] = el => { PL.bau = parseMoney(el.value); if (PL.flights.length === 1) { PL.flights[0].amount = PL.bau; const i = $('[data-inp="pl-f"][data-i="0"][data-k="amount"]'); if (i) i.value = PL.bau; } plRefresh(); };
INP['pl-f'] = el => { const f = PL.flights[+el.dataset.i]; const k = el.dataset.k; f[k] = k === 'amount' ? parseMoney(el.value) : el.value; const pd = $(`[data-perday="${el.dataset.i}"]`); if (pd) pd.textContent = fmtMoney(f.amount / Math.max(1, f.end - f.start + 1)); plRefresh(); };
CHG['pl-f'] = el => { const f = PL.flights[+el.dataset.i]; f[el.dataset.k] = +el.value; plRows(); plRefresh(); };
INP['pl-x'] = el => { const x = PL.extras[+el.dataset.i]; const k = el.dataset.k; x[k] = k === 'amount' ? parseMoney(el.value) : el.value; plRefresh(); };
CHG['pl-x'] = el => { PL.extras[+el.dataset.i][el.dataset.k] = +el.value; plRefresh(); };
INP['pl-why'] = el => { PL.why = el.value; };
INP['pl-lq'] = el => { PL.linkQ[+el.dataset.i] = el.value; PL.linkOpen = +el.dataset.i; clearTimeout(pfT); pfT = setTimeout(() => { plRows(); const i = $(`[data-inp="pl-lq"][data-i="${el.dataset.i}"]`); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 150); };
CHG['pl-link'] = el => { const x = PL.extras[+el.dataset.i]; const id = el.dataset.cid; x.campaigns = el.checked ? x.campaigns.concat(id) : x.campaigns.filter(z => z !== id); PL.linkOpen = +el.dataset.i; plRows(); plRefresh(); };
ACT['pl-lall'] = el => { const i = +el.dataset.i; const x = PL.extras[i]; const q = (PL.linkQ[i] || '').toLowerCase(); S.lines[PL.lid].tree.filter(cp => !q || cp.name.toLowerCase().includes(q)).forEach(cp => { if (!x.campaigns.includes(cp.id)) x.campaigns.push(cp.id); }); PL.linkOpen = i; plRows(); plRefresh(); };
ACT['pl-lnone'] = el => { const i = +el.dataset.i; PL.extras[i].campaigns = []; PL.linkOpen = i; plRows(); plRefresh(); };
ACT['pl-add'] = () => { const last = PL.flights.slice().sort((a, b) => b.end - a.end)[0]; const st = last && last.end < 31 ? last.end + 1 : 25; PL.flights.push({ id: uid('f'), name: 'New flight', reason: '', start: st, end: 31, amount: Math.max(0, round(PL.bau - sum(PL.flights.map(f => f.amount)), 2)) }); plRows(); plRefresh(); };
ACT['pl-weeks'] = () => {
  const weeks = [[1, 6], [7, 13], [14, 20], [21, 27], [28, 31]];
  let acc = 0;
  PL.flights = weeks.map(([a, b], i) => { const amt = i === weeks.length - 1 ? round(PL.bau - acc, 2) : Math.round(PL.bau * (b - a + 1) / 31); acc += amt; return { id: uid('f'), name: 'Week ' + (i + 1) + ' (' + a + '–' + b + ' Dec)', reason: '', start: a, end: b, amount: amt }; });
  plRows(); plRefresh(); toast('Split into 5 weeks (Mon–Sun) · amounts by days — adjust per week');
};
ACT['pl-even'] = () => { PL.flights = [{ id: uid('f'), name: 'BAU', reason: 'Even spread across the month', start: 1, end: 31, amount: PL.bau }]; plRows(); plRefresh(); };
ACT['pl-split'] = el => { const i = +el.dataset.i; const f = PL.flights[i]; if (f.end <= f.start) return toast('A one-day flight can’t be split. Choose a flight of two days or more.', '', 'info'); const mid = Math.floor((f.start + f.end) / 2); const days1 = mid - f.start + 1, days = f.end - f.start + 1; const a1 = Math.round(f.amount * days1 / days); const f2 = { id: uid('f'), name: f.name + ' (2)', reason: f.reason, start: mid + 1, end: f.end, amount: round(f.amount - a1, 2) }; f.end = mid; f.amount = a1; PL.flights.splice(i + 1, 0, f2); plRows(); plRefresh(); };
ACT['pl-del'] = el => { PL.flights.splice(+el.dataset.i, 1); plRows(); plRefresh(); };
ACT['pl-xadd'] = () => { PL.extras.push({ id: uid('x'), name: 'New Extra', reason: '', amount: 1000, start: TODAY, end: 31, campaigns: [] }); plRows(); plRefresh(); };
ACT['pl-xdel'] = el => { PL.extras.splice(+el.dataset.i, 1); plRows(); plRefresh(); };
ACT['pl-ffocus'] = el => { const i = $(`[data-inp="pl-f"][data-i="${el.dataset.i}"][data-k="amount"]`); if (i) i.focus(); };
ACT['pl-xfocus'] = el => { const i = $(`[data-inp="pl-x"][data-i="${el.dataset.i}"][data-k="amount"]`); if (i) i.focus(); };
ACT['pl-save'] = () => {
  if (!can('Editor') || !PL) return;
  const l = S.lines[PL.lid]; const c = clientById(l.client);
  const newCh = PL.bau + sum(PL.extras.map(x => x.amount));
  const delta = round(newCh - l.budget, 2);
  const commit = () => {
    const why = PL.why.trim();
    const desc = fs => fs.length === 1 && fs[0].start === 1 && fs[0].end === 31 ? 'Single flight 1–31 Dec · ' + fmtMoney(fs[0].amount) : fs.map(f => `${f.name} ${f.start}–${f.end} ${fmtMoney(f.amount)}`).join(' · ');
    const oldF = desc(l.flights), newF = desc(PL.flights);
    if (oldF !== newF || PL.flights.some((f, i) => (l.flights[i] || {}).reason !== f.reason)) logChange({ source: 'App', who: S.user, client: c.id, ch: l.ch, level: 'flight', old: oldF, new: newF, effective: tsOf(TODAY), confirmedBy: S.user, confirmedAt: S.clock, status: 'applied', note: why || PL.flights.map(f => f.reason).filter(Boolean).join('; ') });
    const oldX = Object.fromEntries(l.extras.map(x => [x.id, x]));
    PL.extras.forEach(x => {
      const o = oldX[x.id];
      if (!o) logChange({ source: 'App', who: S.user, client: c.id, ch: l.ch, level: 'extra', old: '—', new: `Added Extra “${x.name}” ${fmtMoney(x.amount)} (${x.start}–${x.end} Dec)`, effective: tsOf(TODAY), confirmedBy: S.user, confirmedAt: S.clock, status: 'applied', note: why || x.reason });
      else if (o.amount !== x.amount || o.start !== x.start || o.end !== x.end || o.name !== x.name || o.reason !== x.reason) logChange({ source: 'App', who: S.user, client: c.id, ch: l.ch, level: 'extra', old: `${o.name} ${fmtMoney(o.amount)} (${o.start}–${o.end})`, new: `${x.name} ${fmtMoney(x.amount)} (${x.start}–${x.end})`, effective: tsOf(TODAY), confirmedBy: S.user, confirmedAt: S.clock, status: 'applied', note: why || x.reason });
      const oc = o ? o.campaigns : [];
      x.campaigns.filter(z => !oc.includes(z)).forEach(z => logChange({ source: 'App', who: S.user, client: c.id, ch: l.ch, level: 'link', old: '—', new: `Linked “${(l.tree.find(t => t.id === z) || {}).name}” to Extra “${x.name}”`, status: 'applied', confirmedBy: S.user, confirmedAt: S.clock, note: 'Campaign linking (nice to have)' }));
      oc.filter(z => !x.campaigns.includes(z)).forEach(z => logChange({ source: 'App', who: S.user, client: c.id, ch: l.ch, level: 'link', old: `Linked “${(l.tree.find(t => t.id === z) || {}).name}”`, new: 'Unlinked from Extra “' + x.name + '”', status: 'applied', confirmedBy: S.user, confirmedAt: S.clock }));
    });
    l.extras.filter(x => !PL.extras.some(y => y.id === x.id)).forEach(x => logChange({ source: 'App', who: S.user, client: c.id, ch: l.ch, level: 'extra', old: `Extra “${x.name}” ${fmtMoney(x.amount)}`, new: 'Removed', effective: tsOf(TODAY), confirmedBy: S.user, confirmedAt: S.clock, status: 'applied', note: why }));
    const wasResplit = !!l.resplit;
    l.flights = PL.flights.map(f => Object.assign({}, f)).sort((a, b) => a.start - b.start); l.flighted = !(l.flights.length === 1 && l.flights[0].start === 1 && l.flights[0].end === 31);
    if (l.bau !== PL.bau && !l.flighted) { l.rebase = { day: TODAY, old: l.bau }; }
    l.bau = PL.bau; l.extras = PL.extras.map(x => Object.assign({}, x)); l.budget = newCh; l.resplit = null;
    if (wasResplit) { S.alertState['resplit|' + l.id] = { status: 'resolved', by: S.user, at: S.clock }; S.closedAlerts.unshift({ ref: S.alertRefs['resplit|' + l.id] || 'BJ', type: 'resplit', client: c.id, ch: l.ch, first: S.alertSeed['resplit|' + l.id] || S.clock, closed: S.clock, by: pname(S.user) + ' — flights re-split', sev: 'pk' }); }
    if (delta) { logChange({ source: 'App', who: S.user, client: c.id, level: 'total', old: c.total, new: c.total + delta, effective: tsOf(TODAY), confirmedBy: S.user, confirmedAt: S.clock, status: 'applied', note: 'Channel ' + CHANNELS[l.ch].name + ' ' + fmtMoney(newCh - delta) + ' → ' + fmtMoney(newCh) + (why ? ' · ' + why : '') }); c.total += delta; S.slackEvents.push({ ts: S.clock, ch: 'budget', kind: 'confirmed', client: c.id, changes: [{ level: 'channel', ch: l.ch, old: newCh - delta, new: newCh }], who: S.user, source: 'App', why }); }
    if (c.hsSync !== 'failed') { c.hsLast = S.clock; S.hubspot.lastSync = S.clock; }
    bump(); closeAllModals(); render();
    toast(delta ? 'Plan saved · <b>Synced to HubSpot · just now</b>' : 'Plan saved' + (wasResplit ? ' · re-split done, alert closed' : ''), 'ok', delta ? 'hub' : 'check');
  };
  if (delta) {
    const j1 = bigJump(c.id, l.budget, newCh), j2 = bigJump(c.id, c.total, c.total + delta);
    const list = []; if (j1.retype) list.push({ level: 'channel', ch: l.ch, old: l.budget, new: newCh, jump: j1, cid: c.id }); else if (j2.retype) list.push({ level: 'total', old: c.total, new: c.total + delta, jump: j2, cid: c.id });
    ED = null; retypeChain(list, commit);
  } else commit();
};
