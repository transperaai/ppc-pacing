/* ================= Edit budget · simple side panel =================
   One job: set the client's monthly budget, then each channel's share.
   Overrides ACT['edit-budget'] (client page + Budgets page). Saves through the
   existing applyBudgetEdit / applyBudgetValues path, so channels and pacing update
   the same way as before. Big-jump confirmation is inline (no second pop-up). */
let EB = null;
const ebDay = d => { const x = new Date(2026, 11, d); return x.toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', ''); };
const ebFmt = v => Math.round(v).toLocaleString('en-AU');
ACT['edit-budget'] = el => {
  if (!can('Editor')) return;
  const c = clientById(el.dataset.id); if (!c) return;
  const ls = clientLines(c.id);
  EB = { cid: c.id, eff: 'today', day: 32, total: c.total, ch: Object.fromEntries(ls.map(l => [l.ch, l.budget])),
    mode: el.dataset.mode || 'client', one: el.dataset.ch && ls.some(l => l.ch === el.dataset.ch) ? el.dataset.ch : (ls[0] || {}).ch,
    orig: { total: c.total, ch: Object.fromEntries(ls.map(l => [l.ch, l.budget])) }, typed: {}, why: '', approved: false, tried: false };
  openModal({ title: `<span class="ap-overline fp-ov">Edit budget · ${esc(c.name)}</span><span class="fp-title">December budget</span>`, drawer: true, label: 'Edit budget',
    body: `<div id="eb-root"></div>`,
    foot: `<div class="fp-foot"><span class="fp-sum small" id="eb-sum"></span><button class="btn ghost" data-close>Cancel</button><button class="btn primary" data-act="eb-save" id="eb-save">Save and sync</button></div>`,
    onMount: m => { m.classList.add('fp', 'eb'); ebRender(); const t = $(EB.mode === 'channel' ? '#eb-' + EB.one : '#eb-total'); if (t) t.focus(); },
    onClose: () => { EB = null; } });
};
function ebState() {
  const c = clientById(EB.cid); const ls = clientLines(c.id);
  const left = EB.total - sum(Object.values(EB.ch));
  const changes = [];
  if (Math.abs(EB.total - EB.orig.total) > .5) changes.push({ level: 'total', key: 'total', old: EB.orig.total, new: EB.total, jump: bigJump(c.id, EB.orig.total, EB.total) });
  ls.forEach(l => { const v = EB.ch[l.ch]; if (Math.abs(v - EB.orig.ch[l.ch]) > .5) changes.push({ level: 'channel', key: l.ch, ch: l.ch, old: EB.orig.ch[l.ch], new: v, jump: bigJump(c.id, EB.orig.ch[l.ch], v) }); });
  const err = {};
  if (!changes.length) err.none = 'Nothing has changed yet';
  if (EB.total <= 0) err.total = 'Enter the monthly budget';
  if (Math.abs(left) >= .5) err.left = left > 0 ? `${fmtMoney(left)} still to split between channels` : `Channels are ${fmtMoney(-left)} over the monthly budget`;
  ls.forEach(l => { const run = sum(l.extras.filter(x => !x.closed).map(x => x.amount)); if (EB.ch[l.ch] < run) err['ch-' + l.ch] = `Can't go below its running Extras (${fmtMoney(run)}). Remove the Extra in the flight planner first.`; });
  changes.forEach(x => { if (x.jump.retype && Math.abs(parseMoney(EB.typed[x.key] || '') - x.new) >= .005) err['rt-' + x.key] = 'Type the new amount to confirm this big change'; });
  if (!EB.why.trim()) err.why = 'Add a reason';
  const needOk = changes.some(x => x.level === 'total') || (c.split === 'Locked' && changes.length);
  if (needOk && !EB.approved) err.ok = 'Tick to confirm the client approved it';
  return { c, ls, left, changes, err, needOk };
}
const ebErr = (st, k) => EB.tried && st.err[k] ? `<div class="fp-err" role="alert">${ic('alert')}${esc(st.err[k])}</div>` : '';
function ebJump(st, key) {
  const x = st.changes.find(y => y.key === key); if (!x || !x.jump.retype) return '';
  return `<div class="eb-rt"><label for="eb-rt-${key}" class="small">Big change. Type <b class="tnum">${ebFmt(x.new)}</b> to confirm</label><div class="money-w"><input id="eb-rt-${key}" class="in money sm${EB.tried && st.err['rt-' + key] ? ' err' : ''}" inputmode="decimal" autocomplete="off" data-inp="eb-rt" data-k="${key}" value="${esc(EB.typed[key] || '')}" aria-label="Type ${ebFmt(x.new)} to confirm"></div></div>${ebErr(st, 'rt-' + key)}`;
}
function ebCount(st) {
  return Math.abs(st.left) < .5 ? `<span class="ap-badge ap-badge--success">${ic('check')}Adds up to ${fmtMoney(EB.total)}</span>`
    : `<span class="ap-badge ap-badge--warning">${ic('alert')}${st.left > 0 ? fmtMoney(st.left) + ' left to split' : fmtMoney(-st.left) + ' over'}</span>`;
}
function ebOneEff() {
  const d = EB.total - EB.orig.total;
  return Math.abs(d) < .5 ? '<span class="muted">Monthly budget stays ' + fmtMoney(EB.orig.total) + '. Other channels stay the same.</span>'
    : `Monthly budget goes from ${fmtMoney(EB.orig.total)} to <b>${fmtMoney(EB.total)}</b>. <span class="muted">Other channels stay the same.</span>`;
}
INP['eb1'] = el => { const k = el.dataset.k; EB.ch[k] = parseMoney(el.value); EB.total = EB.orig.total + (EB.ch[k] - EB.orig.ch[k]); const e = $('#eb-one-eff'); if (e) e.innerHTML = ebOneEff(); ebLive(); };
ACT['eb-mode'] = el => { if (!EB) return; EB.lines = null; EB.splitOpen = false; EB.mode = el.dataset.k; EB.total = EB.orig.total; EB.ch = Object.assign({}, EB.orig.ch); EB.typed = {}; EB.chTouched = false; EB.tried = false; ebRender(); const f = $(EB.mode === 'client' ? '#eb-total' : '#eb-' + (EB.one || '')); if (f) f.focus(); };
ACT['eb-one'] = el => { if (!EB) return; EB.lines = null; EB.splitOpen = false; EB.one = el.dataset.k; EB.total = EB.orig.total; EB.ch = Object.assign({}, EB.orig.ch); EB.typed = {}; ebRender(); const f = $('#eb-' + EB.one); if (f) f.focus(); };
function ebRender() {
  if (!EB) return; const root = $('#eb-root'); if (!root) return;
  const st = ebState(); const { c, ls } = st;
  const was = (o, n) => Math.abs(o - n) > .5 ? `was ${fmtMoney(o)}` : '';
  const mode = EB.mode || 'client'; const one = EB.one || ls[0].ch;
  const modeSeg = `<div class="f"><span class="lbl">What's changing?</span><div class="seg" role="group" aria-label="What's changing">${[['client', 'Whole client budget'], ['channel', 'One channel']].map(([k, t]) => `<button type="button" data-act="eb-mode" data-k="${k}" aria-pressed="${mode === k}">${t}</button>`).join('')}</div></div>`;
  const channelPane = ebLinesPane(st, ls, one);
  root.innerHTML = `
    ${modeSeg}
    ${mode === 'client' ? `
    <div class="fp-pane eb-sec"><div class="eb-row eb-total"><label for="eb-total" class="eb-l"><span class="eb-n">Monthly budget</span><span class="small muted" id="eb-was-total">${was(EB.orig.total, EB.total)}</span></label>
      <div class="money-w"><input id="eb-total" class="in money${EB.tried && st.err.total ? ' err' : ''}" inputmode="decimal" data-inp="eb" data-k="total" value="${ebFmt(EB.total)}"></div></div>${ebErr(st, 'total')}<div id="eb-rtw-total">${ebJump(st, 'total')}</div></div>
    <div class="fp-pane eb-sec"><div class="row"><h3>Channels</h3><span class="sp"></span><span id="eb-count">${ebCount(st)}</span></div>
      <p class="small muted" id="eb-auto" ${!EB.chTouched && Math.abs(EB.total - EB.orig.total) > .5 ? '' : 'hidden'}>Shared across channels in the same proportions as now. Change any channel to adjust.</p>
      <div class="fp-rows">${ls.map(l => `<div class="eb-row"><label for="eb-${l.ch}" class="eb-l">${chBadge(l.ch)}<span class="small muted" id="eb-was-${l.ch}">${was(EB.orig.ch[l.ch], EB.ch[l.ch])}</span></label>
        <div class="money-w"><input id="eb-${l.ch}" class="in money${EB.tried && st.err['ch-' + l.ch] ? ' err' : ''}" inputmode="decimal" data-inp="eb" data-k="${l.ch}" value="${ebFmt(EB.ch[l.ch])}" aria-label="${esc(CHANNELS[l.ch].name)} budget"></div></div>
        ${ebErr(st, 'ch-' + l.ch)}<div id="eb-rtw-${l.ch}">${ebJump(st, l.ch)}</div>`).join('')}</div>${ebErr(st, 'left')}
      <p class="small muted eb-hint">Adding a promo or launch on top? <a href="#" data-act="eb-planner">Add an Extra in the flight planner</a></p></div>
` : channelPane}
    ${mode === 'client' ? `<div class="f"><span class="lbl">Starts</span><div class="row eb-when"><div class="seg" role="group" aria-label="When it starts">${[['today', 'Today'], ['custom', 'Custom date']].map(([k, t]) => `<button type="button" data-act="eb-eff" data-k="${k}" aria-pressed="${EB.eff === k}">${t}</button>`).join('')}</div>
      <select id="eb-day" class="in" data-chg="eb-day" aria-label="Start date" ${EB.eff === 'custom' ? '' : 'hidden'}>${Array.from({ length: 52 }, (_, i) => i + 11).map(d => `<option value="${d}" ${d === EB.day ? 'selected' : ''}>${ebDay(d)}</option>`).join('')}</select></div><p class="small muted eb-spread">Spend so far is kept. The change is spread over the rest of the month from this date, including across a channel's periods.</p></div>` : ''}
    <div class="fp-pane eb-sec"><div class="f"><label for="eb-why">Why? <span class="muted">(required)</span></label><textarea id="eb-why" class="in${EB.tried && st.err.why ? ' err' : ''}" rows="2" data-inp="eb-why" placeholder="e.g. Client increased December spend on 10 Dec">${esc(EB.why)}</textarea>${ebErr(st, 'why')}</div>
      <div id="eb-okw">${st.needOk ? `<label class="fp-chk"><input type="checkbox" data-chg="eb-ok" ${EB.approved ? 'checked' : ''}> The client has approved this budget</label>${ebErr(st, 'ok')}` : ''}</div></div>`;
  ebFoot(st);
}
/* light refresh while typing so focus stays in the field */
function ebLive() {
  if (!EB) return; const st = ebState();
  if (EB.tried) { const a = document.activeElement; const id = a && a.id; const pos = a && a.selectionStart; ebRender(); const n = id && $('#' + id); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) { void e; } } return; }
  const cnt = $('#eb-count'); if (cnt) cnt.innerHTML = ebCount(st);
  const w = $('#eb-was-total'); if (w) w.textContent = Math.abs(EB.orig.total - EB.total) > .5 ? `was ${fmtMoney(EB.orig.total)}` : '';
  st.ls.forEach(l => { const e = $('#eb-was-' + l.ch); if (e) e.textContent = Math.abs(EB.orig.ch[l.ch] - EB.ch[l.ch]) > .5 ? `was ${fmtMoney(EB.orig.ch[l.ch])}` : ''; });
  ['total'].concat(st.ls.map(l => l.ch)).forEach(k => { const box = $('#eb-rtw-' + k); if (!box) return; const has = !!box.querySelector('input'); const need = !!st.changes.find(x => x.key === k && x.jump.retype); if (has !== need) box.innerHTML = ebJump(st, k); else if (need) { const b = box.querySelector('label b'); if (b) b.textContent = ebFmt(st.changes.find(x => x.key === k).new); } });
  const ok = $('#eb-okw'); if (ok && !!ok.querySelector('input') !== st.needOk) ok.innerHTML = st.needOk ? `<label class="fp-chk"><input type="checkbox" data-chg="eb-ok" ${EB.approved ? 'checked' : ''}> The client has approved this budget</label>` : '';
  ebFoot(st);
}
function ebFoot(st) {
  const s = $('#eb-sum'), btn = $('#eb-save'); if (!s || !btn) return;
  const t = st.changes.find(x => x.level === 'total');
  const moved = st.changes.filter(x => x.level === 'channel').length;
  const oneX = EB.mode === 'channel' && st.changes.find(x => x.level === 'channel');
  s.textContent = !st.changes.length ? 'No changes yet' : oneX ? `${CHANNELS[oneX.ch].name} ${oneX.new > oneX.old ? 'up' : 'down'} ${fmtMoney(Math.abs(oneX.new - oneX.old))} for December` : t ? `Monthly budget ${t.new > t.old ? 'up' : 'down'} ${fmtMoney(Math.abs(t.new - t.old))}${EB.eff === 'custom' ? ' from ' + ebDay(EB.day) : ' from today'}`
    : `${moved} channel${moved > 1 ? 's' : ''} changed${EB.eff === 'custom' ? ' from ' + ebDay(EB.day) : ' from today'}`;
  const ok = !Object.keys(st.err).length;
  btn.classList.toggle('is-off', !ok); btn.title = ok ? '' : 'Fill in the highlighted details to save';
}
INP['eb'] = el => { const v = parseMoney(el.value);
  if (el.dataset.k === 'total') { EB.total = v; if (!EB.chTouched) ebShare(); }
  else { EB.ch[el.dataset.k] = v; EB.chTouched = true; const h = $('#eb-auto'); if (h) h.hidden = true; }
  ebLive(); };
/* split the monthly budget across channels in the same proportions as now */
function ebShare() {
  const keys = Object.keys(EB.orig.ch); const base = sum(keys.map(k => EB.orig.ch[k])); if (!base || !(EB.total > 0)) return;
  let left = Math.round(EB.total); const big = keys.slice().sort((a, b) => EB.orig.ch[b] - EB.orig.ch[a])[0];
  keys.forEach(k => { if (k === big) return; EB.ch[k] = Math.round(EB.total * EB.orig.ch[k] / base); left -= EB.ch[k]; }); EB.ch[big] = left;
  keys.forEach(k => { const n = $('#eb-' + k); if (n) n.value = ebFmt(EB.ch[k]); });
  const h = $('#eb-auto'); if (h) h.hidden = Math.abs(EB.total - EB.orig.total) < .5;
}
INP['eb-rt'] = el => { EB.typed[el.dataset.k] = el.value; ebLive(); };
INP['eb-why'] = el => { EB.why = el.value; ebLive(); };
CHG['eb-ok'] = el => { EB.approved = el.checked; ebLive(); };
ACT['eb-eff'] = el => { EB.eff = el.dataset.k; $$('[data-act="eb-eff"]').forEach(b => b.setAttribute('aria-pressed', b === el)); const d = $('#eb-day'); if (d) d.hidden = EB.eff !== 'custom'; ebLive(); };
CHG['eb-day'] = el => { EB.day = +el.value; ebLive(); };
ACT['eb-planner'] = (el, e) => { if (e) e.preventDefault(); const cid = EB.cid; closeModal(); ACT['open-planner']({ dataset: { id: cid } }); };
ACT['eb-save'] = () => {
  if (!EB || !can('Editor')) return;
  const st = ebState();
  if (Object.keys(st.err).length) { EB.tried = true; ebRender(); if (st.err.none) toast('Nothing has changed yet', '', 'info'); else { const f = $('#eb-root .fp-err'); if (f) f.scrollIntoView({ block: 'center' }); } return; }
  // hand over to the existing save path (scheduling, change log, HubSpot write, Slack events)
  ED = { cid: EB.cid, eff: EB.eff, custom: EB.day, why: EB.why.trim(), agreed: EB.approved };
  FP_SAVE = { cid: EB.cid, approved: st.needOk && EB.approved, fyi: null, spread: null, done: false };
  const chs = st.changes.map(x => ({ level: x.level, ch: x.ch, old: x.old, new: x.new, jump: x.jump }));
  EB = null;
  applyBudgetEdit(chs);
};
/* the big-change confirm must be typed, not pasted */
['paste', 'drop'].forEach(ev => document.addEventListener(ev, e => { const t = e.target; if (t && t.matches && t.matches('[data-inp="eb-rt"]')) e.preventDefault(); }, true));
/* money fields in both side panels read as $2,323 once you leave them */
document.addEventListener('focusout', e => { const t = e.target; if (!t || !t.matches || !t.matches('.modal.fp input.money') || t.disabled || t.value.trim() === '') return;
  const v = parseFloat(t.value.replace(/[^0-9.\-]/g, '')); if (isFinite(v)) t.value = Math.round(v).toLocaleString('en-AU'); }, true);

/* ---------- One channel: the channel's December budget lines (SOW D3) ----------
   A channel has one or more budget lines with consecutive dates. One line = whole month.
   "Change from a date" splits the line that holds that date. Days before today keep their plan. */
const ebLineSpent = (l, ln) => { const a = (l.groups && l.groups.bau) || []; let t = 0; for (let d = ln.start; d <= Math.min(ln.end, DATA_DAY); d++) t += a[d - 1] || 0; return t; };
function ebLinesOf(l) { return (l.flights && l.flights.length ? l.flights : [{ start: 1, end: MONTH_DAYS, amount: l.bau }]).map(f => ({ id: f.id, name: f.name, start: f.start, end: f.end, amount: f.amount, reason: f.reason, rebase: f.rebase ? Object.assign({}, f.rebase) : null })).sort((x, y) => x.start - y.start); }
function ebLinesInit(ls) { EB.lines = {}; EB.origLines = {}; ls.forEach(l => { EB.lines[l.ch] = ebLinesOf(l); EB.origLines[l.ch] = ebLinesOf(l); }); }
const ebRate = (ln) => ln.amount / (ln.end - ln.start + 1);
const ebPreRate = (ln) => ln.rebase ? ln.rebase.old / (ln.end - ln.start + 1) : ebRate(ln);
/* the part of a line already planned before today (can't be taken away) */
function ebPlannedBefore(ch, ln) {
  if (ln.start >= TODAY) return 0;
  const o = EB.origLines[ch].find(x => x.start <= ln.start && x.end >= ln.start) || ln;
  return ebPreRate(o) * (Math.min(ln.end, TODAY - 1) - ln.start + 1);
}
function ebLinesChanged(ch) { return JSON.stringify(EB.lines[ch].map(x => [x.start, x.end, Math.round(x.amount)])) !== JSON.stringify(EB.origLines[ch].map(x => [x.start, x.end, Math.round(x.amount)])); }
function ebLinesSync(ch) { const l = lineOf(EB.cid, ch); const ex = sum(l.extras.map(e => e.amount)); EB.ch[ch] = sum(EB.lines[ch].map(x => x.amount)) + ex; EB.total = EB.orig.total + sum(Object.keys(EB.ch).map(k => EB.ch[k] - EB.orig.ch[k])); }
function ebLinesPane(st, ls, one) {
  if (!EB.lines) ebLinesInit(ls);
  const l = lineOf(EB.cid, one); const lines = EB.lines[one]; const ex = sum(l.extras.map(e => e.amount));
  const dayLbl = d => `${fpDow(d)} ${d} Dec`;
  const rows = lines.map((ln, i) => {
    const past = ln.end < TODAY; const spent = ebLineSpent(l, ln); const min = ebPlannedBefore(one, ln);
    const err = EB.tried && ln.amount < min - .5 ? `<div class="fp-err" role="alert">${ic('alert')}Can't be less than what was planned before today (${fmtMoney(min)})</div>` : '';
    return `<div class="bl-row${past ? ' past' : ''}"><div class="bl-d"><b>${ln.start === 1 && ln.end === MONTH_DAYS ? 'All of December' : `${ln.start}–${ln.end} Dec`}</b><span class="small muted">${past ? `Ended. Spent ${fmtMoney(spent)}` : ln.start <= DATA_DAY ? `Spent ${fmtMoney(spent)} so far` : `Starts ${dayLbl(ln.start)}`}</span></div>
      <div class="money-w"><input id="bl-${one}-${i}" class="in money${err ? ' err' : ''}" inputmode="decimal" data-inp="bl" data-i="${i}" value="${ebFmt(ln.amount)}" aria-label="Budget for ${ln.start} to ${ln.end} December" ${past ? 'disabled' : ''}></div>
      ${i > 0 && ln.start >= TODAY ? `<button class="btn ghost icon sm" data-act="bl-rm" data-i="${i}" title="Remove this date. Its days join the line before." aria-label="Remove the line from ${ln.start} Dec">${ic('x')}</button>` : '<span></span>'}</div>${err}`; }).join('');
  const splitOpts = Array.from({ length: MONTH_DAYS - TODAY + 1 }, (_, i) => TODAY + i).filter(d => !lines.some(x => x.start === d));
  const add = EB.splitOpen ? `<div class="bl-add"><label for="bl-day" class="small">New budget from</label><select id="bl-day" class="in">${splitOpts.map(d => `<option value="${d}" ${d === (EB.splitDay || splitOpts[0]) ? 'selected' : ''}>${dayLbl(d)}</option>`).join('')}</select><button class="btn sm" data-act="bl-split">Add</button><button class="btn ghost sm" data-act="bl-open" data-k="0">Cancel</button></div>`
    : `<button class="btn sm" data-act="bl-open" data-k="1"${splitOpts.length ? '' : ' disabled'}>${ic('plus')}Change from a date</button>`;
  return `<div class="fp-pane eb-sec"><div class="seg ch-tabs eb-pick" role="group" aria-label="Channel">${ls.map(x => `<button type="button" data-act="eb-one" data-k="${x.ch}" aria-pressed="${one === x.ch}">${chBadge(x.ch)}</button>`).join('')}</div>
      <div class="row"><h3>${esc(CHANNELS[one].name)} budget for December</h3><span class="sp"></span><span class="small muted">${Math.abs(EB.ch[one] - EB.orig.ch[one]) > .5 ? 'was ' + fmtMoney(EB.orig.ch[one]) : ''}</span></div>
      <div class="bl-list">${rows}</div>
      ${add}
      ${ex ? `<p class="small muted">Plus ${fmtMoney(ex)} of Extras on top. Change those in the flight planner.</p>` : ''}
      <div id="eb-rtw-${one}">${ebJump(st, one)}</div>
      <p class="small eb-eff" id="eb-one-eff">${ebOneEff()}</p><div id="eb-rtw-total">${ebJump(st, 'total')}</div>
      <p class="small muted">Days before today keep their plan. Spend so far is kept.</p></div>`;
}
INP['bl'] = el => { const ch = EB.one; EB.lines[ch][+el.dataset.i].amount = parseMoney(el.value); ebLinesSync(ch); const e = $('#eb-one-eff'); if (e) e.innerHTML = ebOneEff(); ebLive(); };
ACT['bl-open'] = el => { EB.splitOpen = el.dataset.k === '1'; ebRender(); };
ACT['bl-split'] = () => {
  const ch = EB.one; const d = +($('#bl-day') || {}).value; if (!d) return;
  const lines = EB.lines[ch]; const i = lines.findIndex(x => x.start < d && x.end >= d); if (i < 0) return;
  const L = lines[i]; const len = L.end - L.start + 1, la = d - L.start;
  const A = Object.assign({}, L, { end: d - 1, amount: Math.round(L.amount * la / len) });
  const B = { id: null, name: `From ${d} Dec`, start: d, end: L.end, amount: L.amount - A.amount, reason: '' };
  lines.splice(i, 1, A, B); EB.splitOpen = false; ebLinesSync(ch); ebRender();
  const f = $(`#bl-${ch}-${i + 1}`); if (f) { f.focus(); f.select(); }
};
ACT['bl-rm'] = el => { const ch = EB.one; const lines = EB.lines[ch]; const i = +el.dataset.i; if (i < 1) return;
  const prev = lines[i - 1]; prev.end = lines[i].end; prev.amount += lines[i].amount; lines.splice(i, 1); ebLinesSync(ch); ebRender(); };
