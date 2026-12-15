/* ================= KPI targets · simple side panel =================
   Replaces the KPI × channel grid with the KPIs-tab pattern: pick Overall or a channel
   at the top, then one short list of targets. Same data (KD) and same save (kd-save). */
const KT_MONEY = ['cpa', 'cpm', 'cpc', 'value'];
const ktClone = o => JSON.parse(JSON.stringify(o));
const ktOrigOpen = ACT['kt-edit'];
ACT['kt-edit'] = el => {
  ktOrigOpen(el);                       // builds KD exactly as before
  if (!KD) return;
  const kd = KD; closeModal(); KD = kd;  // swap the grid drawer for the simple panel (its onClose clears KD)
  const c = clientById(el.dataset.id); const ro = !can('Editor');
  KD.scope = 'ov'; KD.why = '';
  KD.off = {}; clientLines(c.id).filter(l => l.include).forEach(l => { KD.off[l.id] = KD.rows.filter(k => kpiApplies(k, l.ch) && !kpiCfg(l, k).on); }); if (!KD.type) { const t = typeIdOf(c); if (t && t !== 'custom' && S.kpiTemplates[t]) KD.type = t; } KD.origType = KD.type; KD.tried = false; KD.orig = { T: ktClone(KD.T), main: ktClone(KD.main), rows: KD.rows.slice(), off: ktClone(KD.off) };
  openModal({ title: `<span class="ap-overline fp-ov">KPI targets</span><span class="fp-title">${esc(c.name)}</span>`, drawer: true, label: 'KPI targets',
    body: `<div id="kd-body"></div>`,
    foot: `<div class="fp-foot"><span class="fp-sum small" id="kd-sum"></span><button class="btn ghost" data-close>${ro ? 'Close' : 'Cancel'}</button>${ro ? '' : '<button class="btn primary" data-act="kd-save" id="kd-savebtn">Save</button>'}</div>`,
    onMount: m => { m.classList.add('fp', 'kt'); kdRender(); }, onClose: () => { KD = null; } });
};
const ktUnit = k => KT_MONEY.includes(k) ? '$' : PCT_K.includes(k) ? '%' : k === 'roas' ? '×' : '';
function ktCols(c) { return [{ id: 'ov', ch: null, label: 'Overall' }].concat(clientLines(c.id).filter(l => l.include).map(l => ({ id: l.id, ch: l.ch, l, label: CHANNELS[l.ch].name }))); }
function ktApplies(k, col, c) { return col.ch ? kpiApplies(k, col.ch) && !kpiNA(k, c) : Object.values(BOARD_KPI_MAP).includes(k) && !kpiNA(k, c); }
function ktChanged() {
  if (!KD || !KD.orig) return 0; let n = 0;
  const ids = new Set(Object.keys(KD.T).concat(Object.keys(KD.orig.T)));
  ids.forEach(id => KD.rows.forEach(k => { const a = (KD.T[id] || {})[k], b = (KD.orig.T[id] || {})[k]; if ((a == null) !== (b == null) || (a != null && Math.abs(a - b) > 1e-9)) n++; }));
  Object.keys(KD.main).forEach(id => { if (KD.main[id] !== KD.orig.main[id]) n++; });
  if (KD.type !== KD.origType) n++;
  Object.keys(KD.off || {}).forEach(id => { const a = (KD.off[id] || []).slice().sort().join(), b = ((KD.orig.off || {})[id] || []).slice().sort().join(); if (a !== b) n++; });
  n += KD.rows.filter(k => !KD.orig.rows.includes(k)).length + KD.orig.rows.filter(k => !KD.rows.includes(k)).length;
  return n;
}
function kdRender() {
  if (!KD) return; const body = $('#kd-body'); if (!body) return;
  if (KD.why == null) KD.why = ''; if (!KD.scope) KD.scope = 'ov'; if (!KD.off) KD.off = {}; if (!KD.main) KD.main = {};
  const c = clientById(KD.cid); const ro = !can('Editor') ? 'disabled' : '';
  const cols = ktCols(c); const col = cols.find(x => x.id === KD.scope) || cols[0];
  const ov = overallEval(c);
  const ev = k => col.ch ? (perfEval(col.l)[k] || {}) : (ov[k] || {});
  const offHere = col.ch ? (KD.off[col.id] || []) : [];
  const rows = KD.rows.filter(k => ktApplies(k, col, c) && !offHere.includes(k));
  const avail = col.ch ? KPI_KEYS.filter(k => ktApplies(k, col, c) && (!KD.rows.includes(k) || offHere.includes(k))) : KPI_KEYS.filter(k => !KD.rows.includes(k) && cols.some(x => ktApplies(k, x, c)));
  const R = KD.rules;
  const rowsOf = x => KD.rows.filter(k => ktApplies(k, x, c) && !(x.ch ? (KD.off[x.id] || []) : []).includes(k));
  const mainOf = x => { const r = rowsOf(x); return r.includes(KD.main[x.id]) ? KD.main[x.id] : r[0]; };
  const mainK = mainOf(col);
  const tpl = S.kpiTemplates[KD.type];
  const tabs = `<div class="seg ch-tabs fp-tabs" role="tablist" aria-label="Scope">${cols.map(x => `<button role="tab" data-act="kt-scope" data-id="${x.id}" aria-pressed="${x.id === col.id}" aria-selected="${x.id === col.id}">${x.ch ? chBadge(x.ch) : `<span class="kpi_ovl"><span class="kpi_ovi">${ic('grid')}</span>Overall</span>`}${x.ch && !rowsOf(x).length ? '<i class="kt-dot" title="Needs a main KPI" aria-label="needs a main KPI"></i>' : ''}</button>`).join('')}</div>`;
  const typeSel = sel([['', 'Choose a client type']].concat(tplOrder().map(([id, t]) => [id, t.name])), KD.typePending || KD.type, `id="kd-type" data-chg="kt-type" ${ro}`).replace('<select class="in"', '<select class="in" style="width:auto;min-width:200px"');
  const mainOpts = rows.length ? sel(rows.map(k => [k, KPIS[k].name]), rows.includes(KD.main[col.id]) ? KD.main[col.id] : rows[0], `id="kt-main" data-chg="kt-main" ${ro}`).replace('<select class="in"', '<select class="in" style="width:auto;min-width:200px"') : '<span class="muted small">No KPIs yet</span>';
  body.innerHTML = `
    <div class="kt-line kt-type"><label for="kd-type" class="kt-lab">Client type</label>${typeSel}</div>
    ${KD.typePending ? `<div class="kt-tconf small">${ic('alert')}<span>Switches every channel to the <b>${esc(S.kpiTemplates[KD.typePending].name)}</b> KPIs${S.kpiTemplates[KD.typePending].main ? ` (${esc(KPIS[S.kpiTemplates[KD.typePending].main].name)} main)` : ''}. Targets for KPIs that stay are kept.</span><button class="btn sm primary" data-act="kt-type-ok">Apply</button><button class="btn sm ghost" data-act="kt-type-no">Cancel</button></div>` : ''}
    ${tabs}
    <div class="fp-pane kt-sec">
      <div class="kt-head"><h3>${col.ch ? esc(col.label) + ' KPIs' : 'KPIs for the whole client'}</h3><span class="small muted">Blank target = compared with its last 4 weeks.</span></div>
      <div class="kt-list">${rows.map(k => { const e = ev(k); const v = (KD.T[col.id] || {})[k]; const u = ktUnit(k); const bad = e.state === 'breach';
        return `<div class="kt-row"><div class="kt-n"><span class="kt-name">${esc(KPIS[k].name)}${mainK === k ? ' <span class="kt-main">Main</span>' : ro ? '' : ` <button class="kt-mk" data-act="kt-mk" data-k="${k}">Make main</button>`}</span><span class="small muted">${KPIS[k].worse === 'higher' ? 'Lower is better' : 'Higher is better'}</span></div>
          <div class="kt-now small"><span class="muted">Now</span> <b class="tnum">${e.cur == null || !isFinite(e.cur) ? '—' : KPIS[k].fmt(e.cur)}</b>${bad ? ' <span class="kt-bad">Off target</span>' : ''}</div>
          <div class="kt-in${u === '$' ? ' money-w' : ''}"><input class="in${u === '$' ? ' money' : ''}" inputmode="decimal" value="${v == null ? '' : fmtIn(k, v)}" placeholder="No target" aria-label="${esc(col.label)} ${esc(KPIS[k].name)} target" data-chg="kd-t" data-inp="kt-t" data-col="${col.id}" data-k="${k}" ${ro}>${u && u !== '$' ? `<span class="kt-suf">${u}</span>` : ''}</div>
          ${ro ? '' : `<button class="btn ghost icon sm" data-act="kt-rm" data-k="${k}" aria-label="Stop watching ${esc(KPIS[k].name)}${col.ch ? ' on ' + esc(col.label) : ''}" title="${col.ch ? `Stop watching ${esc(KPIS[k].name)} on ${esc(col.label)} only` : `Stop watching ${esc(KPIS[k].name)} for this client`}">${ic('x')}</button>`}</div>`; }).join('') || (() => { const dk = tpl ? tpl.kpis.filter(k => ktApplies(k, col, c)) : []; const dm = tpl && tpl.main && dk.includes(tpl.main) ? tpl.main : dk[0];
        return `<div class="kt-empty"><p class="small">${col.ch ? `${esc(col.label)} has no KPIs yet, so it has no main KPI.` : 'No KPIs yet.'}</p>${dk.length && !ro ? `<button class="btn primary" data-act="kt-defaults">Use ${esc(tpl.name)} defaults${col.ch ? ' for ' + esc(col.label) : ''}</button><span class="small muted">${esc(KPIS[dm].name)} as main, plus ${esc(dk.filter(k => k !== dm).map(k => KPIS[k].name).join(', ') || 'nothing else')}</span>` : ''}</div>`; })()}</div>
      ${avail.length && !ro ? `<div>${sel([['', '+ Add KPI']].concat(avail.map(k => [k, KPIS[k].name])), '', 'data-chg="kt-add" aria-label="Add KPI"').replace('<select class="in"', '<select class="in sm" style="width:auto"')}</div>` : ''}
    </div>
    <details class="kd-rules fp-pane" ${KD.custom ? 'open' : ''}><summary><span><b>Alert rules</b> <span class="muted">${KD.custom ? 'Custom for this client' : `Alert when ${R.perfThreshold}% worse for ${R.consecDays} day${R.consecDays > 1 ? 's' : ''} in a row`}</span></span><span class="small kt-chg">${KD.custom ? '' : 'Change'}</span></summary>
      ${KD.custom ? `<div class="kd-rgrid">
        <div class="f"><label>How much worse</label>${sel([10, 15, 20, 25, 30, 40].map(v => [v, v + '%']), R.perfThreshold, `data-chg="kd-rule" data-k="perfThreshold" ${ro}`)}</div>
        <div class="f"><label>Compared with</label>${sel(SDK.perfCompare.opts, R.perfCompare, `data-chg="kd-rule" data-k="perfCompare" ${ro}`)}</div>
        <div class="f"><label>Look back</label>${sel([3, 7, 14].map(v => [v, v + ' days']), R.windowDays, `data-chg="kd-rule" data-k="windowDays" ${ro}`)}</div>
        <div class="f"><label>Days in a row</label>${sel([1, 2, 3], R.consecDays, `data-chg="kd-rule" data-k="consecDays" ${ro}`)}</div>
        <div class="f"><label>Min conversions</label>${sel([5, 10, 20, 30], R.minConv, `data-chg="kd-rule" data-k="minConv" ${ro}`)}</div></div>` : `<div class="kt-rdef"><button class="btn sm" data-act="kd-custom" ${ro}>Use custom rules for this client</button></div>`}</details>
    ${ro ? '' : `<div class="f"><label for="kd-why">Why? <span class="muted">(required)</span></label><textarea id="kd-why" class="in${KD.tried && !KD.why.trim() ? ' err' : ''}" rows="2" data-inp="kt-why" placeholder="e.g. Agreed CPA target with the client in the QBR">${esc(KD.why)}</textarea>${KD.tried && !KD.why.trim() ? `<div class="fp-err" role="alert">${ic('alert')}Add a reason</div>` : ''}</div>`}`;
  ktFoot();
}
function ktFoot() {
  const s = $('#kd-sum'); if (!s || !KD || !KD.orig) return; const n = ktChanged();
  s.textContent = !can('Editor') ? 'Read-only' : n ? `${n} change${n > 1 ? 's' : ''}` : 'No changes yet';
  const b = $('#kd-savebtn'); if (b) b.classList.toggle('is-off', !n || !KD.why.trim());
}
ACT['kt-scope'] = el => { if (!KD) return; KD.scope = el.dataset.id; kdRender(); };
CHG['kt-main'] = el => { KD.main[KD.scope] = el.value; if (KD.scope === 'ov') KD.mainSet = true; kdRender(); };
CHG['kt-type'] = el => { KD.type = el.value; if (KD.type) { ACT['kd-apply'](); } else kdRender(); };
INP['kt-t'] = el => { CHG['kd-t'](el); ktFoot(); };
INP['kt-why'] = el => { KD.why = el.value; ktFoot(); };
CHG['kd-t'] = (orig => el => { orig(el); ktFoot(); })(CHG['kd-t']);
ACT['kd-save'] = (orig => el => {
  if (!KD || !can('Editor')) return;
  if (!ktChanged() && !KD.custom) { toast('Nothing has changed yet', '', 'info'); return; }
  if (!KD.why.trim()) { KD.tried = true; kdRender(); const w = $('#kd-why'); if (w) { w.scrollIntoView({ block: 'center' }); w.focus(); } return; }
  orig(el);
})(ACT['kd-save']);

