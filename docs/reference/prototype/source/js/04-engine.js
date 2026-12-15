/* ================= Engine: layered settings, pacing, performance, winners, suggestions, alerts ================= */
let S; /* app state */
const person = id => S.people.find(p => p.id === id) || { id, name: id && id.startsWith('hs:') ? id.slice(3) : (id === 'system' ? 'System' : id === 'auto' ? 'Applied automatically' : (id || '—')), slack: '' };
const pname = id => person(id).name;
const clientById = id => S.clients.find(c => c.id === id) || (S.archived || []).find(c => c.id === id);
const clientLines = cid => Object.values(S.lines).filter(l => l.client === cid);
const lineOf = (cid, ch) => S.lines[cid + '-' + ch];

/* ----- size bands ----- */
function autoBand(total) { for (const b of S.bands) { if (total >= b.min && (b.max == null || total < b.max)) return b.id; } return S.bands[S.bands.length - 1].id; }
const bandOf = c => c.bandOverride || (S.bandAuto ? autoBand(c.total) : 'M');
const bandName = id => (S.bands.find(b => b.id === id) || {}).name || id;

/* ----- layered settings: global → band → client → client+channel ----- */
function rawAt(scope, target, k) {
  const s = S.settings;
  if (scope === 'G') return s.global[k];
  if (scope === 'B') return (s.band[target] || {})[k];
  if (scope === 'C') return (s.client[target] || {})[k];
  if (scope === 'CC') return (s.cc[target] || {})[k];
}
function resolve(k, cid, ch) {
  const d = SDK[k]; const c = cid ? clientById(cid) : null;
  if (c && ch && d.scopes.includes('CC')) { const v = rawAt('CC', cid + '|' + ch, k); if (v !== undefined) return { v, from: 'Client + channel', scope: 'CC' }; }
  if (c && d.scopes.includes('C')) { const v = rawAt('C', cid, k); if (v !== undefined) return { v, from: 'Client', scope: 'C' }; }
  if (c && d.scopes.includes('B')) { const b = bandOf(c); const v = rawAt('B', b, k); if (v !== undefined) return { v, from: bandName(b) + ' band', scope: 'B' }; }
  const g = rawAt('G', null, k); if (g !== undefined) return { v: g, from: 'Global', scope: 'G' };
  return { v: d.def, from: 'Default', scope: 'D' };
}
/* value inherited by a scope (ignoring its own override) */
function inheritedFor(scope, target, k) {
  const d = SDK[k];
  if (scope === 'CC') { const [cid] = target.split('|'); const c = clientById(cid);
    if (d.scopes.includes('C') && rawAt('C', cid, k) !== undefined) return { v: rawAt('C', cid, k), from: 'Client' };
    if (d.scopes.includes('B')) { const b = bandOf(c); if (rawAt('B', b, k) !== undefined) return { v: rawAt('B', b, k), from: bandName(b) + ' band' }; } }
  if (scope === 'C') { const c = clientById(target); if (d.scopes.includes('B')) { const b = bandOf(c); if (rawAt('B', b, k) !== undefined) return { v: rawAt('B', b, k), from: bandName(b) + ' band' }; } }
  if (scope !== 'G' && rawAt('G', null, k) !== undefined) return { v: rawAt('G', null, k), from: 'Global' };
  return { v: d.def, from: 'Default' };
}
const val = (k, cid, ch) => resolve(k, cid, ch).v;
function fmtSetting(k, v) {
  const d = SDK[k];
  if (v === undefined || v === null) return '—';
  switch (d.type) {
    case 'pct': return (v > 0 && !['critForecast', 'perfThreshold', 'winUplift', 'bigJumpPct', 'capacityWarn'].includes(k) ? '+' : '') + String(v).replace('-', '−') + '%';
    case 'money': return fmtMoney(v);
    case 'bool': return v ? 'On' : 'Off';
    case 'number': return v + (d.unit ? ' ' + d.unit : '');
    case 'people': return v.map(pname).join(', ') || 'None';
    case 'channels': return v.length + ' of 8';
    case 'multi': return v.join(', ');
    case 'textarea': return v.length > 40 ? v.slice(0, 40) + '…' : v;
    default: return String(v);
  }
}
function setSetting(scope, target, k, v, opts = {}) {
  const s = S.settings;
  const bucket = scope === 'G' ? s.global : scope === 'B' ? (s.band[target] = s.band[target] || {}) : scope === 'C' ? (s.client[target] = s.client[target] || {}) : (s.cc[target] = s.cc[target] || {});
  const before = bucket[k];
  const shownOld = before === undefined ? fmtSetting(k, inheritedOrDefault(scope, target, k)) + ' (inherited)' : fmtSetting(k, before);
  if (v === undefined) delete bucket[k]; else bucket[k] = v;
  const cid = scope === 'C' ? target : scope === 'CC' ? target.split('|')[0] : null;
  const ch = scope === 'CC' ? target.split('|')[1] : null;
  logChange({ source: 'App', who: S.user, client: cid, ch, level: 'setting', setting: { key: k, scope: scope === 'G' ? 'global' : scope === 'B' ? 'band' : scope === 'C' ? 'client' : 'cc', target, old: before, new: v },
    old: shownOld, new: v === undefined ? 'Reset to inherited (' + fmtSetting(k, inheritedOrDefault(scope, target, k)) + ')' : fmtSetting(k, v), effective: S.clock, confirmedBy: S.user, confirmedAt: S.clock, status: 'applied', note: opts.note || (SDK[k].label + (scope === 'B' ? ' · ' + bandName(target) + ' band' : '')) });
  bump();
}
function inheritedOrDefault(scope, target, k) { return scope === 'G' ? SDK[k].def : inheritedFor(scope, target, k).v; }

