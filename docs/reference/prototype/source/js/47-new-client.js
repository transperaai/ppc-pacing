/* ================= Add a client (Windsor and HubSpot don't know about each other, so the app links them) ================= */
/* demo HubSpot companies that aren't linked to a client yet */
const HS_DIR = [
  { hs: '19034411', name: 'Seabird Swim Academy', total: 6000 },
  { hs: '19034502', name: 'Coral Coast Dental', total: 9500 },
  { hs: '19034617', name: 'Tidal Swim School – Summer Enrol', total: 2500 }
];
const hsMatch = q => { const w = String(q || '').toLowerCase().split(/[^a-z0-9]+/).filter(x => x.length > 2); if (!w.length) return []; return HS_DIR.filter(h => !S.clients.some(c => String(c.hs) === h.hs)).map(h => ({ h, n: w.filter(x => h.name.toLowerCase().includes(x)).length })).filter(x => x.n).sort((a, b) => b.n - a.n).map(x => x.h); };
const hsFind = id => { const t = String(id || '').replace(/\D/g, ''); if (!t) return null; const used = S.clients.some(c => String(c.hs) === t); return HS_DIR.find(h => h.hs === t) ? Object.assign({ used }, HS_DIR.find(h => h.hs === t)) : (used ? { used: true } : { none: true }); };
let NC = null;
function openNewClient(acctId) {
  const a = acctId ? S.accounts.find(x => x.id === acctId) : null;
  const guess = a ? hsMatch(a.name)[0] : null;
  NC = { acct: a ? a.id : null, name: guess ? guess.name : a ? a.name.split(/\s+[–-]\s+/)[0] : '', hs: guess ? guess.hs : '', hsQ: '', am: S.user, backup: '', currency: 'AUD', tz: 'Australia/Melbourne', err: {} };
  openModal({ title: `<span class="ap-overline fp-ov">Clients</span><span class="fp-title">Add a client</span>`, drawer: true, label: 'Add a client',
    body: '<div id="nc-root"></div>',
    foot: `<div class="fp-foot"><span class="fp-sum small" id="nc-sum"></span><span class="sp"></span><button class="btn ghost" data-close>Cancel</button><button class="btn primary" data-act="nc-save"${gate('Editor')}>${a ? 'Add and map account' : 'Add client'}</button></div>`,
    onMount: m => { m.classList.add('fp', 'cx-fp'); ncRender(); const i = $('#nc-name'); if (i) i.focus(); }, onClose: () => { NC = null; } });
}
function ncRender() {
  const v = NC; const a = v.acct ? S.accounts.find(x => x.id === v.acct) : null;
  const amOpts = S.people.filter(p => p.active && (p.am || p.role !== 'Viewer')).map(p => [p.id, p.name]);
  const hs = hsFind(v.hs);
  const hsMsg = !v.hs ? '<div class="small muted">The monthly budget comes from this HubSpot record.</div>'
    : hs.used ? '<div class="nc-hs bad">' + ic('alert') + 'Already linked to another client.</div>'
    : hs.none ? '<div class="nc-hs bad">' + ic('alert') + 'No HubSpot company with that number.</div>'
    : `<div class="nc-hs ok">${ic('check')}<span><b>${esc(hs.name)}</b> in HubSpot, ${fmtMoney(hs.total)} a month</span></div>`;
  const err = k => v.err[k] ? `<div class="small" style="color:var(--danger-ink)">${v.err[k]}</div>` : '';
  $('#nc-root').innerHTML = `
    ${a ? `<div class="nc-acc">${chBadge(a.ch, false)}<div><b>${esc(a.name)}</b><div class="small muted">${esc(a.id)}. This ${esc(CHANNELS[a.ch].name)} account is mapped to the new client when you save.</div></div></div>` : ''}
    <div class="f"><label for="nc-name">Client name</label><input class="in${v.err.name ? ' err' : ''}" id="nc-name" value="${esc(v.name)}" data-inp="nc" data-k="name" placeholder="Seabird Swim Academy">${err('name')}</div>
    <div class="f"><label for="nc-hsq">HubSpot company</label>${hs && !hs.none && !hs.used ? `<div class="nc-hs ok nc-pick">${ic('check')}<span><b>${esc(hs.name)}</b><span class="small muted"> #${esc(hs.hs)}, ${fmtMoney(hs.total)} a month</span></span><button class="sg-lk small" data-act="nc-hsclear">Change</button></div><div class="small muted">The monthly budget comes from this record.</div>`
      : `<div class="search-s">${ic('search')}<input class="in${v.err.hs ? ' err' : ''}" id="nc-hsq" value="${esc(v.hsQ)}" data-inp="nc" data-k="hsQ" placeholder="Search HubSpot by name or ID"></div>
      ${(() => { const q = v.hsQ.trim(); const m = /^\d+$/.test(q) ? HS_DIR.filter(h => h.hs.startsWith(q)) : hsMatch(q || v.name); const free = m.filter(h => !S.clients.some(c => String(c.hs) === h.hs));
        return free.length ? `<div class="nc-opts">${free.slice(0, 4).map(h => `<button class="nc-opt" data-act="nc-hspick" data-hs="${h.hs}"><b>${esc(h.name)}</b><span class="small muted">#${h.hs}, ${fmtMoney(h.total)} a month</span></button>`).join('')}</div>` : `<div class="small muted">${q ? 'No unlinked HubSpot company matches.' : 'Type the name as it is in HubSpot.'}</div>`; })()}${err('hs')}`}</div>
    <div class="cx-2"><div class="f"><label for="nc-am">Account manager</label>${sel(amOpts, v.am, 'id="nc-am" data-chg="nc" data-k="am"')}</div>
      <div class="f"><label for="nc-bk">Backup AM</label>${sel([['', 'None']].concat(amOpts.filter(o => o[0] !== v.am)), v.backup, 'id="nc-bk" data-chg="nc" data-k="backup"')}</div></div>
    <div class="cx-2"><div class="f"><label for="nc-cur">Currency</label>${sel(['AUD', 'NZD', 'USD', 'GBP'], v.currency, 'id="nc-cur" data-chg="nc" data-k="currency"')}</div>
      <div class="f"><label for="nc-tz">Time zone</label>${sel(['Australia/Melbourne', 'Australia/Sydney', 'Australia/Brisbane', 'Australia/Perth', 'Pacific/Auckland'], v.tz, 'id="nc-tz" data-chg="nc" data-k="tz"')}</div></div>
    <p class="small muted">After saving, map the rest of the client's ad accounts on the Ad accounts tab and set KPI targets. Split mode, size band and the rest can be changed later with Edit.</p>`;
}
INP.nc = el => { NC[el.dataset.k] = el.value; delete NC.err[el.dataset.k]; if (el.dataset.k === 'hsQ') { delete NC.err.hs; const pos = el.selectionStart; ncRender(); const i = $('#nc-hsq'); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch (e) { } } } };
ACT['nc-hspick'] = el => { const h = HS_DIR.find(x => x.hs === el.dataset.hs); NC.hs = h.hs; if (!NC.name.trim()) NC.name = h.name; delete NC.err.hs; ncRender(); };
ACT['nc-hsclear'] = () => { NC.hs = ''; NC.hsQ = ''; ncRender(); const i = $('#nc-hsq'); if (i) i.focus(); };
CHG.nc = el => { NC[el.dataset.k] = el.value; if (el.dataset.k === 'am' && NC.backup === el.value) NC.backup = ''; ncRender(); };
ACT['nc-save'] = () => {
  const v = NC; v.err = {}; const name = v.name.trim(); const hs = hsFind(v.hs);
  if (!name) v.err.name = 'Enter the client\'s name.';
  else if (S.clients.some(c => c.name.toLowerCase() === name.toLowerCase())) v.err.name = 'There\'s already a client with this name.';
  if (!v.hs.trim()) v.err.hs = 'Pick the HubSpot company so the app can read the budget.';
  else if (hs.used || hs.none) v.err.hs = 'Pick a HubSpot company that isn\'t linked yet.';
  if (Object.keys(v.err).length) { ncRender(); const f = $('.cx-fp .err'); if (f) f.focus(); return; }
  let id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'client'; while (clientById(id)) id += '-2';
  const c = { id, name, am: v.am, backup: v.backup || null, status: 'Active', currency: v.currency, tz: v.tz, kind: 'lead', split: 'Flexible', bandOverride: null, muteUntil: null, pilot: false, hs: hs.hs, total: hs.total, hsSync: 'synced', hsLast: S.clock, isNew: true };
  S.clients.push(c);
  logChange({ source: 'App', who: S.user, client: c.id, level: 'client', old: '—', new: `Added ${name} (HubSpot ${hs.hs}, ${fmtMoney(hs.total)} a month), AM ${pname(v.am)}`, status: 'applied', confirmedBy: S.user, confirmedAt: S.clock, note: 'New client' });
  const acct = v.acct; closeAllModals();
  if (acct) CHG.map({ dataset: { id: acct }, value: c.id }); else { bump(); render(); }
  toast(`${esc(name)} added${acct ? ' and its account mapped' : ''}. Logged.`);
};
ACT['cx-add'] = () => openNewClient(null);
/* "+ New client" in the Needs mapping dropdown */
CHG['cx-pick'] = el => { if (el.value === '__new') { el.value = ''; openNewClient(el.dataset.cxmap); } };

