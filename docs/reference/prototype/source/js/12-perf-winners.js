/* ================= Performance (KPI targets) ================= */
const stateKpi = st => ({ breach: '<span class="pill crit">Alert</span>', watch: '<span class="pill warn">Watching</span>', ok: '<span class="pill ok">OK</span>', low: '<span class="pill grey">Low volume</span>', off: '<span class="pill grey nodot">Off</span>' })[st];
ROUTES.performance = () => {
  const F = UI.perfF; UI.perfSel = UI.perfSel || new Set(); UI.perfOpen = UI.perfOpen || new Set();
  if (F.am === undefined) F.am = person(S.user).am ? S.user : '';
  const allLines = Object.values(S.lines).filter(l => l.include && clientById(l.client).status !== 'Churned');
  const nOn = allLines.filter(kpisOn).length, nT = allLines.filter(hasTargets).length;
  const mode = l => !kpisOn(l) ? 'pacing' : hasTargets(l) ? 'targets' : 'baseline';
  const lines = allLines.filter(l => { const c = clientById(l.client); const pe = perfEval(l);
    return (!F.am || c.am === F.am) && (!F.client || l.client === F.client) && (!F.ch || l.ch === F.ch) && (!F.mode || (F.mode === 'alerts' ? Object.values(pe).some(x => ['breach', 'watch'].includes(x.state)) : mode(l) === F.mode)); });
  const ro = can('Editor') ? '' : 'disabled title="Editors only"';
  const smSel = (o, c, a) => sel(o, c, a).replace('class="in"', 'class="in sm"');
  const rows = [];
  let lastC = null;
  lines.forEach(l => {
    const c = clientById(l.client); const pe = perfEval(l); const md = mode(l);
    if (c.id !== lastC) { lastC = c.id; rows.push(overallRow(c, ro)); }
    const key = l.client + '|' + l.ch;
    const mainK = (S.perfCfg[l.id] || {}).main || MAIN_KPI(c);
    rows.push(`<tr class="sub"><td colspan="11"><div class="row"><input type="checkbox" aria-label="Select ${esc(c.name)} ${esc(CHANNELS[l.ch].name)}" data-chg="pk-sel" data-id="${l.id}" ${UI.perfSel.has(l.id) ? 'checked' : ''} ${ro}>
      <b><a href="#client-${c.id}">${esc(c.name)}</a></b>${chBadge(l.ch)}<span class="muted small">${esc(pname(c.am))}</span>
      ${md === 'pacing' ? '<span class="pill grey nodot">Pacing only</span>' : md === 'baseline' ? '<span class="pill violet nodot">Baseline only</span> ' + coTag('PROP') : `<span class="pill ok nodot">Targets set</span>`}
      <span class="sp"></span>${md === 'pacing' ? '' : `<span class="small">Main KPI</span>${smSel(Object.keys(pe).map(k => [k, KPIS[k].name]), mainK, `data-chg="pk-main" data-id="${l.id}" aria-label="Main KPI" ${ro}`)}
      <span class="small">Window</span>${smSel([3, 7, 14], val('windowDays', l.client, l.ch), `data-chg="pk-set" data-k="windowDays" data-t="${key}" aria-label="Window days" ${ro}`)}
      <span class="small">Days in a row</span>${smSel([1, 2, 3], val('consecDays', l.client, l.ch), `data-chg="pk-set" data-k="consecDays" data-t="${key}" aria-label="Days in a row" ${ro}`)}
      <span class="small">Min conv.</span>${smSel([5, 10, 20, 30], val('minConv', l.client, l.ch), `data-chg="pk-set" data-k="minConv" data-t="${key}" aria-label="Minimum conversions" ${ro}`)}`}</div></td></tr>`);
    if (!UI.perfOpen.has(l.id)) { const st = Object.values(pe).filter(x => x.cfg.on); rows.push(`<tr><td colspan="11" style="padding-left:40px"><div class="row"><span class="small muted">${md === 'pacing' ? 'No KPIs on' : st.length + ' KPIs on'}</span>${st.filter(x => x.state === 'breach' || x.state === 'watch').map(x => `<span class="sc ${x.state === 'breach' ? 'crit' : 'warn'}">${ic('alert')}${KPIS[x.k].name} ${x.state === 'breach' ? 'alert' : 'watching'}</span>`).join('')}<button class="btn sm ghost" data-act="pk-open" data-id="${l.id}" aria-expanded="false">${ic('chevd')}Details</button></div></td></tr>`); return; }
    rows.push(`<tr><td colspan="11" style="padding-left:40px"><button class="btn sm ghost" data-act="pk-open" data-id="${l.id}" aria-expanded="true">${ic('chevd')}Hide details</button></td></tr>`);
    if (md === 'pacing') { rows.push(`<tr><td colspan="11" class="small" style="padding-left:24px"><span class="muted">No KPIs on — this client + channel gets pacing alerts only (SOW default).</span> ${Object.entries(S.kpiTemplates).map(([id, t]) => `<button class="btn sm ghost" data-act="pk-tpl1" data-id="${l.id}" data-t="${id}"${gate('Editor')}>Apply “${esc(t.name)}”</button>`).join('')}</td></tr>`); return; }
    Object.values(pe).forEach(x => {
      const K = KPIS[x.k]; const pctK = ['ctr', 'cvr', 'islost'].includes(x.k);
      const tv = x.cfg.target == null ? '' : pctK ? round(x.cfg.target * 100, 2) : round(x.cfg.target, 2);
      rows.push(`<tr class="${x.cfg.on ? '' : 'off'}"><td style="padding-left:24px" class="nowrap">${K.name}${x.k === mainK ? ' <span class="tag sow">Main</span>' : ''}<div class="xs muted">${K.worse === 'higher' ? 'higher is worse' : 'lower is worse'}</div></td>
        <td>${sw(x.cfg.on, `data-chg="pk-on" data-id="${l.id}" data-k="${x.k}" aria-label="${K.name} alert on/off" ${ro}`)}</td>
        <td class="nowrap">${!x.cfg.on ? '<span class="muted">—</span>' : x.cfg.target == null ? `<span class="pill violet nodot">Baseline only</span> <button class="btn sm ghost" data-act="pk-addt" data-id="${l.id}" data-k="${x.k}"${gate('Editor')}>Add target</button>` : `<input class="in sm money" style="width:86px" value="${tv}" data-chg="pk-t" data-id="${l.id}" data-k="${x.k}" aria-label="${K.name} target" ${ro}><span class="xs muted">${pctK ? '%' : x.k === 'roas' ? '×' : ''}</span> <button class="btn sm icon ghost" data-act="pk-rmt" data-id="${l.id}" data-k="${x.k}" aria-label="Remove target (baseline only)" title="Remove target — baseline only"${gate('Editor')}>${ic('x')}</button>`}</td>
        <td>${smSel([10, 15, 20, 25, 30, 40].map(v => [v, v + '%']), x.cfg.threshold, `data-chg="pk-thr" data-id="${l.id}" data-k="${x.k}" aria-label="${K.name} threshold" ${ro} ${x.cfg.on ? '' : 'disabled'}`)}</td>
        <td>${x.cfg.target == null ? '<span class="small muted">Prior-weeks avg</span>' : smSel(SDK.perfCompare.opts, x.cfg.compare, `data-chg="pk-cmp" data-id="${l.id}" data-k="${x.k}" aria-label="${K.name} compare to" ${ro} ${x.cfg.on ? '' : 'disabled'}`)}</td>
        <td class="num">${K.fmt(x.cur)}</td><td class="num">${K.fmt(x.baseline)}</td>
        <td class="num" style="color:${x.cfg.target != null && x.vsT > x.cfg.threshold / 100 ? 'var(--crit-ink)' : 'inherit'}">${x.cfg.target == null ? '<span class="muted">—</span>' : fmtPct(x.vsT, 0, true)}</td><td class="num" style="color:${x.vsB > x.cfg.threshold / 100 ? 'var(--crit-ink)' : 'inherit'}">${fmtPct(x.vsB, 0, true)}</td>
        <td class="num xs muted">${['ctr', 'cpm', 'cpc', 'freq', 'islost'].includes(x.k) ? fmtNum(x.impr) + ' impr' : fmtNum(x.vol) + ' conv'}</td><td>${stateKpi(x.state)}${x.state === 'breach' || x.state === 'watch' ? `<div class="xs muted">${x.days.filter(d => d.breach).length} of ${x.N} days</div>` : ''}</td></tr>`);
    });
  });
  const nSel = UI.perfSel.size;
  return `${pageHead('KPI targets', 'Alert when a KPI is more than the threshold worse than its target or 4-week average, N days in a row.', gateHint('Editor'))}
  <div class="grid2 wl" style="margin-bottom:14px"><div class="card card-b"><div class="row"><b>Setup progress</b><span class="sp"></span><span class="small"><b>${nOn}</b> of ${allLines.length} client-channels have KPIs on · <b>${nT}</b> with targets</span></div>
    <div class="alloc" style="margin-top:10px;height:10px" role="img" aria-label="${nT} with targets, ${nOn - nT} baseline only, ${allLines.length - nOn} pacing only"><span style="width:${nT / allLines.length * 100}%;background:var(--ok)"></span><span style="width:${(nOn - nT) / allLines.length * 100}%;background:var(--violet-ink)"></span></div>
    <div class="legend" style="margin-top:8px"><span><i style="background:var(--ok)"></i>Targets set ${nT}</span><span><i style="background:var(--violet-ink)"></i>Baseline only ${nOn - nT} ${coTag('PROP')}</span><span><i style="background:var(--surface-3)"></i>Pacing only ${allLines.length - nOn} (SOW)</span></div></div>
    <div class="card card-b small" style="display:grid;gap:6px;align-content:start"><div><b>Baseline only</b> ${coTag('PROP')} ${qm('A KPI can be on with no target. It then alerts only when it drifts more than the threshold vs its own previous-4-weeks average.')}</div><div><b>KPI templates</b> ${coTag('PROP')} ${qm('Switch a set of KPIs on in one go; edit templates in Settings → Performance alerts.')}</div><div class="muted">Higher is worse for CPA, CPM, CPC, IS lost, frequency ${qm('IS lost: Google & Microsoft only. Frequency: Meta, LinkedIn, Pinterest, Reddit.')}</div></div></div>
  <section class="card"><div class="filters">
    ${sel([['', 'All AMs']].concat(S.people.filter(p => p.am).map(p => [p.id, p.name])), F.am, 'data-chg="perf-f" data-k="am" aria-label="Account manager"')}
    ${sel([['', 'All clients']].concat(S.clients.filter(c => !F.am || c.am === F.am).map(c => [c.id, c.name])), F.client, 'data-chg="perf-f" data-k="client" aria-label="Client"')}
    ${sel([['', 'All channels']].concat(CH_KEYS.map(k => [k, CHANNELS[k].name])), F.ch, 'data-chg="perf-f" data-k="ch" aria-label="Channel"')}
    ${sel([['', 'All setups'], ['alerts', 'Alerts & watching'], ['targets', 'Targets set'], ['baseline', 'Baseline only'], ['pacing', 'Pacing only']], F.mode, 'data-chg="perf-f" data-k="mode" aria-label="Setup"')}
    <span class="sp"></span><button class="btn sm ghost" data-act="pk-openall">${lines.every(l => UI.perfOpen.has(l.id)) ? 'Collapse all' : 'Expand all'}</button><span class="muted small">${lines.length} client × channel lines</span></div>
    <div class="filters" style="background:var(--surface-2)" role="group" aria-label="Bulk actions"><label class="row small"><input type="checkbox" data-chg="pk-selall" ${nSel && lines.every(l => UI.perfSel.has(l.id)) ? 'checked' : ''} ${ro}> Select all shown</label><span class="small"><b>${nSel}</b> selected</span>
      ${sel(Object.entries(S.kpiTemplates).map(([id, t]) => [id, 'Template: ' + t.name + ' (' + t.kpis.map(k => KPIS[k].name).join(', ') + ')']), UI.perfTpl || 'lead', 'data-chg="pk-tplsel" aria-label="KPI template" ' + ro)} ${coTag('PROP')}
      <label class="row small"><input type="checkbox" data-chg="pk-tplt" ${UI.perfTplT ? 'checked' : ''} ${ro}> with suggested targets</label>
      <button class="btn sm primary" data-act="pk-bulk" data-op="tpl" ${nSel && can('Editor') ? '' : 'disabled'}>Apply template</button><button class="btn sm" data-act="pk-bulk" data-op="off" ${nSel && can('Editor') ? '' : 'disabled'}>Set pacing only</button><button class="btn sm ghost" data-act="pk-bulk" data-op="clear" ${nSel ? '' : 'disabled'}>Clear selection</button></div>
    <div class="scroll"><table class="t"><thead><tr><th>KPI</th><th>Alert</th><th>Target</th><th>Threshold</th><th>Compare to</th><th class="num">Current (7d)</th><th class="num">4-wk avg</th><th class="num">vs target</th><th class="num">vs 4-wk</th><th class="num">Volume</th><th>State</th></tr></thead><tbody>${rows.join('') || '<tr><td colspan="11" class="empty">Nothing to show</td></tr>'}</tbody></table></div></section>`;
};
function overallRow(c, ro) {
  const ov = overallEval(c); const ks = boardKpis();
  const tg = (S.overallTargets || {})[c.id] || {};
  return `<tr class="ov-row"><td colspan="11"><div class="row" style="gap:14px"><b class="nowrap">${esc(c.name)}</b><span class="pill info nodot">Overall · all channels</span>${coTag()}${qm('Client-level targets compared with blended figures across all channels (last 7 days). Conversions add up each platform’s own reported conversions, so a conversion credited by two platforms can count twice.')}
    ${ks.map(k => { const o = ov[k]; if (o.na) return `<span class="ov-k muted">${esc(KPIS[k].name)} —</span>`; const pctK = ['ctr', 'cvr'].includes(k); const tv = tg[k] == null ? '' : pctK ? round(tg[k] * 100, 2) : tg[k];
      return `<span class="ov-k ${o.state === 'breach' ? 'kc-b' : o.state === 'watch' ? 'kc-w' : ''}"><span class="small">${esc(KPIS[k].name)}</span> <b class="tnum">${KPIS[k].fmt(o.cur)}</b> <span class="small muted">target</span> <input class="in sm money" style="width:74px" value="${tv}" placeholder="none" data-chg="ov-t" data-id="${c.id}" data-k="${k}" aria-label="${esc(c.name)} overall ${esc(KPIS[k].name)} target" ${ro}><span class="xs muted">${pctK ? '%' : k === 'roas' ? '×' : k === 'conv' ? '/7d' : ''}</span></span>`; }).join('')}</div></td></tr>`;
}
CHG['ov-t'] = el => {
  const c = clientById(el.dataset.id); const k = el.dataset.k; S.overallTargets = S.overallTargets || {}; const t = S.overallTargets[c.id] = S.overallTargets[c.id] || {};
  const old = t[k]; let v = el.value.trim() === '' ? null : parseMoney(el.value); if (v != null && ['ctr', 'cvr'].includes(k)) v = v / 100;
  if (v == null) delete t[k]; else t[k] = v;
  logChange({ source: 'App', who: S.user, client: c.id, level: 'setting', old: old == null ? 'no overall target' : KPIS[k].fmt(old), new: v == null ? 'no overall target' : KPIS[k].fmt(v), status: 'applied', confirmedBy: S.user, confirmedAt: S.clock, note: 'Overall ' + KPIS[k].name + ' target (client level)' });
  bump(); render(); toast('Overall ' + esc(KPIS[k].name) + ' target saved · ' + esc(c.name));
};
ACT['pk-openall'] = () => { const ls = $$('[data-act="pk-open"]').map(b => b.dataset.id); const all = ls.every(id => UI.perfOpen.has(id) ) && !$$('[data-act="pk-open"][aria-expanded="false"]').length; $$('[data-act="pk-open"]').forEach(b => all ? UI.perfOpen.delete(b.dataset.id) : UI.perfOpen.add(b.dataset.id)); render(); };
ACT['pk-open'] = el => { const id = el.dataset.id; UI.perfOpen.has(id) ? UI.perfOpen.delete(id) : UI.perfOpen.add(id); render(); };
CHG['pk-sel'] = el => { el.checked ? UI.perfSel.add(el.dataset.id) : UI.perfSel.delete(el.dataset.id); render(); };
CHG['pk-selall'] = el => { $$('[data-chg="pk-sel"]').forEach(x => el.checked ? UI.perfSel.add(x.dataset.id) : UI.perfSel.delete(x.dataset.id)); render(); };
CHG['pk-tplsel'] = el => { UI.perfTpl = el.value; };
CHG['pk-tplt'] = el => { UI.perfTplT = el.checked; };
ACT['pk-bulk'] = el => {
  const op = el.dataset.op; const ids = [...UI.perfSel];
  if (op === 'clear') { UI.perfSel.clear(); return render(); }
  const tid = UI.perfTpl || 'lead';
  ids.forEach(id => { const l = S.lines[id]; if (op === 'tpl') applyTemplate(l, tid, !!UI.perfTplT); else S.perfCfg[id] = Object.fromEntries(KPI_KEYS.map(k => [k, { on: false }])); });
  logChange({ source: 'App', who: S.user, level: 'setting', old: ids.length + ' client-channels', new: op === 'tpl' ? 'Applied KPI template “' + S.kpiTemplates[tid].name + '”' + (UI.perfTplT ? ' with suggested targets' : ' (baseline only)') : 'Set to pacing only (KPIs off)', status: 'applied', confirmedBy: S.user, confirmedAt: S.clock, note: ids.map(id => clientById(S.lines[id].client).name + ' · ' + CHANNELS[S.lines[id].ch].name).join(', ') });
  UI.perfSel.clear(); bump(); render(); toast(op === 'tpl' ? `Applied “${esc(S.kpiTemplates[tid].name)}” to ${ids.length} client-channel${ids.length > 1 ? 's' : ''}` : `${ids.length} set to pacing only`);
};
ACT['pk-tpl1'] = el => { const l = S.lines[el.dataset.id]; applyTemplate(l, el.dataset.t, false); logChange({ source: 'App', who: S.user, client: l.client, ch: l.ch, level: 'setting', old: 'Pacing only', new: 'KPI template “' + S.kpiTemplates[el.dataset.t].name + '” (baseline only)', status: 'applied', confirmedBy: S.user, confirmedAt: S.clock }); bump(); render(); toast('Template applied'); };
ACT['pk-addt'] = el => { const l = S.lines[el.dataset.id]; perfSet(l, el.dataset.k, 'target', l.targets[el.dataset.k], 'target added'); };
ACT['pk-rmt'] = el => { const l = S.lines[el.dataset.id]; perfSet(l, el.dataset.k, 'target', null, 'target removed — baseline only'); };
const perfSet = (l, k, prop, v, label) => { const o = S.perfCfg[l.id] = S.perfCfg[l.id] || {}; const old = (o[k] || {})[prop]; o[k] = Object.assign({}, o[k], { [prop]: v }); if (prop === 'target' && v === null) o[k].target = null;
  logChange({ source: 'App', who: S.user, client: l.client, ch: l.ch, level: 'setting', old: old === undefined ? 'default' : old === null ? 'baseline only' : String(typeof old === 'number' ? round(old, 4) : old), new: v === null ? 'baseline only' : String(typeof v === 'number' ? round(v, 4) : v), status: 'applied', confirmedBy: S.user, confirmedAt: S.clock, note: KPIS[k] ? KPIS[k].name + ' ' + label : label }); bump(); render(); toast('Saved · ' + esc(clientById(l.client).name) + ' · ' + esc(CHANNELS[l.ch].name)); };
