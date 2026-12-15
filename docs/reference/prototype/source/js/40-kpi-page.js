/* ================= KPI targets · main page =================
   Two jobs: set clients up, and keep targets right. "Complete" = every channel the client runs
   has a main KPI (a blank target still counts: it's compared with its own last 4 weeks).
   Breaches live on the pacing board, not here. Set up / Edit open the KPI targets side panel. */
const ktMainOf = l => { const m = (S.perfCfg[l.id] || {}).main || MAIN_KPI(clientById(l.client)); return m && kpiApplies(m, l.ch) && kpiCfg(l, m).on ? m : null; };
const ktLinesOf = c => clientLines(c.id).filter(l => l.include);
const ktMissing = c => ktLinesOf(c).filter(l => !ktMainOf(l));
const ktComplete = c => ktLinesOf(c).length > 0 && !ktMissing(c).length;
function ktChip(label, k, target) {
  if (!k) return `<span class="ktc ktc-none">${label}<span>none</span></span>`;
  return `<span class="ktc">${label}<span>${esc(KPIS[k].name)} ${target != null && isFinite(target) ? `<b class="tnum">${esc(KPIS[k].fmt(target))}</b>` : '<span class="muted">vs 4-wk</span>'}</span></span>`;
}
ROUTES.performance = () => {
  const F = kpiState(); F.tab = F.tab || 'need';
  const live = S.clients.filter(c => c.status !== 'Churned');
  const done = live.filter(ktComplete).length;
  let cs = live.filter(c => (!F.am || c.am === F.am) && (!F.q || c.name.toLowerCase().includes(F.q.toLowerCase())));
  const nNeed = cs.filter(c => !ktComplete(c)).length, nDone = cs.length - nNeed;
  cs = cs.filter(c => F.tab === 'all' || (F.tab === 'need' ? !ktComplete(c) : ktComplete(c))).sort((a, b) => a.name.localeCompare(b.name));
  const ro = !can('Editor');
  const nSel = [...F.sel].filter(id => cs.some(c => c.id === id)).length;
  const pct = live.length ? done / live.length : 0;
  const row = c => {
    const ls = ktLinesOf(c); const comp = ktComplete(c); const miss = ktMissing(c);
    const ovK = (S.overallMain || {})[c.id] || MAIN_KPI(c); const ovT = ((S.overallTargets || {})[c.id] || {})[ovK];
    const main = `<span class="ktm">${esc(KPIS[ovK].name)} ${ovT != null && isFinite(ovT) ? `<b class="tnum">${esc(KPIS[ovK].fmt(ovT))}</b>` : '<span class="muted">vs 4-wk</span>'}</span>`;
    const have = ls.length - miss.length;
    const chans = `<span class="ktn${miss.length ? ' miss' : ''}" title="${esc(miss.length ? 'Missing a main KPI: ' + miss.map(l => CHANNELS[l.ch].name).join(', ') : 'Every channel has a main KPI')}">${have} of ${ls.length}</span>`;
    return `<tr><td class="cb"><input type="checkbox" aria-label="Select ${esc(c.name)}" data-chg="kt-sel" data-id="${c.id}" ${F.sel.has(c.id) ? 'checked' : ''} ${ro ? 'disabled' : ''}></td>
      <td><div class="ktp-c"><a href="#client-${c.id}">${esc(c.name)}</a><span class="ch-icons">${ls.map(l => { const ok = !!ktMainOf(l); const t = CHANNELS[l.ch].name + (ok ? ': main KPI ' + KPIS[ktMainOf(l)].name : ': needs a main KPI'); return `<span class="chm${ok ? '' : ' ktp-miss'}" title="${esc(t)}" aria-label="${esc(t)}" role="img">${chBadge(l.ch, false)}</span>`; }).join('')}</span></div></td>
      <td class="small">${esc(pname(c.am))}</td>
      <td class="small">${esc(clientType(c))}</td>
      <td>${main}</td><td>${chans}</td>
      <td>${comp ? '<span class="pp pp-ok">Complete</span>' : `<span class="pp pp-warn" title="${esc(miss.map(l => CHANNELS[l.ch].name).join(', ') + ' need' + (miss.length === 1 ? 's' : '') + ' a main KPI')}">Incomplete</span>`}</td>
      <td class="num">${comp ? `<button class="btn sm" data-act="kt-edit" data-id="${c.id}">${ro ? 'View' : 'Edit'}</button>` : `<button class="btn sm primary" data-act="kt-edit" data-id="${c.id}" data-focus="missing"${gate('Editor')}>Set up</button>`}</td></tr>`;
  };
  return `<div class="page-h"><div class="sp"><h1>KPI targets</h1><div class="sub">Set each client's main KPI and targets. Today's KPI alerts are on the pacing board.</div></div><div class="row"><a class="btn ghost" href="#app-settings" data-act="kt-types">${ic('settings')}Edit client types</a></div></div>
  <div class="ktp-prog"><span><b class="tnum">${done} of ${live.length}</b> clients complete</span><div class="ktp-bar" role="img" aria-label="${done} of ${live.length} clients complete"><i style="width:${(pct * 100).toFixed(1)}%"></i></div><span class="small muted">${live.length - done} still need a main KPI on every channel</span></div>
  <div class="bd-bar" role="group" aria-label="Filters">
    <div class="tabs ktp-tabs" role="tablist">${[['need', 'Incomplete', nNeed], ['done', 'Complete', nDone], ['all', 'All', nNeed + nDone]].map(([k, t, n]) => `<button role="tab" data-act="ktp-tab" data-k="${k}" aria-selected="${F.tab === k}">${t} <span class="bc-n">${n}</span></button>`).join('')}</div>
    <span class="sp"></span>
    <div class="seg" role="group" aria-label="Owner"><button data-act="kt-am" data-k="" aria-pressed="${!F.am}">All</button>${AM_IDS.map(a => `<button data-act="kt-am" data-k="${a}" aria-pressed="${F.am === a}">${esc(pname(a).split(' ')[0])}</button>`).join('')}</div>
    <div class="search-s">${ic('search')}<input class="in" type="search" placeholder="Search clients" aria-label="Search clients" value="${esc(F.q)}" data-inp="kt-q"></div></div>
  ${nSel ? `<div class="bulkbar ktp-bulk" role="region" aria-label="Bulk setup"><b>${nSel} client${nSel === 1 ? '' : 's'} selected</b><button class="btn sm primary" data-act="ktp-bulk"${gate('Editor')}>Apply client type template</button><button class="btn sm ghost" data-act="kt-bulk" data-op="clear">Clear</button></div>` : ''}
  <section class="card"><div class="scroll"><table class="t ktp"><thead><tr><th class="cb"><input type="checkbox" aria-label="Select all shown" data-chg="kt-all" ${nSel && nSel === cs.length ? 'checked' : ''} ${ro ? 'disabled' : ''}></th><th>Client</th><th>Owner</th><th>Type</th><th>Main KPI</th><th>Channels</th><th>Status</th><th></th></tr></thead><tbody>
  ${cs.map(row).join('') || `<tr><td colspan="8" class="empty">${F.tab === 'need' ? 'Every client is complete. Nice.' : 'No clients match'}</td></tr>`}</tbody></table></div></section>`;
};
ACT['ktp-tab'] = el => { kpiState().tab = el.dataset.k; render(); };
ACT['kt-types'] = (el, e) => { if (e) e.preventDefault(); UI.setSec = 'D'; UI.setScope = 'G'; location.hash = '#app-settings'; };

