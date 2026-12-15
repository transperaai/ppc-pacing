/* ================= Flight planner v2: job-based side panel =================
   Overrides ACT['open-planner'] (all entry points: Flight planner button, Edit plan, re-split links).
   Builds a proposed plan (normal budget, flights, Extras) and hands it to the existing save logic
   (ACT['pl-save']: big-jump retype, change log, HubSpot sync toast, budget-channel events). */
let FP = null;
const fpMoneyTxt = v => typeof v === 'number' && isFinite(v) ? Math.round(v).toLocaleString('en-AU') : v;
const FP_DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const fpDow = d => FP_DOW[new Date(2026, 11, d).getDay()];
const fpDays = (a, b) => a === 1 && b === MONTH_DAYS ? 'all month' : a === b ? `${a} Dec` : `${a}–${b} Dec`;
const fpClone = o => JSON.parse(JSON.stringify(o));
/* Mon–Sun calendar weeks of December 2026, partial first/last week included */
function fpWeeks() {
  const out = []; let s = 1;
  for (let d = 1; d <= MONTH_DAYS; d++) if (new Date(2026, 11, d).getDay() === 0 || d === MONTH_DAYS) { out.push([s, d]); s = d + 1; }
  return out;
}
/* split an amount across periods by days, whole dollars, last period takes the remainder */
function fpByDays(total, periods) {
  let acc = 0; return periods.map(([a, b], i) => { const v = i === periods.length - 1 ? round(total - acc, 2) : Math.round(total * (b - a + 1) / MONTH_DAYS); acc += v; return v; });
}
function fpBase(l) { return { bau: l.resplit ? l.resplit.to : l.bau, flights: fpClone(l.flights), extras: fpClone(l.extras), flighted: !!l.flighted }; }
/* current spread of the normal budget, for prefilling the spread pane */
function fpSpreadOf(l, bau) {
  if (!l.flighted && !(l.flights.length > 1)) return { mode: 'even', weeks: fpByDays(bau, fpWeeks()), periods: [{ name: '', start: 1, end: MONTH_DAYS, amount: bau }] };
  const fs = l.flights.slice().sort((a, b) => a.start - b.start); const wk = fpWeeks();
  const isWeeks = fs.length === wk.length && fs.every((f, i) => f.start === wk[i][0] && f.end === wk[i][1]);
  return { mode: isWeeks ? 'weeks' : 'custom', weeks: isWeeks ? fs.map(f => f.amount) : fpByDays(bau, wk), periods: fs.map(f => ({ id: f.id, name: f.name, start: f.start, end: f.end, amount: f.amount, reason: f.reason })) };
}

ACT['open-planner'] = el => {
  const c = clientById(el.dataset.id); if (!c) return;
  const ls = clientLines(c.id);
  let l = el.dataset.ch && lineOf(c.id, el.dataset.ch);
  if (!l) { const w = worstLineOf(ls.map(pacing)); l = w ? w.line : ls[0]; }
  if (!l) return;
  FP = { cid: c.id, lid: l.id, job: null, tried: false };
  if (el.dataset.job && can('Editor')) fpStartJob(el.dataset.job);   // e.g. Re-spread opens straight on Change the spread
  openModal({ title: `<span class="ap-overline fp-ov">Plan flights · ${esc(c.name)}</span><span class="fp-title">${esc(CHANNELS[l.ch].name)}</span>`, drawer: true, label: 'Flight planner',
    body: `<div id="fp-root"></div>`,
    foot: `<div class="fp-foot"><span class="fp-sum small" id="fp-sum"></span><button class="btn ghost" data-close>Cancel</button><button class="btn primary" data-act="fp-save" id="fp-save"${gate('Editor')}>Save plan</button></div>`,
    onMount: m => { m.classList.add('fp'); fpRender(); },
    onClose: () => { FP = null; if (FP_SAVE && !FP_SAVE.logged) FP_SAVE = null; } });
};
ACT['fp-ch'] = el => { if (!FP) return; const l = lineOf(FP.cid, el.dataset.ch); if (!l) return; FP.lid = l.id; FP.job = null; FP.tried = false; FP.confirm = null;
  const t = $('.modal.fp .fp-title'); if (t) t.textContent = CHANNELS[l.ch].name; fpRender(); };

