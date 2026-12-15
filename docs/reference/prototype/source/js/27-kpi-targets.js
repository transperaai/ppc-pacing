/* ================= KPI targets (v3 redesign): client list + edit drawer ================= */
const PCT_K = ['ctr', 'cvr', 'islost'];
const tplOrder = () => Object.entries(S.kpiTemplates);
function kpiState() {
  if (!UI.kt) { const am = person(S.user).am ? S.user : ''; UI.kt = { am, q: '', show: 'all', sel: new Set() }; }
  return UI.kt;
}
/* coverage per column: 'full' targets set · 'half' baseline only · 'none' no KPIs */
function lineCov(l) { return !kpisOn(l) ? 'none' : hasTargets(l) ? 'full' : 'half'; }
function overallCov(c) { const t = (S.overallTargets || {})[c.id] || {}; return Object.keys(t).length ? 'full' : 'none'; }
function clientType(c) {
  S.clientType = S.clientType || {};
  const tid = typeIdOf(c);
  if (tid === 'custom') return 'Custom';
  return (S.kpiTemplates[tid] || {}).name || 'Custom';
  const ls = clientLines(c.id).filter(l => l.include);
  if (ls.every(l => !kpisOn(l))) return '—';
  const on = new Set(); ls.forEach(l => KPI_KEYS.forEach(k => { if (kpiApplies(k, l.ch) && kpiCfg(l, k).on) on.add(k); }));
  if (!on.size) return '—';
  const m = tplOrder().find(([, t]) => t.kpis.filter(k => ls.some(l => kpiApplies(k, l.ch))).every(k => on.has(k)) && [...on].every(k => t.kpis.includes(k) || ['ctr', 'cpm', 'islost', 'freq'].includes(k)));
  return m ? m[1].name : 'Custom';
}
function clientBreaches(c) {
  let n = 0; clientLines(c.id).filter(l => l.include).forEach(l => { n += Object.values(perfEval(l)).filter(x => x.state === 'breach').length; });
  const ov = overallEval(c); n += Object.values(BOARD_KPI_MAP).filter(k => ov[k] && ov[k].state === 'breach').length;
  return n;
}
const dot = (cov, label) => `<span class="cov ${cov}" title="${esc(label)}: ${cov === 'full' ? 'targets set' : cov === 'half' ? 'baseline only' : 'no KPIs'}"></span>`;
ROUTES.performance = () => {
  const F = kpiState();
  const ls = Object.values(S.lines).filter(l => l.include && clientById(l.client).status !== 'Churned');
  const nT = ls.filter(l => lineCov(l) === 'full').length, nB = ls.filter(l => lineCov(l) === 'half').length, nP = ls.filter(l => lineCov(l) === 'none').length;
  let cs = S.clients.filter(c => c.status !== 'Churned' && (!F.am || c.am === F.am) && (!F.q || c.name.toLowerCase().includes(F.q.toLowerCase())));
  if (F.type) cs = cs.filter(c => typeIdOf(c) === F.type);
  if (F.show === 'missing') cs = cs.filter(c => overallCov(c) !== 'full' || clientLines(c.id).some(l => l.include && lineCov(l) !== 'full'));
  if (F.show === 'breach') cs = cs.filter(c => clientBreaches(c) > 0);
  cs.sort((a, b) => clientBreaches(b) - clientBreaches(a) || a.name.localeCompare(b.name));
  const ro = !can('Editor');
  const nSel = [...F.sel].filter(id => cs.some(c => c.id === id)).length;
  return `${pageHead('KPI targets', 'One row per client. Edit to set targets for the client overall and for each channel.')}
  <div class="small muted" style="margin:-10px 0 14px"><b class="tnum" style="color:var(--text)">${nT}</b> of ${ls.length} client-channels have targets · <b class="tnum" style="color:var(--text)">${nB}</b> baseline only · <b class="tnum" style="color:var(--text)">${nP}</b> pacing only</div>
  <div class="bd-filters" role="group" aria-label="Filters">
    <div class="seg" role="group" aria-label="Account manager"><button data-act="kt-am" data-k="" aria-pressed="${!F.am}">All</button>${AM_IDS.map(a => `<button data-act="kt-am" data-k="${a}" aria-pressed="${F.am === a}">${esc(pname(a).split(' ')[0])}</button>`).join('')}</div>
    <input class="in q" type="search" placeholder="Search clients…" aria-label="Search clients" value="${esc(F.q)}" data-inp="kt-q">
    ${F.type ? `<button class="ap-badge ap-badge--brand" data-act="kt-type-clear" style="border:0;cursor:pointer">Type: ${esc((S.kpiTemplates[F.type] || {}).name || F.type)} ${ic('x')}</button>` : ''}
    <span class="small muted">Show</span><div class="seg" role="group" aria-label="Show">${[['all', 'All'], ['missing', 'Missing targets'], ['breach', 'Breaching']].map(([k, l]) => `<button data-act="kt-show" data-k="${k}" aria-pressed="${F.show === k}">${l}</button>`).join('')}</div>
  </div>
  ${nSel ? `<div class="bulkbar" role="region" aria-label="Bulk actions"><b>${nSel} selected</b><span class="sep"></span>
    <label class="small" for="kt-tpl">Apply template</label>${sel(tplOrder().map(([id, t]) => [id, t.name]), F.tpl || 'lead', 'id="kt-tpl" data-chg="kt-tpl" class="in sm"').replace('<select class="in" id', '<select class="in sm" id')}<button class="btn sm primary" data-act="kt-bulk" data-op="tpl"${gate('Editor')}>Apply</button>
    <span class="sep"></span><button class="btn sm" data-act="kt-bulk" data-op="base"${gate('Editor')}>Set baseline only</button><button class="btn sm ghost" data-act="kt-bulk" data-op="clear">Clear</button></div>` : ''}
  <section class="card"><div class="scroll"><table class="t kt"><thead><tr><th class="cb"><input type="checkbox" aria-label="Select all shown" data-chg="kt-all" ${nSel && nSel === cs.length ? 'checked' : ''}></th><th>Client</th><th>AM</th><th>Type</th><th>Coverage</th><th class="num">Breaching now</th><th></th></tr></thead><tbody>
  ${cs.map(c => { const cl = clientLines(c.id).filter(l => l.include); const br = clientBreaches(c);
    const ed = `data-act="kt-edit" data-id="${c.id}"`;
    return `<tr class="click"><td class="cb"><input type="checkbox" aria-label="Select ${esc(c.name)}" data-chg="kt-sel" data-id="${c.id}" ${F.sel.has(c.id) ? 'checked' : ''}></td>
      <td class="first" ${ed}>${esc(c.name)}</td><td class="small nowrap" ${ed}>${esc(pname(c.am))}</td><td class="small" ${ed}>${esc(clientType(c))}</td>
      <td ${ed}><span class="covs">${dot(overallCov(c), 'Overall')}<span class="cov-l">Overall</span><span class="cov-sep"></span>${cl.map(l => `${dot(lineCov(l), CHANNELS[l.ch].name)}<span class="cov-l">${esc(CHANNELS[l.ch].short)}</span>`).join('')}</span></td>
      <td class="num" ${ed}>${br ? `<b style="color:var(--crit)">${br}</b>` : '<span class="muted">0</span>'}</td>
      <td class="num"><button class="btn sm" data-act="kt-edit" data-id="${c.id}">${ro ? 'View' : 'Edit'}</button></td></tr>`; }).join('') || '<tr><td colspan="7" class="empty">No clients match</td></tr>'}
  </tbody></table></div></section>
  <div class="legend small" style="margin-top:10px">${dot('full', 'Example')} targets set ${dot('half', 'Example')} baseline only ${dot('none', 'Example')} no KPIs</div>
  <p class="xs muted" style="margin-top:14px">Templates, baseline-only and overall targets are proposed / change order — see <a href="#notes">Prototype notes</a>.</p>`;
};
ACT['kt-type-clear'] = () => { kpiState().type = ''; render(); };
ACT['kt-type'] = el => { const F = kpiState(); F.type = el.dataset.t; F.am = ''; F.show = 'all'; location.hash = '#performance'; };
ACT['kt-am'] = el => { kpiState().am = el.dataset.k; render(); };
ACT['kt-show'] = el => { kpiState().show = el.dataset.k; render(); };
INP['kt-q'] = el => { clearTimeout(pfT); pfT = setTimeout(() => { kpiState().q = el.value; render(); const i = $('[data-inp="kt-q"]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 200); };
CHG['kt-sel'] = el => { const F = kpiState(); el.checked ? F.sel.add(el.dataset.id) : F.sel.delete(el.dataset.id); render(); };
CHG['kt-all'] = el => { const F = kpiState(); $$('[data-chg="kt-sel"]').forEach(x => el.checked ? F.sel.add(x.dataset.id) : F.sel.delete(x.dataset.id)); render(); };
CHG['kt-tpl'] = el => { kpiState().tpl = el.value; };
ACT['kt-bulk'] = el => {
  const F = kpiState(); const op = el.dataset.op; const ids = [...F.sel];
  if (op === 'clear') { F.sel.clear(); return render(); }
  if (!can('Editor')) return;
  const tid = F.tpl || 'lead';
  ids.forEach(id => { const c = clientById(id); S.clientType = S.clientType || {};
    clientLines(id).forEach(l => { if (op === 'tpl') applyTemplate(l, tid, true); else Object.keys(S.perfCfg[l.id] || {}).forEach(k => { const o = S.perfCfg[l.id][k]; if (o && typeof o === 'object' && o.on) o.target = null; }); if (op === 'base' && !S.perfCfg[l.id]) { S.perfCfg[l.id] = {}; KPI_KEYS.forEach(k => { if (kpiApplies(k, l.ch) && kpiCfg(l, k).on) S.perfCfg[l.id][k] = { on: true, target: null }; }); } });
    if (op === 'tpl') { S.clientType[id] = tid; suggestOverall(c, S.kpiTemplates[tid].kpis); } else { S.overallTargets[id] = {}; } });
  logChange({ source: 'App', who: S.user, level: 'setting', old: ids.length + ' clients', new: op === 'tpl' ? 'Applied KPI template “' + S.kpiTemplates[tid].name + '” with suggested targets' : 'Set to baseline only (targets removed)', status: 'applied', confirmedBy: S.user, confirmedAt: S.clock, note: ids.map(id => clientById(id).name).join(', ') });
  F.sel.clear(); bump(); render(); toast(op === 'tpl' ? `Applied “${esc(S.kpiTemplates[tid].name)}” to ${ids.length} client${ids.length > 1 ? 's' : ''}` : `${ids.length} client${ids.length > 1 ? 's' : ''} set to baseline only`);
};
function suggestOverall(c, kpis) {
  const now = clientAgg(c, DATA_DAY); const t = {};
  kpis.forEach(k => { if (!BOARD_KPI_MAP || kpiNA(k, c) || !isFinite(now[k])) return; t[k] = KPIS[k].worse === 'higher' ? round(now[k] * 1.05, k === 'cpa' ? 2 : 4) : (k === 'conv' ? Math.round(now[k] * .95) : round(now[k] * .95, PCT_K.includes(k) ? 4 : 2)); });
  S.overallTargets[c.id] = t;
}

/* ---------- edit drawer ---------- */
let KD = null;
const fmtIn = (k, v) => v == null ? '' : PCT_K.includes(k) ? round(v * 100, 2) : k === 'conv' ? Math.round(v) : round(v, 2);
ACT['kt-edit'] = el => {
  const c = clientById(el.dataset.id); const ls = clientLines(c.id).filter(l => l.include);
  const rows = []; ls.forEach(l => KPI_KEYS.forEach(k => { if (kpiApplies(k, l.ch) && kpiCfg(l, k).on && !rows.includes(k)) rows.push(k); }));
  Object.keys((S.overallTargets || {})[c.id] || {}).forEach(k => { if (!rows.includes(k)) rows.push(k); });
  const T = { ov: Object.assign({}, (S.overallTargets || {})[c.id] || {}) };
  const main = { ov: overallMainKpi(c).k || MAIN_KPI(c) };
  ls.forEach(l => { T[l.id] = {}; KPI_KEYS.forEach(k => { const cf = kpiCfg(l, k); if (cf.on) T[l.id][k] = cf.target == null ? null : cf.target; }); main[l.id] = (S.perfCfg[l.id] || {}).main || MAIN_KPI(c); });
  const first = ls[0];
  KD = { cid: c.id, mainSet: !!(S.overallMain || {})[c.id], rows: rows.length ? rows : ['conv', MAIN_KPI(c)], T, main, type: (S.clientType || {})[c.id] || '', custom: false,
    rules: { perfThreshold: val('perfThreshold', c.id, first && first.ch), perfCompare: val('perfCompare', c.id, first && first.ch), windowDays: val('windowDays', c.id, first && first.ch), consecDays: val('consecDays', c.id, first && first.ch), minConv: val('minConv', c.id, first && first.ch) } };
  const ro = !can('Editor');
  openModal({ title: esc(c.name) + ' · KPI targets', sub: `${esc(pname(c.am))} · ${c.kind === 'ecom' ? 'Ecommerce' : 'Lead gen'} · last 7 days to 9 Dec${ro ? ' · <b>read-only</b>' : ''}`, drawer: true,
    body: `<div id="kd-body"></div>`,
    foot: `${ro ? '' : '<input class="in" id="kd-why" placeholder="Why? (optional, logged)" style="flex:1;min-width:180px">'}<button class="btn" data-close>${ro ? 'Close' : 'Cancel'}</button>${ro ? '' : '<button class="btn primary" data-act="kd-save">Save</button>'}`,
    onMount: () => kdRender(), onClose: () => { KD = null; } });
};
function kdRender() {
  const c = clientById(KD.cid); const ls = clientLines(c.id).filter(l => l.include); const ro = !can('Editor') ? 'disabled' : '';
  const ov = overallEval(c);
  const cols = [{ id: 'ov', label: 'Overall', ch: null }].concat(ls.map(l => ({ id: l.id, label: CHANNELS[l.ch].name, ch: l.ch, l })));
  const applies = (k, col) => col.ch ? kpiApplies(k, col.ch) && !kpiNA(k, c) : (BOARD_KPI_MAP && Object.values(BOARD_KPI_MAP).includes(k) && !kpiNA(k, c));
  const nowOf = (k, col) => col.ch ? (perfEval(col.l)[k] || {}).cur : (ov[k] || {}).cur;
  const breach = (k, col) => col.ch ? ((perfEval(col.l)[k] || {}).state === 'breach' && kpiCfg(col.l, k).on) : (ov[k] || {}).state === 'breach';
  const avail = KPI_KEYS.filter(k => !KD.rows.includes(k) && cols.some(col => applies(k, col)));
  const R = KD.rules;
  $('#kd-body').innerHTML = `<div class="row" style="margin-bottom:12px"><label class="small" for="kd-type">Type</label>${sel([['', 'Choose a client type…']].concat(tplOrder().map(([id, t]) => [id, t.name + ' — ' + t.kpis.map(k => KPIS[k].name).join(', ')])), KD.type, `id="kd-type" data-chg="kd-type" ${ro}`).replace('<select class="in"', '<select class="in sm" style="width:auto"')}
      <button class="btn sm" data-act="kd-apply" ${ro || !KD.type ? 'disabled' : ''}>Apply</button><span class="xs muted">fills KPIs and suggested targets</span></div>
    <div class="scroll"><table class="t kd-grid"><thead><tr><th>KPI</th>${cols.map(col => `<th class="kd-col">${col.ch ? chBadge(col.ch) : '<b>Overall</b>' + qm('All channels blended. Conversions add up each platform’s own reported conversions, so a conversion credited by two platforms can count twice.')}</th>`).join('')}<th></th></tr></thead><tbody>
    ${KD.rows.map(k => `<tr><th scope="row" class="kd-k">${esc(KPIS[k].name)}<div class="xs muted">${KPIS[k].worse === 'higher' ? 'lower is better' : 'higher is better'}</div></th>
      ${cols.map(col => { if (!applies(k, col)) return '<td class="kd-na">—</td>'; const v = (KD.T[col.id] || {})[k]; const now = nowOf(k, col);
        return `<td><div class="kd-cell ${breach(k, col) ? 'kd-b' : ''}"><input class="in sm" inputmode="decimal" value="${v == null ? '' : fmtIn(k, v)}" placeholder="baseline" aria-label="${esc(col.label)} ${esc(KPIS[k].name)} target" data-chg="kd-t" data-col="${col.id}" data-k="${k}" ${ro}><span class="kd-u">${PCT_K.includes(k) ? '%' : k === 'roas' ? '×' : ''}</span>
          <label class="kd-main" title="Main KPI for ${esc(col.label)} (used by winners)"><input type="radio" name="main-${col.id}" data-chg="kd-main" data-col="${col.id}" data-k="${k}" ${KD.main[col.id] === k ? 'checked' : ''} ${ro}><span class="sr">Main KPI</span></label></div>
          <div class="xs muted">now ${now == null || !isFinite(now) ? '—' : KPIS[k].fmt(now)}${breach(k, col) ? ' · <b style="color:var(--crit-ink)">breaching</b>' : ''}</div></td>`; }).join('')}
      <td><button class="btn sm ghost icon" data-act="kd-rm" data-k="${k}" aria-label="Remove ${esc(KPIS[k].name)}" ${ro}>${ic('x')}</button></td></tr>`).join('')}
    </tbody></table></div>
    <div class="row" style="margin-top:8px">${avail.length && !ro ? `${sel([['', '+ Add KPI']].concat(avail.map(k => [k, KPIS[k].name])), '', 'data-chg="kd-add" aria-label="Add KPI"').replace('<select class="in"', '<select class="in sm" style="width:auto"')}` : ''}<span class="xs muted">Empty cell = baseline only (alerts on drift vs its own 4-week average). The radio marks the main KPI per column.</span></div>
    <details class="kd-rules" ${KD.custom ? 'open' : ''}><summary><b>Alert rules</b> · ${KD.custom ? 'Customised for this client' : `Using defaults (${R.perfThreshold}% · ${R.perfCompare.startsWith('Both') ? 'target or 4-wk avg' : R.perfCompare.toLowerCase()} · ${R.windowDays} days · ${R.consecDays} in a row · ${R.minConv} conv)`}</summary>
      ${KD.custom ? `<div class="kd-rgrid">
        <div class="f"><label>Threshold</label>${sel([10, 15, 20, 25, 30, 40].map(v => [v, v + '%']), R.perfThreshold, `data-chg="kd-rule" data-k="perfThreshold" ${ro}`)}</div>
        <div class="f"><label>Compare to</label>${sel(SDK.perfCompare.opts, R.perfCompare, `data-chg="kd-rule" data-k="perfCompare" ${ro}`)}</div>
        <div class="f"><label>Window</label>${sel([3, 7, 14].map(v => [v, v + ' days']), R.windowDays, `data-chg="kd-rule" data-k="windowDays" ${ro}`)}</div>
        <div class="f"><label>Days in a row</label>${sel([1, 2, 3], R.consecDays, `data-chg="kd-rule" data-k="consecDays" ${ro}`)}</div>
        <div class="f"><label>Min conversions</label>${sel([5, 10, 20, 30], R.minConv, `data-chg="kd-rule" data-k="minConv" ${ro}`)}</div></div>` : `<div style="padding:8px 0"><button class="btn sm" data-act="kd-custom" ${ro}>Customise for this client</button> <span class="xs muted">Defaults live in Settings → Performance alerts.</span></div>`}</details>`;
}
CHG['kd-t'] = el => { const k = el.dataset.k; const col = el.dataset.col; const raw = el.value.trim(); let v = raw === '' ? null : parseMoney(raw); if (v != null && PCT_K.includes(k)) v = v / 100; KD.T[col] = KD.T[col] || {}; KD.T[col][k] = v; };
CHG['kd-main'] = el => { KD.main[el.dataset.col] = el.dataset.k; if (el.dataset.col === 'ov') KD.mainSet = true; };
CHG['kd-type'] = el => { KD.type = el.value; kdRender(); };
CHG['kd-add'] = el => { if (el.value) { KD.rows.push(el.value); kdRender(); } };
CHG['kd-rule'] = el => { const k = el.dataset.k; KD.rules[k] = k === 'perfCompare' ? el.value : +el.value; };
ACT['kd-rm'] = el => { KD.rows = KD.rows.filter(k => k !== el.dataset.k); kdRender(); };
ACT['kd-custom'] = () => { KD.custom = true; kdRender(); };
ACT['kd-apply'] = () => {
  KD.mainSet = true;
  const c = clientById(KD.cid); const t = S.kpiTemplates[KD.type]; if (!t) return;
  KD.rows = t.kpis.slice(); if (t.main) { KD.main.ov = t.main; if (!KD.rows.includes(t.main)) KD.rows.unshift(t.main); } const now = clientAgg(c, DATA_DAY);
  KD.T = { ov: {} };
  t.kpis.forEach(k => { if (!kpiNA(k, c) && isFinite(now[k])) KD.T.ov[k] = KPIS[k].worse === 'higher' ? now[k] * 1.05 : now[k] * .95; });
  clientLines(c.id).filter(l => l.include).forEach(l => { KD.T[l.id] = {}; t.kpis.forEach(k => { if (kpiApplies(k, l.ch) && l.targets[k] != null) KD.T[l.id][k] = l.targets[k]; }); });
  kdRender(); toast('Template “' + esc(t.name) + '” filled in — review and Save');
};
ACT['kd-save'] = () => {
  if (!can('Editor') || !KD) return;
  const c = clientById(KD.cid); const ls = clientLines(c.id).filter(l => l.include);
  let nT = 0;
  ls.forEach(l => {
    const cfg = {}; KPI_KEYS.forEach(k => { if (!kpiApplies(k, l.ch)) return; if (KD.rows.includes(k) && !kpiNA(k, c) && !((KD.off || {})[l.id] || []).includes(k)) { const v = (KD.T[l.id] || {})[k]; cfg[k] = { on: true, target: v == null ? null : v }; if (v != null) nT++; } else cfg[k] = { on: false }; });
    const onK = k => cfg[k] && cfg[k].on;
    cfg.main = KD.main[l.id] && onK(KD.main[l.id]) ? KD.main[l.id] : KD.rows.find(onK) || MAIN_KPI(c);
    S.perfCfg[l.id] = cfg;
    if (KD.custom) { const key = l.client + '|' + l.ch; S.settings.cc[key] = Object.assign(S.settings.cc[key] || {}, KD.rules); }
  });
  const ovT = {}; KD.rows.forEach(k => { const v = (KD.T.ov || {})[k]; if (v != null && Object.values(BOARD_KPI_MAP).includes(k) && !kpiNA(k, c)) { ovT[k] = v; nT++; } });
  S.overallTargets[c.id] = ovT; S.overallMain = S.overallMain || {}; if (KD.mainSet || KD.type) S.overallMain[c.id] = KD.main.ov;
  S.clientType = S.clientType || {}; if (KD.type) S.clientType[c.id] = KD.type;
  const why = ($('#kd-why') || {}).value || '';
  logChange({ source: 'App', who: S.user, client: c.id, level: 'setting', old: '—', new: `KPI targets: ${KD.rows.map(k => KPIS[k].name).join(', ')} · ${nT} targets set${KD.custom ? ' · custom alert rules' : ''}`, status: 'applied', confirmedBy: S.user, confirmedAt: S.clock, note: why });
  closeAllModals(); bump(); render(); toast('KPI targets saved · ' + esc(c.name));
};