/* ----- change log ----- */
function logChange(o) { const e = Object.assign({ id: uid('cl'), ts: S.clock }, o); S.changelog.push(e); return e; }

/* ----- memo ----- */
let VER = 0; const memo = new Map();
function bump() { VER++; memo.clear(); }
function cached(key, fn) { if (memo.has(key)) return memo.get(key); const v = fn(); memo.set(key, v); return v; }

/* ----- Extras: closing out ended Extras (unspent money is NOT rolled into the normal budget) ----- */
function closeEndedExtras() {
  for (const line of Object.values(S.lines)) {
    for (const x of line.extras) {
      if (x.closed || x.end > DATA_DAY) continue;
      let spent, separated = x.campaigns.length > 0;
      if (separated) spent = round(extraActual(line, x, x.end), 2);
      else {
        let att = 0;
        for (let d = x.start; d <= x.end; d++) {
          const a = line.daily[d - 1] || 0;
          const others = bauPlanned(line, d) + sum(line.extras.filter(o => o !== x).map(o => extraPlanned(o, d)));
          att += a - others;
        }
        spent = round(att, 2);
      }
      spent = clamp(spent, 0, x.amount);
      x.closed = { spent, planned: x.amount, unspent: round(x.amount - spent, 2), at: tsOf(x.end + 1, 6, 5), separated };
      const c = clientById(line.client);
      logChange({ ts: x.closed.at, source: 'System', who: 'system', client: line.client, ch: line.ch, level: 'extra', old: 'Extra “' + x.name + '” running · ' + fmtMoney(x.amount),
        new: 'Ended ' + x.end + ' Dec · spent ' + fmtMoney(spent) + ' · ' + fmtMoney(x.closed.unspent) + ' unspent', effective: x.closed.at, status: 'applied',
        note: (separated ? 'Exact: spend on linked campaigns during the Extra’s dates. ' : 'No campaigns linked — combined shortfall (spend above the normal budget and other Extras’ plan during its dates). ') + 'Unspent Extra money is treated as unspent — not rolled into the normal budget. Pacing for the rest of the month is judged on the normal budget' + (line.extras.some(o => o !== x && o.end > DATA_DAY) ? ' plus running Extras' : '') + '.' });
      if (!S.alertSeed['extraend|' + line.id + '|' + x.id]) S.alertSeed['extraend|' + line.id + '|' + x.id] = x.closed.at;
      void c;
    }
  }
}
/* Spend on an Extra's linked campaigns during its dates */
function extraActual(line, x, upto) {
  if (!x.campaigns.length) return null;
  let t = 0;
  for (let d = x.start; d <= Math.min(x.end, upto); d++) for (const cid of x.campaigns) t += ((line.campDaily[cid] || [])[d - 1]) || 0;
  return t;
}
function layerStatus(line, v, exp) {
  if (!(exp > 0)) return 'on';
  const lo = val('onLower', line.client, line.ch) / 100, hi = val('onUpper', line.client, line.ch) / 100, uTo = val('underTo', line.client, line.ch) / 100, oTo = val('overTo', line.client, line.ch) / 100;
  return v > oTo ? 'cover' : v > hi ? 'over' : v < uTo ? 'cunder' : v < lo ? 'under' : 'on';
}
/* Per-layer pacing: BAU (+ unlinked Extras) and each linked Extra */
function layers(line) {
  return cached('ly:' + line.id, () => {
    const p = pacing(line); const L = p.lastDay;
    const out = [];
    let linkedActual = 0;
    const unlinked = line.extras.filter(x => !x.campaigns.length && !x.closed);
    line.extras.forEach(x => {
      const exp = sum(Array.from({ length: Math.min(L, x.end) }, (_, i) => extraPlanned(x, i + 1)));
      const act = extraActual(line, x, L);
      if (act != null) linkedActual += act;
      const v = act != null && exp > 0 ? act / exp - 1 : null;
      out.push({ kind: 'extra', x, name: x.name, budget: x.amount, expected: exp, actual: act, variance: v, status: x.closed ? 'closed' : (act == null ? 'combined' : layerStatus(line, v, exp)), separated: act != null });
    });
    let bauExp = 0; for (let d = 1; d <= L; d++) bauExp += bauPlanned(line, d) + sum(line.extras.filter(x => !x.campaigns.length).map(x => extraEff(x, d)));
    const bauAct = p.spent - linkedActual;
    const bv = bauExp > 0 ? bauAct / bauExp - 1 : null;
    out.unshift({ kind: 'bau', name: 'Normal budget' + (unlinked.length ? ' plus unlinked Extras' : ''), budget: line.bau + sum(unlinked.map(x => x.amount)), expected: bauExp, actual: bauAct, variance: bv, status: layerStatus(line, bv, bauExp), separated: true });
    return out;
  });
}
/* New campaigns that appeared while a linkable Extra is running */
function newCampPrompts(line) {
  const act = line.extras.filter(x => !x.closed && x.campaigns.length >= 0 && x.start <= DATA_DAY && x.end >= TODAY);
  if (!act.length) return [];
  const dis = line.dismissed || [];
  const linked = new Set(line.extras.flatMap(x => x.campaigns));
  return line.tree.filter(cp => cp.firstSeen && !linked.has(cp.id) && !dis.includes(cp.id) && act.some(x => cp.firstSeen > x.start)).map(cp => ({ cp, x: act.find(x => x.campaigns.length) || act[0] }));
}

