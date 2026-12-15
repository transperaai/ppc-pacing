/* ================= Settings v2: 6 groups, search, only-changed, overrides on the row ================= */
const SG = [
  { id: 'pacing', name: 'Pacing', q: 'When a client counts as off pace, and what gets flagged.', icon: 'pulse',
    main: [['', ['onLower', 'onUpper', 'underTo', 'overTo', 'critForecast', 'stoppedLookback']]],
    adv: ['forecastDays', 'budgetMissing', 'noBudgetAlert', 'unmappedAlert'] },
  { id: 'kpi', name: 'KPI alerts', q: 'When a KPI is far enough off to flag, and what each client type tracks.', icon: 'target',
    main: [['', ['perfThreshold', 'consecDays', 'perfCompare']], ['Client types', ['kpiTemplates']], ['Pacing board', ['boardKpis']]],
    adv: ['windowDays', 'baselineWeeks', 'minConv', 'minImpr', 'allowBaseline'] },
  { id: 'budgets', name: 'Budgets', q: 'What counts as a big change, and how HubSpot changes get confirmed.', icon: 'wallet',
    main: [['Size bands and big changes', ['bands']], ['HubSpot changes', ['confirmHs', 'whoConfirms', 'escalateAfter', 'escContacts', 'repingDays']]],
    adv: ['maxRepings', 'writeOn1st', 'gType', 'gInclude'] },
  { id: 'winners', name: 'Winners and suggestions', q: 'What counts as a winner on Monday, and how daily budgets are suggested.', icon: 'trophy',
    main: [['Winners', ['winnersOn', 'scanDay', 'winUplift', 'winMinConv', 'winMinSpend', 'winExcludeBrand', 'winBrandKw']], ['Budget suggestions', ['suggestOn']]],
    adv: ['winLookback', 'winLevels', 'winCmpCamp', 'winCmpSet', 'winCmpAd', 'winAdMinConv', 'winAdMinSpend', 'suggestLevel', 'roundTo', 'includeLifetime'] },
  { id: 'slack', name: 'Slack and alerts', q: 'Which channel hears what, and when.', icon: 'slack',
    main: [['Slack', ['pacingChannel', 'budgetChannel', 'summaryTime', 'summaryDays', 'amThreads']], ['Alert routing', ['routing']]],
    adv: ['slackWorkspace', 'threadVsDm', 'dashLinks', 'quietHours', 'winnersThreads', 'flightInSlack'] },
  { id: 'conn', name: 'Connections and safety', q: 'Where the data comes from, and the off switches.', icon: 'link',
    main: [['Data', ['loadTime', 'channelsEnabled']], ['HubSpot', ['hsConnection', 'hsInterval']], ['AI', ['askOn', 'aiCap']], ['Safety', ['testMode']]],
    adv: ['reloadDays', 'staleHours', 'refreshLimit', 'hsMapping', 'hsDirection', 'hsScope', 'aiModel', 'aiPrompt', 'maintRecipients', 'backupSched', 'capacityWarn'] }
];
/* Plain-English names and help, only where the inventory wording needs it */
const SG_TXT = {
  onLower: ['On track from', 'Spend this far below expected is still on track.'],
  onUpper: ['On track up to', 'Spend this far above expected is still on track.'],
  underTo: ['Critical when under by', 'Further under than this and the client is critical.'],
  overTo: ['Critical when over by', 'Further over than this and the client is critical.'],
  critForecast: ['Critical if the forecast reaches', 'Share of the month\'s budget the forecast can reach before it\'s critical.'],
  stoppedLookback: ['Flag spend that stops after', 'An active channel with no spend for this many days.'],
  forecastDays: ['Forecast from the last', 'Days of spend the month-end forecast is based on.'],
  budgetMissing: ['Check for missing budgets on the 1st', 'Anything that spent last month with no budget this month.'],
  noBudgetAlert: ['Alert on spend with no budget', null],
  unmappedAlert: ['Alert on unmapped ad accounts', null],
  perfThreshold: ['Flag a KPI when it\'s worse by', 'Compared with its target, or its own 4-week average if there\'s no target.'],
  consecDays: ['For this many days in a row', null],
  perfCompare: ['Compare against', null],
  windowDays: ['Measured over the last', null],
  baselineWeeks: ['Average taken over', 'Used when a KPI has no target.'],
  minConv: ['Skip if fewer conversions than', 'Too little volume gives false alerts.'],
  minImpr: ['Skip CTR and CPM if fewer impressions than', null],
  allowBaseline: ['Allow KPIs with no target', 'They\'re compared with their own 4-week average.'],
  boardKpis: ['KPIs shown on the pacing board', null],
  kpiTemplates: ['Client types', 'Each type sets a default main KPI and which KPIs are on.'],
  bigJumpPct: ['Big change: percentage', 'Normally set by the client\'s size band.'],
  bigJumpFloor: ['Big change: dollar amount', 'Normally set by the client\'s size band.'],
  bands: ['Size bands', 'Bands set what counts as a big change. Both the % and the $ must be reached.'],
  confirmHs: ['Confirm HubSpot changes', 'Small changes apply automatically with an FYI in Slack.'],
  whoConfirms: ['Who can confirm', null],
  escalateAfter: ['Escalate if not confirmed after', null],
  escContacts: ['Escalate to', null],
  repingDays: ['Remind every', null],
  maxRepings: ['Stop reminding after', null],
  writeOn1st: ['Write next month\'s changes to HubSpot on the 1st', null],
  gType: ['Budget type', null],
  gInclude: ['Include in pacing', 'Off leaves a client or channel out of pacing and alerts.'],
  winnersOn: ['Run the Monday winners scan', null],
  scanDay: ['Scan day', null],
  winUplift: ['Winner when better than its peers by', 'On the client\'s main KPI.'],
  winMinConv: ['Needs at least this many conversions', 'Campaigns and ad sets. Or the spend below.'],
  winMinSpend: ['Or at least this much spend', null],
  winExcludeBrand: ['Leave out brand campaigns', null],
  winBrandKw: ['Brand campaign names contain', 'Comma-separated.'],
  winLookback: ['Look back over', null],
  winLevels: ['Levels scanned', null],
  winCmpCamp: ['Campaigns compared against', null],
  winCmpSet: ['Ad sets and ad groups compared against', null],
  winCmpAd: ['Ads compared against', null],
  winAdMinConv: ['Ads need at least this many conversions', null],
  winAdMinSpend: ['Or ads need at least this much spend', null],
  suggestOn: ['Suggest daily budgets', 'Shown per campaign on the client\'s Campaigns tab.'],
  suggestLevel: ['Suggest at', null],
  roundTo: ['Round suggestions to the nearest', null],
  includeLifetime: ['Include lifetime budgets', null],
  pacingChannel: ['Pacing channel', null],
  budgetChannel: ['Budget alerts channel', null],
  summaryTime: ['Daily summary at', null],
  summaryDays: ['Summary days', null],
  amThreads: ['Reply in each AM\'s thread', null],
  routing: ['Alert routing', 'What goes out straight away, and what waits for the 9:00 summary.'],
  slackWorkspace: ['Workspace', null],
  threadVsDm: ['AM detail as', null],
  dashLinks: ['Add app links to every message', null],
  quietHours: ['Quiet hours, 8 pm to 7 am', null],
  winnersThreads: ['Post Monday winners in AM threads', null],
  flightInSlack: ['Show Extra names and reasons in status lines', null],
  loadTime: ['Daily data load at', 'Windsor.ai, Melbourne time.'],
  channelsEnabled: ['Channels', null],
  hsConnection: ['HubSpot connection', null],
  hsInterval: ['Check HubSpot every', null],
  askOn: ['Allow /pacing ask', 'AI answers in Slack, using the app\'s figures only.'],
  aiCap: ['Daily AI spend cap', null],
  testMode: ['Test mode', 'Messages go to #pacing-test and nobody is tagged.'],
  reloadDays: ['Reload previous days', 'Picks up late conversions.'],
  staleHours: ['Label figures out of date after', null],
  refreshLimit: ['/pacing refresh limit', null],
  hsMapping: ['HubSpot field mapping', null],
  hsDirection: ['Sync direction', null],
  hsScope: ['Write access', null],
  aiModel: ['AI model', null],
  aiPrompt: ['AI instructions', null],
  maintRecipients: ['Maintenance alerts go to', null],
  backupSched: ['Backups', null],
  capacityWarn: ['Warn when capacity reaches', null]
};
const SG_KEYS = () => SG.flatMap(g => g.main.flatMap(x => x[1]).concat(g.adv));
const sgGroupOf = k => SG.find(g => g.main.some(x => x[1].includes(k)) || g.adv.includes(k));
const sgName = k => (SG_TXT[k] || [])[0] || SDK[k].label;
const sgHelp = k => SG_TXT[k] && SG_TXT[k][1] !== undefined ? SG_TXT[k][1] : SDK[k].help || null;
const SG_BANDSET = ['bigJumpPct', 'bigJumpFloor'];
const SG_SPECIAL = ['routing', 'bands', 'hsmap', 'clienttypes', 'hsconn'];
const OLD_SEC = { A: 'conn', N: 'conn', O: 'conn', P: 'conn', B: 'pacing', I: 'budgets', G: 'budgets', H: 'budgets', C: 'slack', J: 'slack', D: 'kpi', E: 'winners', F: 'winners' };

