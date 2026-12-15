/* ================= Budget changes · simple inbox =================
   One line per thing waiting on a person. Review opens a side panel (same pattern as
   Edit budget). Reuses the existing confirm / reject / retry / re-spread logic. */
let BCV = { tab: 'waiting', who: 'all' };
const bcAge = m => m < 60 ? Math.max(1, Math.round(m)) + ' min' : m < DAY_MIN ? Math.floor(m / 60) + ' h' : Math.floor(m / DAY_MIN) + (Math.floor(m / DAY_MIN) > 1 ? ' days' : ' day');
const bcWhen = ts => `${dowOf(ts)} ${fmtDate(ts)}`;
const bcField = x => x.level === 'total' ? 'monthly budget' : CHANNELS[x.ch].name;
function bcWhyFailed(c) {
  const e = c.hsError || ''; const m = e.match(/"(\w+?)_budget"/); const ch = m && Object.keys(CHANNELS).find(k => k === m[1]);
  if (/read-only/i.test(e)) return `HubSpot won't let the app change the ${ch ? CHANNELS[ch].name + ' ' : ''}budget field. A HubSpot admin needs to give the app access, then press Retry. Pacing uses the app's amount meanwhile.`;
  return `HubSpot said: ${e || 'unknown error'}. Pacing uses the app's amount meanwhile.`;
}
const bcCap = t => t ? t[0].toUpperCase() + t.slice(1) : t;
const bcList = xs => xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1];
function bcItems() {
  const out = [];
  S.pending.forEach(p => out.push({ kind: 'hubspot', p, client: p.client, ts: p.detected, e: escalation(p),
    text: `HubSpot changed ${bcList(p.changes.map(x => `${bcField(x)} ${fmtMoney(x.old)} → ${fmtMoney(x.new)}`))}`, by: `by ${p.hsUser} in HubSpot` }));
  S.clients.filter(c => c.hsSync === 'failed').forEach(c => out.push({ kind: 'failed', client: c.id, ts: c.hsLast || S.clock, text: "HubSpot didn't save the last budget change", by: bcWhyFailed(c) }));
  return out.filter(x => BCV.who === 'all' || clientById(x.client).am === S.user).sort((a, b) => a.ts - b.ts);
}
function bcRow(x) {
  const c = clientById(x.client); const age = bcAge(Math.max(0, S.clock - x.ts));
  const tag = x.e && x.e.escalated ? `<span class="ap-badge ap-badge--warning" title="Escalated to ${esc(escNames())}${x.e.repings ? `, reminded ${x.e.repings}×` : ''}">Escalated${x.e.repings ? `, reminded ${x.e.repings}×` : ''}</span>` : '';
  const btn = x.kind === 'failed' ? `<button class="btn sm" data-act="retry-sync" data-id="${c.id}"${gate('Editor')}>${ic('hub')}Retry</button>`
    : `<button class="btn sm primary" data-act="bc-review" data-id="${x.p.id}">Confirm</button>`;
  const dot = x.kind === 'failed' || (x.e && x.e.escalated) ? 'crit' : 'warn';
  return `<article class="bc-row" aria-label="${esc(c.name)}: ${esc(x.text)}"><i class="bc-dot ${dot}"></i>
    <div class="bc-who"><a class="bc-c" href="#client-${c.id}">${esc(c.name)}</a><span class="small muted">${esc(pname(c.am))}</span></div>
    <div class="bc-t"><span>${esc(x.text)}</span><span class="small muted">${esc(x.by)}</span></div>
    <span class="bc-tag">${tag}</span><span class="small muted bc-age" title="Since ${esc(fmtDT(x.ts))}">${age}</span>${btn}</article>`;
}
ROUTES.pending = () => {
  const items = bcItems();
  const mine = BCV.who === 'mine';
  const tabs = [['waiting', 'Waiting', items.length], ['scheduled', 'Scheduled', S.scheduled.length], ['done', 'Done', S.pendingHistory.length]];
  let body;
  if (BCV.tab === 'waiting') body = items.length ? `<div class="bc-list">${items.map(bcRow).join('')}</div>` : `<div class="bc-empty">${ic('check')}Nothing waiting${mine ? ' on you' : ''}.</div>`;
  else if (BCV.tab === 'scheduled') body = S.scheduled.length ? `<div class="bc-list">${S.scheduled.map(x => { const c = clientById(x.client);
      return `<div class="bc-row"><i class="bc-dot grey"></i><div class="bc-who"><a class="bc-c" href="#client-${c.id}">${esc(c.name)}</a><span class="small muted">${esc(pname(c.am))}</span></div><div class="bc-t"><span>${esc(bcField(x)[0].toUpperCase() + bcField(x).slice(1))} ${fmtMoney(x.old)} → ${fmtMoney(x.new)}</span><span class="small muted">by ${esc(pname(x.who))}${x.why ? ': ' + esc(x.why) : ''}. HubSpot is updated on ${esc(bcWhen(x.effective))}.</span></div><span></span><span class="small bc-age">Starts ${esc(bcWhen(x.effective))}</span><span></span></div>`; }).join('')}</div>`
    : `<div class="bc-empty">Nothing scheduled.</div>`;
  else body = S.pendingHistory.length ? `<div class="bc-list">${S.pendingHistory.slice().reverse().map(p => { const c = clientById(p.client);
      const out = { applied: ['ap-badge--success', 'Confirmed'], scheduled: ['ap-badge--neutral', 'Scheduled'], rejected: ['ap-badge--neutral', 'Kept current'] }[p.outcome] || ['ap-badge--neutral', p.outcome];
      return `<div class="bc-row"><i class="bc-dot grey"></i><a class="bc-c" href="#client-${c.id}">${esc(c.name)}</a><div class="bc-t"><span>${esc(bcCap(bcList(p.changes.map(x => `${bcField(x)} ${fmtMoney(x.old)} → ${fmtMoney(x.final != null ? x.final : x.new)}`))))}</span><span class="small muted">${esc(pname(p.by))}${p.why ? ': ' + esc(p.why) : ''}</span></div><span class="bc-tag"><span class="ap-badge ${out[0]}">${out[1]}</span></span><span class="small muted bc-age">${esc(bcWhen(p.resolvedAt))}</span><span></span></div>`; }).join('')}</div>`
    : `<div class="bc-empty">Nothing resolved yet.</div>`;
  const demo = `<details class="bc-demo"><summary class="btn sm ghost">${ic('settings')}Demo</summary><div class="bc-demo-p card">
        <div class="small muted">Prototype only. Demo clock: <b>${clockLabel()}</b></div>
        <div class="row"><button class="btn sm" data-act="sim-hs">${ic('hub')}Simulate a HubSpot edit</button><button class="btn sm" data-act="clock" data-d="1">${ic('forward')}Advance 1 day</button><button class="btn sm ghost" data-act="clock" data-d="0" ${S.clock === BASE_CLOCK ? 'disabled' : ''}>Reset clock</button></div></div></details>`;
  return `${pageHead('Budget changes', 'Big HubSpot changes waiting for confirmation, and HubSpot errors.', coTag() + demo)}
    <div class="bc-bar"><div class="tabs bc-tabs" role="tablist" aria-label="Budget changes">${tabs.map(([k, t, n]) => `<button role="tab" data-act="bc-tab" data-k="${k}" aria-selected="${BCV.tab === k}">${t} <span class="bc-n">${n}</span></button>`).join('')}</div><span class="sp"></span>
      <div class="seg" role="group" aria-label="Whose">${[['mine', 'Mine'], ['all', 'All AMs']].map(([k, t]) => `<button data-act="bc-who" data-k="${k}" aria-pressed="${BCV.who === k}">${t}</button>`).join('')}</div></div>
    ${body}`;
};
ACT['bc-tab'] = el => { BCV.tab = el.dataset.k; render(); };
ACT['bc-who'] = el => { BCV.who = el.dataset.k; render(); };