/* ----- client page for a client with no ad accounts yet ----- */
const clientRouteV1 = ROUTES.client;
ROUTES.client = id => {
  const c = clientById(id); if (!c) return clientRouteV1(id);
  if (clientLines(c.id).length) return clientRouteV1(id);
  const accs = S.accounts.filter(a => a.client === c.id);
  return `<div class="ap-overline" style="margin-bottom:4px"><a href="#board" class="muted">Pacing board</a> / ${esc(c.name)}</div>
  <div class="cl-head"><div class="cl-id"><div class="ap-overline">Client</div><div class="cl-title"><h1>${esc(c.name)}</h1><span class="pp pp-info">Waiting for data</span></div>
    <div class="cl-meta small">${esc(pname(c.am))}<span class="dotsep">·</span>${fmtMoney(c.total)} a month in HubSpot<a class="ap-link cm-hs" href="#client-${c.id}" data-act="hs-open" data-id="${c.id}">HubSpot #${esc(c.hs)} ${ic('ext')}</a></div></div>
    <div class="cl-btns"><button class="btn" data-act="cx-edit" data-id="${c.id}">${ic('edit')}Edit client</button></div></div>
  <section class="card nc-wait"><h2>Getting ${esc(c.name)} ready</h2><p class="muted">Pacing starts once an ad account is mapped and the next daily load (6:00 am) brings in its spend.</p>
    <ol class="nc-steps">
      <li class="done">${ic('check')}<span><b>Client added</b><span class="small muted">Budget ${fmtMoney(c.total)} a month from HubSpot #${esc(c.hs)}</span></span></li>
      <li class="${accs.length ? 'done' : ''}">${accs.length ? ic('check') : '<i class="nc-dot">2</i>'}<span><b>Map ad accounts</b><span class="small muted">${accs.length ? accs.map(a => esc(CHANNELS[a.ch].name) + ' ' + esc(a.id)).join(', ') : 'Link this client\'s Windsor.ai accounts'}</span></span>${accs.length ? '' : '<a class="btn sm" href="#clients" data-act="nc-goacc">Map accounts</a>'}</li>
      <li>${'<i class="nc-dot">3</i>'}<span><b>First data load</b><span class="small muted">${accs.length ? 'Tomorrow at 6:00 am. The pacing board and this page fill in after that.' : 'After an account is mapped'}</span></span></li>
      <li><i class="nc-dot">4</i><span><b>Set KPI targets</b><span class="small muted">Optional at the start. Pacing works without them.</span></span><button class="btn sm ghost" data-act="kt-edit" data-id="${c.id}">Set up</button></li>
    </ol></section>`;
};
ACT['nc-goacc'] = (el, e) => { if (e) e.preventDefault(); UI.cxF = UI.cxF || { who: 'all', st: '', q: '', ch: '', ign: false }; UI.cxF.tab = 'accounts'; location.hash = '#clients'; };
ACT['cx-new'] = el => openNewClient(el.dataset.id);