/* Effective plan for an Extra: once closed, its plan equals what it actually spent */
const extraEff = (x, d) => { const p = extraPlanned(x, d); return x.closed ? p * (x.closed.planned ? x.closed.spent / x.closed.planned : 0) : p; };
const effPlanned = (line, d) => bauPlanned(line, d) + sum(line.extras.map(x => extraEff(x, d)));

/* ----- pacing ----- */
const STATUS = {
  stopped: { label: 'Spend stopped', cls: 'critx', rank: 0 }, cover: { label: 'Critical overspend', cls: 'critx', rank: 1 }, nodata: { label: 'No data', cls: 'crit', rank: 2 },
  nobudget: { label: 'Spend with no budget', cls: 'crit', rank: 3 }, cunder: { label: 'Critical underpacing', cls: 'crit', rank: 4 }, over: { label: 'Overpacing', cls: 'warn', rank: 5 },
  under: { label: 'Underpacing', cls: 'warn', rank: 6 }, missing: { label: 'Budget missing', cls: 'warn', rank: 7 }, on: { label: 'On track', cls: 'ok', rank: 9 }, excluded: { label: 'Excluded', cls: 'grey', rank: 10 }
};
const statusPill = (k, extra = '') => `<span class="pill ${STATUS[k].cls}">${STATUS[k].label}${extra}</span>`;

function pacing(line) {
  return cached('p:' + line.id, () => {
    const c = clientById(line.client);
    let lastDay = DATA_DAY; while (lastDay > 0 && line.daily[lastDay - 1] == null) lastDay--;
    const plan = []; for (let d = 1; d <= MONTH_DAYS; d++) plan.push(effPlanned(line, d));
    const bauPlan = []; for (let d = 1; d <= MONTH_DAYS; d++) bauPlan.push(bauPlanned(line, d));
    const spent = round(sum(line.daily.map(v => v || 0)), 2);
    const expected = sum(plan.slice(0, lastDay));
    const pacingBudget = line.bau + sum(line.extras.map(x => x.closed ? x.closed.spent : x.amount));
    const variance = expected > 0 ? spent / expected - 1 : (spent > 0 ? Infinity : 0);
    const N = val('forecastDays', line.client, line.ch);
    const from = Math.max(1, lastDay - N + 1);
    const recentA = sum(line.daily.slice(from - 1, lastDay).map(v => v || 0));
    const recentP = sum(plan.slice(from - 1, lastDay));
    const factor = recentP > 0 ? recentA / recentP : 1;
    const remPlan = sum(plan.slice(lastDay));
    const forecast = spent + factor * remPlan;
    const straight = spent + (recentA / Math.max(1, lastDay - from + 1)) * (MONTH_DAYS - lastDay);
    const remaining = pacingBudget - spent;
    const lb = val('stoppedLookback', line.client, line.ch);
    const yday = line.daily[DATA_DAY - 1];
    const prevSpent = line.daily.slice(Math.max(0, DATA_DAY - 1 - lb), DATA_DAY - 1).some(v => v > 0);
    let st = 'on';
    const lo = val('onLower', line.client, line.ch) / 100, hi = val('onUpper', line.client, line.ch) / 100;
    const uTo = val('underTo', line.client, line.ch) / 100, oTo = val('overTo', line.client, line.ch) / 100, cf = val('critForecast', line.client, line.ch) / 100;
    if (!line.include) st = 'excluded';
    else if (yday == null) st = 'nodata';
    else if (pacingBudget <= 0 && spent > 0) st = val('noBudgetAlert', line.client) ? 'nobudget' : 'on';
    else if (pacingBudget <= 0 && line.lastMonth > 0) st = val('budgetMissing', line.client) ? 'missing' : 'on';
    else if (yday === 0 && remaining > 0 && prevSpent) st = 'stopped';
    else if (variance > oTo || forecast > pacingBudget * cf) st = 'cover';
    else if (variance > hi) st = 'over';
    else if (variance < uTo) st = 'cunder';
    else if (variance < lo) st = 'under';
    /* chart series */
    const cum = a => { let s = 0; return a.map(v => (s += v || 0)); };
    const expCum = cum(plan), bauCum = cum(bauPlan);
    const actCum = cum(line.daily.slice(0, lastDay));
    const fcCum = []; let fsum = spent; for (let d = lastDay + 1; d <= MONTH_DAYS; d++) { fsum += factor * plan[d - 1]; fcCum.push(fsum); }
    const flightNow = line.flights.find(f => TODAY >= f.start && TODAY <= f.end) || line.flights.find(f => lastDay >= f.start && lastDay <= f.end);
    const extrasNow = line.extras.filter(x => !x.closed && x.end >= TODAY);
    const daysLeft = MONTH_DAYS - lastDay;
    return { line, client: c, lastDay, spent, expected, budget: line.budget, pacingBudget, variance, forecast, straight, factor, remaining, status: st, used: pacingBudget ? spent / pacingBudget : 0,
      yday, plan, bauPlan, expCum, bauCum, actCum, fcCum, flightNow, extrasNow, daysLeft, avg7: recentA / Math.max(1, lastDay - from + 1) };
  });
}
function clientPacing(c) {
  return cached('cp:' + c.id, () => {
    const ps = clientLines(c.id).filter(l => l.include).map(pacing);
    const worst = ps.slice().sort((a, b) => STATUS[a.status].rank - STATUS[b.status].rank)[0];
    const spent = sum(ps.map(p => p.spent)), expected = sum(ps.map(p => p.expected)), forecast = sum(ps.map(p => p.forecast));
    return { lines: ps, status: worst ? worst.status : 'on', spent, expected, forecast, budget: c.total, variance: expected ? spent / expected - 1 : 0 };
  });
}
const needsAttention = st => !['on', 'excluded'].includes(st);