/* ---------- Confirm screen (big HubSpot change only) ---------- */
let BR = null;
ACT['bc-review'] = (el, ev) => {
  if (ev && ev.preventDefault) ev.preventDefault();
  const p = S.pending.find(x => x.id === el.dataset.id); if (!p) return;
  const c = clientById(p.client);
  BR = { id: p.id, why: '', tried: false };
  const what = p.changes.length === 1 ? (p.changes[0].level === 'total' ? 'monthly budget' : CHANNELS[p.changes[0].ch].name + ' budget') : 'budget';
  openModal({ title: `<span class="ap-overline fp-ov">Budget change · ${esc(c.name)}</span><span class="fp-title">Confirm ${esc(what)} change</span>`, drawer: true, label: 'Confirm budget change',
    body: `<div id="br-root"></div>`, foot: `<div class="fp-foot" id="br-foot"></div>`,
    onMount: m => { m.classList.add('fp', 'eb', 'br'); brRender(); const w = $('#br-why'); if (w) w.focus(); }, onClose: () => { BR = null; } });
};
function brRender() {
  if (!BR) return; const root = $('#br-root'); if (!root) return;
  const p = S.pending.find(x => x.id === BR.id); const c = clientById(p.client); const e = escalation(p); const ro = !can('Editor');
  const r = hsResolve(c.id, p.changes);
  const tc = r.changes.find(x => x.level === 'total'); const nCh = r.changes.filter(x => x.level === 'channel').length;
  const waiting = `Waiting ${bcAge(S.clock - p.detected)}. ${e.escalated ? `Escalated to ${escNames()}${e.repings ? `, reminded ${e.repings}×` : ''}.` : `Escalates to ${escNames()} on ${bcWhen(e.nextAt)}.`}`;
  root.innerHTML = `<div class="fp-pane"><div class="br-chg">${p.changes.map(x => `<div class="br-line"><span>${x.level === 'total' ? '<b>Monthly budget</b>' : chBadge(x.ch)}</span><span class="tnum">${fmtMoney(x.old)} → <b>${fmtMoney(x.new)}</b></span><span class="small muted">${x.new >= x.old ? '+' : '−'}${fmtPct(Math.abs(x.new / x.old - 1), 0)}</span></div>`).join('')}</div>
      <p class="small muted br-who">Changed in HubSpot by ${esc(p.hsUser)}${p.hsTeam ? ` (${esc(p.hsTeam)})` : ''}, ${esc(bcWhen(p.hsTs || p.detected))} ${fmtTime(p.hsTs || p.detected)}<br><span class="kbd" title="Reference used in Slack alerts">${esc(p.ref)}</span> ${esc(waiting)}</p></div>
    <div class="br-after"><p class="small">${tc ? `Monthly budget becomes <b>${fmtMoney(tc.new)}</b>. ` : 'Monthly budget stays the same. '}${nCh < clientLines(c.id).length ? '<span class="muted">Other channels stay the same. </span>' : ''}<span class="muted">Starts today. Spend so far is kept.</span></p></div>
    ${ro ? '' : `<div class="f"><label for="br-why">Why? <span class="muted">(required)</span></label><textarea id="br-why" class="in" rows="2" data-inp="br-why" placeholder="e.g. Checked with the client on the 9 Dec call">${esc(BR.why)}</textarea>${BR.tried && !BR.why.trim() ? `<div class="fp-err" role="alert">${ic('alert')}Add a reason</div>` : ''}</div>`}`;
  brFoot();
}
function brFoot() {
  const f = $('#br-foot'); if (!f || !BR) return;
  if (!can('Editor')) { f.innerHTML = `<span class="fp-sum small">Read-only</span><button class="btn ghost" data-close>Close</button>`; return; }
  const p = S.pending.find(x => x.id === BR.id); const one = p.changes.length === 1 ? p.changes[0] : null; const ok = !!BR.why.trim();
  f.innerHTML = `<span class="fp-sum small"></span><button class="btn${ok ? '' : ' is-off'}" data-act="br-keep" id="br-keep">Keep ${one ? fmtMoney(one.old) : 'current budget'}</button><button class="btn primary${ok ? '' : ' is-off'}" data-act="br-confirm" id="br-ok">Confirm ${one ? fmtMoney(one.new) : 'change'}</button>`;
}
INP['br-why'] = el => { BR.why = el.value; brFoot(); };
const brNeedWhy = () => { if (BR.why.trim()) return false; BR.tried = true; brRender(); const w = $('#br-why'); if (w) w.focus(); return true; };
ACT['br-keep'] = () => {
  if (!BR || !can('Editor') || brNeedWhy()) return;
  const p = S.pending.find(x => x.id === BR.id); const c = clientById(p.client); const why = BR.why.trim();
  S.changelog.filter(e => e.pendingId === p.id).forEach(e => { e.status = 'rejected'; e.confirmedBy = S.user; e.confirmedAt = S.clock; e.note = 'Kept the current budget; HubSpot set back: ' + why; });
  resolvePending(p, 'rejected', why);
  c.hsSync = S.pending.some(x => x.client === c.id) ? 'pending' : 'synced'; c.hsLast = S.clock; S.hubspot.lastSync = S.clock;
  BR = null; closeAllModals(); bump(); render(); toast(`Kept the current budget for <b>${esc(c.name)}</b>. HubSpot set back`, 'ok', 'hub');
};
ACT['br-confirm'] = () => {
  if (!BR || !can('Editor') || brNeedWhy()) return;
  const p = S.pending.find(x => x.id === BR.id); const r = hsResolve(p.client, p.changes);
  PC = { id: p.id, eff: 'today', custom: 15, why: BR.why.trim(), total: r.total, ch: Object.assign({}, r.ch) };
  const chs = pcChanges();
  BR = null; finishConfirm(chs);
};
/* the big-change confirm must be typed, not pasted */
['paste', 'drop'].forEach(ev => document.addEventListener(ev, e => { const t = e.target; if (t && t.matches && t.matches('[data-inp="br-rt"]')) e.preventDefault(); }, true));