/* save: write the lines first, then the usual budget save (HubSpot, log, big-change check) */
ACT['eb-save'] = (orig => el => {
  if (!EB || EB.mode !== 'channel' || !EB.lines) return orig(el);
  const ch = EB.one; const lines = EB.lines[ch];
  const bad = lines.some(ln => ln.amount < ebPlannedBefore(ch, ln) - .5 || ln.amount < 0);
  if (bad) { EB.tried = true; ebRender(); return; }
  if (!ebLinesChanged(ch)) return orig(el);
  const st = ebState(); const errs = Object.keys(st.err).filter(k => k !== 'none'); if (errs.length) return orig(el);   // let the normal save show its messages
  const l = lineOf(EB.cid, ch); const before = EB.origLines[ch];
  const txt = ls => ls.map(x => `${x.start}–${x.end} Dec ${fmtMoney(x.amount)}`).join(', ');
  l.flights = lines.map((ln, i) => {
    const f = { id: ln.id || l.id + '-f' + uid(''), name: ln.name || (i === 0 ? 'Normal budget' : `From ${ln.start} Dec`), start: ln.start, end: ln.end, amount: ln.amount, reason: ln.reason || EB.why.trim() };
    if (ln.start < TODAY && ln.end >= TODAY) { const o = before.find(x => x.start <= ln.start && x.end >= ln.start); const rate = o ? ebPreRate(o) : ebRate(ln); if (Math.abs(rate * (ln.end - ln.start + 1) - ln.amount) > .005) f.rebase = { day: TODAY, old: rate * (ln.end - ln.start + 1) }; }
    return f; });
  let single = null;
  if (l.flights.length === 1) {   // one line again: days before today keep their old plan, the rest follows the normal mid-month rule
    const o = before.find(x => x.start <= Math.max(1, TODAY - 1) && x.end >= Math.max(1, TODAY - 1)) || before[0];
    const old = ebPreRate(o) * MONTH_DAYS;
    l.flights = [Object.assign(l.flights[0], { start: 1, end: MONTH_DAYS, amount: old, rebase: null })]; l.flighted = false; l.bau = old; l.rebase = { day: TODAY, old };
    single = sum(lines.map(x => x.amount)); }
  else { l.flighted = true; l.bau = sum(l.flights.map(f => f.amount)); l.rebase = null; }
  logChange({ source: 'App', who: S.user, client: EB.cid, ch, level: 'flight', old: txt(before), new: txt(lines), effective: tsOf(TODAY), confirmedBy: S.user, confirmedAt: S.clock, status: 'applied', note: EB.why.trim() });
  if (!st.changes.length || single != null && !st.changes.some(x => x.ch === ch)) { if (single != null) { l.bau = single; l.flights[0].amount = single; } }
  if (!st.changes.length) { const c = clientById(EB.cid); EB = null; closeAllModals(); bump(); render(); toast(`${esc(CHANNELS[ch].name)} budget lines saved for <b>${esc(c.name)}</b>`, 'ok', 'check'); return; }
  return orig(el);
})(ACT['eb-save']);