function sgState() {
  if (!UI.sg) { UI.sg = { g: 'pacing', q: '', changed: false, tags: false, open: new Set(), adv: new Set(), view: 'group' }; if (UI.setSec === 'A') UI.setSec = null; }
  if (UI.setSec && OLD_SEC[UI.setSec]) { UI.sg.g = OLD_SEC[UI.setSec]; UI.sg.view = 'group'; UI.setSec = null; }
  return UI.sg;
}
/* every override of a setting: [{sc, tg, v, label, href}] */
function sgOverrides(k) {
  const s = S.settings; const d = SDK[k]; const out = [];
  if (d.scopes.includes('B') && !SG_BANDSET.includes(k)) Object.entries(s.band).forEach(([b, o]) => { if (o[k] !== undefined) out.push({ sc: 'B', tg: b, v: o[k], label: bandName(b) + ' clients', href: null }); });
  if (d.scopes.includes('C')) Object.entries(s.client).forEach(([c, o]) => { if (o[k] !== undefined && clientById(c)) out.push({ sc: 'C', tg: c, v: o[k], label: clientById(c).name, href: '#client-' + c }); });
  if (d.scopes.includes('CC')) Object.entries(s.cc).forEach(([t, o]) => { const [c, ch] = t.split('|'); if (o[k] !== undefined && clientById(c)) out.push({ sc: 'CC', tg: t, v: o[k], label: clientById(c).name + ', ' + CHANNELS[ch].name, href: '#client-' + c, ch }); });
  return out;
}
const sgGlobal = k => { const g = rawAt('G', null, k); return g !== undefined ? g : SDK[k].def; };
const sgIsChanged = k => { const g = rawAt('G', null, k); return k === 'testMode' ? S.testMode : g !== undefined && JSON.stringify(g) !== JSON.stringify(SDK[k].def); };
const sgOverridable = k => SDK[k].scopes.some(x => x !== 'G') && !SG_SPECIAL.includes(SDK[k].type) && !['multi', 'channels', 'people', 'textarea'].includes(SDK[k].type);