/* ---------- job state ---------- */
function fpStartJob(job, opts = {}) {
  const l = S.lines[FP.lid]; const b = fpBase(l);
  FP.job = job; FP.tried = false; FP.confirm = null; FP.why = ''; FP.approved = false; FP.editId = opts.id || null; FP.from = opts.from || null;
  if (job === 'extra') {
    const x = opts.id ? b.extras.find(e => e.id === opts.id) : null;
    FP.x = x ? { name: x.name, amount: String(x.amount), start: x.start, end: x.end, reason: x.reason || '' } : { name: '', amount: '', start: Math.min(MONTH_DAYS, TODAY + 1), end: MONTH_DAYS, reason: '' };
  }
  if (job === 'spread') { const sp = fpSpreadOf(l, b.bau); FP.sp = { mode: sp.mode, weeks: sp.weeks.map(fpMoneyTxt), periods: sp.periods.map(p => Object.assign({}, p, { amount: fpMoneyTxt(p.amount) })) }; if (opts.mode) FP.sp.mode = opts.mode; }
  if (job === 'remove') FP.rm = { kind: opts.kind, id: opts.id };
}
ACT['fp-job'] = el => { if (!FP || !can('Editor')) return; const j = el.dataset.job; if (j === 'edit') { FP.job = 'edit'; FP.tried = false; FP.confirm = null; } else fpStartJob(j); fpRender(); };
ACT['fp-edit'] = el => { if (!FP || !can('Editor')) return; const k = el.dataset.kind; if (k === 'extra') fpStartJob('extra', { id: el.dataset.id, from: 'edit' }); else if (k === 'flight') fpStartJob('spread', { from: 'edit', mode: 'custom' }); else { const cid = FP.cid, ch = S.lines[FP.lid].ch; closeModal(); ACT['edit-budget']({ dataset: { id: cid, mode: 'channel', ch } }); return; } fpRender(); };
ACT['fp-rm'] = el => { if (!FP || !can('Editor')) return; FP.confirm = { kind: el.dataset.kind, id: el.dataset.id }; fpRender(); };
ACT['fp-rm-no'] = () => { if (!FP) return; FP.confirm = null; FP.job = 'edit'; fpRender(); };
ACT['fp-rm-yes'] = () => { if (!FP || !FP.confirm) return; const cf = FP.confirm; fpStartJob('remove', cf); FP.from = 'edit'; fpRender(); };
ACT['fp-back'] = () => { if (!FP) return; FP.job = 'edit'; FP.tried = false; FP.confirm = null; fpRender(); };
ACT['fp-mode'] = el => { if (!FP || !FP.sp) return; FP.sp.mode = el.dataset.k; fpRender(); };
/* new period: take the free days after the last period, or split the last period in two (amount moved by days, total unchanged) */
ACT['fp-padd'] = () => { if (!FP) return; const ps = FP.sp.periods; const last = ps.slice().sort((a, b) => b.end - a.end)[0];
  if (!last) { ps.push({ id: uid('f'), name: '', start: 1, end: MONTH_DAYS, amount: String(fpBase(S.lines[FP.lid]).bau) }); return fpRender(); }
  if (last.end < MONTH_DAYS) { ps.push({ id: uid('f'), name: '', start: last.end + 1, end: MONTH_DAYS, amount: '0' }); return fpRender(); }
  if (last.end === last.start) { toast('The last period is a single day — shorten a period first to make room.', '', 'info'); return; }
  const mid = Math.floor((last.start + last.end) / 2); const amt = parseMoney(String(last.amount)) || 0; const moved = Math.round(amt * (last.end - mid) / (last.end - last.start + 1));
  last.amount = String(round(amt - moved, 2)); const st = mid + 1; last.end = mid;
  ps.push({ id: uid('f'), name: '', start: st, end: MONTH_DAYS, amount: String(moved) }); fpRender(); };
ACT['fp-pdel'] = el => { if (!FP) return; FP.sp.periods.splice(+el.dataset.i, 1); fpRender(); };
INP['fp-x'] = el => { FP.x[el.dataset.k] = el.value; fpLive(); };
CHG['fp-x'] = el => { FP.x[el.dataset.k] = el.type === 'checkbox' ? el.checked : +el.value; fpLive(); };
INP['fp-w'] = el => { FP.sp.weeks[+el.dataset.i] = el.value; fpLive(); };
INP['fp-p'] = el => { FP.sp.periods[+el.dataset.i].amount = el.value; fpLive(); };
CHG['fp-p'] = el => { FP.sp.periods[+el.dataset.i][el.dataset.k] = +el.value; fpLive(); };
INP['fp-why'] = el => { FP.why = el.value; fpLive(); };
CHG['fp-ok'] = el => { FP.approved = el.checked; fpLive(); };

