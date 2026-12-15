/* ================= Pacing board (home, both personas) ================= */
function boardState() {
  if (!UI.bd) {
    const stAm = store.get('board-am', null);
    UI.bd = { am: typeof stAm === 'string' && (stAm === '' || AM_IDS.includes(stAm)) ? stAm : (person(S.user).am ? S.user : ''), ch: '', st: '', q: '', group: 'am', open: null };
    try { const o = JSON.parse(sessionStorage.getItem('aperitif-proto:board-open') || 'null'); if (o && typeof o === 'object') UI.bd.open = o; } catch (e) { /* ignore */ }
  }
  return UI.bd;
}
const saveOpen = () => { try { sessionStorage.setItem('aperitif-proto:board-open', JSON.stringify(UI.bd.open)); } catch (e) { /* ignore */ } };
/* ---------- board KPI columns: overall (client) and per channel ---------- */
const BOARD_KPI_MAP = { 'Conversions': 'conv', 'CPA': 'cpa', 'ROAS': 'roas', 'CTR': 'ctr', 'CPM': 'cpm', 'CPC': 'cpc', 'Conv. rate': 'cvr', 'Conv. value': 'value' };
const boardKpis = () => (val('boardKpis') || []).map(n => BOARD_KPI_MAP[n]).filter(Boolean);
const kpiNA = (k, c) => c.kind === 'lead' && (k === 'roas' || k === 'value');
function clientAgg(c, end) {
  const W = 7; const a = { spend: 0, impr: 0, clicks: 0, conv: 0, value: 0, reach: 0, islost: [], days: 0 };
  clientLines(c.id).filter(l => l.include).forEach(l => { const x = aggDays(l, Math.max(1, end - W + 1), end); ['spend', 'impr', 'clicks', 'conv', 'value'].forEach(f => { a[f] += x[f]; }); });
  return lineKpiFromAgg(a);
}
const worseBy = (k, cur, ref) => !ref || !isFinite(cur) ? NaN : KPIS[k].worse === 'higher' ? cur / ref - 1 : 1 - cur / ref;
function overallEval(c) {
  return cached('ov:' + c.id, () => {
    const now = clientAgg(c, DATA_DAY), prev = clientAgg(c, DATA_DAY - 1);
    const tg = (S.overallTargets || {})[c.id] || {}; const thr = val('perfThreshold') / 100;
    const out = {};
    Object.values(BOARD_KPI_MAP).forEach(k => {
      if (kpiNA(k, c)) { out[k] = { na: true }; return; }
      const t = tg[k]; const cur = now[k];
      const w1 = worseBy(k, cur, t), w0 = worseBy(k, prev[k], t);
      const state = t == null ? 'none' : (w1 > thr && w0 > thr) ? 'breach' : w1 > thr ? 'watch' : 'ok';
      out[k] = { cur, target: t, diff: w1, state };
    });
    out.breach = Object.values(out).some(o => o && o.state === 'breach');
    return out;
  });
}
function kCell(k, cur, target, state, na, off) {
  if (na || off || cur == null || !isFinite(cur)) return `<td class="num kc">${off && !na ? '<span class="muted" title="KPI not tracked">—</span>' : '<span class="muted">—</span>'}</td>`;
  let tail = '';
  if (target != null && target > 0) {
    const raw = cur / target - 1; const w = worseBy(k, cur, target); const thr = val('perfThreshold') / 100;
    tail = `<div class="kd ${w > thr ? 'kbad' : w > 0 ? 'kwarn' : 'kok'}" title="${KPIS[k].fmt(target)} target · ${w > 0 ? 'worse' : 'better'}">${raw > 0 ? '▲' : '▼'}${fmtPct(Math.abs(raw), 0)}</div>`;
  }
  return `<td class="num kc ${state === 'breach' ? 'kc-b' : state === 'watch' ? 'kc-w' : ''}">${state === 'breach' ? ic('target') : ''}${KPIS[k].fmt(cur)}${tail}</td>`;
}
function kChip(k, cur, target, state, na, off) {
  const nm = KPIS[k].name === 'Conversions' ? 'Conv.' : KPIS[k].name;
  if (na || off || cur == null || !isFinite(cur)) return `<span class="kchip na" title="${na ? 'Not applicable' : 'Not tracked'}">${esc(nm)} <span class="muted">—</span></span>`;
  let tail = '';
  if (target != null && target > 0) { const raw = cur / target - 1; const w = worseBy(k, cur, target); const thr = val('perfThreshold') / 100; tail = ` <b class="${w > thr ? 'kbad' : w > 0 ? 'kwarn' : 'kok'}" title="vs ${KPIS[k].fmt(target)} target · ${w > 0 ? 'worse' : 'better'}">${raw > 0 ? '▲' : '▼'}${fmtPct(Math.abs(raw), 0)}</b>`; }
  else tail = ' <span class="xs muted" title="No target">no target</span>';
  return `<span class="kchip ${state === 'breach' ? 'kb' : state === 'watch' ? 'kw' : ''}">${state === 'breach' ? ic('target') : ''}${esc(nm)} <b>${KPIS[k].fmt(cur)}</b>${tail}</span>`;
}
function lineKChips(l, ks) { const c = clientById(l.client); const pe = perfEval(l); return ks.map(k => { const x = pe[k]; if (!x) return kChip(k, null, null, null, true); return kChip(k, x.cur, x.cfg.on ? x.cfg.target : null, x.cfg.on ? x.state : null, kpiNA(k, c), !x.cfg.on); }).join(''); }
function lineKCells(l, ks) {
  const c = clientById(l.client); const pe = perfEval(l);
  return ks.map(k => { const x = pe[k]; if (!x) return kCell(k, null, null, null, true); return kCell(k, x.cur, x.cfg.on ? x.cfg.target : null, x.cfg.on ? x.state : null, kpiNA(k, c), !x.cfg.on); }).join('');
}
const lineBreach = l => Object.values(perfEval(l)).some(x => x.state === 'breach');
const clientBreach = x => breachCount(x) > 0;
/* ================= Pacing board v5: one grid, pace pill + KPI summary ================= */
const PCLS = { crit: 'danger', over: 'warn', under: 'info', on: 'ok', excl: 'grey' };
const PWORD = { crit: 'Critical', over: 'Over', under: 'Under', on: 'On track', excl: 'Excluded' };
function bands() {
  const lo = val('onLower'), hi = val('onUpper'), u = val('underTo'), o = val('overTo'), f = val('critForecast');
  const n = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v) + '%';
  return `On track: ${n(lo)} to ${n(hi)} vs expected spend. Under: ${n(lo)} to ${n(u)}. Over: ${n(hi)} to ${n(o)}. Critical: beyond ${n(u)} or ${n(o)}, forecast over ${f}% of budget, spend stopped, no data or spend with no budget. Expected spend follows the flight plan.`;
}
const pctTxt = v => (v == null || !isFinite(v)) ? '' : fmtPct(v, 0, true);
function paceTip(exp, spent) { const v = exp > 0 ? spent / exp - 1 : null; return `Expected by today ${fmtMoney(exp)} · spent ${fmtMoney(spent)}${v != null ? ' · ' + fmtPct(v, 0, true) : ''}`; }
function chPace(p) {
  const cat = CAT(p.status);
  const special = { nodata: 'No data', nobudget: 'No budget', missing: 'No budget', stopped: 'Spend stopped', excluded: 'Excluded' }[p.status];
  const txt = special || (cat === 'on' ? 'On track' : PWORD[cat] + ' ' + pctTxt(p.variance));
  return { cat, txt, short: special ? ({ stopped: 'stopped' }[p.status] || special.toLowerCase()) : pctTxt(p.variance) };
}
const pill = (cat, txt, tip) => `<span class="pp pp-${PCLS[cat]}" title="${esc(tip || '')}"><i class="pp-d" aria-hidden="true"></i>${esc(txt)}</span>`;
function ovCat(v) { if (v == null || !isFinite(v)) return 'on'; const lo = val('onLower') / 100, hi = val('onUpper') / 100, u = val('underTo') / 100, o = val('overTo') / 100; return v > o || v < u ? 'crit' : v > hi ? 'over' : v < lo ? 'under' : 'on'; }
/* KPI text helpers */
function kTxt(k, cur, ref, breach, vsLabel) {
  const K = KPIS[k]; const raw = ref ? cur / ref - 1 : NaN; const w = ref ? worseBy(k, cur, ref) : NaN;
  const nm = K.name === 'Conversions' ? 'Conv.' : K.name;
  const flat = isFinite(raw) && Math.round(Math.abs(raw) * 100) === 0;
  const delta = !isFinite(raw) ? '' : flat ? '<b class="kp-d">0%</b>' : `<b class="kp-d ${w > 0 ? 'bad' : 'good'}">${raw > 0 ? '▲' : '▼'}${fmtPct(Math.abs(raw), 0)}</b>`;
  const plain = `${nm} ${K.fmt(cur)}${isFinite(raw) ? ' ' + (raw > 0 ? '▲' : '▼') + fmtPct(Math.abs(raw), 0) : ''}${vsLabel || ''}`;
  return { plain, breach, html: `<span class="kp${breach ? ' kp-b' : ''}" title="${esc(plain + (ref ? ' · ' + (/4-wk/.test(vsLabel || '') ? '4-week average ' : 'target ') + K.fmt(ref) : ''))}">${breach ? ic('target') : ''}${esc(nm)} <b>${esc(K.fmt(cur))}</b>${delta}${vsLabel ? `<span class="kp-v">${esc(vsLabel.trim())}</span>` : ''}</span>` };
}
function lineKpiSummary(l) {
  const c = clientById(l.client); const pe = perfEval(l); const order = boardKpis();
  const ks = Object.keys(pe).filter(k => pe[k].cfg.on && isFinite(pe[k].cur) && !kpiNA(k, c)).sort((a, b) => (order.indexOf(a) < 0 ? 99 : order.indexOf(a)) - (order.indexOf(b) < 0 ? 99 : order.indexOf(b)));
  const parts = ks.map(k => { const x = pe[k]; const ref = x.cfg.target != null ? x.cfg.target : x.baseline; return kTxt(k, x.cur, ref, x.state === 'breach', x.cfg.target == null ? ' vs 4-wk' : ' vs target'); });
  return parts;
}
function overallKpiSummary(c) {
  const ov = overallEval(c);
  return boardKpis().filter(k => ov[k] && !ov[k].na && ov[k].target != null && isFinite(ov[k].cur)).map(k => kTxt(k, ov[k].cur, ov[k].target, ov[k].state === 'breach'));
}
const kpiCell = parts => parts.length ? `<td class="bd-k"><div class="kps">${parts.map(p => p.html).join('')}</div></td>` : '<td class="bd-k"><span class="muted">No KPIs set</span></td>';
function breachList(x) {
  const out = []; const ov = overallEval(x.c);
  x.ps.forEach(p => Object.values(perfEval(p.line)).filter(z => z.state === 'breach').forEach(z => out.push(`${CHANNELS[p.line.ch].name} ${KPIS[z.k].name} ${KPIS[z.k].fmt(z.cur)} vs ${z.cfg.target != null ? KPIS[z.k].fmt(z.cfg.target) + ' target' : KPIS[z.k].fmt(z.baseline) + ' 4-wk avg'}`)));
  return out.join(' · ');
}
function breachPills(x) {
  const out = []; const ov = overallEval(x.c);
  const pl = (txt, tip) => `<span class="kp kp-b" title="${esc(tip)}">${ic('target')}${esc(txt)}</span>`;
  Object.values(BOARD_KPI_MAP).forEach(k => { const o = ov[k]; if (o && o.state === 'breach') { const nm = KPIS[k].name === 'Conversions' ? 'Conv.' : KPIS[k].name; out.push(pl(`${nm} ${KPIS[k].fmt(o.cur)} vs ${KPIS[k].fmt(o.target)}`, 'Overall (all channels) vs overall target')); } });
  x.ps.forEach(p => Object.values(perfEval(p.line)).filter(z => z.state === 'breach').forEach(z => { const nm = KPIS[z.k].name === 'Conversions' ? 'Conv.' : KPIS[z.k].name; const ref = z.cfg.target != null ? z.cfg.target : z.baseline; out.push(pl(`${CHANNELS[p.line.ch].name} ${nm} ${KPIS[z.k].fmt(z.cur)} vs ${KPIS[z.k].fmt(ref)}`, z.cfg.target != null ? 'vs channel target' : 'vs 4-week average')); }));
  return out.join('');
}
function breachCount(x) { const ov = overallEval(x.c); let n = Object.values(BOARD_KPI_MAP).filter(k => ov[k] && ov[k].state === 'breach').length; x.ps.forEach(p => { n += Object.values(perfEval(p.line)).filter(z => z.state === 'breach').length; }); return n; }
function activeFlight(ps) {
  for (const p of ps) { const l = p.line; const xr = l.extras.find(e => !e.closed && e.start <= TODAY && e.end >= TODAY); if (xr) return { name: 'Extra: ' + xr.name, reason: xr.reason }; }
  for (const p of ps) { const f = p.line.flighted && p.flightNow; if (f && !/^BAU/i.test(f.name)) return { name: f.name, reason: f.reason }; }
  return null;
}
/* shared with the client page header */
function worstLineOf(ps) { const rkC = { crit: 0, over: 1, under: 1, on: 2, excl: 3 }; return ps.slice().sort((a, b) => rkC[CAT(a.status)] - rkC[CAT(b.status)] || Math.abs(isFinite(b.variance) ? b.variance : 9) - Math.abs(isFinite(a.variance) ? a.variance : 9))[0]; }
function clientPacePill(x) {
  const w = worstLineOf(x.ps); const cat = w ? CAT(w.status) : 'on';
  const ex = sum(x.ps.map(p => p.expected)), sp = sum(x.ps.map(p => p.spent));
  return cat === 'on' || !w ? pill('on', 'On track', paceTip(ex, sp)) : pill(cat, `${PWORD[cat]} · ${CHANNELS[w.line.ch].short} ${chPace(w).short}`, `Worst channel: ${CHANNELS[w.line.ch].name}. ${paceTip(w.expected, w.spent)}`);
}
function clientKpiPill(x) {
  const bc = breachCount(x);
  if (!x.ps.some(p => kpisOn(p.line)) && !Object.keys((S.overallTargets || {})[x.c.id] || {}).length) return '<span class="pp pp-grey">No KPIs</span>';
  return bc ? `<span class="pp pp-danger" title="${esc(breachList(x))}"><i class="pp-d" aria-hidden="true"></i>${bc} KPI alert${bc > 1 ? 's' : ''}</span>` : '<span class="pp pp-ok"><i class="pp-d" aria-hidden="true"></i>KPIs ok</span>';
}
ROUTES.board = () => {
  const F = boardState(); F.sort = F.sort || { k: 'worst', dir: 1 };
  const rkC = { crit: 0, over: 1, under: 1, on: 2, excl: 3 };
  const all = S.clients.filter(c => c.status !== 'Churned').map(clientSummary);
  const linesOf = x => F.ch ? x.ps.filter(p => p.line.ch === F.ch) : x.ps;
  const worstOf = x => linesOf(x).slice().sort((a, b) => rkC[CAT(a.status)] - rkC[CAT(b.status)] || Math.abs(isFinite(b.variance) ? b.variance : 9) - Math.abs(isFinite(a.variance) ? a.variance : 9))[0];
  const catOf = x => { const w = worstOf(x); return w ? CAT(w.status) : 'on'; };
  const scope = all.filter(x => (!F.am || x.c.am === F.am) && (!F.ch || x.ps.some(p => p.line.ch === F.ch)) && (!F.q || x.c.name.toLowerCase().includes(F.q.toLowerCase())));
  const cnt = { all: scope.length, crit: 0, over: 0, under: 0, on: 0 }; scope.forEach(x => { const k = catOf(x); if (cnt[k] != null) cnt[k]++; });
  const kpiN = scope.reduce((n, x) => n + breachCount(x), 0);
  const waiting = scope.filter(x => x.pending || x.resplit).length;
  const shown = scope.filter(x => !F.st || (F.st === 'kpi' ? clientBreach(x) : catOf(x) === F.st));
  const met = x => { const ls = linesOf(x); return { sp: sum(ls.map(p => p.spent)), bu: sum(ls.map(p => p.line.budget)), ex: sum(ls.map(p => p.expected)), fc: sum(ls.map(p => p.forecast)) }; };
  const wmag = x => { const w = worstOf(x); return w && isFinite(w.variance) ? Math.abs(w.variance) : 9; };
  const sorters = {
    worst: (a, b) => rkC[catOf(a)] - rkC[catOf(b)] || wmag(b) - wmag(a) || clientBreach(b) - clientBreach(a),
    spent: (a, b) => met(a).sp - met(b).sp,
    pace: (a, b) => { const va = met(a).ex ? met(a).sp / met(a).ex - 1 : 0, vb = met(b).ex ? met(b).sp / met(b).ex - 1 : 0; return va - vb; },
    forecast: (a, b) => (met(a).bu ? met(a).fc / met(a).bu : 0) - (met(b).bu ? met(b).fc / met(b).bu : 0)
  };
  shown.sort((a, b) => sorters[F.sort.k](a, b) * F.sort.dir);
  if (!F.open) F.open = {};
  const isOpen = x => F.open[x.c.id] != null ? F.open[x.c.id] : (catOf(x) !== 'on' || clientBreach(x));
  const grouped = F.group === 'am' && !F.am;
  const groups = grouped ? AM_IDS.map(a => ({ a, xs: shown.filter(x => x.c.am === a) })).filter(g => g.xs.length) : [{ a: null, xs: shown }];
  const row = x => {
    const open = isOpen(x); const ls = linesOf(x); const m = met(x); const w = worstOf(x); const cat = catOf(x);
    const fl = activeFlight(ls); const bc = breachCount(x);
    const pp = cat === 'on' ? pill('on', 'On track', paceTip(m.ex, m.sp)) : pill(cat, `${PWORD[cat]} · ${CHANNELS[w.line.ch].short} ${chPace(w).short}`, `Worst channel: ${CHANNELS[w.line.ch].name}. ${paceTip(w.expected, w.spent)}`);
    const kp = !x.ps.some(p => kpisOn(p.line)) && !Object.keys((S.overallTargets || {})[x.c.id] || {}).length ? '<span class="pp pp-grey">No KPIs</span>' : bc ? `<span class="pp pp-danger" title="${esc(breachList(x))}"><i class="pp-d" aria-hidden="true"></i>${bc} KPI alert${bc > 1 ? 's' : ''}</span>` : '<span class="pp pp-ok"><i class="pp-d" aria-hidden="true"></i>KPIs ok</span>';
    const ov = overallEval(x.c); const ovv = m.ex > 0 ? m.sp / m.ex - 1 : null; const oc = ovCat(ovv);
    return `<tbody class="bd-client${open ? ' open' : ''}">
      <tr class="bd-row" data-act="go" data-href="#client-${x.c.id}" tabindex="0" data-id="${x.c.id}" aria-expanded="${open}">
        <td class="bd-tw"><button class="tw" data-act="bd-tog" data-id="${x.c.id}" aria-expanded="${open}" aria-label="${open ? 'Collapse' : 'Expand'} ${esc(x.c.name)}" tabindex="-1">${ic('chev')}</button></td>
        <td class="bd-name"><span class="bd-cn">${esc(x.c.name)}</span>${grouped || F.am ? '' : `<span class="small muted"> · ${esc(pname(x.c.am).split(' ')[0])}</span>`}${x.pending || x.resplit ? ` <span class="bd-wait" title="Budget change waiting">${ic('inbox')}</span>` : ''}<div class="bd-meta"><span class="ch-icons">${ls.map(p => `<span class="chm" title="${esc(CHANNELS[p.line.ch].name + ' · ' + chPace(p).txt)}" aria-label="${esc(CHANNELS[p.line.ch].name + ' · ' + chPace(p).txt)}" role="img">${chBadge(p.line.ch, false)}</span>`).join('')}</span>${fl ? `<span class="fl-tag" title="${esc(fl.reason || fl.name)}">${ic('flight')}${esc(fl.name)}</span>` : ''}</div></td>
        <td class="num">${fmtMoney(m.sp)} <span class="muted">/ ${fmtK(m.bu)}</span></td>
        <td>${pp}</td>
        <td class="num">${fmtK(m.fc)}</td>
        <td>${kp}</td></tr>
      ${open ? `${ls.map(p => { const cp = chPace(p); return `<tr class="bd-sub" data-act="go" data-href="#client-${x.c.id}" data-tab="${p.line.ch}" tabindex="0"><td></td><td class="bd-sn">${chBadge(p.line.ch)}</td>
        <td class="num">${fmtMoney(p.spent)} <span class="muted">/ ${fmtK(p.line.budget)}</span></td><td>${pill(cp.cat, cp.txt, paceTip(p.expected, p.spent))}</td><td class="num">${fmtK(p.forecast)}</td>${kpiCell(lineKpiSummary(p.line))}</tr>`; }).join('')}` : ''}</tbody>`;
    void ov;
  };
  const sortTh = (k, label, cls) => `<th class="${cls || ''}" aria-sort="${F.sort.k === k ? (F.sort.dir > 0 ? 'ascending' : 'descending') : 'none'}"><button class="sort" data-act="bd-sort" data-k="${k}">${label}<i class="ti ti-${F.sort.k === k ? (F.sort.dir > 0 ? 'sort-ascending' : 'sort-descending') : 'arrows-sort'}" aria-hidden="true"></i></button></th>`;
  const legend = `<span class="qm qm-down" tabindex="0" role="note" aria-label="Pace legend: ${esc(bands())}" data-tip="${esc(bands())}">?</span>`;
  const head = `<thead><tr><th class="bd-tw"></th><th>Client / channel</th>${sortTh('spent', 'Spent / budget', 'num')}${sortTh('pace', 'Pace', 'th-pace').replace('</button></th>', '</button>' + legend + '</th>')}${sortTh('forecast', 'Forecast', 'num')}<th>KPIs</th></tr></thead>`;
  const tab = (k, label) => `<button role="tab" class="st-tab" data-act="bd-st" data-k="${k}" aria-selected="${(F.st || 'all') === k}">${k !== 'all' ? `<i class="pp-d d-${PCLS[k]}" aria-hidden="true"></i>` : ''}${label} <span class="st-n">${cnt[k]}</span></button>`;
  const first = F.am ? pname(F.am).split(' ')[0] : 'anyone';
  const emptyMsg = { crit: `No critical clients for ${first}. Nice.`, over: `No clients over pace for ${first}. Nice.`, under: `No clients under pace for ${first}. Nice.`, on: `No clients on track for ${first} right now.`, kpi: `No KPI alerts for ${first}. Nice.` }[F.st] || 'No clients match these filters.';
  const ld = tsDate(S.clock); const loadDay = (ld.h < 6 || (ld.h === 6 && ld.m < 4)) ? Math.floor(S.clock / DAY_MIN) : Math.floor(S.clock / DAY_MIN) + 1;
  const fullD = d => { const t = tsDate(tsOf(d)); const dt = new Date(Date.UTC(t.year, t.month, t.d)); return dt.toLocaleDateString('en-AU', { weekday: 'long', timeZone: 'UTC' }) + ' ' + t.d + ' ' + dt.toLocaleDateString('en-AU', { month: 'long', timeZone: 'UTC' }); };
  const prev = tsDate(tsOf(loadDay - 1));
  return `<div class="page-h bd-h"><div class="sp"><div class="ap-overline">Pacing board</div><h1>${esc(fullD(loadDay))}, 6:04 am</h1><div class="sub">Data up to ${dowOf(tsOf(loadDay - 1))} ${prev.d} ${MONTHS[prev.month]}</div></div></div>
  <div class="st-row"><div class="st-tabs" role="tablist" aria-label="Pace status">${tab('all', 'All')}${tab('crit', 'Critical')}${tab('over', 'Over')}${tab('under', 'Under')}${tab('on', 'On track')}</div>
    <span class="sp"></span><button class="q-link${F.st === 'kpi' ? ' on' : ''}" data-act="bd-st" data-k="kpi" aria-pressed="${F.st === 'kpi'}">${ic('target')}<span>${kpiN} KPI alert${kpiN === 1 ? '' : 's'}</span></button>
    <a class="q-link" href="#budget-changes">${ic('inbox')}<span>${waiting} <span class="hide-n">budget </span>change${waiting === 1 ? '' : 's'} waiting →</span></a></div>
  <div class="bd-bar" role="group" aria-label="Filters">
    <div class="seg" role="group" aria-label="Account manager"><button data-act="bd-am" data-k="" aria-pressed="${!F.am}">All</button>${AM_IDS.map(a => `<button data-act="bd-am" data-k="${a}" aria-pressed="${F.am === a}">${esc(pname(a).split(' ')[0])}</button>`).join('')}</div>
    ${sel([['', 'All channels']].concat(CH_KEYS.map(k => [k, CHANNELS[k].name])), F.ch, 'data-chg="bd-f" data-k="ch" aria-label="Channel"')}
    <span class="sp"></span><div class="search-s">${ic('search')}<input class="in" type="search" placeholder="Search clients" aria-label="Search clients" value="${esc(F.q)}" data-inp="bd-q"></div></div>
  <section class="card bd-card"><div class="bd-tools"><span class="small muted">${shown.length} client${shown.length === 1 ? '' : 's'}</span><span class="sp"></span>
    ${!F.am ? `<div class="seg seg-sm" role="group" aria-label="Group by"><span class="seg-l">Group:</span><button data-act="bd-grp" data-k="am" aria-pressed="${F.group === 'am'}">Account manager</button><button data-act="bd-grp" data-k="none" aria-pressed="${F.group === 'none'}">None</button></div>` : ''}
    <button class="btn sm ghost" data-act="bd-all" data-v="1">Expand all</button><button class="btn sm ghost" data-act="bd-all" data-v="0">Collapse all</button></div>
  ${shown.length ? `<div class="scroll"><table class="bd2"><colgroup><col class="c-tw"><col class="c-n"><col class="c-sp"><col class="c-p"><col class="c-f"><col class="c-k"></colgroup>${head.replace('<th>Pace', '<th>Pace')}
    ${groups.map(g => { if (!g.a) return g.xs.map(row).join(''); const gc = k => g.xs.filter(x => catOf(x) === k).length; const n = S.clients.filter(c => c.am === g.a).length;
      return `<tbody class="bd-gh2"><tr><td colspan="6"><span class="row nw" style="gap:10px">${avatarSm(g.a)}<b>${esc(pname(g.a))}</b><span class="small muted">${n} clients · ${gc('crit')} critical · ${gc('over')} over · ${gc('under')} under</span></span></td></tr></tbody>` + g.xs.map(row).join(''); }).join('')}
  </table></div>` : `<div class="bd-empty">${ic('mood-smile')}<span>${esc(emptyMsg)}</span>${F.st || F.q || F.ch ? '<button class="btn sm ghost" data-act="bd-clear">Clear filters</button>' : ''}</div>`}</section>`;
};
ACT['bd-tog'] = el => { const id = el.dataset.id; UI.bd.open[id] = el.getAttribute('aria-expanded') !== 'true'; saveOpen(); render(); const r = $(`tr.bd-row[data-id="${CSS.escape(id)}"]`); if (r) r.focus(); };
ACT['bd-all'] = el => { const v = el.dataset.v === '1'; $$('tr.bd-row').forEach(r => { UI.bd.open[r.dataset.id] = v; }); saveOpen(); render(); };
ACT['bd-st'] = el => { UI.bd.st = el.dataset.k === 'all' || UI.bd.st === el.dataset.k && el.dataset.k === 'kpi' ? '' : el.dataset.k; render(); };
ACT['bd-am'] = el => { UI.bd.am = el.dataset.k; store.set('board-am', UI.bd.am); render(); };
ACT['bd-grp'] = el => { UI.bd.group = el.dataset.k; render(); };
ACT['bd-sort'] = el => { const s = UI.bd.sort; if (s.k === el.dataset.k) { if (s.dir === 1) s.dir = -1; else { s.k = 'worst'; s.dir = 1; } } else { s.k = el.dataset.k; s.dir = el.dataset.k === 'pace' ? 1 : -1; } render(); };
ACT['bd-clear'] = () => { Object.assign(UI.bd, { ch: '', st: '', q: '' }); render(); };
ACT['board-am'] = el => { boardState(); UI.bd.am = el.dataset.am; UI.bd.st = ''; store.set('board-am', UI.bd.am); location.hash = '#board'; };
CHG['bd-f'] = el => { UI.bd[el.dataset.k] = el.value; render(); };
INP['bd-q'] = el => { clearTimeout(pfT); pfT = setTimeout(() => { UI.bd.q = el.value; render(); const i = $('[data-inp="bd-q"]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 200); };
document.addEventListener('keydown', e => {
  const r = e.target && e.target.closest && e.target.closest('tr.bd-row, tr.bd-sub[data-href]');
  if (!r || e.target !== r) return;
  if (e.key === 'Enter') { e.preventDefault(); ACT.go(r); return; }
  if (r.classList.contains('bd-row') && [' ', 'ArrowRight', 'ArrowLeft'].includes(e.key)) {
    e.preventDefault(); const open = r.getAttribute('aria-expanded') === 'true';
    if ((e.key === 'ArrowRight' && open) || (e.key === 'ArrowLeft' && !open)) return;
    UI.bd.open[r.dataset.id] = !open; saveOpen(); render(); const n = $(`tr.bd-row[data-id="${CSS.escape(r.dataset.id)}"]`); if (n) n.focus();
  }
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { const all = $$('tr.bd-row, tr.bd-sub[data-href]'); const i = all.indexOf(r); const t = all[i + (e.key === 'ArrowDown' ? 1 : -1)]; if (t) { e.preventDefault(); t.focus(); } }
});

/* ================= Budget changes, Winners, Alerts log ================= */
ROUTES['budget-changes'] = () => ROUTES.pending();
ROUTES['alerts-log'] = () => ROUTES.alerts();
const winRoute = ROUTES.winners;
ROUTES.winners = () => { EMBED = true; try { return pageHead('Winners', 'Monday scan · campaigns, ad sets and ads clearly beating their peers', `<a class="btn" href="#slack">${ic('slack')}See in AM threads</a>`) + winRoute(); } finally { EMBED = false; } };

/* seed overall (client-level) targets for most clients: a few set to breach so the board shows them */
function seedOverallTargets() {
  S.overallTargets = {};
  S.clients.forEach(c => {
    const R = rng(hash('ovt' + c.id));
    if (R() < .12) return; /* a few clients without overall targets */
    const now = clientAgg(c, DATA_DAY); const t = {};
    const tight = R() < .16;
    if (isFinite(now.cpa)) t.cpa = round(now.cpa * (tight ? .72 : 1.02 + R() * .15), 2);
    if (c.kind === 'ecom' && isFinite(now.roas)) t.roas = round(now.roas * (tight && R() < .5 ? 1.35 : .85 + R() * .12), 2);
    if (isFinite(now.ctr)) t.ctr = round(now.ctr * (.85 + R() * .12), 4);
    if (now.conv > 0) t.conv = Math.round(now.conv * (tight ? 1.4 : .85 + R() * .15));
    S.overallTargets[c.id] = t;
  });
  /* overall main KPI: most clients set explicitly, a mix of CPA / ROAS / CPM (awareness) */
  S.overallMain = {}; S.clientType = S.clientType || {};
  S.clients.forEach(c => {
    const R = rng(hash('main' + c.id)); const r = R();
    if (c.id === 'g51') { S.clientType[c.id] = 'custom'; return; } /* no type, no main KPI */
    if (r < .15) return; /* falls back to the default for its type */
    if (r < .27) { S.clientType[c.id] = 'aware'; S.overallMain[c.id] = 'cpm'; const now = clientAgg(c, DATA_DAY); if (isFinite(now.cpm)) (S.overallTargets[c.id] = S.overallTargets[c.id] || {}).cpm = round(now.cpm * (R() < .3 ? .8 : 1.05 + R() * .1), 2); return; }
    S.overallMain[c.id] = c.kind === 'ecom' ? 'roas' : 'cpa';
  });
}
/* client overall main KPI with fallback by type */
const typeIdOf = c => { const t = (S.clientType || {})[c.id]; return t || (c.kind === 'ecom' ? 'ecom' : 'lead'); };
function overallMainKpi(c) {
  if ((S.overallMain || {})[c.id]) return { k: S.overallMain[c.id], set: true };
  const tid = typeIdOf(c); const t = S.kpiTemplates[tid];
  if (tid === 'custom' || !t || !t.main) return { k: null };
  return { k: t.main, set: false, typ: t.name };
}
function mainKpiCard(c, x) {
  const m = overallMainKpi(c);
  if (!m.k) return { label: 'Main KPI', value: '<span class="ap-metric-value">—</span>', sub: `<a class="ap-link" href="#performance" data-act="kt-edit" data-id="${c.id}">Set main KPI</a>`, more: '' };
  const K = KPIS[m.k]; const ov = overallEval(c); const o = ov[m.k] || {};
  const cur = o.cur != null ? o.cur : clientAgg(c, DATA_DAY)[m.k];
  let ref = o.target, isT = ref != null;
  if (!isT) { const a = { spend: 0, impr: 0, clicks: 0, conv: 0, value: 0, reach: 0, islost: [] }; clientLines(c.id).filter(l => l.include).forEach(l => { const z = aggDays(l, 1, DATA_DAY); ['spend', 'impr', 'clicks', 'conv', 'value'].forEach(f => { a[f] += z[f]; }); }); ref = lineKpiFromAgg(a)[m.k]; if (m.k === 'conv') ref = ref * 7 / DATA_DAY; }
  const w = worseBy(m.k, cur, ref); const breach = isT && o.state === 'breach';
  const raw = ref ? cur / ref - 1 : NaN;
  let sub;
  if (!isFinite(cur) || !isFinite(w)) sub = '<span class="muted">Not enough data yet</span>';
  else { const ar = raw > 0 ? '▲' : '▼'; const same = Math.round(Math.abs(w) * 100) === 0; const txt = same ? `${isT ? 'Target' : 'vs 4-wk avg'} ${K.fmt(ref)} · no change` : `${isT ? 'Target' : 'vs 4-wk avg'} ${K.fmt(ref)} · ${ar}${fmtPct(Math.abs(w), 0)} ${w > 0 ? 'worse' : 'better'}`;
    sub = breach ? `<span class="fc-bad">${ic('alert')}${esc(txt)}</span>` : same ? `<span>${esc(txt)}</span>` : w > 0 ? `<span class="${isT ? 'kt-w' : ''}">${esc(txt)}</span>` : `<span class="mk-good">${esc(txt)}</span>`; }
  const others = alerts().filter(a => a.client === c.id && a.type === 'perf').length;
  const more = others > 0 ? `<a class="ap-link mk-more" href="#client-${c.id}" data-act="ctab2" data-id="${c.id}" data-k="kpis">${others} KPI alert${others > 1 ? 's' : ''} →</a>` : '';
  const label = `Main KPI · ${K.name}${m.set ? '' : ' ' + qm('Default for ' + m.typ + ' · change in Settings → Client types')}`;
  return { label, value: `<span class="ap-metric-value">${isFinite(cur) ? K.fmt(cur) : '—'}</span>`, sub, more };
}