/* one-line status text used in Slack (with flight / Extra name + reason) */
function statusLine(p, opts = {}) {
  const l = p.line, c = p.client;
  const v = isFinite(p.variance) ? ' ' + fmtPct(p.variance, 0, true) : '';
  let s = `${c.name} · ${CHANNELS[l.ch].name} · ${STATUS[p.status].label}${['on', 'under', 'over', 'cunder', 'cover'].includes(p.status) ? v : ''}`;
  if (!val('flightInSlack')) return s;
  if (l.extras.length) {
    const xs = l.extras.filter(x => !x.closed).map(x => `Extra: ${x.name} ${fmtK(x.amount)} (${x.start}–${x.end} Dec)`);
    s += ` · BAU ${fmtK(l.bau)}` + (xs.length ? ' + ' + xs.join(' + ') : '');
  } else if (l.flighted && p.flightNow) {
    const f = p.flightNow;
    s += ` · Flight: ${f.name} (${f.start}–${f.end} Dec)` + (f.reason && !opts.noReason ? ' — ' + shortReason(f.reason) : '');
  }
  return s;
}
const shortReason = r => { const t = r.split(/[.;]/)[0]; return t.length > 70 ? t.slice(0, 68) + '…' : t; };

/* ----- performance ----- */
const MAIN_KPI = c => c.kind === 'ecom' ? 'roas' : 'cpa';
const DEFAULT_ON = ['cpa', 'roas', 'ctr', 'cpm', 'islost', 'freq'];
function kpiCfg(line, k) {
  const c = clientById(line.client);
  const cfg = (S.perfCfg[line.id] || {})[k] || {};
  const mainK = (S.perfCfg[line.id] || {}).main || MAIN_KPI(c);
  const on = cfg.on != null ? cfg.on : (k === 'cpa' ? c.kind === 'lead' : k === 'roas' ? c.kind === 'ecom' : DEFAULT_ON.includes(k));
  return { on, target: cfg.target !== undefined ? cfg.target : line.targets[k], baselineOnly: cfg.target === null, threshold: cfg.threshold != null ? cfg.threshold : val('perfThreshold', line.client, line.ch),
    compare: cfg.compare || val('perfCompare', line.client, line.ch), main: mainK === k, custom: !!(S.perfCfg[line.id] || {})[k] };
}
function perfEval(line) {
  return cached('pf:' + line.id, () => {
    const out = {};
    const W = val('windowDays', line.client, line.ch), N = val('consecDays', line.client, line.ch);
    const minC = val('minConv', line.client, line.ch), minI = val('minImpr', line.client, line.ch);
    let lastDay = DATA_DAY; while (lastDay > 0 && line.daily[lastDay - 1] == null) lastDay--;
    const lead = clientById(line.client).kind === 'lead';
    for (const k of KPI_KEYS) {
      if (!kpiApplies(k, line.ch) || (lead && (k === 'roas' || k === 'value'))) continue;
      const cfg = kpiCfg(line, k);
      const days = [];
      for (let e = lastDay - N + 1; e <= lastDay; e++) {
        const a = aggDays(line, Math.max(1, e - W + 1), e);
        const cur = lineKpiFromAgg(a, line.ch)[k];
        const volOk = (KPIS[k].vol === 'impr' || ['cpc', 'freq', 'islost'].includes(k)) ? a.impr >= minI : a.conv >= minC;
        const worse = ref => { if (!ref || !isFinite(cur)) return 0; return KPIS[k].worse === 'higher' ? cur / ref - 1 : 1 - cur / ref; };
        const vsT = worse(cfg.target), vsB = worse(line.baseline[k]);
        const thr = cfg.threshold / 100;
        const breach = cfg.target == null ? vsB > thr : cfg.compare.startsWith('Target') ? vsT > thr : cfg.compare.startsWith('Prior') ? vsB > thr : (vsT > thr || vsB > thr);
        days.push({ e, cur, vsT, vsB, volOk, breach: breach && volOk, vol: a.conv, impr: a.impr });
      }
      const last = days[days.length - 1];
      let state = 'ok';
      if (!cfg.on) state = 'off';
      else if (!last.volOk) state = 'low';
      else if (days.every(d => d.breach)) state = 'breach';
      else if (last.breach) state = 'watch';
      out[k] = { k, cfg, cur: last.cur, vsT: last.vsT, vsB: last.vsB, state, days, baseline: line.baseline[k], vol: last.vol, impr: last.impr, N };
    }
    return out;
  });
}