/* bulk: apply each client's own type template. Fills missing main KPIs and switches on the type's KPIs; existing targets are kept */
function ktpPlan(ids) {
  const out = []; ids.forEach(id => { const c = clientById(id); const t = S.kpiTemplates[typeIdOf(c)]; if (!t) return;
    ktLinesOf(c).forEach(l => { const add = t.kpis.filter(k => kpiApplies(k, l.ch) && !kpiCfg(l, k).on); const needMain = !ktMainOf(l); if (add.length || needMain) out.push({ c, l, t, add, needMain }); }); });
  return out;
}
let KTB = null;
ACT['ktp-bulk'] = () => {
  if (!can('Editor')) return; const F = kpiState(); const ids = [...F.sel]; const plan = ktpPlan(ids);
  KTB = { ids, why: '' };
  const nCl = new Set(plan.map(x => x.c.id)).size;
  openModal({ title: 'Apply client type template', sub: `${ids.length} client${ids.length === 1 ? '' : 's'} selected`,
    body: `<div class="stack"><p>${plan.length ? `Fills <b>${plan.length} channel${plan.length === 1 ? '' : 's'}</b> across <b>${nCl} client${nCl === 1 ? '' : 's'}</b> from each client's type. Existing targets are kept.` : 'Nothing to fill: these clients already have their type\'s KPIs and a main KPI on every channel.'}</p>
      ${plan.length ? `<ul class="bv-probs">${plan.slice(0, 8).map(x => `<li><b>${esc(x.c.name)}</b> ${esc(CHANNELS[x.l.ch].name)}: ${x.needMain ? 'main KPI ' + esc(KPIS[(x.t.main && kpiApplies(x.t.main, x.l.ch)) ? x.t.main : (x.add[0] || x.t.kpis.find(k => kpiApplies(k, x.l.ch)) || 'cpa')].name) : ''}${x.needMain && x.add.length ? ', ' : ''}${x.add.length ? 'switch on ' + x.add.map(k => KPIS[k].name).join(', ') : ''}</li>`).join('')}${plan.length > 8 ? `<li class="muted">and ${plan.length - 8} more</li>` : ''}</ul>` : ''}
      <div class="f"><label for="ktb-why">Why? <span class="muted">(required)</span></label><textarea id="ktb-why" class="in" rows="2" data-inp="ktb-why" placeholder="e.g. Rollout: setting up Priya's clients"></textarea></div></div>`,
    foot: `<button class="btn" data-close>Cancel</button><button class="btn primary" data-act="ktp-bulk-ok" ${plan.length ? '' : 'disabled'}>Apply to ${plan.length} channel${plan.length === 1 ? '' : 's'}</button>` });
};
INP['ktb-why'] = el => { if (KTB) KTB.why = el.value; };
ACT['ktp-bulk-ok'] = () => {
  if (!KTB || !can('Editor')) return;
  if (!KTB.why.trim()) { const w = $('#ktb-why'); if (w) { w.classList.add('err'); w.focus(); } return; }
  const plan = ktpPlan(KTB.ids);
  plan.forEach(({ c, l, t, add, needMain }) => {
    const cfg = S.perfCfg[l.id] = S.perfCfg[l.id] || {};
    add.forEach(k => { cfg[k] = Object.assign({}, cfg[k] || {}, { on: true }); if (cfg[k].target === undefined) cfg[k].target = null; });
    if (needMain) { const mk = (t.main && kpiApplies(t.main, l.ch)) ? t.main : t.kpis.find(k => kpiApplies(k, l.ch)); if (mk) { cfg.main = mk; cfg[mk] = Object.assign({}, cfg[mk] || {}, { on: true }); if (cfg[mk].target === undefined) cfg[mk].target = null; } }
    S.clientType = S.clientType || {}; S.clientType[c.id] = typeIdOf(c);
  });
  const nCl = new Set(plan.map(x => x.c.id)).size;
  logChange({ source: 'App', who: S.user, level: 'setting', old: `${nCl} clients`, new: `Applied client type templates to ${plan.length} channels`, status: 'applied', confirmedBy: S.user, confirmedAt: S.clock, note: KTB.why.trim() });
  KTB = null; kpiState().sel.clear(); closeAllModals(); bump(); render(); toast(`Filled ${plan.length} channels across ${nCl} clients`, 'ok', 'check');
};

/* Set up opens the panel on the first channel missing a main KPI */
ACT['kt-edit'] = (orig => el => { orig(el); if (el.dataset && el.dataset.focus === 'missing' && KD) { const c = clientById(el.dataset.id); const m = ktMissing(c)[0]; if (m) { KD.scope = m.id; kdRender(); } } })(ACT['kt-edit']);