/* ---------- proposal + validation ---------- */
function fpProposal() {
  const l = S.lines[FP.lid]; const b = fpBase(l); const err = {}; let summary = ''; let changed = false; let fyi = null;
  const money = v => { const n = parseMoney(String(v || '')); return isFinite(n) ? n : NaN; };
  if (FP.job === 'extra') {
    const x = FP.x; const amt = money(x.amount);
    if (!x.name.trim()) err.name = 'Give the Extra a name, e.g. “Boxing Day sale”.';
    if (!(amt > 0)) err.amount = 'Enter an amount above $0.';
    if (x.end < x.start) err.dates = 'The end date is before the start date.';
    if (x.end < TODAY && !FP.editId) err.dates = err.dates || 'This Extra would already be over. Pick dates from today onwards.';
    const ex = { id: FP.editId || uid('x'), name: x.name.trim(), amount: amt > 0 ? amt : 0, start: x.start, end: x.end, reason: x.reason.trim(), campaigns: [] };
    if (FP.editId) { const i = b.extras.findIndex(e => e.id === FP.editId); const o = b.extras[i]; ex.campaigns = o.campaigns; ex.reason = FP.why.trim() || o.reason; b.extras[i] = Object.assign({}, o, ex);
      changed = o.name !== ex.name || o.amount !== ex.amount || o.start !== ex.start || o.end !== ex.end;
      summary = changed ? `Changes ${o.name}: ${o.amount !== ex.amount ? `${fmtMoney(o.amount)} → ${fmtMoney(ex.amount)}, ` : ''}${fpDays(ex.start, ex.end)}` : 'No changes yet'; }
    else { ex.reason = FP.why.trim(); b.extras.push(ex); changed = true; summary = `Adds ${amt > 0 ? fmtMoney(amt) : '$—'} Extra, ${fpDays(x.start, x.end)}`; fyi = { name: ex.name, amount: ex.amount, start: ex.start, end: ex.end }; }
  } else if (FP.job === 'spread') {
    const sp = FP.sp; const bau = b.bau;
    if (sp.mode === 'even') { b.flights = [{ id: uid('f'), name: 'Normal budget', reason: FP.why.trim() || 'Even spread across the month', start: 1, end: MONTH_DAYS, amount: bau }]; b.flighted = false; summary = `Spreads the normal budget ${fmtMoney(bau)} evenly all month`; }
    else if (sp.mode === 'weeks') { const wk = fpWeeks(); const am = sp.weeks.map(money);
      am.forEach((v, i) => { if (!(v >= 0)) err['w' + i] = 'Enter an amount (0 or more).'; });
      b.flights = wk.map(([a, e], i) => ({ id: uid('f'), name: `Week ${i + 1}`, reason: FP.why.trim(), start: a, end: e, amount: am[i] >= 0 ? am[i] : 0 })); b.flighted = true;
      summary = `Spreads the normal budget week by week (${wk.length} weeks)`; }
    else { const ps = sp.periods; const am = ps.map(p => money(p.amount));
      if (!ps.length) err.periods = 'Add at least one period.';
      ps.forEach((p, i) => { if (p.end < p.start) err['p' + i] = 'Ends before it starts.'; else if (!(am[i] >= 0)) err['p' + i] = 'Enter an amount (0 or more).'; });
      const srt = ps.map((p, i) => Object.assign({ i }, p)).sort((a, z) => a.start - z.start);
      srt.forEach((p, k) => { if (k && p.start <= srt[k - 1].end) err['p' + p.i] = err['p' + p.i] || `Overlaps ${fpDays(srt[k - 1].start, srt[k - 1].end)}.`; });
      b.flights = srt.map((p, k) => ({ id: p.id || uid('f'), name: p.name || `Period ${k + 1}`, reason: FP.why.trim() || p.reason || '', start: p.start, end: p.end, amount: am[p.i] >= 0 ? am[p.i] : 0 })); b.flighted = true;
      summary = `Spreads the normal budget across ${ps.length} period${ps.length === 1 ? '' : 's'}`; }
    const tot = sum(b.flights.map(f => f.amount)); const left = round(bau - tot, 2);
    if (Math.abs(left) >= .5) err.sum = left > 0 ? `${fmtMoney(left)} left to plan — periods must add up to ${fmtMoney(bau)}.` : `${fmtMoney(-left)} over — periods must add up to ${fmtMoney(bau)}.`;
    FP.left = left;
    const cur = fpSpreadOf(l, b.bau); changed = JSON.stringify(b.flights.map(f => [f.start, f.end, f.amount])) !== JSON.stringify((l.flighted || l.flights.length > 1 ? l.flights : [{ start: 1, end: MONTH_DAYS, amount: b.bau }]).slice().sort((a, z) => a.start - z.start).map(f => [f.start, f.end, f.amount])) || !!l.resplit;
    void cur; if (!changed) summary = 'No changes yet';
  } else if (FP.job === 'remove') {
    const r = FP.rm;
    if (r.kind === 'extra') { const x = b.extras.find(e => e.id === r.id); b.extras = b.extras.filter(e => e.id !== r.id); summary = `Removes ${x.name} (−${fmtMoney(x.amount)})`; }
    else { const f = b.flights.find(e => e.id === r.id); b.flights = b.flights.filter(e => e.id !== r.id); b.bau = round(b.bau - f.amount, 2); summary = `Removes ${f.name} ${fpDays(f.start, f.end)} (−${fmtMoney(f.amount)})`; }
    changed = true;
  }
  if (FP.job && FP.job !== 'edit') {
    if (!FP.why.trim()) err.why = 'Say why — it goes in the change log for everyone to see.';
    const newCh = b.bau + sum(b.extras.map(x => x.amount));
    b.raises = newCh > l.budget + .005;
    if ((FP.job === 'extra' && !FP.editId || b.raises) && !FP.approved) err.ok = 'Tick this to confirm the client approved the extra spend.';
    if (!changed && !Object.keys(err).length) err.none = 'Nothing has changed yet.';
  }
  b.budget = b.bau + sum(b.extras.map(x => x.amount));
  return { l, b, err, summary, changed, fyi };
}
/* preview line built from the proposal, paced with the real spend */
function fpPreviewLine(l, b) {
  const tmp = Object.assign({}, l, { id: 'fp~prev', bau: b.bau, flights: b.flights, extras: b.extras, flighted: b.flighted, budget: b.budget, resplit: null });
  if (b.flighted) tmp.rebase = null;
  memo.delete('p:fp~prev'); memo.delete('ly:fp~prev');
  return tmp;
}
const fpBauExp = (x, L) => { let s = 0; for (let d = 1; d <= L; d++) s += bauPlanned(x, d); return s; };

