/* ================= shared: client summaries & status chips ================= */
const CAT = st => ['stopped', 'cover', 'nodata', 'nobudget', 'cunder'].includes(st) ? 'crit' : st === 'over' ? 'over' : (st === 'under' || st === 'missing') ? 'under' : st === 'excluded' ? 'excl' : 'on';
const CAT_META = { crit: { label: 'Critical', icon: 'alert', cls: 'crit' }, over: { label: 'Over', icon: 'up', cls: 'warn' }, under: { label: 'Under', icon: 'down', cls: 'under' }, on: { label: 'On track', icon: 'check', cls: 'ok' }, excl: { label: 'Excluded', icon: 'x', cls: 'grey' } };
function chChip(p) {
  const cat = CAT(p.status); const m = CAT_META[cat];
  const v = ['nodata', 'nobudget', 'missing', 'stopped'].includes(p.status) ? { nodata: 'no data', nobudget: 'no budget', missing: 'no budget', stopped: 'stopped' }[p.status] : isFinite(p.variance) ? fmtPct(p.variance, 0, true) : '—';
  return `<span class="sc ${m.cls}" title="${esc(CHANNELS[p.line.ch].name)} · ${esc(STATUS[p.status].label)}${isFinite(p.variance) ? ' ' + fmtPct(p.variance, 0, true) : ''}">${ic(m.icon)}<b>${esc(CHANNELS[p.line.ch].short)}</b> ${v}</span>`;
}
function clientSummary(c) {
  return cached('cs:' + c.id, () => {
    const ps = clientLines(c.id).filter(l => l.include).map(pacing).sort((a, b) => STATUS[a.status].rank - STATUS[b.status].rank);
    const worst = ps[0];
    const cats = ps.map(p => CAT(p.status));
    const cat = cats.includes('crit') ? 'crit' : cats.includes('over') ? 'over' : cats.includes('under') ? 'under' : 'on';
    const offs = ps.filter(p => CAT(p.status) !== 'on' && isFinite(p.variance) && p.expected > 0);
    const wv = offs.length ? offs.sort((a, b) => Math.abs(b.variance) - Math.abs(a.variance))[0].variance : (ps.filter(p => isFinite(p.variance) && p.expected > 0).sort((a, b) => Math.abs(b.variance) - Math.abs(a.variance))[0] || {}).variance;
    const flight = ps.map(p => p.line.extras.find(x => !x.closed && x.start <= TODAY && x.end >= TODAY) ? 'Extra: ' + p.line.extras.find(x => !x.closed && x.start <= TODAY && x.end >= TODAY).name : p.line.flighted && p.flightNow ? p.flightNow.name : null).find(Boolean);
    return { c, ps, worst, cat, wv, spent: sum(ps.map(p => p.spent)), budget: c.total, flight, pending: S.pending.some(p => p.client === c.id), resplit: ps.some(p => p.line.resplit), extra: ps.some(p => p.line.extras.some(x => !x.closed)), flighted: ps.some(p => p.line.flighted) };
  });
}
const wvCell = v => v == null || !isFinite(v) ? '<span class="muted">—</span>' : `<b style="color:${v > .05 ? 'var(--crit-ink)' : v < -.1 ? 'var(--under-ink)' : 'inherit'}">${fmtPct(v, 0, true)}</b>`;
const qm = tip => `<span class="qm" tabindex="0" role="note" aria-label="${esc(tip)}" data-tip="${esc(tip)}">?</span>`;

const AM_IDS = ['priya', 'sam', 'leo', 'mia', 'jess'];