const kpisOn = line => KPI_KEYS.some(k => kpiApplies(k, line.ch) && kpiCfg(line, k).on);
const hasTargets = line => KPI_KEYS.some(k => kpiApplies(k, line.ch) && kpiCfg(line, k).on && kpiCfg(line, k).target != null);
const KPI_TEMPLATES_DEFAULT = { lead: { name: 'Lead gen', main: 'cpa', kpis: ['cpa', 'conv', 'cvr', 'ctr'] }, ecom: { name: 'Ecommerce', main: 'roas', kpis: ['roas', 'value', 'cpa'] }, aware: { name: 'Awareness', main: 'cpm', kpis: ['cpm', 'ctr', 'freq'] } };
function applyTemplate(line, tid, withTargets) {
  const t = S.kpiTemplates[tid]; const cfg = S.perfCfg[line.id] = {};
  KPI_KEYS.forEach(k => { if (!kpiApplies(k, line.ch)) return; cfg[k] = { on: t.kpis.includes(k) }; if (t.kpis.includes(k) && !withTargets) cfg[k].target = null; });
  const mk = t.kpis.find(k => kpiApplies(k, line.ch)); if (mk) cfg.main = mk;
}

/* ----- winners (Monday scan, Mon 7 Dec, 23 Nov – 6 Dec) — D7 + change-order scan rules ----- */
const LVL_NAME = ['Campaign', 'Ad set / ad group', 'Ad'];
function brandKw(cid) { return String(val('winBrandKw', cid) || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean); }
const isBrand = (name, cid) => val('winExcludeBrand', cid) && brandKw(cid).some(k => name.toLowerCase().includes(k));
function winScan() {
  return cached('winscan', () => {
    const out = [], near = [], excluded = [];
    if (!val('winnersOn')) return { list: out, near, excluded };
    for (const line of Object.values(S.lines)) {
      if (!val('winnersOn', line.client, line.ch) || !line.include) continue;
      const c = clientById(line.client); const k = MAIN_KPI(c);
      const up = val('winUplift', line.client, line.ch) / 100;
      const minFor = lvl => lvl === 2 ? [val('winAdMinConv', line.client, line.ch), val('winAdMinSpend', line.client, line.ch)] : [val('winMinConv', line.client, line.ch), val('winMinSpend', line.client, line.ch)];
      const levels = val('winLevels', line.client, line.ch);
      const agg = node => { if (!node.children || !node.children.length) return node.scan; const xs = node.children.map(agg); node.scan = { spend: sum(xs.map(x => x.spend)), conv: sum(xs.map(x => x.conv)), value: sum(xs.map(x => x.value)), impr: sum(xs.map(x => x.impr)), clicks: sum(xs.map(x => x.clicks)) }; return node.scan; };
      line.tree.forEach(agg);
      const camps = line.tree.filter(cp => { if (isBrand(cp.name, c.id)) { excluded.push({ line, client: c, node: cp }); return false; } return cp.status !== 'Paused'; });
      const pool = nodes => { const t = { spend: sum(nodes.map(n => n.scan.spend)), conv: sum(nodes.map(n => n.scan.conv)), value: sum(nodes.map(n => n.scan.value)) }; return k === 'cpa' ? (t.conv ? t.spend / t.conv : NaN) : (t.spend ? t.value / t.spend : NaN); };
      const kv = n => k === 'cpa' ? (n.scan.conv ? n.scan.spend / n.scan.conv : NaN) : (n.scan.spend ? n.scan.value / n.scan.spend : NaN);
      const chAvg = pool(camps);
      const chLabel = `${CHANNELS[line.ch].name} average (${camps.length} non-brand campaign${camps.length === 1 ? '' : 's'})`;
      const lv = CHANNELS[line.ch].levels;
      const plural = (n, w) => { const b = w.toLowerCase().replace(' / ad', ''); return n + ' other ' + b + (n === 1 ? '' : 's'); };
      const test = (node, path, peers, peerLabel) => {
        if (!levels.includes(LVL_NAME[node.level])) return;
        const avg = peers ? pool(peers) : chAvg; if (!isFinite(avg) || !avg) return;
        const v = kv(node); if (!isFinite(v)) return;
        const uplift = k === 'cpa' ? (avg - v) / avg : v / avg - 1;
        if (!(uplift > up)) return;
        const [mc, ms] = minFor(node.level);
        const rec = { line, client: c, node, path: path.concat(node.name), level: lv[node.level] || LVL_NAME[node.level], lvl: node.level, kpi: k, value: v, avg, uplift, conv: node.scan.conv, spend: node.scan.spend, peer: peerLabel, min: [mc, ms] };
        if (node.scan.conv >= mc || node.scan.spend >= ms) out.push(rec); else near.push(rec);
      };
      const setMode = val('winCmpSet', line.client, line.ch), adMode = val('winCmpAd', line.client, line.ch);
      camps.forEach(cp => {
        test(cp, [], null, chLabel);
        const sets = (cp.children || []).filter(x => x.children && x.children.length);
        sets.forEach(st => {
          const others = sets.filter(x => x !== st);
          if (setMode.startsWith('Other')) { if (others.length) test(st, [cp.name], others, `vs ${plural(others.length, lv[1])} in “${cp.name}”`); }
          else test(st, [cp.name], null, chLabel);
          const ads = st.children;
          ads.forEach(ad => {
            let peers = null, label = chLabel;
            if (adMode.includes('ad set')) { peers = ads.filter(x => x !== ad); label = `vs ${plural(peers.length, lv[2])} in “${st.name}”`; }
            else if (adMode.includes('campaign')) { peers = sets.flatMap(x => x.children).filter(x => x !== ad); label = `vs ${plural(peers.length, lv[2])} in “${cp.name}”`; }
            if (peers && !peers.length) return;
            test(ad, [cp.name, st.name], peers, label);
          });
        });
      });
    }
    out.sort((a, b) => b.uplift - a.uplift);
    return { list: out, near, excluded };
  });
}
const winners = () => winScan().list;
const winnerIds = () => cached('winids', () => new Set(winners().map(w => w.node.id)));

