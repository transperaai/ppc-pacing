/* ================= Settings (layered: global → band → client → client+channel) ================= */
const SCOPE_NAME = { G: 'Global', B: 'Size band', C: 'Client', CC: 'Client + channel' };
function scopeTarget() {
  const sc = UI.setScope;
  if (sc === 'B') return UI.setTarget && S.bands.some(b => b.id === UI.setTarget) ? UI.setTarget : 'L';
  if (sc === 'C') return clientById(UI.setTarget) ? UI.setTarget : 'atlas';
  if (sc === 'CC') return UI.setTarget && S.lines[UI.setTarget.replace('|', '-')] ? UI.setTarget : 'bloom|meta';
  return null;
}
ROUTES['app-settings'] = () => {
  if (!can('Admin')) return pageHead('Settings', 'Thresholds, routing, Slack, HubSpot, AI and protections') + lockScreen('Admin');
  const sec = UI.setSec; const sc = UI.setScope; const tg = scopeTarget();
  const defs = SD.filter(d => d.s === sec);
  const secMeta = SECTIONS.find(x => x.k === sec);
  const scopeTargets = sc === 'B' ? sel(S.bands.map(b => [b.id, b.name + ' band']), tg, 'data-chg="set-tg" aria-label="Band"')
    : sc === 'C' ? sel(S.clients.map(c => [c.id, c.name + ' · ' + bandName(bandOf(c))]), tg, 'data-chg="set-tg" aria-label="Client"')
    : sc === 'CC' ? sel(Object.values(S.lines).map(l => [l.client + '|' + l.ch, clientById(l.client).name + ' · ' + CHANNELS[l.ch].name]), tg, 'data-chg="set-tg" aria-label="Client and channel"') : '';
  const hist = S.changelog.filter(e => e.level === 'setting' && e.setting && SDK[e.setting.key] && SDK[e.setting.key].s === sec).sort((a, b) => b.ts - a.ts);
  return `${pageHead('Settings', 'Every setting shows its default, current value, scope and where the value comes from. Every change is logged and can be restored in one click.', `<span class="legend"><span>${coTag('SOW')}</span><span>${coTag('CO')}</span><span>${coTag('PROP')}</span><span>${coTag('NTH')}</span></span>`)}
  <div class="set-wrap"><nav class="set-nav" aria-label="Settings sections">${SECTIONS.map(x => `<button data-act="set-sec" data-k="${x.k}" aria-current="${x.k === sec}"><span class="k">${x.k}</span>${esc(x.name)}${x.tag ? ' <span class="tag co" style="margin-left:auto;height:16px;font-size:9.5px">CO</span>' : ''}</button>`).join('')}</nav>
  <div class="stack">
    <section class="card"><div class="card-h"><h2>${sec}. ${esc(secMeta.name)}</h2>${secMeta.tag ? coTag(secMeta.tag) : ''}<span class="sp"></span><span class="muted small">${secMeta.role === 'Editor' ? 'Editors and Admins' : 'Admins'}</span></div>
      <div class="scope-bar"><span class="lbl">Editing scope</span><div class="seg" role="group" aria-label="Scope">${['G', 'B', 'C', 'CC'].map(x => `<button data-act="set-scope" data-k="${x}" aria-pressed="${sc === x}">${SCOPE_NAME[x]}</button>`).join('')}</div>${scopeTargets}
        <span class="muted small">Global default → size band → client → client + channel. ${coTag()}</span></div>
      <div>${defs.map(d => settingRow(d, sc, tg)).join('')}</div></section>
    <section class="card"><div class="card-h"><h3>History · ${esc(secMeta.name)}</h3><span class="muted small">${hist.length} changes</span></div>${hist.length ? changeTable(hist, false) : '<div class="empty">No changes in this section yet</div>'}</section>
  </div></div>`;
};
function settingRow(d, sc, tg) {
  const applies = d.scopes.includes(sc);
  const scopeChips = d.scopes.map(x => `<span class="pill ${x === sc ? 'info' : 'grey'} nodot" style="height:18px;font-size:10.5px" title="${SCOPE_NAME[x]}">${x}</span>`).join('');
  const meta = `<div class="meta">${coTag(d.tag)}${scopeChips}${d.def != null && !['routing', 'bands', 'hsmap', 'hsconn', 'link', 'kpitpl', 'clienttypes', 'textarea'].includes(d.type) ? `<span>Default: <b>${esc(fmtSetting(d.k, d.def))}</b></span>` : ''}${d.help ? `<span>${esc(d.help)}</span>` : ''}</div>`;
  if (['routing', 'bands', 'hsmap', 'kpitpl', 'clienttypes'].includes(d.type)) return `<div class="srow" style="grid-template-columns:minmax(0,1fr)"><div><div class="nm">${esc(d.label)}</div>${meta}</div><div>${special(d)}</div></div>`;
  if (d.type === 'link') return `<div class="srow"><div><div class="nm">${esc(d.label)}</div>${meta}</div><div class="from">Managed on its own screen</div><div class="ctl"><a class="btn sm" href="${d.to}">Open ${ic('chev')}</a></div></div>`;
  if (d.type === 'hsconn') return `<div class="srow"><div><div class="nm">${esc(d.label)}</div>${meta}</div><div class="from">${S.hubspot.connected ? '<span class="status-dot"></span>Connected · portal 4410982 · private app token' : '<span class="status-dot crit"></span>Disconnected'}<div class="xs">Last sync ${fmtDT(S.hubspot.lastSync)} · ${S.hubspot.failures} failure${S.hubspot.failures === 1 ? '' : 's'}</div></div><div class="ctl"><button class="btn sm" data-act="hs-test">Test connection</button><button class="btn sm ${S.hubspot.connected ? 'danger-o' : 'primary'}" data-act="hs-conn">${S.hubspot.connected ? 'Disconnect' : 'Connect'}</button></div></div>`;
  const effTarget = sc === 'G' ? null : tg;
  const scEff = applies ? sc : 'G';
  const own = applies ? (d.k === 'testMode' ? S.testMode : rawAt(scEff, scEff === 'G' ? null : effTarget, d.k)) : rawAt('G', null, d.k);
  const inh = scEff === 'G' ? { v: d.def, from: 'Default' } : inheritedFor(scEff, effTarget, d.k);
  const cur = d.k === 'testMode' ? S.testMode : own !== undefined ? own : inh.v;
  const fromTxt = !applies ? `${SCOPE_NAME[sc]} override not available — ${d.scopes.map(x => SCOPE_NAME[x]).join(' / ')} only` : d.k === 'testMode' ? (S.testMode ? 'On' : 'Off') : own !== undefined ? (scEff === 'G' ? (JSON.stringify(own) === JSON.stringify(d.def) ? 'Set globally (same as default)' : 'Changed from default') : 'Overridden at this ' + SCOPE_NAME[scEff].toLowerCase()) : 'Inherited from ' + inh.from;
  const dis = !applies || d.readonly ? 'disabled' : '';
  const a = `data-chg="set" data-k="${d.k}" aria-label="${esc(d.label)}" ${dis}`;
  let ctl;
  switch (d.type) {
    case 'bool': ctl = sw(!!cur, a); break;
    case 'number': ctl = `<input class="in sm" type="number" value="${esc(cur)}" ${a} style="width:90px">${d.unit ? `<span class="small muted">${esc(d.unit)}</span>` : ''}`; break;
    case 'pct': ctl = `<input class="in sm" type="number" value="${esc(cur)}" ${a} style="width:80px"><span class="small muted">%${d.unit && d.unit !== '%' ? ' ' + esc(d.unit.replace('% ', '')) : ''}</span>`; break;
    case 'money': ctl = `<div class="money-w"><input class="in sm money" inputmode="decimal" value="${esc(cur)}" ${a} style="width:110px"></div>${d.unit ? `<span class="small muted">${esc(d.unit)}</span>` : ''}`; break;
    case 'time': ctl = `<input class="in sm" type="time" value="${esc(cur)}" ${a} style="width:120px">`; break;
    case 'text': ctl = `<input class="in sm" value="${esc(cur)}" ${a} style="width:200px">`; break;
    case 'textarea': ctl = `<textarea class="in" rows="4" ${a} style="width:100%;min-width:240px">${esc(cur)}</textarea>`; break;
    case 'select': ctl = sel(d.opts, cur, a).replace('class="in"', 'class="in sm"'); break;
    case 'channels': ctl = `<div class="row" style="gap:4px">${CH_KEYS.map(k => `<label class="chip" style="cursor:pointer"><input type="checkbox" data-chg="set-multi" data-k="${d.k}" data-v="${k}" ${cur.includes(k) ? 'checked' : ''} ${dis}> ${esc(CHANNELS[k].name)}</label>`).join('')}</div>`; break;
    case 'multi': ctl = `<div class="row" style="gap:4px">${d.opts.map(o => `<label class="chip" style="cursor:pointer"><input type="checkbox" data-chg="set-multi" data-k="${d.k}" data-v="${esc(o)}" ${cur.includes(o) ? 'checked' : ''} ${dis}> ${esc(o)}</label>`).join('')}</div>`; break;
    case 'people': ctl = `<div class="row" style="gap:4px">${S.people.filter(p => p.active).map(p => `<label class="chip" style="cursor:pointer"><input type="checkbox" data-chg="set-multi" data-k="${d.k}" data-v="${p.id}" ${cur.includes(p.id) ? 'checked' : ''} ${dis}> ${esc(p.name)}</label>`).join('')}</div>`; break;
    default: ctl = esc(String(cur));
  }
  const canReset = applies && d.k !== 'testMode' && own !== undefined && !d.readonly;
  const wide = ['channels', 'multi', 'people', 'textarea'].includes(d.type);
  return `<div class="srow" ${wide ? 'style="grid-template-columns:minmax(0,1fr)"' : ''}><div><div class="nm">${esc(d.label)}</div>${meta}</div>
    <div class="from ${own !== undefined && applies && scEff !== 'G' ? 'ov' : ''}">${esc(fromTxt)}${applies && own !== undefined && scEff !== 'G' ? `<div class="xs muted">Inherited would be ${esc(fmtSetting(d.k, inh.v))} (${esc(inh.from)})</div>` : ''}</div>
    <div class="ctl">${ctl}${canReset ? `<button class="btn sm ghost" data-act="set-reset" data-k="${d.k}" title="${scEff === 'G' ? 'Reset to default' : 'Remove override — inherit'}">${ic('restore')}${scEff === 'G' ? 'Default' : 'Inherit'}</button>` : ''}</div></div>`;
}
function special(d) {
  if (d.type === 'routing') {
    const types = Object.keys(S.routing);
    return `<div class="scroll"><table class="t"><thead><tr><th>Alert type</th><th>Delivery</th><th>Tag AM</th><th>Post to</th></tr></thead><tbody>${types.map(t => { const r = S.routing[t]; return `<tr><td class="nowrap b">${esc((ALERT_TYPES[t] || {}).name || t)}</td>
      <td>${sel([['immediate', 'Immediate'], ['summary', '9:00 summary'], ['dashboard', 'Dashboard only'], ['off', 'Off']], r.mode, `data-chg="route" data-t="${t}" data-k="mode" aria-label="Delivery for ${esc(t)}"`).replace('class="in"', 'class="in sm"')}</td>
      <td>${sw(r.tag, `data-chg="route" data-t="${t}" data-k="tag" aria-label="Tag AM for ${esc(t)}"`)}</td>
      <td>${sel([['pacing', val('pacingChannel')], ['budget', val('budgetChannel')]], r.channel, `data-chg="route" data-t="${t}" data-k="channel" aria-label="Channel for ${esc(t)}"`).replace('class="in"', 'class="in sm"')}</td></tr>`; }).join('')}</tbody></table></div>
      <div class="note" style="margin-top:8px">${ic('info')}<span>Agreed: immediate messages only for critical overspend, spend stopped, no data, spend with no budget, pending budget change and budget out of sync. Everything else goes to the 9:00 summary. Confirmed budget changes appear as a line in the summary.</span></div>`;
  }
  if (d.type === 'bands') {
    return `<div class="row" style="margin-bottom:8px">${sw(S.bandAuto, 'data-chg="band-auto" aria-label="Auto-assign bands from total"', 'Auto-assign band from client monthly total (manual override per client on Clients)')}</div>
    <div class="scroll"><table class="t"><thead><tr><th>Band</th><th>Name</th><th class="num">Min / month</th><th class="num">Max / month</th><th>Big change %</th><th>Big change $ floor</th><th>Pacing overrides</th><th class="num">Clients</th></tr></thead><tbody>
    ${S.bands.map((b, i) => `<tr><td><span class="kbd">${b.id}</span></td><td><input class="in sm" value="${esc(b.name)}" data-chg="band" data-i="${i}" data-k="name" aria-label="Band name" style="width:110px"></td>
      <td class="num"><div class="money-w"><input class="in sm money" value="${b.min}" data-chg="band" data-i="${i}" data-k="min" aria-label="${esc(b.name)} minimum" style="width:100px" ${i === 0 ? 'disabled' : ''}></div></td>
      <td class="num">${b.max == null ? '<span class="muted">no max</span>' : `<div class="money-w"><input class="in sm money" value="${b.max}" data-chg="band" data-i="${i}" data-k="max" aria-label="${esc(b.name)} maximum" style="width:100px"></div>`}</td>
      <td><input class="in sm" type="number" value="${rawAt('B', b.id, 'bigJumpPct') ?? val('bigJumpPct')}" data-chg="band-set" data-b="${b.id}" data-k="bigJumpPct" aria-label="${esc(b.name)} big change percent" style="width:70px"> %</td>
      <td><div class="money-w"><input class="in sm money" value="${rawAt('B', b.id, 'bigJumpFloor') ?? val('bigJumpFloor')}" data-chg="band-set" data-b="${b.id}" data-k="bigJumpFloor" aria-label="${esc(b.name)} dollar floor" style="width:90px"></div></td>
      <td class="small">${['onLower', 'onUpper', 'underTo', 'overTo'].filter(k => rawAt('B', b.id, k) !== undefined).map(k => esc(SDK[k].label) + ' ' + fmtSetting(k, rawAt('B', b.id, k))).join('<br>') || '<span class="muted">none</span>'} <button class="btn sm ghost" data-act="band-pacing" data-b="${b.id}">Edit</button></td>
      <td class="num">${S.clients.filter(c => bandOf(c) === b.id).length}</td></tr>`).join('')}</tbody></table></div>`;
  }
  if (d.type === 'hsmap') {
    return `<div class="scroll"><table class="t"><thead><tr><th>App field</th><th>HubSpot property (company)</th><th>Direction</th></tr></thead><tbody><tr><td>Client monthly total</td><td><input class="in sm" value="monthly_media_budget" aria-label="Total field" data-chg="hsmap"></td><td>Two-way</td></tr>
      ${CH_KEYS.map(k => `<tr><td>${chBadge(k)} budget <span class="muted xs">(normal budget + Extras)</span></td><td><input class="in sm" value="${esc(CHANNELS[k].field)}" aria-label="${esc(CHANNELS[k].name)} field" data-chg="hsmap"></td><td>Two-way</td></tr>`).join('')}</tbody></table></div>`;
  }
  if (d.type === 'clienttypes') {
    const ro = can('Admin') ? '' : 'disabled title="Admins only"';
    const MAINS = ['cpa', 'roas', 'cpm', 'cpc', 'ctr', 'conv', 'value', 'cvr'];
    const KS = ['cpa', 'roas', 'cpm', 'cpc', 'ctr', 'conv', 'value', 'cvr', 'freq', 'islost'];
    const used = id => S.clients.filter(c => c.status !== 'Churned' && typeIdOf(c) === id).length;
    return `<div class="scroll"><table class="t ct-t"><thead><tr><th>Type name</th><th>Default main KPI</th><th>KPIs switched on by default</th><th class="num">Clients</th><th></th></tr></thead><tbody>
    ${Object.entries(S.kpiTemplates).map(([id, t]) => { const n = used(id); return `<tr><td><input class="in sm" value="${esc(t.name)}" data-chg="ct" data-t="${id}" data-k="name" aria-label="Type name" style="width:150px" ${ro}></td>
      <td>${sel(MAINS.map(k => [k, KPIS[k].name]), t.main || '', `data-chg="ct" data-t="${id}" data-k="main" aria-label="Default main KPI for ${esc(t.name)}" ${ro}`).replace('class="in"', 'class="in sm"')}</td>
      <td><div class="ct-ks">${KS.map(k => `<label class="ct-k${t.kpis.includes(k) ? ' on' : ''}"><input type="checkbox" data-chg="ct-k" data-t="${id}" data-k="${k}" ${t.kpis.includes(k) ? 'checked' : ''} ${ro}>${esc(KPIS[k].name)}</label>`).join('')}</div></td>
      <td class="num">${n ? `<a class="ap-link" href="#performance" data-act="kt-type" data-t="${id}">${n}</a>` : '<span class="muted">0</span>'}</td>
      <td class="num"><button class="btn sm ghost icon" data-act="ct-del" data-t="${id}" aria-label="Delete ${esc(t.name)}" ${!can('Admin') ? 'disabled title="Admins only"' : n ? `disabled title="Used by ${n} client${n > 1 ? 's' : ''} — move them to another type first"` : 'title="Delete type"'}>${ic('trash')}</button></td></tr>`; }).join('')}
    </tbody></table></div>
    <div class="row" style="margin-top:10px"><button class="btn sm" data-act="ct-add"${gate('Admin')}>${ic('plus')}Add client type</button><span class="small muted">Clients without an explicit main KPI use their type’s default. Applying a type in the KPI targets drawer switches its KPIs on.</span></div>`;
  }
  return '';
}
ACT['set-sec'] = el => { UI.setSec = el.dataset.k; render(); };
ACT['set-scope'] = el => { UI.setScope = el.dataset.k; UI.setTarget = ''; render(); };
CHG['set-tg'] = el => { UI.setTarget = el.value; render(); };
function parseSet(d, el) {
  if (d.type === 'bool') return el.checked;
  if (['number', 'pct'].includes(d.type)) return +el.value;
  if (d.type === 'money') return parseMoney(el.value);
  return el.value;
}
CHG.set = el => {
  const d = SDK[el.dataset.k]; const sc = d.scopes.includes(UI.setScope) ? UI.setScope : 'G'; const tg = sc === 'G' ? null : scopeTarget();
  if (d.k === 'testMode') { S.testMode = el.checked; logChange({ source: 'App', who: S.user, level: 'protection', old: S.testMode ? 'Off' : 'On', new: 'Test mode ' + (S.testMode ? 'on' : 'off'), status: 'applied', confirmedBy: S.user, confirmedAt: S.clock }); bump(); render(); return toast('Test mode ' + (S.testMode ? 'on — messages go to #pacing-test' : 'off')); }
  const v = parseSet(d, el);
  if (['number', 'pct', 'money'].includes(d.type) && isNaN(v)) { el.classList.add('err'); return; }
  setSetting(sc, tg, d.k, v); render();
  toast(`Saved · ${esc(d.label)} = ${esc(fmtSetting(d.k, v))} (${SCOPE_NAME[sc]}${tg ? ': ' + esc(tg) : ''}) · logged`);
};
CHG['set-multi'] = el => { const d = SDK[el.dataset.k]; const sc = d.scopes.includes(UI.setScope) ? UI.setScope : 'G'; const tg = sc === 'G' ? null : scopeTarget(); const cur = (resolve(d.k, sc === 'C' ? tg : sc === 'CC' ? tg.split('|')[0] : null, sc === 'CC' ? tg.split('|')[1] : null).v || []).slice(); const v = el.checked ? cur.concat(el.dataset.v) : cur.filter(x => x !== el.dataset.v); setSetting(sc, tg, d.k, v); render(); toast('Saved · ' + esc(d.label)); };
ACT['set-reset'] = el => { const d = SDK[el.dataset.k]; const sc = d.scopes.includes(UI.setScope) ? UI.setScope : 'G'; const tg = sc === 'G' ? null : scopeTarget(); setSetting(sc, tg, d.k, undefined); render(); toast(sc === 'G' ? 'Reset to default' : 'Override removed — inheriting'); };
CHG.route = el => { const r = S.routing[el.dataset.t]; const k = el.dataset.k; const old = r[k]; r[k] = k === 'tag' ? el.checked : el.value; logChange({ source: 'App', who: S.user, level: 'setting', old: (ALERT_TYPES[el.dataset.t] || {}).name + ' ' + k + ': ' + old, new: String(r[k]), status: 'applied', confirmedBy: S.user, confirmedAt: S.clock, note: 'Alert routing' }); bump(); render(); toast('Routing saved'); };
CHG['band-auto'] = el => { S.bandAuto = el.checked; logChange({ source: 'App', who: S.user, level: 'setting', old: el.checked ? 'Manual' : 'Auto', new: el.checked ? 'Auto-assign bands' : 'Manual bands', status: 'applied', confirmedBy: S.user, confirmedAt: S.clock }); bump(); render(); };
CHG.band = el => { const b = S.bands[+el.dataset.i]; const k = el.dataset.k; const old = b[k]; b[k] = k === 'name' ? el.value : parseMoney(el.value); if (k === 'max' && S.bands[+el.dataset.i + 1]) S.bands[+el.dataset.i + 1].min = b[k]; logChange({ source: 'App', who: S.user, level: 'setting', old: b.id + ' ' + k + ': ' + old, new: String(b[k]), status: 'applied', confirmedBy: S.user, confirmedAt: S.clock, note: 'Size bands' }); bump(); render(); toast('Band saved · clients re-assigned'); };
CHG['band-set'] = el => { setSetting('B', el.dataset.b, el.dataset.k, el.dataset.k === 'bigJumpFloor' ? parseMoney(el.value) : +el.value); render(); toast('Saved · ' + esc(bandName(el.dataset.b)) + ' band'); };
ACT['band-pacing'] = el => { UI.setSec = 'B'; UI.setScope = 'B'; UI.setTarget = el.dataset.b; render(); };
CHG.tpl = el => { const t = S.kpiTemplates[el.dataset.t]; const k = el.dataset.k; t.kpis = el.checked ? t.kpis.concat(k) : t.kpis.filter(x => x !== k); logChange({ source: 'App', who: S.user, level: 'setting', old: '—', new: 'Template “' + t.name + '”: ' + t.kpis.map(x => KPIS[x].name).join(', '), status: 'applied', confirmedBy: S.user, confirmedAt: S.clock, note: 'KPI templates (proposed)' }); bump(); toast('Template saved'); };
CHG.hsmap = el => { logChange({ source: 'App', who: S.user, level: 'setting', old: '—', new: 'HubSpot field mapping: ' + el.value, status: 'applied', confirmedBy: S.user, confirmedAt: S.clock }); toast('Field mapping saved'); };
ACT['hs-test'] = () => toast(S.hubspot.connected ? 'HubSpot connection OK · 212 ms · scopes: crm.objects.companies.read/write (budget fields)' : 'Not connected', '', 'hub');
ACT['hs-conn'] = () => { S.hubspot.connected = !S.hubspot.connected; logChange({ source: 'App', who: S.user, level: 'sync', old: S.hubspot.connected ? 'Disconnected' : 'Connected', new: S.hubspot.connected ? 'HubSpot connected' : 'HubSpot disconnected', status: 'applied', confirmedBy: S.user, confirmedAt: S.clock }); bump(); render(); toast('HubSpot ' + (S.hubspot.connected ? 'connected' : 'disconnected')); };