/* ---------- render ---------- */
function fpNow(l) {
  const sp = fpSpreadOf(l, l.bau);
  const how = sp.mode === 'even' ? 'spread evenly all month' : sp.mode === 'weeks' ? 'spread week by week' : `in ${l.flights.length} periods`;
  return `<div class="fp-now" aria-label="Current plan"><span class="fp-nowl">Now</span>
    <span class="fp-pill">Normal budget <b>${fmtMoney(l.bau)}</b> ${how}</span>
    ${l.extras.filter(x => !x.closed).map(x => `<span class="fp-pill x" title="${esc(x.reason || '')}">Extra ${esc(x.name)} <b>${fmtMoney(x.amount)}</b> ${fpDays(x.start, x.end)}</span>`).join('')}
    ${l.extras.filter(x => x.closed).map(x => `<span class="fp-pill end">${esc(x.name)} ended, ${fmtMoney(x.closed.unspent)} unspent</span>`).join('')}
    ${l.resplit ? `<span class="fp-pill warn">${ic('alert')}Budget changed to ${fmtMoney(l.resplit.to)} — re-spread the normal budget</span>` : ''}</div>`;
}
function fpJobs() {
  const ro = !can('Editor'); const J = [['extra', 'Add an Extra', 'Promo or launch money on top', 'plus'], ['edit', 'Edit Extras', 'Change or remove an Extra', 'edit']];
  const cur = FP.job === 'remove' || (FP.from === 'edit') ? 'edit' : FP.job;
  return `<div class="fp-jobs" role="group" aria-label="What do you want to do?">${J.map(([k, t, s, i]) => `<button class="fp-job${cur === k ? ' sel' : ''}" data-act="fp-job" data-job="${k}" aria-pressed="${cur === k}"${gate('Editor')}>
    <span class="fp-ji">${ic(i)}</span><span class="fp-jt">${t}</span><span class="fp-js">${s}</span>${ro ? `<span class="fp-lock">${ic('lock')}Editors only</span>` : ''}</button>`).join('')}</div>`;
}
const fpErr = k => FP.tried && FP.err && FP.err[k] ? `<div class="fp-err" role="alert">${ic('alert')}${esc(FP.err[k])}</div>` : '';
const fpDaySel = (v, attrs, lab) => `<select class="in" ${attrs} aria-label="${lab}">${Array.from({ length: MONTH_DAYS }, (_, i) => `<option value="${i + 1}" ${i + 1 === v ? 'selected' : ''}>${fpDow(i + 1)} ${i + 1} Dec</option>`).join('')}</select>`;
function fpWhy(ph) {
  return `<div class="f"><label for="fp-why">Why? <span class="muted">(required)</span></label><textarea id="fp-why" class="in${FP.tried && FP.err.why ? ' err' : ''}" rows="2" data-inp="fp-why" placeholder="${esc(ph)}">${esc(FP.why)}</textarea>${fpErr('why')}</div>`;
}
function fpApprove(need) {
  return need ? `<label class="fp-chk"><input type="checkbox" data-chg="fp-ok" ${FP.approved ? 'checked' : ''}> The client has approved this extra spend</label>${fpErr('ok')}` : '';
}
function fpPane(l) {
  if (FP.job === 'extra') { const x = FP.x;
    return `<div class="fp-pane">${FP.from === 'edit' ? `<button class="btn ghost sm fp-back" data-act="fp-back">${ic('chev')}Back to the list</button>` : ''}<h3>${FP.editId ? 'Edit Extra' : 'Add an Extra'}</h3>
      <div class="fp-g2"><div class="f"><label for="fp-xn">Name</label><input id="fp-xn" class="in${FP.tried && FP.err.name ? ' err' : ''}" data-inp="fp-x" data-k="name" value="${esc(x.name)}" placeholder="e.g. Boxing Day sale">${fpErr('name')}</div>
        <div class="f"><label for="fp-xa">Amount</label><div class="money-w"><input id="fp-xa" class="in money${FP.tried && FP.err.amount ? ' err' : ''}" inputmode="decimal" data-inp="fp-x" data-k="amount" value="${esc(x.amount)}" placeholder="3,000"></div>${fpErr('amount')}</div></div>
      <div class="fp-g2"><div class="f"><label>Start date</label>${fpDaySel(x.start, 'data-chg="fp-x" data-k="start"', 'Start date')}</div><div class="f"><label>End date</label>${fpDaySel(x.end, 'data-chg="fp-x" data-k="end"', 'End date')}</div></div>${fpErr('dates')}
      ${fpWhy('e.g. Boxing Day sale agreed with the client on 9 Dec')}${fpApprove(!FP.editId || (FP.prop && FP.prop.b.raises))}</div>`; }
  if (FP.job === 'spread') { const sp = FP.sp; const wk = fpWeeks();
    const modes = [['even', 'Even'], ['weeks', 'Week by week'], ['custom', 'Custom dates']];
    let inner = '';
    if (sp.mode === 'even') inner = `<p class="small muted">The normal budget of ${fmtMoney(fpBase(l).bau)} is spent at the same rate every day, about ${fmtMoney(fpBase(l).bau / MONTH_DAYS)} a day.</p>`;
    else if (sp.mode === 'weeks') inner = `<div class="fp-rows">${wk.map(([a, e], i) => { const past = e < TODAY;
      return `<div class="fp-row${past ? ' fp-past' : ''}"><span class="fp-rl">${fpDow(a)} ${a} – ${fpDow(e)} ${e} Dec <span class="muted small">${past ? 'already spent' : `${e - a + 1} day${e > a ? 's' : ''}`}</span></span><div class="money-w"><input class="in money sm${FP.tried && FP.err['w' + i] ? ' err' : ''}" inputmode="decimal" data-inp="fp-w" data-i="${i}" value="${esc(fpMoneyTxt(sp.weeks[i]))}" aria-label="Amount for ${a}–${e} Dec" ${past ? 'disabled title="This week has passed"' : ''}></div></div>${fpErr('w' + i)}`; }).join('')}</div><div class="fp-cntrow"><span id="fp-count"></span></div>`;
    else inner = `<div class="fp-rows">${sp.periods.map((p, i) => `<div class="fp-row fp-prow">${fpDaySel(p.start, `data-chg="fp-p" data-i="${i}" data-k="start"`, 'Period start')}<span class="muted">to</span>${fpDaySel(p.end, `data-chg="fp-p" data-i="${i}" data-k="end"`, 'Period end')}
        <div class="money-w"><input class="in money sm${FP.tried && FP.err['p' + i] ? ' err' : ''}" inputmode="decimal" data-inp="fp-p" data-i="${i}" value="${esc(fpMoneyTxt(p.amount))}" aria-label="Amount for period ${i + 1}"></div>
        <button class="btn ghost icon sm" data-act="fp-pdel" data-i="${i}" aria-label="Remove period ${i + 1}" title="Remove period">${ic('trash')}</button></div>${fpErr('p' + i)}`).join('')}</div>
      <div class="fp-cntrow"><button class="btn sm" data-act="fp-padd">${ic('plus')}Add period</button><span class="sp"></span><span id="fp-count"></span></div>${fpErr('periods')}`;
    return `<div class="fp-pane">${FP.from === 'edit' ? `<button class="btn ghost sm fp-back" data-act="fp-back">${ic('chev')}Back to the list</button>` : ''}<h3>Change the spread of the normal budget</h3>
      <div class="row fp-mrow"><div class="seg" role="group" aria-label="Spread">${modes.map(([k, t]) => `<button data-act="fp-mode" data-k="${k}" aria-pressed="${sp.mode === k}">${t}</button>`).join('')}</div></div>
      ${inner}${fpErr('sum')}${fpWhy('e.g. Front-load spend before Christmas delivery cut-off')}</div>`; }
  if (FP.job === 'edit' || FP.job === 'remove') {
    const rows = l.extras.filter(x => !x.closed).sort((x, y) => x.start - y.start).map(x => ({ kind: 'extra', id: x.id, name: x.name, short: x.name, meta: `${fmtMoney(x.amount)}, ${fpDays(x.start, x.end)}`, amount: x.amount, reason: x.reason, rm: true }))
      .concat(l.extras.filter(x => x.closed).map(x => ({ kind: 'ended', id: x.id, name: x.name, meta: `Ended, ${fmtMoney(x.closed.unspent)} unspent`, reason: x.reason })));
    if (!rows.length) return `<div class="fp-pane"><h3>Edit Extras</h3><div class="fp-empty"><span class="muted">No Extras on ${esc(CHANNELS[l.ch].name)} this month.</span><button class="btn sm" data-act="fp-job" data-job="extra"${gate('Editor')}>${ic('plus')}Add an Extra</button></div></div>`;
    const cf = FP.confirm; const rmv = FP.job === 'remove' ? FP.rm : null;
    return `<div class="fp-pane"><h3>Edit Extras</h3><div class="fp-list">${rows.map(r => {
      const isC = cf && cf.id === r.id && FP.job !== 'remove'; const isR = rmv && rmv.id === r.id;
      return `<div class="fp-it${r.kind === 'ended' ? ' ended' : ''}${isR ? ' rm' : ''}"><div class="fp-itl" title="${esc(r.reason || '')}"><span class="fp-itn">${esc(r.name)}</span><span class="small muted">${r.meta}</span></div>
        ${r.kind === 'ended' ? '<span class="small muted">Read-only</span>' : isR ? `<span class="fp-pill warn">To be removed</span><button class="btn ghost sm" data-act="fp-rm-no">Undo</button>` : `<button class="btn sm" data-act="fp-edit" data-kind="${r.kind}" data-id="${r.id}">${ic('edit')}Edit</button>${r.rm ? `<button class="btn ghost sm" data-act="fp-rm" data-kind="${r.kind}" data-id="${r.id}">${ic('trash')}Remove</button>` : ''}`}
        ${isC ? `<div class="fp-cf" role="alert"><span>Remove ${esc(r.short || r.name)}? This lowers the channel budget by ${fmtMoney(r.amount)}.</span><button class="btn sm danger" data-act="fp-rm-yes">Remove</button><button class="btn ghost sm" data-act="fp-rm-no">Keep it</button></div>` : ''}</div>`; }).join('')}</div>
      ${FP.job === 'remove' ? fpWhy('e.g. Client cancelled the launch') : ''}</div>`; }
  return '';
}
function fpPreview(prop) {
  const { l, b } = prop; const cur = pacing(l); const tmp = fpPreviewLine(l, b); const np = pacing(tmp);
  const cpN = chPace(np), cpO = chPace(cur);
  const parts = [];
  if (Math.abs(b.budget - l.budget) >= .5) parts.push(`Channel budget goes from ${fmtMoney(l.budget)} to ${fmtMoney(b.budget)}.`);
  else parts.push(`Channel budget stays ${fmtMoney(l.budget)}.`);
  if (FP.job === 'spread') { const o = fpBauExp(l, cur.lastDay), n = fpBauExp(tmp, cur.lastDay); parts.push(fmtMoney(o) === fmtMoney(n) ? `Plan for today for the normal budget stays ${fmtMoney(o)}.` : `Plan for today for the normal budget becomes ${fmtMoney(n)} (was ${fmtMoney(o)}).`); }
  else parts.push(fmtK(np.expected) === fmtK(cur.expected) ? `Plan for today stays ${fmtK(cur.expected)}.` : `Plan for today becomes ${fmtK(np.expected)} (was ${fmtK(cur.expected)}).`);
  parts.push(cpN.cat === cpO.cat ? `Still ${cpN.txt}.` : `Pace becomes ${cpN.txt} (was ${cpO.txt}).`);
  prop.eff = parts.join(' ');
  return `<div class="fp-prev"><div class="fp-ph"><h3>Preview</h3><span class="small muted">with this change</span></div>${partStack(tmp, np)}<p class="fp-eff" id="fp-eff">${parts.map(esc).join(' ')}</p></div>`;
}
function fpRender() {
  if (!FP) return; const root = $('#fp-root'); if (!root) return;
  const l = S.lines[FP.lid]; const c = clientById(FP.cid);
  const tabs = `<div class="seg ch-tabs fp-tabs" role="tablist" aria-label="Channel">${clientLines(c.id).map(x => `<button role="tab" data-act="fp-ch" data-ch="${x.ch}" aria-pressed="${x.id === l.id}" aria-selected="${x.id === l.id}">${chBadge(x.ch)}</button>`).join('')}</div>`;
  FP.prop = FP.job && FP.job !== 'edit' ? fpProposal() : null; FP.err = FP.prop ? FP.prop.err : {};
  root.innerHTML = `${tabs}${fpNow(l)}${fpJobs()}<div id="fp-pane">${FP.job ? fpPane(l) : `<p class="small muted fp-hint">${can('Editor') ? 'Choose what you want to do.' : 'You can see the plan. Only Editors can change it.'}</p>`}</div>
    <div id="fp-pv">${FP.prop ? fpPreview(FP.prop) : !can('Editor') ? `<div class="fp-prev"><div class="fp-ph"><h3>Current plan</h3></div>${partStack(l, pacing(l))}</div>` : ''}</div>`;
  fpFoot();
}
/* light refresh while typing: keep focus in inputs */
function fpLive() {
  if (!FP || !FP.job || FP.job === 'edit') return;
  FP.prop = fpProposal(); FP.err = FP.prop.err;
  const pv = $('#fp-pv'); if (pv) pv.innerHTML = fpPreview(FP.prop);
  if (FP.tried) { const a = document.activeElement; const id = a && a.id, sel = a && a.dataset && a.dataset.inp ? `[data-inp="${a.dataset.inp}"]${a.dataset.i != null ? `[data-i="${a.dataset.i}"]` : ''}${a.dataset.k ? `[data-k="${a.dataset.k}"]` : ''}` : null;
    const pos = a && a.selectionStart; $('#fp-pane').innerHTML = fpPane(S.lines[FP.lid]); const n = id ? $('#' + id) : sel ? $(sel) : null; if (n) { n.focus(); try { if (pos != null) n.setSelectionRange(pos, pos); } catch (e) { void e; } } }
  else if (FP.job === 'extra') { const ap = $('#fp-pane .fp-chk'); const need = !FP.editId || FP.prop.b.raises; if (!!ap !== need) { $('#fp-pane').innerHTML = fpPane(S.lines[FP.lid]); } }
  fpFoot();
}
function fpFoot() {
  const s = $('#fp-sum'), btn = $('#fp-save'); if (!s || !btn) return;
  const cnt = $('#fp-count');
  if (cnt && FP.job === 'spread') { const left = FP.left || 0; cnt.innerHTML = Math.abs(left) < .5 ? `<span class="ap-badge ap-badge--success">${ic('check')}Adds up to ${fmtMoney(fpBase(S.lines[FP.lid]).bau)}</span>` : `<span class="ap-badge ap-badge--warning">${ic('alert')}${left > 0 ? fmtMoney(left) + ' left to plan' : fmtMoney(-left) + ' over'}</span>`; }
  const eff = FP.prop && FP.prop.eff;
  s.innerHTML = FP.prop ? `<b>${esc(FP.prop.summary)}</b>${eff ? `<span class="fp-sum-eff">${esc(eff)}</span>` : ''}` : esc( FP.job === 'edit' ? 'Choose an item to edit or remove' : can('Editor') ? 'No changes yet' : 'Read-only');
  if (!can('Editor')) return;
  const ok = FP.prop && !Object.keys(FP.prop.err).length;
  btn.classList.toggle('is-off', !ok); btn.title = ok ? '' : 'Fill in the highlighted details to save';
}
ACT['fp-save'] = () => {
  if (!FP || !can('Editor')) return;
  if (!FP.job || FP.job === 'edit') { toast('Choose what to change first', '', 'info'); return; }
  FP.prop = fpProposal(); FP.err = FP.prop.err;
  if (Object.keys(FP.err).length) { FP.tried = true; $('#fp-pane').innerHTML = fpPane(S.lines[FP.lid]); fpFoot();
    const first = $('#fp-pane .fp-err'); if (first) first.scrollIntoView({ block: 'center' }); if (FP.err.none) toast('Nothing has changed yet', '', 'info'); return; }
  const { l, b, fyi } = FP.prop; const c = clientById(FP.cid);
  const why = FP.why.trim(); const approved = FP.approved && (b.raises || (FP.job === 'extra' && !FP.editId));
  FP_SAVE = { cid: c.id, lid: l.id, approved, fyi: fyi && b.raises ? Object.assign({ who: S.user, client: c.id, ch: l.ch, why }, fyi) : null, spread: FP.job === 'spread' ? { client: c.id, ch: l.ch, who: S.user, summary: FP.prop.summary, why } : null, done: false };
  PL = { lid: l.id, bau: b.bau, flights: b.flights.map(f => Object.assign({}, f)), extras: b.extras.map(x => Object.assign({}, x)), why, sel: null, linkQ: {} };
  ACT['pl-save']();
};
/* hook the shared change log so the existing save path can carry approval, FYI and summary events */
let FP_SAVE = null;
logChange = (orig => o => {
  if (FP_SAVE && !FP_SAVE.done && o.client === FP_SAVE.cid && o.source === 'App') {
    if (FP_SAVE.approved && ['extra', 'total'].includes(o.level)) o = Object.assign({}, o, { note: (o.note ? o.note + ' · ' : '') + 'Client approved' });
    if (!FP_SAVE.logged) { FP_SAVE.logged = true;
      if (FP_SAVE.fyi) S.slackEvents.push(Object.assign({ ts: S.clock, ch: 'budget', kind: 'plan-fyi' }, FP_SAVE.fyi));
      if (FP_SAVE.spread) S.slackEvents.push(Object.assign({ ts: S.clock, ch: 'budget', kind: 'plan-spread' }, FP_SAVE.spread));
      setTimeout(() => { FP_SAVE = null; }, 0); }
  }
  return orig(o);
})(logChange);
/* Slack: instant FYI in the budget channel for added Extras; spread changes listed in the 9:00 summary */
buildSlack = (orig => () => {
  const msgs = orig();
  S.slackEvents.filter(e => e.kind === 'plan-fyi').forEach(e => { const c = clientById(e.client);
    msgs.budget.push(Object.assign({ id: uid('sm') }, BOT, { ts: e.ts, color: 'info', html: `<p><b>FYI · plan change</b> · no action needed</p><div class="att info"><p>${esc(pname(e.who))} added a ${fmtMoney(e.amount)} Extra to <b>${esc(c.name)}</b> · ${esc(CHANNELS[e.ch].name)} · ${esc(e.name)} · ${fpDays(e.start, e.end)} · Reason: ${esc(e.why)}</p></div>${dashLink('#client-' + c.id)}` })); });
  const spr = S.slackEvents.filter(e => e.kind === 'plan-spread');
  if (spr.length) { const m = msgs.pacing.find(x => x.tid === 'sum-today');
    if (m) m.html = m.html.replace('<p class="xs" style="color:#616061">Live preview', `<div class="att info"><p><b>Plan changes since last summary</b></p><ul>${spr.map(e => `<li>${esc(clientById(e.client).name)} · ${esc(CHANNELS[e.ch].name)} · ${esc(e.summary)} — ${esc(pname(e.who))}: ${esc(e.why)}</li>`).join('')}</ul></div><p class="xs" style="color:#616061">Live preview`); }
  return msgs;
})(buildSlack);