/* ----- budget suggestions (D8), flight-aware ----- */
function suggestions(line) {
  return cached('sg:' + line.id, () => {
    const p = pacing(line);
    const res = { needed: null, perHolder: {}, note: '' };
    if (!val('suggestOn', line.client, line.ch) || ['nodata', 'missing', 'nobudget', 'excluded'].includes(p.status)) { res.note = 'No suggestion for this status'; return res; }
    const remainingPlan = sum(p.plan.slice(p.lastDay));
    const todayPlan = p.plan[TODAY - 1] || 0;
    const needed = remainingPlan > 0 ? Math.max(0, p.remaining) * todayPlan / remainingPlan : 0;
    res.needed = needed;
    const rt = val('roundTo', line.client, line.ch) || 1;
    const holders = []; const walk = n => { if (n.budgetHolder) holders.push(n); (n.children || []).forEach(walk); }; line.tree.forEach(walk);
    let rest = needed;
    const lifetime = holders.filter(h => h.budgetType === 'lifetime' && h.status !== 'Paused');
    if (val('includeLifetime', line.client, line.ch)) lifetime.forEach(h => { const need = Math.max(0, h.lifetimeBudget - h.m.spend) / Math.max(1, h.lifetimeEnd - p.lastDay); res.perHolder[h.id] = { lifetime: true, value: Math.round(need / rt) * rt }; rest -= need; });
    const daily = holders.filter(h => h.budgetType !== 'lifetime' && h.status !== 'Paused' && h.currentBudget > 0);
    const cur = sum(daily.map(h => h.currentBudget));
    daily.forEach(h => { res.perHolder[h.id] = { value: Math.max(0, Math.round(h.currentBudget * Math.max(0, rest) / cur / rt) * rt) }; });
    res.currentTotal = cur;
    return res;
  });
}

/* ----- big jump ----- */
function bigJump(cid, oldV, newV) {
  const pct = val('bigJumpPct', cid) / 100, floor = val('bigJumpFloor', cid);
  const diff = newV - oldV; const rel = oldV > 0 ? Math.abs(diff) / oldV : Infinity;
  const big = rel >= pct && Math.abs(diff) >= floor;
  const retype = big && ((diff > 0 && val('retypeUp', cid)) || (diff < 0 && val('retypeDown', cid)));
  return { big, retype, rel, diff, pct, floor };
}