function ctLog(old, txt) {
  logChange({ source: 'App', who: S.user, level: 'setting', setting: { key: 'kpiTemplates', scope: 'global', target: null, old: JSON.stringify(old), new: JSON.stringify(S.kpiTemplates) }, old: '—', new: txt, effective: S.clock, confirmedBy: S.user, confirmedAt: S.clock, status: 'applied', note: 'Client types' });
  bump(); render();
}
CHG.ct = el => { if (!can('Admin')) return; const old = JSON.parse(JSON.stringify(S.kpiTemplates)); const t = S.kpiTemplates[el.dataset.t]; const k = el.dataset.k; const prev = t[k]; t[k] = el.value; if (k === 'main' && !t.kpis.includes(el.value)) t.kpis.unshift(el.value);
  ctLog(old, `${t.name}: ${k === 'main' ? 'default main KPI ' + (KPIS[prev] || {}).name + ' → ' + KPIS[el.value].name : 'renamed from “' + prev + '”'}`); toast('Client type saved · logged'); };
CHG['ct-k'] = el => { if (!can('Admin')) return; const old = JSON.parse(JSON.stringify(S.kpiTemplates)); const t = S.kpiTemplates[el.dataset.t]; const k = el.dataset.k; t.kpis = el.checked ? t.kpis.concat(k) : t.kpis.filter(x => x !== k);
  ctLog(old, `${t.name}: ${el.checked ? 'added' : 'removed'} ${KPIS[k].name}`); toast('Client type saved · logged'); };
ACT['ct-add'] = () => { if (!can('Admin')) return; const old = JSON.parse(JSON.stringify(S.kpiTemplates)); const id = 'ct' + uid(''); S.kpiTemplates[id] = { name: 'New client type', main: 'cpa', kpis: ['cpa', 'conv'] }; ctLog(old, 'Added client type “New client type”'); toast('Client type added — rename it in the table'); };
ACT['ct-del'] = el => { if (!can('Admin')) return; const id = el.dataset.t; if (S.clients.some(c => typeIdOf(c) === id)) return; const old = JSON.parse(JSON.stringify(S.kpiTemplates)); const nm = S.kpiTemplates[id].name; delete S.kpiTemplates[id]; ctLog(old, `Deleted client type “${nm}”`); toast('Client type deleted · logged'); };