function sgCtl(d, cur, attrs) {
  switch (d.type) {
    case 'bool': return sw(!!cur, attrs);
    case 'number': return `<input class="in sm sg-num" type="number" value="${esc(cur)}" ${attrs}>${d.unit ? `<span class="sg-u">${esc(d.unit)}</span>` : ''}`;
    case 'pct': return `<input class="in sm sg-num" type="number" value="${esc(cur)}" ${attrs}><span class="sg-u">%</span>`;
    case 'money': return `<div class="money-w"><input class="in sm money sg-mon" inputmode="decimal" value="${esc(cur)}" ${attrs}></div>${d.unit ? `<span class="sg-u">${esc(d.unit)}</span>` : ''}`;
    case 'time': return `<input class="in sm" type="time" value="${esc(cur)}" ${attrs} style="width:120px">`;
    case 'text': return `<input class="in sm" value="${esc(cur)}" ${attrs} style="width:200px">`;
    case 'textarea': return `<textarea class="in" rows="4" ${attrs} style="width:100%">${esc(cur)}</textarea>`;
    case 'select': return sel(d.opts, cur, attrs).replace('class="in"', 'class="in sm"');
    case 'channels': return `<div class="sg-chips">${CH_KEYS.map(k => `<label class="chip"><input type="checkbox" data-chg="set-multi" data-k="${d.k}" data-v="${k}" ${cur.includes(k) ? 'checked' : ''}> ${esc(CHANNELS[k].name)}</label>`).join('')}</div>`;
    case 'multi': return `<div class="sg-chips">${d.opts.map(o => `<label class="chip"><input type="checkbox" data-chg="set-multi" data-k="${d.k}" data-v="${esc(o)}" ${cur.includes(o) ? 'checked' : ''}> ${esc(o)}</label>`).join('')}</div>`;
    case 'people': return `<div class="sg-chips">${S.people.filter(p => p.active).map(p => `<label class="chip"><input type="checkbox" data-chg="set-multi" data-k="${d.k}" data-v="${p.id}" ${cur.includes(p.id) ? 'checked' : ''}> ${esc(p.name)}</label>`).join('')}</div>`;
  }
  return esc(String(cur));
}
function sgSpecial(d) {
  if (d.type === 'hsconn') return `<div class="sg-hs"><span>${S.hubspot.connected ? '<span class="status-dot"></span>Connected' : '<span class="status-dot crit"></span>Not connected'}</span><span class="small muted">Last sync ${fmtDT(S.hubspot.lastSync)}</span><span class="sp"></span><button class="btn sm" data-act="hs-test">Test</button><button class="btn sm" data-act="hs-conn">${S.hubspot.connected ? 'Disconnect' : 'Connect'}</button></div>`;
  if (d.type === 'bands') return `<div class="row" style="margin:4px 0 10px">${sw(S.bandAuto, 'data-chg="band-auto" aria-label="Pick each client\'s band from its monthly budget"', 'Pick each client\'s band from its monthly budget')}</div>
    <div class="scroll"><table class="t sg-bt"><thead><tr><th>Band</th><th class="num">From</th><th class="num">Up to</th><th>Big change when up or down by</th><th class="num">Clients</th></tr></thead><tbody>
    ${S.bands.map((b, i) => `<tr><td><input class="in sm" value="${esc(b.name)}" data-chg="band" data-i="${i}" data-k="name" aria-label="Band name" style="width:120px"></td>
      <td class="num"><div class="money-w"><input class="in sm money" value="${b.min || 0}" data-chg="band" data-i="${i}" data-k="min" aria-label="${esc(b.name)} from" style="width:100px"></div></td>
      <td class="num"><div class="money-w"><input class="in sm money" value="${b.max == null ? '' : b.max}" placeholder="No limit" data-chg="band" data-i="${i}" data-k="max" aria-label="${esc(b.name)} up to, blank for no limit" style="width:100px"></div></td>
      <td><span class="sg-bc"><input class="in sm sg-num" type="number" value="${rawAt('B', b.id, 'bigJumpPct') ?? val('bigJumpPct')}" data-chg="band-set" data-b="${b.id}" data-k="bigJumpPct" aria-label="${esc(b.name)} big change percent" style="width:70px"><span class="sg-u">% and</span><span class="money-w"><input class="in sm money" value="${rawAt('B', b.id, 'bigJumpFloor') ?? val('bigJumpFloor')}" data-chg="band-set" data-b="${b.id}" data-k="bigJumpFloor" aria-label="${esc(b.name)} big change dollars" style="width:90px"></span></span></td>
      <td class="num">${S.clients.filter(c => bandOf(c) === b.id).length}</td></tr>`).join('')}</tbody></table></div>`;
  return special(d);
}
function sgRow(k, withGroup) {
  const d = SDK[k]; const st = sgState(); const help = sgHelp(k);
  const tag = st.tags ? ' ' + coTag(d.tag) : '';
  const grp = withGroup ? `<span class="sg-grp">${esc(sgGroupOf(k).name)}</span>` : '';
  if (SG_SPECIAL.includes(d.type)) {
    const inline = d.type === 'hsconn';
    return `<div class="sg-row${inline ? '' : ' sg-wide'}" id="sg-${k}"><div class="sg-l">${grp}<div class="sg-n">${esc(sgName(k))}${tag}</div>${help ? `<div class="sg-h">${esc(help)}</div>` : ''}</div><div class="sg-c sg-cw">${sgSpecial(d)}</div></div>`;
  }
  const cur = k === 'testMode' ? S.testMode : sgGlobal(k);
  const wide = ['channels', 'multi', 'people', 'textarea'].includes(d.type);
  const changed = sgIsChanged(k) && k !== 'testMode';
  const ovs = sgOverridable(k) ? sgOverrides(k) : [];
  const open = st.open.has(k);
  const ovLink = !sgOverridable(k) ? '' : ovs.length
    ? `<button class="sg-ov${open ? ' on' : ''}" data-act="sg-ov" data-k="${k}" aria-expanded="${open}">${ic(open ? 'chevd' : 'chev')}${ovs.length} ${ovs.length === 1 ? 'override' : 'overrides'}: ${esc(ovs.slice(0, 2).map(o => o.label).join(', '))}${ovs.length > 2 ? ' and ' + (ovs.length - 2) + ' more' : ''}</button>`
    : `<button class="sg-ov sg-ov0${open ? ' on' : ''}" data-act="sg-ov" data-k="${k}" aria-expanded="${open}">${ic('plus')}Different for a client</button>`;
  const defLine = changed ? `<div class="sg-def">Default ${esc(fmtSetting(k, d.def))} <button class="sg-lk" data-act="sg-reset" data-k="${k}">Reset</button></div>` : '';
  return `<div class="sg-row${wide ? ' sg-wide' : ''}${changed ? ' sg-chg' : ''}" id="sg-${k}">
    <div class="sg-l">${grp}<div class="sg-n">${esc(sgName(k))}${changed ? '<span class="sg-cb">Changed</span>' : ''}${tag}</div>${help ? `<div class="sg-h">${esc(help)}</div>` : ''}${defLine}</div>
    <div class="sg-c${wide ? ' sg-cw' : ''}">${SG_BANDSET.includes(k) ? '<span class="small muted">Set per band</span>' : sgCtl(d, cur, `data-chg="sg-set" data-k="${k}" aria-label="${esc(sgName(k))}"`)}</div>
    </div>`;
}
function sgOvPanel(k, ovs) {
  const d = SDK[k];
  const used = new Set(ovs.map(o => o.sc + ':' + o.tg));
  const opts = [];
  if (d.scopes.includes('B') && !SG_BANDSET.includes(k)) S.bands.forEach(b => { if (!used.has('B:' + b.id)) opts.push(['B:' + b.id, bandName(b.id) + ' clients (band)']); });
  if (d.scopes.includes('C')) S.clients.filter(c => c.status !== 'Churned').forEach(c => { if (!used.has('C:' + c.id)) opts.push(['C:' + c.id, c.name]); });
  if (d.scopes.includes('CC')) Object.values(S.lines).forEach(l => { const t = l.client + '|' + l.ch; if (!used.has('CC:' + t) && clientById(l.client)) opts.push(['CC:' + t, clientById(l.client).name + ', ' + CHANNELS[l.ch].name]); });
  opts.sort((a, b) => a[1].localeCompare(b[1]));
  const ro = can('Admin') ? '' : ' disabled';
  return `<div class="sg-ovp">
    ${ovs.length ? `<div class="sg-ovl">${ovs.map(o => `<div class="sg-ovr"><span class="sg-ovn">${o.href ? `<a href="${o.href}"${o.ch ? ` data-tab="${o.ch}"` : ''}>${esc(o.label)}</a>` : esc(o.label)}</span>
      <span class="sg-c">${sgCtl(d, o.v, `data-chg="sg-ovset" data-k="${k}" data-sc="${o.sc}" data-tg="${esc(o.tg)}" aria-label="${esc(sgName(k))} for ${esc(o.label)}"${ro}`)}</span>
      <button class="btn sm ghost icon" data-act="sg-ovrm" data-k="${k}" data-sc="${o.sc}" data-tg="${esc(o.tg)}" aria-label="Remove ${esc(o.label)}" title="Use the normal value"${ro}>${ic('x')}</button></div>`).join('')}</div>` : `<div class="small muted">Everyone uses ${esc(fmtSetting(k, sgGlobal(k)))}.</div>`}
    <div class="sg-ova">${sel([['', 'Add a client' + (d.scopes.includes('B') && !SG_BANDSET.includes(k) ? ' or band' : '')]].concat(opts), '', `data-ovt="1" aria-label="Who gets a different value"`).replace('class="in"', 'class="in sm sg-ovt"')}
      <span class="sg-c">${sgCtl(d, sgGlobal(k), `data-ovv="1" aria-label="Their value"`)}</span>
      <button class="btn sm" data-act="sg-ovadd" data-k="${k}"${ro}>Add</button></div></div>`;
}
function sgHist(g) {
  const keys = new Set(g ? g.main.flatMap(x => x[1]).concat(g.adv) : SG_KEYS());
  return S.changelog.filter(e => e.level === 'setting' && e.setting && keys.has(e.setting.key)).sort((a, b) => b.ts - a.ts);
}
function sgAllOverrides() {
  const rows = [];
  SG_KEYS().concat(SG_BANDSET).filter(sgOverridable).forEach(k => sgOverrides(k).forEach(o => rows.push(Object.assign({ k }, o))));
  return rows;
}
ROUTES['app-settings'] = () => {
  if (!can('Admin')) return pageHead('Settings', 'Thresholds, Slack, HubSpot and safety switches') + lockScreen('Admin');
  const st = sgState(); const q = st.q.trim().toLowerCase();
  const nChanged = g => g.main.flatMap(x => x[1]).concat(g.adv).filter(k => SDK[k] && (sgIsChanged(k) || (sgOverridable(k) && sgOverrides(k).length))).length;
  const allOv = sgAllOverrides();
  const match = k => !q || (sgName(k) + ' ' + (sgHelp(k) || '') + ' ' + SDK[k].label).toLowerCase().includes(q);
  const keep = k => SDK[k] && match(k) && (!st.changed || sgIsChanged(k) || (sgOverridable(k) && sgOverrides(k).length));
  let body;
  if (st.view === 'overrides' && !q) {
    const by = {}; allOv.forEach(o => { const key = o.sc === 'B' ? 'band:' + o.tg : o.tg.split('|')[0]; (by[key] = by[key] || []).push(o); });
    const order = Object.keys(by).sort((a, b) => (a.startsWith('band') ? 0 : 1) - (b.startsWith('band') ? 0 : 1) || a.localeCompare(b));
    body = `<section class="card sg-card"><div class="sg-gh"><div><h2>Overrides</h2><p>Every client or channel that doesn't use the normal value. Change or remove them here. To add one, open the client and go to its Settings tab.</p></div></div>
      ${order.length ? order.map(key => { const os = by[key]; const first = os[0]; const head = key.startsWith('band') ? bandName(first.tg) + ' clients' : clientById(key).name;
        return `<div class="sg-ovg"><div class="sg-ovgh">${key.startsWith('band') ? esc(head) + ' <span class="small muted">(size band)</span>' : `<a href="#client-${key}" data-act="cs-go" data-id="${key}">${esc(head)}</a>`}</div>
        ${os.map(o => `<div class="sg-ovr"><span class="sg-ovn"><span>${esc(sgName(o.k))}</span>${o.sc === 'CC' ? ` <span class="small muted">${esc(CHANNELS[o.ch].name)} only</span>` : ''}<span class="small muted sg-norm">Normal ${esc(fmtSetting(o.k, sgGlobal(o.k)))}</span></span>
          <span class="sg-c">${sgCtl(SDK[o.k], o.v, `data-chg="sg-ovset" data-k="${o.k}" data-sc="${o.sc}" data-tg="${esc(o.tg)}" aria-label="${esc(sgName(o.k))} for ${esc(head)}"`)}</span>
          <button class="btn sm ghost icon" data-act="sg-ovrm" data-k="${o.k}" data-sc="${o.sc}" data-tg="${esc(o.tg)}" aria-label="Remove" title="Use the normal value">${ic('x')}</button></div>`).join('')}</div>`; }).join('')
      : '<div class="sg-empty">No overrides. Every client uses the normal values.</div>'}</section>`;
  } else if (q || st.changed) {
    const hits = SG_KEYS().filter(keep);
    body = `<section class="card sg-card"><div class="sg-gh"><div><h2>${q ? `Settings matching “${esc(st.q)}”` : 'Changed from default'}</h2><p>${hits.length} setting${hits.length === 1 ? '' : 's'}${q && st.changed ? ', changed only' : ''}</p></div></div>
      ${hits.length ? hits.map(k => sgRow(k, true)).join('') : `<div class="sg-empty">${q ? 'No settings match. Try another word.' : 'Nothing has been changed from the defaults.'}</div>`}</section>`;
  } else {
    const g = SG.find(x => x.id === st.g) || SG[0];
    const hist = sgHist(g); const advOpen = st.adv.has(g.id);
    body = `<section class="card sg-card"><div class="sg-gh"><div><h2>${esc(g.name)}</h2><p>${esc(g.q)}</p></div></div>
      ${g.main.map(([h, ks]) => `${h ? `<h3 class="sg-sub">${esc(h)}</h3>` : ''}${ks.filter(k => SDK[k]).map(k => sgRow(k)).join('')}`).join('')}
      <details class="sg-adv" ${advOpen ? 'open' : ''} data-g="${g.id}"><summary data-act="sg-adv" data-g="${g.id}">${ic('chev')}More settings <span class="muted">(${g.adv.length})</span></summary>${g.adv.filter(k => SDK[k]).map(k => sgRow(k)).join('')}</details></section>
      <details class="card sg-histc"><summary>${ic('history')}Recent changes in ${esc(g.name)} <span class="muted">(${hist.length})</span></summary>${hist.length ? changeTable(hist.slice(0, 20), false) : '<div class="sg-empty">No changes yet</div>'}</details>`;
  }
  return `${pageHead('Settings', 'Changes apply straight away, are logged, and can be reset.')}
  <div class="sg-wrap"><nav class="sg-nav" aria-label="Settings groups">
    <div class="search-s">${ic('search')}<input class="in" type="search" placeholder="Find a setting" aria-label="Find a setting" value="${esc(st.q)}" data-inp="sg-q"></div>
    ${sel(SG.map(g => [g.id, g.name]).concat([['__ov', 'Overrides (' + allOv.length + ')']]), st.view === 'overrides' ? '__ov' : st.g, 'data-chg="sg-msel" aria-label="Settings group"').replace('class="in"', 'class="in sg-msel"')}
    ${SG.map(g => { const n = nChanged(g); const on = st.view === 'group' && st.g === g.id && !q && !st.changed; return `<button data-act="sg-g" data-g="${g.id}" aria-current="${on}">${ic(g.icon)}<span>${esc(g.name)}</span>${n ? `<span class="sg-n0" title="${n} changed or with overrides">${n}</span>` : ''}</button>`; }).join('')}
    <div class="sg-sep"></div>
    <button data-act="sg-view" data-v="overrides" aria-current="${st.view === 'overrides' && !q}">${ic('users')}<span>Overrides</span>${allOv.length ? `<span class="sg-n0 g" title="${allOv.length} overrides">${allOv.length}</span>` : ''}</button>
    <label class="sg-tg">${sw(st.changed, 'data-chg="sg-changed" aria-label="Only show changed settings"')}<span>Only changed</span></label>
    <label class="sg-tg">${sw(st.tags, 'data-chg="sg-tags" aria-label="Show SOW and change order tags"')}<span>Show SOW tags</span></label>
  </nav><div class="sg-main">${body}</div></div>`;
};
ACT['sg-g'] = el => { const st = sgState(); st.g = el.dataset.g; st.view = 'group'; st.q = ''; st.changed = false; render(false); };
ACT['sg-view'] = el => { const st = sgState(); st.view = el.dataset.v; st.q = ''; st.changed = false; render(false); };
ACT['sg-adv'] = (el, e) => { if (e) e.preventDefault(); const st = sgState(); const g = el.dataset.g; st.adv.has(g) ? st.adv.delete(g) : st.adv.add(g); render(); };
ACT['sg-ov'] = el => { const st = sgState(); const k = el.dataset.k; st.open.has(k) ? st.open.delete(k) : st.open.add(k); render(); };
ACT['sg-goto'] = el => { const st = sgState(); const k = el.dataset.k; const g = sgGroupOf(k); st.view = 'group'; st.g = g.id; st.q = ''; st.changed = false; st.open.add(k); if (g.adv.includes(k)) st.adv.add(g.id); render(false); afterRender.push(() => { const r = document.getElementById('sg-' + k); if (r) { r.scrollIntoView({ block: 'center' }); r.classList.add('sg-flash'); } }); };
CHG['sg-msel'] = el => { const st = sgState(); st.q = ''; st.changed = false; if (el.value === '__ov') st.view = 'overrides'; else { st.view = 'group'; st.g = el.value; } render(false); };
CHG['sg-changed'] = el => { sgState().changed = el.checked; render(false); };
CHG['sg-tags'] = el => { sgState().tags = el.checked; render(); };
INP['sg-q'] = el => { const st = sgState(); st.q = el.value; const pos = el.selectionStart; render(); const i = document.querySelector('[data-inp="sg-q"]'); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch (e) { } } };
function sgParse(d, el) { if (d.type === 'bool') return el.checked; if (['number', 'pct'].includes(d.type)) return +el.value; if (d.type === 'money') return parseMoney(el.value); return el.value; }
CHG['sg-set'] = el => {
  const d = SDK[el.dataset.k];
  if (d.k === 'testMode') { UI.setScope = 'G'; return CHG.set(el); }
  const v = sgParse(d, el); if (['number', 'pct', 'money'].includes(d.type) && (el.value === '' || isNaN(v))) { el.classList.add('err'); return; }
  setSetting('G', null, d.k, v); render(); toast(`${sgName(d.k)} set to ${fmtSetting(d.k, v)}. Logged.`);
};
CHG['set-multi'] = (orig => el => { UI.setScope = 'G'; return orig(el); })(CHG['set-multi']);
ACT['sg-reset'] = el => { const k = el.dataset.k; setSetting('G', null, k, undefined); render(); toast(`${sgName(k)} reset to ${fmtSetting(k, SDK[k].def)}`); };
CHG['sg-ovset'] = el => { const d = SDK[el.dataset.k]; const v = sgParse(d, el); if (['number', 'pct', 'money'].includes(d.type) && (el.value === '' || isNaN(v))) { el.classList.add('err'); return; } setSetting(el.dataset.sc, el.dataset.tg, d.k, v); render(); toast('Override saved. Logged.'); };
ACT['sg-ovrm'] = el => { setSetting(el.dataset.sc, el.dataset.tg, el.dataset.k, undefined); render(); toast('Override removed. They use the normal value again.'); };
ACT['sg-ovadd'] = el => {
  const k = el.dataset.k; const d = SDK[k]; const p = el.closest('.sg-ova'); const t = p.querySelector('[data-ovt]'); const vi = p.querySelector('[data-ovv]');
  if (!t.value) { t.classList.add('err'); t.focus(); return toast('Choose who gets a different value'); }
  const [sc, ...rest] = t.value.split(':'); const tg = rest.join(':');
  const v = d.type === 'bool' ? !!(vi && vi.checked) : sgParse(d, vi);
  if (['number', 'pct', 'money'].includes(d.type) && (vi.value === '' || isNaN(v))) { vi.classList.add('err'); return; }
  setSetting(sc, tg, k, v); render(); toast('Override added. Logged.');
};
/* old deep links */
ACT['win-settings'] = () => { UI.setSec = 'E'; location.hash = '#app-settings'; };
ACT['kt-types'] = (el, e) => { if (e) e.preventDefault(); UI.setSec = 'D'; location.hash = '#app-settings'; };