CHG['perf-f'] = el => { UI.perfF[el.dataset.k] = el.value; render(); };
CHG['perf-only'] = el => { UI.perfF.only = el.checked; render(); };
CHG['pk-on'] = el => perfSet(S.lines[el.dataset.id], el.dataset.k, 'on', el.checked, 'alert on/off');
CHG['pk-t'] = el => { const k = el.dataset.k; let v = parseMoney(el.value); if (['ctr', 'cvr', 'islost'].includes(k)) v = v / 100; perfSet(S.lines[el.dataset.id], k, 'target', v, 'target'); };
CHG['pk-thr'] = el => perfSet(S.lines[el.dataset.id], el.dataset.k, 'threshold', +el.value, 'threshold %');
CHG['pk-cmp'] = el => perfSet(S.lines[el.dataset.id], el.dataset.k, 'compare', el.value, 'compare to');
CHG['pk-main'] = el => { const l = S.lines[el.dataset.id]; S.perfCfg[l.id] = S.perfCfg[l.id] || {}; S.perfCfg[l.id].main = el.value; logChange({ source: 'App', who: S.user, client: l.client, ch: l.ch, level: 'setting', old: '—', new: 'Main KPI ' + KPIS[el.value].name, status: 'applied', confirmedBy: S.user, confirmedAt: S.clock }); bump(); render(); };
CHG['pk-set'] = el => { setSetting('CC', el.dataset.t, el.dataset.k, +el.value); render(); toast('Saved'); };