/* per channel: ✕ on a channel tab stops that KPI on that channel only; on Overall it stops it everywhere */
ACT['kt-rm'] = el => { if (!KD) return; const k = el.dataset.k;
  if (KD.scope === 'ov') { KD.rows = KD.rows.filter(x => x !== k); Object.keys(KD.off).forEach(id => { KD.off[id] = KD.off[id].filter(x => x !== k); }); }
  else KD.off[KD.scope] = (KD.off[KD.scope] || []).concat(k);
  kdRender(); };
CHG['kt-add'] = el => { if (!KD || !el.value) return; const k = el.value;
  if (KD.scope === 'ov') { if (!KD.rows.includes(k)) KD.rows.push(k); }
  else if (KD.rows.includes(k)) KD.off[KD.scope] = (KD.off[KD.scope] || []).filter(x => x !== k);
  else { KD.rows.push(k); Object.keys(KD.off).forEach(id => { if (id !== KD.scope) KD.off[id] = (KD.off[id] || []).concat(k); }); }
  kdRender(); };

/* one-click defaults for the open tab, from the client's type */
ACT['kt-defaults'] = () => { if (!KD) return; const c = clientById(KD.cid); const t = S.kpiTemplates[KD.type]; if (!t) return;
  const col = ktCols(c).find(x => x.id === KD.scope); const dk = t.kpis.filter(k => ktApplies(k, col, c)); if (!dk.length) return;
  dk.forEach(k => { if (!KD.rows.includes(k)) { KD.rows.push(k); Object.keys(KD.off).forEach(id => { if (id !== KD.scope) KD.off[id] = (KD.off[id] || []).concat(k); }); } });
  if (KD.off[KD.scope]) KD.off[KD.scope] = KD.off[KD.scope].filter(k => !dk.includes(k));
  KD.main[KD.scope] = t.main && dk.includes(t.main) ? t.main : dk[0]; if (KD.scope === 'ov') KD.mainSet = true;
  kdRender(); };
ACT['kt-mk'] = el => { if (!KD) return; KD.main[KD.scope] = el.dataset.k; if (KD.scope === 'ov') KD.mainSet = true; kdRender(); };
/* changing the client type asks first */
CHG['kt-type'] = el => { if (!KD) return; KD.typePending = el.value && el.value !== KD.type ? el.value : null; kdRender(); };
ACT['kt-type-no'] = () => { if (!KD) return; KD.typePending = null; kdRender(); };
ACT['kt-type-ok'] = () => { if (!KD || !KD.typePending) return; const c = clientById(KD.cid); const t = S.kpiTemplates[KD.typePending]; KD.type = KD.typePending; KD.typePending = null;
  const cols = ktCols(c);
  KD.rows = t.kpis.filter(k => cols.some(x => ktApplies(k, x, c)));
  Object.keys(KD.off).forEach(id => { KD.off[id] = []; });
  cols.forEach(x => { const r = KD.rows.filter(k => ktApplies(k, x, c)); KD.main[x.id] = t.main && r.includes(t.main) ? t.main : r[0]; });
  KD.mainSet = true; kdRender(); };