/* size bands: every value editable; blank 'up to' = no limit; neighbouring band follows */
CHG.band = el => {
  const i = +el.dataset.i; const b = S.bands[i]; const k = el.dataset.k; const old = b[k];
  if (k === 'name') b.name = el.value;
  else if (k === 'max') { b.max = el.value.trim() === '' ? null : parseMoney(el.value); if (S.bands[i + 1] && b.max != null) S.bands[i + 1].min = b.max; }
  else { b.min = parseMoney(el.value) || 0; if (S.bands[i - 1]) S.bands[i - 1].max = b.min; }
  logChange({ source: 'App', who: S.user, level: 'setting', old: b.name + ' ' + (k === 'min' ? 'from' : k === 'max' ? 'up to' : 'name') + ': ' + (old == null ? 'no limit' : old), new: b[k] == null ? 'no limit' : String(b[k]), status: 'applied', confirmedBy: S.user, confirmedAt: S.clock, note: 'Size bands' });
  bump(); render(); toast('Band saved. Clients re-assigned.');
};
ACT['cs-go'] = (el, e) => { if (e) e.preventDefault(); UI.clientTab2 = UI.clientTab2 || {}; UI.clientTab2[el.dataset.id] = 'settings'; location.hash = '#client-' + el.dataset.id; };