/* ----- HubSpot changes: one rule -----
   A HubSpot change is turned into full app values the same way Edit budget does it:
   channel changes move the monthly budget by the same amount; a monthly-only change is shared
   across channels in proportion. Small changes apply automatically (logged + FYI in Slack);
   big ones (by client band) wait for a person. */
function hsResolve(cid, changes) {
  const c = clientById(cid); const ls = clientLines(cid);
  const ch = {}; ls.forEach(l => { ch[l.ch] = l.budget; });
  const chc = changes.filter(x => x.level === 'channel'); const tc = changes.find(x => x.level === 'total');
  chc.forEach(x => { ch[x.ch] = x.new; });
  let total;
  if (chc.length) total = c.total + sum(chc.map(x => x.new - x.old));
  else if (tc) { total = tc.new; const base = sum(ls.map(l => l.budget)) || 1; let left = total; const big = ls.slice().sort((a, b) => b.budget - a.budget)[0];
    ls.forEach(l => { if (l !== big) { ch[l.ch] = Math.round(total * l.budget / base); left -= ch[l.ch]; } }); if (big) ch[big.ch] = left; }
  else total = c.total;
  const out = [];
  if (Math.abs(total - c.total) > .5) out.push({ level: 'total', old: c.total, new: total });
  ls.forEach(l => { if (Math.abs(ch[l.ch] - l.budget) > .5) out.push({ level: 'channel', ch: l.ch, old: l.budget, new: ch[l.ch], fromHs: true }); });
  return { total, ch, changes: out };
}
const hsNeedsConfirm = (cid, changes) => val('confirmHs', cid) === 'All changes' || changes.some(x => bigJump(cid, x.old, x.new).big);
/* ----- pending escalation (clock-driven) ----- */
function escalation(p) {
  const age = S.clock - p.detected;
  const after = val('escalateAfter', p.client) * 60;
  const every = val('repingDays', p.client) * DAY_MIN;
  const maxS = val('maxRepings'); const max = maxS.startsWith('None') ? Infinity : +maxS;
  const escalated = age >= after;
  const repings = escalated ? Math.min(max, Math.floor((age - after) / every)) : 0;
  const events = [{ ts: p.detected + 1, kind: 'detected' }];
  if (escalated) events.push({ ts: p.detected + after, kind: 'escalated' });
  for (let i = 1; i <= repings; i++) events.push({ ts: p.detected + after + i * every, kind: 'reping', n: i });
  const nextAt = !escalated ? p.detected + after : (repings < max ? p.detected + after + (repings + 1) * every : null);
  return { age, escalated, escalatedAt: escalated ? p.detected + after : null, repings, events, nextAt };
}
/* proposed values after a pending change and balance check */
function pendingProposal(p, choice) {
  const c = clientById(p.client);
  const chans = {}; clientLines(c.id).forEach(l => { chans[l.ch] = l.budget; });
  let total = c.total;
  for (const ch of p.changes) {
    const v = p.kind === 'conflict' ? (choice === 'app' ? ch.app : ch.new) : ch.new;
    if (ch.level === 'total') total = v; else chans[ch.ch] = v;
  }
  const chSum = sum(Object.values(chans));
  const flightIssues = p.changes.filter(ch => ch.level === 'channel').map(ch => lineOf(c.id, ch.ch)).filter(l => l && l.flighted);
  return { total, chans, chSum, balanced: Math.abs(chSum - total) < .5, flightIssues };
}

