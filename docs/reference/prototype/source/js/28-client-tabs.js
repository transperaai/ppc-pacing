/* ================= Client page v5: Pacing + Plan tabs ================= */
const PACE_FILL = { ok: 'var(--success)', info: 'var(--info)', warn: 'var(--warning)', danger: 'var(--danger)', grey: 'var(--ink-muted)' };
function slimBar(spent, total, exp, cls, tip) {
  const f = total > 0 ? clamp(spent / total, 0, 1) : 0, e = total > 0 && exp != null ? clamp(exp / total, 0, 1) : null;
  return `<div class="sbar" title="${esc(tip)}" role="img" aria-label="${esc(tip)}"><span class="sbar-f" style="width:${(f * 100).toFixed(1)}%;background:${PACE_FILL[cls] || 'var(--ink-muted)'}"></span>${e != null ? `<i class="sbar-t" style="left:${(e * 100).toFixed(1)}%"></i>` : ''}</div>`;
}
function clientPacingTab(c, lines, l) {
  const rows = lines.map(x => {
    const p = pacing(x); const cp = chPace(p); const sel = x.ch === l.ch;
    return `<tr class="cp-row${sel ? ' sel' : ''}" data-act="ctab" data-id="${c.id}" data-tab="${x.ch}" tabindex="0" aria-selected="${sel}">
      <td class="cp-ch">${chBadge(x.ch)}</td>
      <td class="num cp-sp"><div>${fmtMoney(p.spent)} <span class="muted">/ ${fmtK(x.budget)}</span></div>${slimBar(p.spent, p.pacingBudget || x.budget, p.expected, PCLS[cp.cat], `Spent ${fmtMoney(p.spent)} of ${fmtMoney(x.budget)} · expected by today ${fmtMoney(p.expected)}`)}</td>
      <td>${pill(cp.cat, cp.txt, paceTip(p.expected, p.spent))}</td>
      <td class="num">${fmtK(p.forecast)}</td>
      ${kpiCell(lineKpiSummary(x))}</tr>`;
  }).join('');
  const p = pacing(l);
  const hasX = l.extras.length > 0;
  return `<div class="scroll"><table class="bd2 cp-t"><colgroup><col class="c-n"><col class="c-sp"><col class="c-p"><col class="c-f"><col class="c-k"></colgroup>
    <thead><tr><th>Channel</th><th class="num">Spent / budget</th><th>Pace</th><th class="num">Forecast</th><th>KPIs</th></tr></thead><tbody>${rows}</tbody></table></div>
  <div class="cp-chart"><div class="row" style="margin-bottom:var(--space-3)"><h3>${esc(CHANNELS[l.ch].name)} · spend through December</h3>${pill(chPace(p).cat, chPace(p).txt, paceTip(p.expected, p.spent))}<span class="sp"></span>
    <span class="cp-leg"><span><b class="lg-exp"></b>Expected</span><span><b class="lg-act"></b>Actual</span><span><b class="lg-fc"></b>Forecast</span>${hasX ? '<span><b class="lg-x"></b>Extra</span>' : ''}</span></div>
    <div class="chart" id="pchart"  role="img" aria-label="${esc(CHANNELS[l.ch].name)} cumulative spend: expected, actual and forecast"></div></div>`;
}
function drawChannelChart(el, l) {
  if (!l) return;
  const p = pacing(l);
  const W = Math.max(280, el.clientWidth), H = el.clientHeight || 280;
  const m = { l: 56, r: 16, t: 24, b: 28 }; const iw = W - m.l - m.r, ih = H - m.t - m.b;
  const maxY = Math.max(p.expCum[30], p.fcCum.length ? p.fcCum[p.fcCum.length - 1] : 0, p.actCum[p.actCum.length - 1] || 0, l.budget) * 1.08 || 1;
  const x = d => m.l + (d - 1) / 30 * iw, y = v => m.t + ih - v / maxY * ih;
  const pts = (arr, off = 1) => arr.map((v, i) => `${x(i + off).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const step = niceStep(maxY / 4); const ticks = []; for (let v = 0; v <= maxY; v += step) ticks.push(v);
  const bands = l.extras.map(e => `<rect x="${x(e.start - .5).toFixed(1)}" y="${m.t}" width="${(x(e.end + .5) - x(e.start - .5)).toFixed(1)}" height="${ih}" fill="var(--gold-tint)" opacity="${e.closed ? .55 : 1}"/><line x1="${x(e.end + .5).toFixed(1)}" x2="${x(e.end + .5).toFixed(1)}" y1="${m.t}" y2="${m.t + ih}" stroke="var(--gold)" stroke-width="1" stroke-dasharray="${e.closed ? '3 3' : '0'}" opacity=".8"/>`).join('') + l.extras.map((e, i) => `<text x="${(x(e.start - .5) + 4).toFixed(1)}" y="${m.t + 12 + i * 14}" font-size="11" fill="var(--gold-ink)" font-family="var(--font-sans)">${esc(e.name)}${e.closed ? ' · ended' : ''}</text>`).join('');
  el.innerHTML = `<svg width="${W}" height="${H}" aria-hidden="true">${bands}
    <g class="axis">${ticks.map(v => `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" stroke="var(--border)" stroke-width="1"/><text x="${m.l - 8}" y="${y(v) + 4}" text-anchor="end">${fmtK(v)}</text>`).join('')}
    ${[1, 8, 15, 22, 31].map(d => `<text x="${x(d)}" y="${H - 8}" text-anchor="${d === 1 ? 'start' : d === 31 ? 'end' : 'middle'}">${d} Dec</text>`).join('')}</g>
    <line x1="${m.l}" x2="${W - m.r}" y1="${y(l.budget)}" y2="${y(l.budget)}" stroke="var(--ink-muted)" stroke-width="1" stroke-dasharray="4 4"/>
    <text x="${W - m.r}" y="${y(l.budget) - 6}" text-anchor="end" font-size="11" fill="var(--ink-muted)" font-family="var(--font-sans)">Budget ${fmtMoney(l.budget)}</text>
    <line x1="${x(TODAY)}" x2="${x(TODAY)}" y1="${m.t - 6}" y2="${m.t + ih}" stroke="var(--brand-ink)" stroke-width="1.25"/>
    <text x="${x(TODAY) + 4}" y="${m.t - 10}" font-size="11" font-weight="600" fill="var(--brand-ink)" font-family="var(--font-sans)">Today</text>
    <polyline points="${pts(p.expCum)}" fill="none" stroke="var(--ink-muted)" stroke-width="1.25" stroke-dasharray="5 4"/>
    ${p.fcCum.length ? `<polyline points="${x(p.lastDay)},${y(p.spent)} ${pts(p.fcCum, p.lastDay + 1)}" fill="none" stroke="var(--gold)" stroke-width="2.5" stroke-dasharray="1 5" stroke-linecap="round"/>` : ''}
    <polyline points="${pts(p.actCum)}" fill="none" stroke="var(--coral)" stroke-width="2" stroke-linejoin="round"/>
    ${p.actCum.map((v, i) => `<circle cx="${x(i + 1)}" cy="${y(v)}" r="2.5" fill="var(--coral)"/>`).join('')}
    <rect x="${m.l}" y="${m.t}" width="${iw}" height="${ih}" fill="transparent"/></svg><div class="tip" hidden></div>`;
  const svg = el.querySelector('svg'), tip = el.querySelector('.tip');
  svg.addEventListener('mousemove', ev => { const r = svg.getBoundingClientRect(); const d = clamp(Math.round((ev.clientX - r.left - m.l) / iw * 30) + 1, 1, 31); const a = d <= p.lastDay ? p.actCum[d - 1] : null; const f = d > p.lastDay ? p.fcCum[d - p.lastDay - 1] : null;
    tip.hidden = false; tip.style.left = x(d) + 'px'; tip.style.top = y(Math.max(p.expCum[d - 1], a || f || 0)) + 'px'; tip.innerHTML = `<b>${d} Dec</b><br>Expected ${fmtMoney(p.expCum[d - 1])}<br>${a != null ? 'Actual ' + fmtMoney(a) : f != null ? 'Forecast ' + fmtMoney(f) : ''}`; });
  svg.addEventListener('mouseleave', () => { tip.hidden = true; });
}
function niceStep(v) { const e = Math.pow(10, Math.floor(Math.log10(v || 1))); const f = v / e; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * e; }
/* spent vs planned per plan item (estimated when Extras aren't linked to campaigns) */
function itemSpend(l, it) {
  const p = pacing(l); const last = p.lastDay;
  const inR = d => d >= it.start && d <= it.end && d <= last;
  if (it.kind === 'extra') {
    if (it.x.closed) return { spent: it.x.closed.spent, est: !it.x.closed.separated };
    if (it.x.campaigns.length) return { spent: extractActual(l, it.x, last), est: false };
    let s = 0; for (let d = it.start; d <= Math.min(it.end, last); d++) s += Math.max(0, (l.daily[d - 1] || 0) - bauPlanned(l, d) - sum(l.extras.filter(o => o !== it.x).map(o => extraEff(o, d))));
    return { spent: Math.min(s, it.amount), est: true };
  }
  let s = 0; for (let d = it.start; d <= it.end; d++) if (inR(d)) s += (l.daily[d - 1] || 0) - sum(l.extras.map(o => extraEff(o, d)));
  return { spent: Math.max(0, s), est: l.extras.length > 0 };
}
const extractActual = (l, x, last) => extraActual(l, x, last) || 0;
function fitTimelineLabels() {
  $$('.tl2-b').forEach(b => { const sp = b.querySelector('span'); if (!sp || sp.scrollWidth <= b.clientWidth - 2) return;
    const tr = b.parentElement; const lbl = document.createElement('div'); lbl.className = 'tl2-out'; lbl.textContent = sp.textContent; sp.remove(); b.classList.add('narrow');
    tr.appendChild(lbl); const trW = tr.clientWidth, right = b.offsetLeft + b.offsetWidth + 4;
    lbl.style.top = b.offsetTop + 'px';
    if (right + lbl.offsetWidth <= trW) lbl.style.left = right + 'px';
    else { lbl.style.left = 'auto'; lbl.style.right = (trW - b.offsetLeft + 4) + 'px'; lbl.classList.add('tl2-out-l'); } });
}
function clientPlanTab(c, lines, l) {
  afterRender.push(() => { fitTimelineLabels(); const el = $('.tl2'); if (el) observe(el, () => {}); });
  const sumCh = sum(lines.map(x => x.budget)); const left = round(c.total - sumCh, 2);
  const COLS = ['var(--ink)', 'color-mix(in srgb,var(--ink) 62%,var(--surface))', 'color-mix(in srgb,var(--ink) 38%,var(--surface))', 'color-mix(in srgb,var(--ink) 22%,var(--surface))', 'color-mix(in srgb,var(--ink) 50%,var(--surface))', 'color-mix(in srgb,var(--ink) 12%,var(--surface))'];
  const tot = c.total || 1;
  const split = `<div class="card pl-split"><div class="row"><span>Monthly budget <b class="tnum">${fmtMoney(c.total)}</b></span><span class="sp"></span>
      ${Math.abs(left) < .5 ? `<span class="ap-badge ap-badge--success">${ic('check')}Fully allocated</span>` : left > 0 ? `<span class="ap-badge ap-badge--warning">${ic('alert')}${fmtMoney(left)} left to allocate</span>` : `<span class="ap-badge ap-badge--danger">${ic('alert')}${fmtMoney(-left)} over-allocated</span>`}</div>
    <div class="stk" role="img" aria-label="Budget split by channel">${lines.map((x, i) => `<span style="flex:${x.budget / tot};background:${COLS[i % COLS.length]}" title="${esc(CHANNELS[x.ch].name)} ${fmtMoney(x.budget)}"></span>`).join('')}</div>
    <div class="stk-leg">${lines.map((x, i) => `<span><i style="background:${COLS[i % COLS.length]}"></i>${chBadge(x.ch)}<span class="muted tnum">${fmtMoney(x.budget)} · ${fmtPct(x.budget / tot)}</span></span>`).join('')}</div></div>`;
  const pct = d => ((d - 1) / 31 * 100).toFixed(3) + '%', wd = (a, b) => ((b - a + 1) / 31 * 100).toFixed(3) + '%';
  const blk = (it, cls) => { const days = it.end - it.start + 1; const lbl = esc(it.name) + (it.ended ? ' · ended' : '');
    const out = false; void days; return `<div class="tl2-b ${cls}${it.ended ? ' ended' : ''}${out ? ' narrow' : ''}" style="left:${pct(it.start)};width:${wd(it.start, it.end)}" title="${esc(it.name)} · ${it.start}–${it.end} Dec · ${fmtMoney(it.amount)}${it.reason ? ' — ' + esc(it.reason) : ''}">${out ? '' : `<span>${lbl}</span>`}</div>${out ? `<div class="tl2-out" style="left:calc(${pct(it.end + 1)} + 4px)">${lbl}</div>` : ''}`; };
  const lanes = lines.map(x => {
    const bauOnly = !(x.flighted || x.flights.length > 1);
    const xs = x.extras.map(e => ({ name: e.name, start: e.start, end: e.end, amount: e.amount, reason: e.reason, ended: !!e.closed }));
    const rowsX = []; const xr = xs.map(e => { let r = 0; while ((rowsX[r] || []).some(o => !(o.end + (o.end - o.start < 7 ? 10 : 0) < e.start || o.start > e.end))) r++; (rowsX[r] = rowsX[r] || []).push(e); return r; });
    return `<div class="tl2-lane"><div class="tl2-h">${chBadge(x.ch)}<span class="tnum muted">${fmtK(x.budget)}</span></div>
      <div class="tl2-tr" style="height:${34 + rowsX.length * 26}px">
        ${bauOnly ? `<div class="tl2-line"></div><span class="tl2-bau">Normal budget all month</span>` : x.flights.map(f => blk({ name: f.name, start: f.start, end: f.end, amount: f.amount, reason: f.reason }, 'fl')).join('')}
        ${xs.map((e, i) => `<div class="tl2-xr" style="top:${34 + xr[i] * 26}px">${blk(e, 'x')}</div>`).join('')}
        <div class="tl2-today" style="left:${pct(TODAY)}"></div></div></div>`;
  }).join('');
  const items = lines.map(x => {
    const its = (x.flighted || x.flights.length > 1 ? x.flights.map(f => ({ kind: 'flight', name: f.name, start: f.start, end: f.end, amount: f.amount, reason: f.reason }))
      : [{ kind: 'bau', name: 'Normal budget', start: 1, end: 31, amount: x.bau, reason: x.rebase ? `Changed ${x.rebase.day} Dec from ${fmtMoney(x.rebase.old)}; earlier spend kept, remainder spread` : '' }])
      .concat(x.extras.map(e => ({ kind: 'extra', x: e, name: e.name, start: e.start, end: e.end, amount: e.amount, reason: e.reason })));
    return `<div class="pl-ch"><div class="pl-chh">${chBadge(x.ch)}${x.resplit ? ' <span class="ap-badge ap-badge--warning">Re-split needed</span>' : ''}</div>${its.map(it => {
      const sp = itemSpend(x, it); const ended = it.kind === 'extra' && it.x.closed;
      const head = it.kind === 'bau' ? `Normal budget · ${fmtMoney(it.amount)} · 1–31 Dec` : `${it.kind === 'extra' ? 'Extra · ' : ''}${esc(it.name)} · ${fmtMoney(it.amount)} · ${it.start}–${it.end} Dec`;
      const right = ended ? `<span class="small muted">Ended · ${fmtMoney(it.x.closed.unspent)} unspent${it.x.closed.separated ? '' : ' (combined)'}</span>` : it.start > DATA_DAY ? '<span class="small muted">Starts ' + it.start + ' Dec</span>' : `<span class="small tnum">${fmtMoney(sp.spent)} <span class="muted">of ${fmtMoney(it.amount)}${sp.est ? ' · est.' : ''}</span></span>`;
      return `<div class="pl-it"><div class="pl-l"><div>${it.kind === 'extra' ? '<span class="ap-badge ap-badge--gold">Extra</span> ' : ''}${head.replace(/^Extra · /, '')}</div>${it.reason ? `<div class="small muted">${esc(it.reason)}</div>` : ''}</div>
        <div class="pl-r">${slimBar(ended ? it.x.closed.spent : sp.spent, it.amount, null, ended ? 'grey' : it.kind === 'extra' ? 'warn' : 'ok', `${fmtMoney(sp.spent)} spent of ${fmtMoney(it.amount)} planned${sp.est ? ' (estimated — Extra not linked to campaigns)' : ''}`)}${right}</div></div>`; }).join('')}</div>`;
  }).join('');
  return `${split}
  <div class="pl-sec"><div class="row" style="margin-bottom:var(--space-3)"><h3>December plan</h3><span class="sp"></span><button class="btn sm" data-act="open-planner" data-id="${c.id}" data-ch="${l.ch}">${ic('edit')}Edit plan</button></div>
    <div class="tl2">${lanes}<div class="tl2-ax"><span></span><div>${[1, 8, 15, 22, 31].map(d => `<span style="left:${pct(d)}">${d}${d === 31 ? ' Dec' : ''}</span>`).join('')}</div></div></div>
    <div class="pl-list">${items}</div></div>`;
}
document.addEventListener('keydown', e => { const r = e.target && e.target.closest && e.target.closest('tr.cp-row'); if (r && e.target === r && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); ACT.ctab(r); const n = $(`tr.cp-row[data-tab="${r.dataset.tab}"]`); if (n) n.focus(); } });

/* ================= Plan & pacing (merged default tab) ================= */
function bigBar(p, x, cls) {
  const tot = p.pacingBudget || x.budget; const f = tot > 0 ? clamp(p.spent / tot, 0, 1) : 0, e = tot > 0 ? clamp(p.expected / tot, 0, 1) : 0;
  const tip = `Spent ${fmtMoney(p.spent)} of ${fmtMoney(x.budget)} · expected by today ${fmtMoney(p.expected)}`;
  return `<div class="bbar" title="${esc(tip)}" role="img" aria-label="${esc(tip)}"><span class="bbar-f" style="width:${(f * 100).toFixed(1)}%;background:${PACE_FILL[cls]}"></span><i class="bbar-t" style="left:${(e * 100).toFixed(1)}%"><b>today</b></i></div>`;
}
function doThis(x, p) {
  const tip = 'Spend this per day for the rest of the month to land on budget. Change it in the ad platform.';
  if (p.status === 'nodata') return `<span class="dt-warn" title="${esc(tip)}">${ic('alert')}Check connection</span>`;
  if (['missing', 'nobudget'].includes(p.status)) return can('Editor') ? `<a href="#" class="dt-warn dt-link" data-act="edit-budget" data-id="${x.client}">Add a budget</a>` : '<span class="dt-warn">No budget</span>';
  if (p.status === 'stopped') return `<span class="dt-warn" title="Spend has stopped. Check the ad account: paused campaigns, billing or a disapproval.">${ic('alert')}Check why it stopped</span>`;
  const sg = suggestions(x); const need = sg.needed; const now = p.avg7;
  if (need == null || !isFinite(need)) return '<span class="muted">—</span>';
  const r5 = v => Math.round(v / 5) * 5;
  if (need <= 0) return `<span class="dt-warn" title="${esc(tip)}">Pause — budget spent</span><div class="small muted">now ~${fmtMoney(r5(now))}/day</div>`;
  const d = now > 0 ? need / now - 1 : 1;
  if (Math.abs(d) <= .1) return `<span title="${esc(tip)}">Keep at ~${fmtMoney(r5(need))}/day</span>`;
  return `<span class="dt-warn" title="${esc(tip)}"><b>${d > 0 ? 'Raise' : 'Lower'} to ~${fmtMoney(r5(need))}/day</b></span><div class="small muted">now ~${fmtMoney(r5(now))}/day</div>`;
}
function channelFlightList(x) {
  const its = (x.flighted || x.flights.length > 1 ? x.flights.map(f => ({ kind: 'flight', name: f.name, start: f.start, end: f.end, amount: f.amount, reason: f.reason }))
    : [{ kind: 'bau', name: 'Normal budget', start: 1, end: 31, amount: x.bau, reason: x.rebase ? `Changed ${x.rebase.day} Dec from ${fmtMoney(x.rebase.old)}; earlier spend kept, remainder spread` : '' }])
    .concat(x.extras.map(e => ({ kind: 'extra', x: e, name: e.name, start: e.start, end: e.end, amount: e.amount, reason: e.reason })));
  return `<div class="fl2">${x.resplit ? '<div class="ap-badge ap-badge--warning" style="margin-bottom:8px">Re-split needed</div>' : ''}${its.map(it => {
    const sp = itemSpend(x, it); const ended = it.kind === 'extra' && it.x.closed;
    const head = it.kind === 'bau' ? `Normal budget · ${fmtMoney(it.amount)} · 1–31 Dec` : `${esc(it.name)} · ${fmtMoney(it.amount)} · ${it.start}–${it.end} Dec`;
    const right = ended ? `Ended · ${fmtMoney(it.x.closed.unspent)} unspent${it.x.closed.separated ? '' : ' (combined)'}` : it.start > DATA_DAY ? 'Starts ' + it.start + ' Dec' : `<span class="tnum" style="color:var(--ink)">${fmtMoney(sp.spent)}</span> of ${fmtMoney(it.amount)}${sp.est ? ' · est.' : ''}`;
    return `<div class="fl2-it${ended ? ' ended' : ''}"><div>${it.kind === 'extra' ? '<span class="ap-badge ap-badge--gold">Extra</span> ' : ''}${head}</div>${it.reason ? `<div class="small muted">${esc(it.reason)}</div>` : ''}
      <div class="fl2-bar">${slimBar(ended ? it.x.closed.spent : sp.spent, it.amount, null, ended ? 'grey' : it.kind === 'extra' ? 'warn' : 'ok', `${fmtMoney(sp.spent)} spent of ${fmtMoney(it.amount)} planned${sp.est ? ' (estimated — Extra not linked to campaigns)' : ''}`)}<span class="small muted">${right}</span></div></div>`; }).join('')}</div>`;
}
function clientPlanPacingTab(c, lines, l) {
  afterRender.push(() => fitTimelineLabels());
  const sumCh = sum(lines.map(x => x.budget)); const left = round(c.total - sumCh, 2);
  const COLS = ['var(--ink)', 'color-mix(in srgb,var(--ink) 62%,var(--surface))', 'color-mix(in srgb,var(--ink) 38%,var(--surface))', 'color-mix(in srgb,var(--ink) 22%,var(--surface))', 'color-mix(in srgb,var(--ink) 50%,var(--surface))', 'color-mix(in srgb,var(--ink) 12%,var(--surface))'];
  const tot = c.total || 1;
  const pct = d => ((d - 1) / 31 * 100).toFixed(3) + '%', wd = (a, b) => ((b - a + 1) / 31 * 100).toFixed(3) + '%';
  const blk = (it, cls) => `<div class="tl2-b ${cls}${it.ended ? ' ended' : ''}" style="left:${pct(it.start)};width:${wd(it.start, it.end)}" title="${esc(it.name)} · ${it.start}–${it.end} Dec · ${fmtMoney(it.amount)}${it.reason ? ' — ' + esc(it.reason) : ''}"><span>${esc(it.name)}${it.ended ? ' · ended' : ''}</span></div>`;
  const lanes = lines.map(x => {
    const bauOnly = !(x.flighted || x.flights.length > 1);
    const xs = x.extras.map(e => ({ name: e.name, start: e.start, end: e.end, amount: e.amount, reason: e.reason, ended: !!e.closed }));
    const selC = x.ch === l.ch ? ' sel' : '';
    return `<div class="tl2-lane${selC}" data-act="ctab" data-id="${c.id}" data-tab="${x.ch}" role="button" tabindex="0" aria-pressed="${x.ch === l.ch}" aria-label="Select ${esc(CHANNELS[x.ch].name)}"><div class="tl2-h">${chBadge(x.ch)}<span class="tnum muted">${fmtK(x.budget)}</span></div>
      <div class="tl2-tr" style="height:${34 + xs.length * 28}px">
        ${bauOnly ? `<div class="tl2-line"></div><span class="tl2-bau">Normal budget all month</span>` : x.flights.map(f => blk({ name: f.name, start: f.start, end: f.end, amount: f.amount, reason: f.reason }, 'fl')).join('')}
        ${xs.map((e, i) => `<div class="tl2-xr" style="top:${34 + i * 28}px">${blk(e, 'x')}</div>`).join('')}
        <div class="tl2-today" style="left:${pct(TODAY)}"></div></div></div>`;
  }).join('');
  const rows = lines.map(x => { const p = pacing(x); const cp = chPace(p); const sel = x.ch === l.ch;
    return `<tr class="cp-row${sel ? ' sel' : ''}" data-act="ctab" data-id="${c.id}" data-tab="${x.ch}" tabindex="0" aria-selected="${sel}">
      <td class="cp-ch">${chBadge(x.ch)}</td>
      <td class="cp-sp"><div class="tnum"><b>${fmtMoney(p.spent)}</b> <span class="muted">/ ${fmtMoney(x.budget)}</span></div>${bigBar(p, x, PCLS[cp.cat])}</td>
      <td>${pill(cp.cat, cp.txt, paceTip(p.expected, p.spent))}</td>
      <td class="num">${fmtK(p.forecast)}</td>
      <td class="dt">${doThis(x, p)}</td>
      ${kpiCell(lineKpiSummary(x))}</tr>`; }).join('');
  const p = pacing(l);
  return `<section class="pp-sec"><div class="pp-h"><h2>This month’s plan</h2><span class="sp"></span><button class="btn sm" data-act="open-planner" data-id="${c.id}" data-ch="${l.ch}">${ic('edit')}Edit plan</button></div>
    <div class="row"><span>Monthly budget <b class="tnum">${fmtMoney(c.total)}</b></span><span class="sp"></span>
      ${Math.abs(left) < .5 ? `<span class="ap-badge ap-badge--success">${ic('check')}Fully allocated</span>` : left > 0 ? `<span class="ap-badge ap-badge--warning">${ic('alert')}${fmtMoney(left)} left to allocate</span>` : `<span class="ap-badge ap-badge--danger">${ic('alert')}${fmtMoney(-left)} over-allocated</span>`}</div>
    <div class="stk stk-big" role="img" aria-label="Budget split by channel">${lines.map((x, i) => `<span style="flex:${x.budget / tot};background:${COLS[i % COLS.length]}" title="${esc(CHANNELS[x.ch].name)} ${fmtMoney(x.budget)}"></span>`).join('')}</div>
    <div class="stk-leg">${lines.map((x, i) => `<span><i style="background:${COLS[i % COLS.length]}"></i>${chBadge(x.ch)}<span class="muted tnum">${fmtMoney(x.budget)} · ${fmtPct(x.budget / tot)}</span></span>`).join('')}</div>
    <div class="tl2" style="margin-top:var(--space-5)">${lanes}<div class="tl2-ax"><span></span><div>${[1, 8, 15, 22, 31].map(d => `<span style="left:${pct(d)}">${d}${d === 31 ? ' Dec' : ''}</span>`).join('')}</div></div></div></section>
  <section class="pp-sec"><div class="pp-h"><h2>How each channel is tracking</h2></div>
    <div class="scroll"><table class="bd2 cp-t cp-t2"><colgroup><col class="c-ch"><col class="c-sp2"><col class="c-p2"><col class="c-f2"><col class="c-do"><col class="c-k2"></colgroup>
    <thead><tr><th>Channel</th><th>Spent / budget</th><th>Pace</th><th class="num">Forecast</th><th>Do this ${qm('Spend this per day for the rest of the month to land on budget (follows the flight plan). Change it in the ad platform — this tool is read-only.')}</th><th>KPIs</th></tr></thead><tbody>${rows}</tbody></table></div></section>
  <section class="pp-sec"><div class="pp-h"><h2>${esc(CHANNELS[l.ch].name)} · spend through December</h2>${pill(chPace(p).cat, chPace(p).txt, paceTip(p.expected, p.spent))}</div>
    <div class="pp-detail"><div class="pp-chart"><div class="cp-leg" style="margin-bottom:var(--space-2)"><span><b class="lg-exp"></b>Expected</span><span><b class="lg-act"></b>Actual</span><span><b class="lg-fc"></b>Forecast</span>${l.extras.length ? '<span><b class="lg-x"></b>Extra</span>' : ''}</div>
      <div class="chart" id="pchart"  role="img" aria-label="${esc(CHANNELS[l.ch].name)} cumulative spend"></div></div>
      <div class="pp-fl"><div class="ap-overline" style="margin-bottom:var(--space-2)">Flights &amp; Extras</div>${channelFlightList(l)}</div></div></section>`;
}
document.addEventListener('keydown', e => { const r = e.target && e.target.classList && e.target.classList.contains('tl2-lane') ? e.target : null; if (r && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); ACT.ctab(r); } });

/* ================= Plan & pacing v3: chart first, budget split, channel blocks ================= */
function channelBlock(c, x, sel) {
  const p = pacing(x); const cp = chPace(p); const cls = PCLS[cp.cat];
  const segs = (x.flighted || x.flights.length > 1 ? x.flights.map(f => ({ kind: 'flight', name: f.name, amount: f.amount, start: f.start, end: f.end, reason: f.reason }))
    : [{ kind: 'bau', name: 'Normal budget', amount: x.bau, start: 1, end: 31, reason: x.rebase ? `Changed ${x.rebase.day} Dec from ${fmtMoney(x.rebase.old)}; earlier spend kept, remainder spread` : 'Spread evenly across the month' }])
    .concat(x.extras.map(e => ({ kind: 'extra', x: e, name: e.name, amount: e.amount, start: e.start, end: e.end, reason: e.reason, ended: !!e.closed })));
  const scale = Math.max(x.budget, sum(segs.map(s => s.amount))) || 1;
  const noBar = ['nodata', 'nobudget', 'missing'].includes(p.status) || !x.budget;
  const fill = clamp(p.spent / scale, 0, 1), plan = clamp(p.expected / scale, 0, 1);
  const diff = p.spent - p.expected;
  const segLbl = s => s.kind === 'bau' ? `Normal budget ${fmtK(s.amount)} · all month` : `${s.kind === 'extra' ? 'Extra · ' : ''}${s.name} ${fmtK(s.amount)} · ${s.start}–${s.end} Dec${s.ended ? ` · ended · ${fmtMoney(s.x.closed.unspent)} unspent` : ''}`;
  const bar = noBar ? `<div class="cb-bar empty"></div><div class="small muted cb-msg">${p.status === 'nodata' ? 'No data from the ad platform since 8 Dec — check the connection.' : 'No budget set for this channel.'} ${p.spent ? `${fmtMoney(p.spent)} spent so far.` : ''}</div>` : `
    <div class="cb-wrap"><div class="cb-plan" style="left:${(plan * 100).toFixed(2)}%"><span>Plan for today ${fmtK(p.expected)}</span></div>
      <div class="cb-bar">${segs.map(s => `<span class="cb-seg ${s.kind}${s.ended ? ' ended' : ''}" style="flex:${s.amount / scale}" title="${esc(segLbl(s) + (s.reason ? ' — ' + s.reason : ''))}"></span>`).join('')}
        <span class="cb-fill" style="width:${(fill * 100).toFixed(2)}%;background:${PACE_FILL[cls]}"></span></div>
      <div class="cb-segl">${(() => { let acc = 0; return segs.map(s => { const l0 = acc; acc += s.amount / scale; return `<span class="${s.ended ? 'ended' : ''}" style="left:${(l0 * 100).toFixed(2)}%" title="${esc(s.reason || '')}">${esc(segLbl(s))}</span>`; }).join(''); })()}</div></div>
    <div class="cb-sum"><b class="tnum">${fmtMoney(p.spent)}</b> spent of ${fmtMoney(x.budget)} · <span class="cb-${cls}">${fmtMoney(Math.abs(diff))} ${diff >= 0 ? 'ahead of' : 'behind'} plan</span></div>`;
  const parts = lineKpiSummary(x);
  return `<div class="cb${sel ? ' sel' : ''}" data-act="ctab" data-id="${c.id}" data-tab="${x.ch}" tabindex="0" role="button" aria-pressed="${sel}" aria-label="Show ${esc(CHANNELS[x.ch].name)} in the chart">${sel ? `<span class="cb-show">${ic('chart-line')}Showing in trend</span>` : ''}
    <div class="cb-top"><h3>${chBadge(x.ch)}</h3><span class="muted small">${fmtMoney(x.budget)} budget</span>${pill(cp.cat, cp.txt, paceTip(p.expected, p.spent))}<span class="small">Forecast <b class="tnum">${fmtK(p.forecast)}</b></span><span class="sp"></span><span class="cb-do">${doThis(x, p)}</span></div>
    ${bar}
    <div class="cb-k">${parts.length ? `<div class="kps">${parts.map(z => z.html).join('')}</div>` : '<span class="small muted">No KPIs set</span>'}</div></div>`;
}
/* Segment labels sit under their segment's start; any label that would collide with the previous one
   (narrow segments) drops to the next row, and labels near the right edge are right-aligned to stay inside. */
function fitSegLabels() {
  $$('.cb-segl').forEach(box => { const W = box.clientWidth; const rows = []; let maxRow = 0;
    [...box.children].forEach(sp => { sp.style.top = '0px'; sp.style.left = sp.dataset.l || sp.style.left; sp.dataset.l = sp.style.left; sp.style.right = 'auto';
      let x = sp.offsetLeft; const w = sp.offsetWidth; if (x + w > W) { x = Math.max(0, W - w); sp.style.left = x + 'px'; }
      let r = 0; while (rows[r] != null && rows[r] + 10 > x) r++;
      rows[r] = x + w; maxRow = Math.max(maxRow, r); sp.style.top = (r * 18) + 'px'; });
    box.style.height = ((maxRow + 1) * 18) + 'px'; });
}
function clientPlanPacingTab(c, lines, l) {
  afterRender.push(() => { fitSegLabels(); const el = $('.cbs'); if (el) observe(el, fitSegLabels); });
  const sumCh = sum(lines.map(x => x.budget)); const left = round(c.total - sumCh, 2);
  const COLS = ['var(--ink)', 'color-mix(in srgb,var(--ink) 62%,var(--surface))', 'color-mix(in srgb,var(--ink) 38%,var(--surface))', 'color-mix(in srgb,var(--ink) 22%,var(--surface))', 'color-mix(in srgb,var(--ink) 50%,var(--surface))', 'color-mix(in srgb,var(--ink) 12%,var(--surface))'];
  const tot = c.total || 1; const p = pacing(l);
  return `<section class="pp-sec"><div class="pp-h"><h2>Spend through December</h2></div>
    <div class="seg ch-tabs" role="tablist" aria-label="Channel">${lines.map(x => { const cp = chPace(pacing(x)); return `<button role="tab" data-act="ctab" data-id="${c.id}" data-tab="${x.ch}" aria-pressed="${x.ch === l.ch}" aria-selected="${x.ch === l.ch}">${chBadge(x.ch)}<i class="pp-d d-${PCLS[cp.cat]}" title="${esc(cp.txt)}" aria-label="${esc(cp.txt)}"></i></button>`; }).join('')}</div>
    <div class="row" style="margin:var(--space-4) 0 var(--space-2)"><b>${esc(CHANNELS[l.ch].name)}</b>${pill(chPace(p).cat, chPace(p).txt, paceTip(p.expected, p.spent))}<span class="sp"></span>
      <span class="cp-leg"><span><b class="lg-exp"></b>Expected</span><span><b class="lg-act"></b>Actual</span><span><b class="lg-fc"></b>Forecast</span>${l.extras.length ? '<span><b class="lg-x"></b>Extra</span>' : ''}</span></div>
    <div class="chart" id="pchart"  role="img" aria-label="${esc(CHANNELS[l.ch].name)} cumulative spend"></div></section>
  <section class="pp-sec"><div class="pp-h"><h2>Budget split</h2><span class="sp"></span><button class="btn sm" data-act="edit-budget" data-id="${c.id}"${gate('Editor')}>${ic('edit')}Edit budget</button></div>
    <div class="row"><span>Monthly budget <b class="tnum">${fmtMoney(c.total)}</b></span><span class="sp"></span>
      ${Math.abs(left) < .5 ? `<span class="ap-badge ap-badge--success">${ic('check')}Fully allocated</span>` : left > 0 ? `<span class="ap-badge ap-badge--warning">${ic('alert')}${fmtMoney(left)} left to allocate</span>` : `<span class="ap-badge ap-badge--danger">${ic('alert')}${fmtMoney(-left)} over-allocated</span>`}</div>
    <div class="stk stk-big" role="img" aria-label="Budget split by channel">${lines.map((x, i) => `<span style="flex:${x.budget / tot};background:${COLS[i % COLS.length]}" title="${esc(CHANNELS[x.ch].name)} ${fmtMoney(x.budget)}"></span>`).join('')}</div>
    <div class="stk-leg">${lines.map((x, i) => `<span><i style="background:${COLS[i % COLS.length]}"></i>${chBadge(x.ch)}<span class="muted tnum">${fmtMoney(x.budget)} · ${fmtPct(x.budget / tot)}</span></span>`).join('')}</div></section>
  <section class="pp-sec"><div class="pp-h"><h2>Channels</h2><span class="small muted">Bar = money: plan segments, spend so far, and where spend should be by today</span></div>
    <div class="cbs">${lines.map(x => channelBlock(c, x, x.ch === l.ch)).join('')}</div></section>`;
}
document.addEventListener('keydown', e => { const r = e.target && e.target.classList && e.target.classList.contains('cb') ? e.target : null; if (r && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); ACT.ctab(r); const n = $(`.cb[data-tab="${r.dataset.tab}"]`); if (n) n.focus({ preventScroll: true }); } });

/* ================= Plan & pacing v4: Channels first, Spend trend chart ================= */
function doThis(x, p) {
  const tip = 'Spend this per day for the rest of the month to land on budget. Change it in the ad platform.';
  if (p.status === 'nodata') return `<span class="dt-warn" title="${esc(tip)}">${ic('alert')}Check connection</span>`;
  if (['missing', 'nobudget'].includes(p.status)) return can('Editor') ? `<a href="#" class="dt-warn dt-link" data-act="edit-budget" data-id="${x.client}">Add a budget</a>` : '<span class="dt-warn">No budget</span>';
  if (p.status === 'stopped') return `<span class="dt-warn" title="Spend has stopped. Check the ad account: paused campaigns, billing or a disapproval.">${ic('alert')}Check why it stopped</span>`;
  const sg = suggestions(x); const need = sg.needed; const now = p.avg7;
  if (need == null || !isFinite(need)) return '<span class="muted">—</span>';
  const r5 = v => Math.round(v / 5) * 5; const nowL = `<div class="small muted">now ~${fmtMoney(r5(now))}/day</div>`;
  if (need <= 0) return `<span class="dt-warn" title="${esc(tip)}">Pause — budget spent</span>${nowL}`;
  const d = now > 0 ? need / now - 1 : 1; const onTrack = CAT(p.status) === 'on';
  if (onTrack) return `<span class="dt-soft" title="${esc(tip)}">${Math.abs(d) <= .1 ? 'Keep at' : d > 0 ? 'Nudge up to' : 'Ease to'} ~${fmtMoney(r5(need))}/day</span>${nowL}`;
  if (Math.abs(d) <= .1) return `<span class="dt-soft" title="${esc(tip)}">Keep at ~${fmtMoney(r5(need))}/day</span>${nowL}`;
  return `<span class="${CAT(p.status) === 'crit' ? 'dt-danger' : 'dt-warn'}" title="${esc(tip)}"><b>${d > 0 ? 'Raise' : 'Lower'} to ~${fmtMoney(r5(need))}/day</b></span>${nowL}`;
}
/* first day this month the channel's spend left the on-track band (null if never) */
function driftOf(l, p) {
  const lo = val('onLower', l.client, l.ch) / 100, hi = val('onUpper', l.client, l.ch) / 100;
  /* only from day 4, and once spend to date is at least 10% of the channel budget */
  for (let d = 4; d <= p.lastDay; d++) { const e = p.expCum[d - 1], a = p.actCum[d - 1]; if (!(e > 0) || !(l.budget > 0) || a < l.budget * .1) continue;
    const v = a / e - 1; if (v > hi) return { d, over: true }; if (v < lo) return { d, over: false }; }
  return null;
}
function trendFinding(l, p) {
  const nm = CHANNELS[l.ch].name;
  if (p.status === 'nodata') return `${nm} has no data since ${p.lastDay} Dec — the trend stops there`;
  if (!l.budget) return `${nm} has no budget set — ${fmtK(p.spent)} spent so far`;
  const diff = p.forecast - l.budget;
  if (Math.abs(diff) <= l.budget * .05) return `${nm} will land on budget (${fmtK(p.forecast)} of ${fmtK(l.budget)})`;
  return `${nm} is heading ${fmtK(Math.abs(diff))} ${diff > 0 ? 'over' : 'under'} budget by 31 Dec`;
}
function drawChannelChart(el, l) {
  if (!l) return;
  const p = pacing(l); const cls = PCLS[CAT(p.status)] || 'grey'; const col = PACE_FILL[cls];
  const W = Math.max(280, el.clientWidth); const PH = 300;
  const m = { l: 56, r: 16, t: 26, b: 30 }; const iw = W - m.l - m.r, ih = PH - m.t - m.b;
  const x = d => m.l + (d - 1) / 30 * iw;
  /* Extra strips lane under the axis: rows so strips + labels never collide */
  const cw = 6.3; const rows = []; const strips = l.extras.slice().sort((a, b) => a.start - b.start).map(e => {
    const lbl = `${e.name} · ${e.start}–${e.end} Dec${e.closed ? ' · ended' : ''}`; const x0 = x(Math.max(1, e.start - .5)), x1 = x(Math.min(31, e.end + .5));
    let lx = x0, lw = lbl.length * cw; if (lx + lw > W - m.r) lx = Math.max(m.l, W - m.r - lw);
    const right = Math.max(x1, lx + lw); let r = 0; while (rows[r] != null && rows[r] + 10 > Math.min(x0, lx)) r++; rows[r] = right;
    return { e, lbl, x0, x1, lx, r }; });
  const laneH = rows.length ? 10 + rows.length * 28 : 0; const H = PH + laneH;
  if (el.style.height !== H + 'px') el.style.height = H + 'px';
  const spendAt = d => d <= p.lastDay ? p.actCum[d - 1] : (p.fcCum[d - p.lastDay - 1] ?? null);
  const spends = []; for (let d = 1; d <= 31; d++) spends.push(spendAt(d));
  const maxY = Math.max(p.expCum[30] || 0, ...spends.filter(v => v != null), l.budget || 0) * 1.1 || 1;
  const y = v => m.t + ih - v / maxY * ih;
  const step = niceStep(maxY / 4); const ticks = []; for (let v = 0; v <= maxY; v += step) ticks.push(v);
  /* shaded gap between plan and spend, split where they cross */
  /* shaded gap between plan and spend: one polygon for 'over', one for 'under' (crossings interpolated) */
  const seq = []; for (let d = 1; d <= 31; d++) { const sv = spends[d - 1]; if (sv == null) break; const ev = p.expCum[d - 1];
    if (seq.length) { const q = seq[seq.length - 1]; const g0 = q.s - q.e, g1 = sv - ev; if (g0 * g1 < 0) { const t = g0 / (g0 - g1); const ce = q.e + (ev - q.e) * t; seq.push({ d: q.d + t, s: ce, e: ce }); } }
    seq.push({ d, s: sv, e: ev }); }
  const area = (top, bot, over) => seq.length < 2 ? '' : `<polygon points="${seq.map(q => `${x(q.d).toFixed(1)},${y(top(q)).toFixed(1)}`).concat(seq.slice().reverse().map(q => `${x(q.d).toFixed(1)},${y(bot(q)).toFixed(1)}`)).join(' ')}" fill="var(--${over ? 'danger' : 'info'}-tint)"/>`;
  const shade = area(q => Math.max(q.s, q.e), q => q.e, true) + area(q => q.e, q => Math.min(q.s, q.e), false);
  const pts = (arr, off = 1) => arr.map((v, i) => `${x(i + off).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const fcEnd = p.fcCum.length ? p.fcCum[p.fcCum.length - 1] : p.actCum[p.actCum.length - 1];
  const fcAbove = fcEnd >= l.budget; const dr = driftOf(l, p);
  let drift = '';
  if (dr) { const dx = x(dr.d), dy = y(p.actCum[dr.d - 1]); const t = `${dr.over ? 'Went over pace' : 'Fell behind'} · ${dr.d} Dec`;
    drift = `<circle cx="${dx}" cy="${dy}" r="4.5" fill="var(--surface)" stroke="${col}" stroke-width="2"/>
      <line x1="${dx}" x2="${dx}" y1="${dy + (dr.over ? -6 : 6)}" y2="${dy + (dr.over ? -24 : 24)}" stroke="${col}" stroke-width="1"/>
      <text x="${dx}" y="${dy + (dr.over ? -28 : 36)}" text-anchor="${dr.over && dx - m.l >= 150 ? 'end' : 'start'}" dx="${dr.over && dx - m.l >= 150 ? 6 : -6}" class="ct-ann">${t}</text>`; }
  const lane = strips.map(s => { const sy = PH + 6 + s.r * 28; return `<g class="ct-x${s.e.closed ? ' ended' : ''}"><title>${esc(s.e.name)} · ${fmtMoney(s.e.amount)} · ${s.e.start}–${s.e.end} Dec${s.e.reason ? ' — ' + esc(s.e.reason) : ''}</title>
      <rect x="${s.x0.toFixed(1)}" y="${sy}" width="${Math.max(4, s.x1 - s.x0).toFixed(1)}" height="6" rx="3" fill="var(--gold-tint)" stroke="var(--gold)" stroke-width="1" ${s.e.closed ? 'stroke-dasharray="3 2" opacity=".55"' : ''}/>
      <text x="${s.lx.toFixed(1)}" y="${sy + 20}" class="ct-xl"${s.e.closed ? ' opacity=".6"' : ''}>${esc(s.lbl)}</text></g>`; }).join('');
  el.innerHTML = `<svg width="${W}" height="${H}" aria-hidden="true">
    <g class="axis">${ticks.map(v => `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" stroke="var(--border)" stroke-width="1" opacity=".7"/><text x="${m.l - 8}" y="${y(v) + 4}" text-anchor="end">${fmtK(v)}</text>`).join('')}
    ${[1, 8, 15, 22, 31].map(d => `<text x="${x(d)}" y="${PH - 10}" text-anchor="${d === 1 ? 'start' : d === 31 ? 'end' : 'middle'}">${d} Dec</text>`).join('')}</g>
    <g class="ct-shade" opacity=".45">${shade}</g>
    ${l.budget ? `<line x1="${m.l}" x2="${W - m.r}" y1="${y(l.budget)}" y2="${y(l.budget)}" stroke="var(--ink-muted)" stroke-width="1" stroke-dasharray="4 4"/>
    <text x="${W - m.r}" y="${y(l.budget) + (fcAbove ? 15 : -6)}" text-anchor="end" class="ct-lbl">Budget ${fmtMoney(l.budget)}</text>` : ''}
    <line x1="${x(TODAY)}" x2="${x(TODAY)}" y1="${m.t - 4}" y2="${m.t + ih}" stroke="var(--ink-muted)" stroke-width="1"/>
    <text x="${x(TODAY)}" y="${m.t - 9}" text-anchor="middle" class="ct-lbl" font-weight="600">Today</text>
    <polyline points="${pts(p.expCum)}" fill="none" stroke="var(--ink-muted)" stroke-width="1.5"/>
    ${p.fcCum.length ? `<polyline points="${x(p.lastDay)},${y(p.spent)} ${pts(p.fcCum, p.lastDay + 1)}" fill="none" stroke="${col}" stroke-width="2.25" stroke-dasharray="1 5" stroke-linecap="round"/>` : ''}
    <polyline points="${pts(p.actCum)}" fill="none" stroke="${col}" stroke-width="2.25" stroke-linejoin="round"/>
    ${drift}
    ${fcEnd != null ? `<circle cx="${x(31)}" cy="${y(fcEnd)}" r="4" fill="${col}"/><text x="${x(31) - 8}" y="${y(fcEnd) + (fcAbove ? -9 : 17)}" text-anchor="end" class="ct-lbl ct-fc">Forecast ${fmtK(fcEnd)}</text>` : ''}
    ${lane}
    <line class="ct-hover" x1="0" x2="0" y1="${m.t}" y2="${m.t + ih}" stroke="var(--border-strong)" stroke-width="1" visibility="hidden"/>
    <rect x="${m.l}" y="${m.t}" width="${iw}" height="${ih}" fill="transparent"/></svg><div class="tip" hidden></div>`;
  const svg = el.querySelector('svg'), tip = el.querySelector('.tip'), hl = el.querySelector('.ct-hover');
  svg.addEventListener('mousemove', ev => { const r = svg.getBoundingClientRect(); const yy = ev.clientY - r.top; if (yy > PH) { tip.hidden = true; hl.setAttribute('visibility', 'hidden'); return; }
    const d = clamp(Math.round((ev.clientX - r.left - m.l) / iw * 30) + 1, 1, 31); const s = spends[d - 1], e = p.expCum[d - 1]; const isF = d > p.lastDay;
    hl.setAttribute('x1', x(d)); hl.setAttribute('x2', x(d)); hl.setAttribute('visibility', 'visible');
    tip.hidden = false; tip.style.left = x(d) + 'px'; tip.style.top = y(Math.max(e, s || 0)) + 'px';
    tip.innerHTML = `<b>${d} Dec</b><br>Plan ${fmtMoney(e)}<br>${s != null ? `${isF ? 'Forecast' : 'Spend'} ${fmtMoney(s)}<br>Difference ${s - e >= 0 ? '+' : '−'}${fmtMoney(Math.abs(s - e))}` : 'No spend data'}`; });
  svg.addEventListener('mouseleave', () => { tip.hidden = true; hl.setAttribute('visibility', 'hidden'); });
}
function clientPlanPacingTab(c, lines, l) {
  afterRender.push(() => { fitSegLabels(); const el = $('.cbs'); if (el) observe(el, fitSegLabels); });
  const sumCh = sum(lines.map(x => x.budget)); const left = round(c.total - sumCh, 2);
  const COLS = ['var(--ink)', 'color-mix(in srgb,var(--ink) 62%,var(--surface))', 'color-mix(in srgb,var(--ink) 38%,var(--surface))', 'color-mix(in srgb,var(--ink) 22%,var(--surface))', 'color-mix(in srgb,var(--ink) 50%,var(--surface))', 'color-mix(in srgb,var(--ink) 12%,var(--surface))'];
  const tot = c.total || 1; const p = pacing(l);
  return `<section class="pp-sec pp-split"><div class="pp-hd"><h2>Budget split</h2><p class="small muted">How this month's ${fmtMoney(c.total)} is divided between channels</p></div>
    <div class="bsum"><div class="row"><span>Monthly budget <b class="tnum">${fmtMoney(c.total)}</b></span>
      ${Math.abs(left) < .5 ? `<span class="ap-badge ap-badge--success">${ic('check')}Fully allocated</span>` : left > 0 ? `<span class="ap-badge ap-badge--warning">${ic('alert')}${fmtMoney(left)} left to allocate</span>` : `<span class="ap-badge ap-badge--danger">${ic('alert')}${fmtMoney(-left)} over-allocated</span>`}
      <span class="sp"></span><button class="btn sm" data-act="edit-budget" data-id="${c.id}"${gate('Editor')}>${ic('edit')}Edit budget</button></div>
    <div class="stk stk-big" role="img" aria-label="Budget split by channel">${lines.map((x, i) => `<span style="flex:${x.budget / tot};background:${COLS[i % COLS.length]}" title="${esc(CHANNELS[x.ch].name)} ${fmtMoney(x.budget)}"></span>`).join('')}</div>
    <div class="stk-leg">${lines.map((x, i) => `<span><i style="background:${COLS[i % COLS.length]}"></i>${chBadge(x.ch)}<span class="muted tnum">${fmtMoney(x.budget)} · ${fmtPct(x.budget / tot)}</span></span>`).join('')}</div></div>
  </section>
  <section class="pp-sec"><div class="pp-hd"><h2>Channel pacing</h2><p class="small muted">Spend so far against each channel's plan. Select a channel to see its trend below.</p></div>
    <div class="cbs">${lines.map(x => channelBlock(c, x, x.ch === l.ch)).join('')}</div></section>
  <section class="pp-sec st-sec"><div class="ap-overline">Spend trend</div>
    <div class="seg ch-tabs" role="tablist" aria-label="Channel">${lines.map(x => { const cp = chPace(pacing(x)); return `<button role="tab" data-act="ctab" data-id="${c.id}" data-tab="${x.ch}" aria-pressed="${x.ch === l.ch}" aria-selected="${x.ch === l.ch}">${chBadge(x.ch)}<i class="pp-d d-${PCLS[cp.cat]}" title="${esc(cp.txt)}" aria-label="${esc(cp.txt)}"></i></button>`; }).join('')}</div>
    <div class="row st-head"><h2 class="st-find">${esc(trendFinding(l, p))}</h2>${pill(chPace(p).cat, chPace(p).txt, paceTip(p.expected, p.spent))}<span class="sp"></span>
      <span class="cp-leg st-leg"><span><b class="lg-plan"></b>Plan</span><span><b class="lg-sp" style="background:${PACE_FILL[PCLS[chPace(p).cat]]}"></b>Spend</span><span><b class="lg-sf" style="border-color:${PACE_FILL[PCLS[chPace(p).cat]]}"></b>Forecast</span></span></div>
    <div class="chart" id="pchart" style="height:300px" role="img" aria-label="${esc(trendFinding(l, p))}"></div></section>`;
}

/* ================= Channel pacing v6: one bar per budget part ================= */
const PART_FILL = { on: 'var(--success)', over: 'var(--warning)', under: 'var(--warning)', cover: 'var(--danger)', cunder: 'var(--danger)' };
const EST_TIP = "Estimated split: actual spend isn't linked to specific campaigns, so the app splits the channel's spend across the plan.";
function partsOf(x) {
  const bau = x.flighted || x.flights.length > 1
    ? x.flights.map(f => ({ kind: 'flight', name: f.name, amount: f.amount, start: f.start, end: f.end, reason: f.reason }))
    : [{ kind: 'bau', name: 'Normal budget', amount: x.bau, start: 1, end: 31, reason: x.rebase ? `Changed ${x.rebase.day} Dec from ${fmtMoney(x.rebase.old)}; earlier spend kept, remainder spread` : 'Spread evenly across the month' }];
  const ex = x.extras.map(e => ({ kind: 'extra', x: e, name: e.name, amount: e.amount, start: e.start, end: e.end, reason: e.reason, ended: !!e.closed }));
  return bau.concat(ex.filter(e => !e.ended), ex.filter(e => e.ended));
}
/* expected spend by today for one plan part (flight-aware: 0 before start, full after end) */
function partExpected(l, it, L) {
  let s = 0; for (let d = Math.max(1, it.start); d <= Math.min(it.end, L); d++) s += it.kind === 'extra' ? extraPlanned(it.x, d) : bauPlanned(l, d);
  return Math.min(s, it.amount);
}
/* Total + one bar per budget part (or one big bar when there is only the normal budget). Shared with the flight planner preview. */
function partStack(x, p) {
  const cls = PCLS[chPace(p).cat];
  const parts = partsOf(x); const simple = parts.length === 1 && parts[0].kind === 'bau';
  const noBar = ['nodata', 'nobudget', 'missing'].includes(p.status) || !x.budget;
  const diff = p.spent - p.expected; const pc = v => (clamp(v, 0, 1) * 100).toFixed(2) + '%';
  const sumLine = `<div class="cb-sum"><b class="tnum">${fmtMoney(p.spent)}</b> spent of ${fmtMoney(x.budget)} · <span class="cb-${cls}">${fmtMoney(Math.abs(diff))} ${diff >= 0 ? 'ahead of' : 'behind'} plan</span></div>`;
  const bigBar = (h) => `<div class="pb pb-${h}"><span class="pb-fill" style="width:${pc(p.spent / x.budget)};background:${PACE_FILL[cls]}"></span>
      <span class="pb-tick" style="left:${pc(p.expected / x.budget)}"><span class="pb-tl">Plan for today ${fmtK(p.expected)}</span></span></div>`;
  let body;
  if (noBar) body = `<div class="small muted cb-msg">${p.status === 'nodata' ? 'No data from the ad platform since 8 Dec — check the connection.' : 'No budget set for this channel.'} ${p.spent ? `${fmtMoney(p.spent)} spent so far.` : ''}</div>`;
  else if (simple) body = `<div class="cb-single">${bigBar('big')}</div>${sumLine}`;
  else {
    const L = p.lastDay;
    const rows = parts.map(it => {
      const sp = itemSpend(x, it); const spent = it.ended ? it.x.closed.spent : sp.spent;
      const exp = partExpected(x, it, L); const v = exp > 0 ? spent / exp - 1 : 0; const st = it.ended ? 'ended' : layerStatus(x, v, exp);
      const fl = it.kind === 'flight' ? x.flights.find(f => f.start === it.start && f.end === it.end) : null;
      const moved = fl && fl.added ? fl.added.amt : 0;
      const dates = it.kind === 'bau' ? 'all month' : `${it.start}–${it.end} Dec${Math.abs(moved) >= .5 ? `, ${moved > 0 ? '+' : '−'}${fmtMoney(Math.abs(moved))} on ${fl.added.day} Dec` : ''}`;
      const nm = it.ended ? `${it.name} · ended` : it.kind === 'extra' ? `Extra · ${it.name}` : it.name;
      const fill = it.ended ? 'var(--ink-muted)' : PART_FILL[st] || 'var(--success)';
      const right = it.ended ? `<span class="tnum">${fmtMoney(spent)}</span> of ${fmtK(it.amount)}<span class="pr-u">${fmtMoney(it.x.closed.unspent)} unspent</span>`
        : `<span class="tnum">${fmtMoney(spent)}</span> of ${fmtK(it.amount)}${sp.est ? ` <span class="est" title="${esc(EST_TIP)}" tabindex="0">est.</span>` : ''}`;
      const tip = `${nm}: ${fmtMoney(spent)} spent of ${fmtMoney(it.amount)}${it.ended ? '' : ` · expected by today ${fmtMoney(exp)}`}`;
      return `<div class="pr${it.ended ? ' ended' : ''}${it.kind === 'extra' && !it.ended ? ' extra' : ''}"><div class="pr-l" title="${esc(it.reason ? nm + ' — ' + it.reason : nm)}"><span class="pr-n">${esc(nm)}</span>${it.ended ? '' : `<span class="pr-d">${dates}</span>`}</div>
        <div class="pb pb-part" role="img" aria-label="${esc(tip)}" title="${esc(tip)}"><span class="pb-fill" style="width:${pc(spent / it.amount)};background:${fill}"></span>${it.ended ? '' : `<span class="pb-tick" style="left:${pc(exp / it.amount)}"></span>`}</div>
        <div class="pr-r small muted">${right}</div></div>`; }).join('');
    body = `<div class="prs"><div class="pr pr-total"><div class="pr-l"><span class="pr-n"><b>Total</b></span></div>${bigBar('big')}<div class="pr-r small"><b class="tnum">${fmtMoney(p.spent)}</b> <span class="muted">of ${fmtK(x.budget)}</span></div></div>${rows}</div>${sumLine}`;
  }
  return body;
}
function channelBlock(c, x, sel) {
  const p = pacing(x); const cp = chPace(p);
  const body = partStack(x, p);
  const kp = lineKpiSummary(x);
  return `<div class="cb${sel ? ' sel' : ''}" data-act="ctab" data-id="${c.id}" data-tab="${x.ch}" tabindex="0" role="button" aria-pressed="${sel}" aria-label="Show ${esc(CHANNELS[x.ch].name)} in the chart">${sel ? `<span class="cb-show">${ic('chart-line')}Showing in trend</span>` : ''}
    <div class="cb-top"><h3>${chBadge(x.ch)}</h3><span class="muted small">${fmtMoney(x.budget)} budget</span>${pill(cp.cat, cp.txt, paceTip(p.expected, p.spent))}<span class="small">Forecast <b class="tnum">${fmtK(p.forecast)}</b></span><span class="sp"></span><span class="cb-do">${doThis(x, p)}</span></div>
    ${x.resplit ? `<div class="cb-note">${ic('alert')}<span>Normal budget is now ${fmtMoney(x.resplit.to)}, but its plan still adds up to ${fmtMoney(sum(x.flights.map(f => f.amount)))}. Pacing uses the old plan until it's re-spread.</span>${can('Editor') ? `<button class="btn sm" data-act="open-planner" data-id="${c.id}" data-ch="${x.ch}" data-job="spread">Re-spread</button>` : ''}</div>` : ''}
    ${body}
    <div class="cb-k">${kp.length ? `<div class="kps">${kp.map(z => z.html).join('')}</div>` : '<span class="small muted">No KPIs set</span>'}</div></div>`;
}