/* ================= Winners ================= */
ROUTES.winners = () => {
  const F = UI.winF; const scan = winScan(); const all = scan.list;
  S.winOutcome = S.winOutcome || {};
  const list = all.filter(w => (!F.client || w.client.id === F.client) && (!F.level || w.lvl === +F.level));
  const byClient = {}; all.forEach(w => { byClient[w.client.id] = (byClient[w.client.id] || 0) + 1; });
  const byLvl = [0, 1, 2].map(l => all.filter(w => w.lvl === l).length);
  const outc = val('winOutcomes');
  const kfmt = w => KPIS[w.kpi].fmt(w.value);
  return `${EMBED ? `<div class="row" style="margin-bottom:12px"><span class="small muted">Last scan Mon 7 Dec · 23 Nov – 6 Dec · beats peers by &gt;${val('winUplift')}%</span>${coTag()}${qm('Campaigns vs the client channel average; ad sets vs other ad sets in the campaign; ads vs other ads in the ad set. Brand campaigns excluded. Minimums: campaigns & ad sets ' + val('winMinConv') + ' conv or $' + val('winMinSpend') + '; ads ' + val('winAdMinConv') + ' conv or $' + val('winAdMinSpend') + '.')}<span class="sp"></span><a class="btn sm ghost" href="#app-settings" data-act="win-settings">Scan rules</a></div>` : pageHead('Winners', `Monday scan · last run <b>Mon 7 Dec, 6:20 am</b> · last ${val('winLookback')} days (23 Nov – 6 Dec) · main KPI beats its peer group by more than ${val('winUplift')}%`, `${coTag()}<a class="btn" href="#slack">${ic('slack')}See in AM threads</a>`)}
  ${EMBED ? '' : `<div class="note" style="margin-bottom:14px">${ic('info')}<span><b>Scan rules</b> ${coTag()} — campaigns vs the client’s channel average; ad sets / ad groups vs other ad sets in the same campaign; ads vs other ads in the same ad set. Brand campaigns excluded (name contains “${esc(val('winBrandKw'))}”). Minimum volume: campaigns &amp; ad sets ≥ ${val('winMinConv')} conversions or ≥ ${fmtMoney(val('winMinSpend'))}; ads ≥ ${val('winAdMinConv')} conversions or ≥ ${fmtMoney(val('winAdMinSpend'))}. <a href="#app-settings" data-act="win-settings">Edit in Settings → Winners</a></span></div>`}
  <div class="kpis">
    <div class="kpi ok"><div class="l">${ic('trophy')} Winners</div><div class="v">${all.length}</div><div class="d">across ${Object.keys(byClient).length} clients</div></div>
    <div class="kpi"><div class="l">By level</div><div class="v" style="font-size:18px">${byLvl[0]} · ${byLvl[1]} · ${byLvl[2]}</div><div class="d">campaign · ad set · ad</div></div>
    <div class="kpi"><div class="l">Not enough volume</div><div class="v">${scan.near.length}</div><div class="d">beat their peers but below minimum — no winner</div></div>
    <div class="kpi"><div class="l muted">Excluded: brand</div><div class="v muted">${scan.excluded.length}</div><div class="d">campaigns left out of the scan</div></div>
  </div>
  <section class="card"><div class="filters">${sel([['', 'All clients']].concat(Object.keys(byClient).map(id => [id, clientById(id).name])), F.client, 'data-chg="win-f" data-k="client" aria-label="Client"')}
    ${sel([['', 'All levels'], ['0', 'Campaign'], ['1', 'Ad set / ad group'], ['2', 'Ad']], F.level, 'data-chg="win-f" data-k="level" aria-label="Level"')}<span class="sp"></span><span class="muted small">${list.length} winners · <span title="${esc(scan.excluded.map(e => e.client.name + ' · ' + e.node.name).join(', '))}">Excluded: brand ${scan.excluded.length}</span> · next scan Mon 14 Dec</span></div>
    <div class="scroll"><table class="t"><thead><tr><th>Client</th><th>Channel</th><th>Level</th><th>Item</th><th>Compared against</th><th>Main KPI</th><th class="num">Item</th><th class="num">Peer avg</th><th class="num">Uplift</th><th class="num">Volume</th>${outc ? `<th>Outcome ${coTag('NTH')}</th>` : ''}</tr></thead><tbody>
    ${list.map(w => { const o = S.winOutcome[w.node.id]; return `<tr><td class="first nowrap"><a href="#client-${w.client.id}">${esc(w.client.name)}</a><div class="xs muted">${esc(pname(w.client.am))}</div></td><td>${chBadge(w.line.ch)}</td><td class="nowrap">${esc(w.level)}</td>
      <td style="min-width:200px"><span class="win">★</span> <b>${esc(w.node.name)}</b>${w.path.length > 1 ? `<div class="xs muted">${esc(w.path.slice(0, -1).join(' › '))}</div>` : ''}</td>
      <td class="small" style="min-width:180px">${esc(w.peer)}</td><td>${KPIS[w.kpi].name}</td>
      <td class="num b">${kfmt(w)}</td><td class="num">${KPIS[w.kpi].fmt(w.avg)}</td><td class="num" style="color:var(--ok-ink);font-weight:700">+${fmtPct(w.uplift, 0)}</td><td class="num">${fmtNum(w.conv)} conv<div class="xs muted">${fmtMoney(w.spend)}</div></td>
      ${outc ? `<td class="nowrap">${o ? `<span class="pill ${o === 'Scaled' ? 'ok' : o === 'Ignore' ? 'grey' : 'info'} nodot">${o}</span> <button class="btn sm ghost" data-act="win-out" data-id="${w.node.id}" data-o=""${gate('Editor')}>Undo</button>` : ['Scaled', 'Not now', 'Ignore'].map(x => `<button class="btn sm ${x === 'Scaled' ? '' : 'ghost'}" data-act="win-out" data-id="${w.node.id}" data-o="${x}"${gate('Editor')}>${x}</button>`).join(' ')}</td>` : ''}</tr>`; }).join('') || '<tr><td colspan="11" class="empty">No winners match</td></tr>'}
    </tbody></table></div></section>
  <section class="card" style="margin-top:16px"><div class="card-h"><h3>Not enough volume – no winner</h3><span class="muted small">beat their peer group by more than ${val('winUplift')}% but below the minimum volume for their level</span></div>
    <div class="scroll"><table class="t"><thead><tr><th>Client</th><th>Level</th><th>Item</th><th>Compared against</th><th class="num">Uplift</th><th class="num">Volume</th><th>Needed</th></tr></thead><tbody>
    ${scan.near.slice(0, 12).map(w => `<tr><td class="nowrap">${esc(w.client.name)} <span class="muted xs">${esc(CHANNELS[w.line.ch].name)}</span></td><td class="nowrap">${esc(w.level)}</td><td>${esc(w.node.name)}${w.path.length > 1 ? `<div class="xs muted">${esc(w.path.slice(0, -1).join(' › '))}</div>` : ''}</td><td class="small">${esc(w.peer)}</td><td class="num">+${fmtPct(w.uplift, 0)}</td><td class="num">${fmtNum(w.conv)} conv · ${fmtMoney(w.spend)}</td><td class="small muted">≥ ${w.min[0]} conv or ≥ ${fmtMoney(w.min[1])}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">None this week</td></tr>'}
    </tbody></table></div></section>
  ${EMBED ? '' : `<div class="note" style="margin-top:12px">${ic('info')}<span>Winners show as a badge on the client’s campaign tree and are posted in each AM’s Slack thread on Mondays. Uplift for CPA = how much lower than the peer average; for ROAS = how much higher. ${outc ? 'Outcome buttons are a nice-to-have: they record what the AM did with each winner.' : ''}</span></div>`}`;
};
CHG['win-f'] = el => { UI.winF[el.dataset.k] = el.value; render(); };
ACT['win-settings'] = () => { UI.setSec = 'E'; UI.setScope = 'G'; location.hash = '#app-settings'; };
ACT['win-out'] = el => { S.winOutcome = S.winOutcome || {}; const o = el.dataset.o; if (o) S.winOutcome[el.dataset.id] = o; else delete S.winOutcome[el.dataset.id];
  const w = winners().find(x => x.node.id === el.dataset.id);
  logChange({ source: 'App', who: S.user, client: w ? w.client.id : null, ch: w ? w.line.ch : null, level: 'setting', old: '—', new: (o ? 'Winner outcome: ' + o : 'Winner outcome cleared') + (w ? ' · ' + w.node.name : ''), status: 'applied', confirmedBy: S.user, confirmedAt: S.clock, note: 'Outcome tracking (nice to have)' });
  render(); toast(o ? 'Marked “' + esc(o) + '”' : 'Outcome cleared'); };