/* ----- alerts ----- */
function deriveIssues() {
  return cached('issues', () => {
    const out = [];
    const add = o => out.push(o);
    for (const line of Object.values(S.lines)) {
      const p = pacing(line); const c = p.client;
      if (needsAttention(p.status)) add({ key: p.status + '|' + line.id, type: p.status, client: c.id, ch: line.ch, sev: STATUS[p.status].cls, line,
        detail: p.status === 'nodata' ? 'No rows from Windsor.ai for 9 Dec (account ' + ((S.accounts.find(a => a.client === c.id && a.mappedCh === line.ch) || {}).id || '—') + '). Figures shown are to 8 Dec and marked out of date.'
          : p.status === 'stopped' ? 'No spend on 9 Dec; ' + fmtMoney(p.remaining) + ' budget left; spent ' + fmtMoney(line.daily[DATA_DAY - 2]) + ' on 8 Dec.'
          : p.status === 'nobudget' ? fmtMoney(p.spent) + ' spent this month with no budget line.'
          : p.status === 'missing' ? 'Spent ' + fmtMoney(line.lastMonth) + ' in November, no December budget entered.'
          : 'Spent ' + fmtMoney(p.spent) + ' vs expected ' + fmtMoney(p.expected) + ' (' + fmtPct(p.variance, 0, true) + '); forecast ' + fmtMoney(p.forecast) + ' of ' + fmtMoney(p.pacingBudget) + '.' });
      if (line.include && !['nodata'].includes(p.status)) {
        const pe = perfEval(line);
        Object.values(pe).filter(x => x.state === 'breach').forEach(x => add({ key: 'perf-' + x.k + '|' + line.id, type: 'perf', kpi: x.k, client: c.id, ch: line.ch, sev: 'warn', line,
          detail: KPIS[x.k].name + ' ' + KPIS[x.k].fmt(x.cur) + ' (7-day) vs ' + (x.cfg.target == null ? 'baseline only' : 'target ' + KPIS[x.k].fmt(x.cfg.target)) + ' / 4-wk avg ' + KPIS[x.k].fmt(x.baseline) + ' — worse by ' + fmtPct(x.cfg.target == null ? x.vsB : Math.max(x.vsT, x.vsB), 0) + ', ' + x.N + ' days in a row.' }));
      }
      if (line.resplit) add({ key: 'resplit|' + line.id, type: 'resplit', client: c.id, ch: line.ch, sev: 'pk', line, detail: 'Channel budget changed ' + fmtMoney(line.resplit.from) + ' → ' + fmtMoney(line.resplit.to) + ' but flights still sum to ' + fmtMoney(sum(line.flights.map(f => f.amount))) + '. Old flights held for pacing; AM pinged to re-split.' });
      line.extras.filter(x => x.closed && !x.closedAck).forEach(x => add({ key: 'extraend|' + line.id + '|' + x.id, type: 'extraend', client: c.id, ch: line.ch, sev: 'info', line,
        detail: 'Extra “' + x.name + '” ended ' + x.end + ' Dec · spent ' + fmtMoney(x.closed.spent) + ' of ' + fmtMoney(x.amount) + ' · ' + fmtMoney(x.closed.unspent) + ' underspent (not carried into the normal budget).' }));
    }
    if (val('unmappedAlert')) S.accounts.filter(a => !a.client && !a.ignored).forEach(a => add({ key: 'unmapped|' + a.id, type: 'unmapped', client: a.suggested || null, ch: a.ch, sev: 'warn', acct: a, detail: CHANNELS[a.ch].name + ' account ' + a.id + ' “' + a.name + '” is not mapped to a client · ' + fmtMoney(a.mtd) + ' spent this month.' }));
    S.pending.forEach(p => { const e = escalation(p); add({ key: 'pending|' + p.id, type: 'pending', client: p.client, ch: (p.changes.find(x => x.ch) || {}).ch || null, sev: 'pk', pending: p,
      detail: (p.kind === 'conflict' ? 'Conflict: app and HubSpot both changed. ' : 'HubSpot edit by ' + p.hsUser + ': ') + p.changes.map(ch => (ch.level === 'total' ? 'Total' : CHANNELS[ch.ch].name) + ' ' + fmtMoney(ch.old) + ' → ' + fmtMoney(ch.new) + (ch.app != null ? ' (app: ' + fmtMoney(ch.app) + ')' : '')).join(', ') + (e.escalated ? ' · escalated' + (e.repings ? ', re-pinged ' + e.repings + '×' : '') : '') }); });
    S.clients.filter(c => c.hsSync === 'failed').forEach(c => add({ key: 'sync|' + c.id, type: 'sync', client: c.id, ch: null, sev: 'crit', detail: 'HubSpot write failed: ' + (c.hsError || 'unknown error') + '. Pacing uses the last confirmed app value.' }));
    return out;
  });
}
function alertRef(key, type) {
  if (S.alertRefs[key]) return S.alertRefs[key];
  const pre = (ALERT_TYPES[type] || { prefix: 'PA' }).prefix;
  S.seq[pre] = (S.seq[pre] || 100) + 1;
  S.alertRefs[key] = pre + '-' + String(S.seq[pre]).padStart(4, '0');
  return S.alertRefs[key];
}
function alerts() {
  return cached('alerts', () => {
    const iss = deriveIssues();
    return iss.map(i => {
      const st = S.alertState[i.key] || {};
      const routeKey = i.type.startsWith('perf') ? 'perf' : i.type;
      const route = S.routing[routeKey] || { mode: 'summary' };
      const c = i.client ? clientById(i.client) : null;
      const muted = c && c.muteUntil && c.muteUntil > TODAY;
      return Object.assign({}, i, { ref: alertRef(i.key, routeKey), first: S.alertSeed[i.key] || tsOf(10, 6, 5), status: st.status || 'open', by: st.by, at: st.at,
        route: muted ? 'muted' : route.mode, owner: c ? c.am : null, typeName: i.type === 'perf' ? 'Performance · ' + KPIS[i.kpi].name : (ALERT_TYPES[routeKey] || STATUS[i.type] || { name: i.type }).name });
    }).filter(a => a.status !== 'resolved').sort((a, b) => sevRank(a.sev) - sevRank(b.sev) || a.first - b.first);
  });
}
const sevRank = s => ({ critx: 0, crit: 1, pk: 2, warn: 3, info: 4, ok: 5 })[s] ?? 6;
const sevLabel = s => ({ critx: 'Critical', crit: 'High', pk: 'Budget', warn: 'Medium', info: 'Info', ok: 'Low' })[s];
