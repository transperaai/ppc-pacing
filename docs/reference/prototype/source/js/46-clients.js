/* ================= Clients & accounts v2: three tabs, rows + side panels, no sideways scrolling ================= */
const CL_STAT = { Active: 'pp-ok', Paused: 'pp-warn', Offboarding: 'pp-warn', Churned: 'pp-grey' };
ROUTES.clients = () => {
  const F = UI.cxF || (UI.cxF = { tab: UI.clientsTab === 'mapping' ? 'accounts' : 'clients', who: 'all', st: '', q: '', ch: '', ign: false });
  const unm = S.accounts.filter(a => !a.client && !a.ignored);
  const tab = (k, l, n, warn) => `<button role="tab" aria-selected="${F.tab === k}" data-act="cx-tab" data-k="${k}">${l}${n != null ? ` <span class="bc-n${warn ? ' warn' : ''}">${n}</span>` : ''}</button>`;
  let body = '';
  if (F.tab === 'clients') {
    const q = F.q.trim().toLowerCase();
    const list = S.clients.filter(c => (F.who !== 'mine' || c.am === S.user) && (!F.st || c.status === F.st) && (!q || c.name.toLowerCase().includes(q)));
    body = `<div class="al-f">
      <div class="seg" role="group" aria-label="Whose clients">${[['mine', 'Mine'], ['all', 'All AMs']].map(([k, l]) => `<button data-act="cx-who" data-k="${k}" aria-pressed="${F.who === k}">${l}</button>`).join('')}</div>
      ${sel([['', 'Any status'], 'Active', 'Paused', 'Offboarding', 'Churned'], F.st, 'data-chg="cx-f" data-k="st" aria-label="Status"')}
      <span class="sp"></span><span class="small muted">${list.length} client${list.length === 1 ? '' : 's'}</span>
      <div class="search-s">${ic('search')}<input class="in" type="search" placeholder="Search clients" aria-label="Search clients" value="${esc(F.q)}" data-inp="cx-q"></div>
      <button class="btn primary" data-act="cx-add"${gate('Editor')}>${ic('plus')}Add client</button></div>
    <div class="cl-list"><div class="cx-row cl-h" role="presentation"><span>Client</span><span>Account manager</span><span>Status</span><span>Size band</span><span>Ad accounts</span><span></span></div>
    ${list.map(c => { const ls = clientLines(c.id); const accs = S.accounts.filter(a => a.client === c.id && !a.ignored).length;
      return `<div class="cx-row" data-act="cx-edit" data-id="${c.id}" tabindex="0" role="button" aria-label="Edit ${esc(c.name)}">
        <span class="cl-2"><span class="cx-n"><a class="bc-c" href="#client-${c.id}">${esc(c.name)}</a><span class="ch-icons">${ls.map(l => `<span class="chm" title="${esc(CHANNELS[l.ch].name)}">${chBadge(l.ch, false)}</span>`).join('')}</span></span><span class="small muted">${fmtMoney(c.total)} a month${c.pilot ? ', pilot' : ''}${ls.length ? '' : ', waiting for data'}</span></span>
        <span class="cl-2"><span>${esc(pname(c.am))}</span><span class="small muted">Backup ${esc(c.backup ? pname(c.backup) : 'none')}</span></span>
        <span><span class="pp ${CL_STAT[c.status] || 'pp-grey'}">${esc(c.status)}</span>${c.muteUntil ? `<span class="small muted cx-mute">Muted to ${c.muteUntil} Dec</span>` : ''}</span>
        <span class="cl-2"><span>${bandName(bandOf(c))}</span><span class="small muted">${c.bandOverride ? 'Set by hand' : 'From budget'}</span></span>
        <span>${accs}</span>
        <span class="cl-act"><button class="btn sm" data-act="cx-edit" data-id="${c.id}" tabindex="-1">Edit</button></span></div>`; }).join('') || '<div class="sg-empty">No clients match</div>'}</div>
    ${(S.archived || []).length ? `<details class="card al-uat"><summary>${ic('chev')}Archived <span class="muted small">(${S.archived.length})</span></summary><div class="cl-list cx-ignl">${S.archived.map(c => `<div class="cx-row ar-row"><span class="cl-2"><a class="bc-c" href="#client-${c.id}">${esc(c.name)}</a><span class="small muted">Archived ${fmtDate(c.archivedAt)} by ${esc(pname(c.archivedBy))}</span></span><span class="cl-2"><span>${esc(pname(c.am))}</span><span class="small muted ar-why" title="${esc(c.archivedWhy || '')}">${esc(c.archivedWhy || '')}</span></span><span><span class="pp pp-grey">Archived</span></span><span></span><span></span><span class="cl-act"><button class="btn sm" data-act="ar-restore" data-id="${c.id}"${gate('Admin')}>Restore</button></span></div>`).join('')}</div></details>` : ''}`;
  } else if (F.tab === 'accounts') {
    const q = F.q.trim().toLowerCase();
    const chs = [...new Set(S.accounts.map(a => a.ch))];
    const mapped = S.accounts.filter(a => a.client && !a.ignored && (!F.ch || a.ch === F.ch) && (!q || (a.name + ' ' + a.id + ' ' + clientById(a.client).name).toLowerCase().includes(q)));
    const ign = S.accounts.filter(a => a.ignored);
    const accRow = a => `<div class="cx-row cx-acc${a.ignored ? ' off' : ''}" data-act="cx-acc" data-id="${esc(a.id)}" tabindex="0" role="button" aria-label="Edit ${esc(a.name)}">
      <span class="cl-2"><span class="cx-n">${chBadge(a.ch, false)}<b>${esc(a.name)}</b></span><span class="small muted cx-id">${esc(a.id)}</span></span>
      <span class="cl-2"><span>${a.client ? esc(clientById(a.client).name) : '<span class="muted">Not mapped</span>'}</span><span class="small muted">${esc(CHANNELS[a.mappedCh || a.ch].name)}${a.include === false && !a.ignored ? ', left out of pacing' : ''}</span></span>
      <span class="tnum">${a.spendY == null ? '<span class="pp pp-danger">No data</span>' : fmtMoney(a.mtd)}</span>
      <span class="small muted">${fmtDT(a.lastLoad)}</span>
      <span class="cl-act"><button class="btn sm" data-act="cx-acc" data-id="${esc(a.id)}" tabindex="-1">Edit</button></span></div>`;
    body = `${unm.length ? `<section class="cx-need"><h2>Needs mapping <span class="bc-n warn">${unm.length}</span></h2><p class="small muted">Spend from these accounts isn't counted in pacing until they're linked to a client.</p>
      ${unm.map(a => { const pick = sel([['', 'Choose a client']].concat(S.clients.filter(c => c.status !== 'Churned').map(c => [c.id, c.name])).concat([['__new', '+ New client']]), a.suggested || '', `data-cxmap="${esc(a.id)}" data-chg="cx-pick" aria-label="Client for ${esc(a.name)}"`).replace('class="in"', 'class="in sm cx-sel"');
        const head = `${chBadge(a.ch, false)}<div class="cx-cm"><b>${esc(a.name)}</b><span class="small muted">${esc(CHANNELS[a.ch].name)} ${esc(a.id)}, first seen ${fmtDate(a.firstSeen || tsOf(10))}, ${fmtMoney(a.mtd)} spent this month</span>`;
        return a.suggested ? `<div class="cx-card">${head}<span class="small cx-why">Looks like ${esc(clientById(a.suggested).name)}</span></div>${pick}<button class="btn sm primary" data-act="cx-map" data-id="${esc(a.id)}"${gate('Editor')}>Map</button><button class="btn sm ghost" data-act="cx-ign" data-id="${esc(a.id)}"${gate('Editor')} title="Not a client account, e.g. an internal test account">Ignore</button></div>`
          : `<div class="cx-card nc">${head}<span class="small cx-why">${ic('sparkle')}No client matches. Looks like a new client.</span></div><button class="btn sm primary" data-act="cx-new" data-id="${esc(a.id)}"${gate('Editor')}>${ic('plus')}Add as new client</button><details class="cx-other"><summary class="btn sm ghost">Map to existing</summary><div class="cx-op">${pick}<button class="btn sm" data-act="cx-map" data-id="${esc(a.id)}"${gate('Editor')}>Map</button></div></details><button class="btn sm ghost" data-act="cx-ign" data-id="${esc(a.id)}"${gate('Editor')} title="Not a client account, e.g. an internal test account">Ignore</button></div>`; }).join('')}
      <p class="small muted">Matches come from the account name. New clients are linked to their HubSpot company so the budget can be read.</p></section>` : `<div class="cx-ok">${ic('check')}Every ad account is mapped.</div>`}
    <div class="al-f">${sel([['', 'All channels']].concat(chs.map(k => [k, CHANNELS[k].name])), F.ch, 'data-chg="cx-f" data-k="ch" aria-label="Channel"')}
      <span class="sp"></span><span class="small muted">${mapped.length} mapped account${mapped.length === 1 ? '' : 's'}</span>
      <div class="search-s">${ic('search')}<input class="in" type="search" placeholder="Search account or client" aria-label="Search account or client" value="${esc(F.q)}" data-inp="cx-q"></div></div>
    <div class="cl-list"><div class="cx-row cx-acc cl-h" role="presentation"><span>Ad account</span><span>Client</span><span>Spend this month</span><span>Last load</span><span></span></div>${mapped.map(accRow).join('') || '<div class="sg-empty">No accounts match</div>'}</div>
    ${ign.length ? `<details class="card al-uat"><summary>${ic('chev')}Ignored accounts <span class="muted small">(${ign.length})</span></summary><div class="cl-list cx-ignl">${ign.map(accRow).join('')}</div></details>` : ''}`;
  } else {
    const last = S.changelog.filter(e => e.level === 'import').sort((a, b) => b.ts - a.ts)[0];
    body = `<section class="card cx-imp"><h2>Budget sheet import</h2><p>Loads the current budget sheet into the app once, at setup. You'll see what matches and what doesn't before anything is imported.</p>
      ${last ? `<p class="small muted">Last import ${fmtDT(last.ts)} by ${esc(pname(last.who))}: ${esc(last.new)}.</p>` : '<p class="small muted">Not imported yet.</p>'}
      <button class="btn primary" data-act="bv-import"${gate('Admin')}>${ic('download')}Import budget sheet</button></section>`;
  }
  return `${pageHead('Clients & accounts', 'Who looks after each client, and which ad accounts belong to them.', gateHint('Editor'))}
  <div class="bc-bar"><div class="tabs" role="tablist" aria-label="Clients and accounts">${tab('clients', 'Clients', S.clients.length)}${tab('accounts', 'Ad accounts', unm.length ? unm.length + ' to map' : null, !!unm.length)}${tab('import', 'Budget sheet import')}</div></div>${body}`;
};
ACT['cx-tab'] = el => { const F = UI.cxF; F.tab = el.dataset.k; F.q = ''; render(); };
ACT['cx-who'] = el => { UI.cxF.who = el.dataset.k; render(); };
CHG['cx-f'] = el => { UI.cxF[el.dataset.k] = el.value; render(); };
INP['cx-q'] = el => { UI.cxF.q = el.value; const pos = el.selectionStart; render(); const i = document.querySelector('[data-inp="cx-q"]'); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch (e) { } } };
ACT['cl-tab'] = el => { UI.cxF = UI.cxF || {}; UI.cxF.tab = el.dataset.t === 'mapping' ? 'accounts' : 'clients'; render(); };
document.addEventListener('keydown', ev => { if (ev.key !== 'Enter' || !ev.target.classList || !ev.target.classList.contains('cx-row')) return; const a = ev.target.dataset.act; if (ACT[a]) ACT[a](ev.target, ev); });

/* ---- map / ignore from the Needs mapping cards ---- */
ACT['cx-map'] = el => {
  const s = document.querySelector(`[data-cxmap="${el.dataset.id}"]`);
  if (!s.value) { s.classList.add('err'); s.focus(); return toast('Choose a client first'); }
  CHG.map({ dataset: { id: el.dataset.id }, value: s.value });
};
ACT['cx-ign'] = el => CHG['map-ign']({ dataset: { id: el.dataset.id }, checked: true });

/* ---- client edit panel ---- */
let CX = null;
ACT['cx-edit'] = (el, ev) => {
  if (ev && ev.target.closest && ev.target.closest('a')) return;
  const c = clientById(el.dataset.id); if (!c) return;
  CX = { id: c.id, v: { am: c.am, backup: c.backup || '', status: c.status, currency: c.currency, tz: c.tz, bandOverride: c.bandOverride || '', split: c.split, muteUntil: c.muteUntil ? String(c.muteUntil) : '', pilot: !!c.pilot } };
  openModal({ title: `<span class="ap-overline fp-ov">Client</span><span class="fp-title">${esc(c.name)}</span>`, drawer: true, label: 'Edit ' + c.name,
    body: '<div id="cx-root"></div>',
    foot: `<div class="fp-foot"><a class="btn" href="#client-${c.id}">${ic('building')}Open client</a><span class="fp-sum small" id="cx-sum"></span><span class="sp"></span><button class="btn ghost" data-close>Cancel</button><button class="btn primary" data-act="cx-save" id="cx-save"${gate('Editor')}>Save</button></div>`,
    onMount: m => { m.classList.add('fp', 'cx-fp'); cxRender(); }, onClose: () => { CX = null; } });
};
const CX_LBL = { am: 'Account manager', backup: 'Backup AM', status: 'Status', currency: 'Currency', tz: 'Time zone', bandOverride: 'Size band', split: 'Channel split', muteUntil: 'Mute alerts until', pilot: 'Pilot client' };
function cxRender() {
  const c = clientById(CX.id); const v = CX.v; const ro = can('Editor') ? '' : ' disabled';
  const amOpts = S.people.filter(p => p.active && (p.am || p.role !== 'Viewer')).map(p => [p.id, p.name]);
  const f = (k, ctl, help) => `<div class="f"><label for="cx-${k}">${CX_LBL[k]}</label>${ctl}${help ? `<div class="small muted">${help}</div>` : ''}</div>`;
  const s = (k, opts) => sel(opts, v[k], `id="cx-${k}" data-chg="cx-v" data-k="${k}"${ro}`);
  const accs = S.accounts.filter(a => a.client === c.id);
  $('#cx-root').innerHTML = `
    <h3 class="cx-h">People</h3>
    <div class="cx-2">${f('am', s('am', amOpts))}${f('backup', s('backup', [['', 'None']].concat(amOpts.filter(o => o[0] !== v.am))))}</div>
    <h3 class="cx-h">Status</h3>
    ${f('status', s('status', ['Active', 'Paused', 'Offboarding', 'Churned']), 'Paused and churned clients are left out of pacing and alerts.')}
    ${f('muteUntil', s('muteUntil', [['', 'Not muted'], ['14', '14 Dec'], ['18', '18 Dec'], ['31', '31 Dec']]), 'Alerts still show in the app but don\'t go to Slack.')}
    <div class="tm-sw">${sw(v.pilot, `data-chg="cx-pilot"${ro}`, '<b>Pilot client</b>')}<div class="small muted">Part of the first rollout group.</div></div>
    <h3 class="cx-h">Budget</h3>
    <div class="cx-2">${f('bandOverride', s('bandOverride', [['', 'From budget: ' + bandName(autoBand(c.total))]].concat(S.bands.map(b => [b.id, b.name]))), 'Sets what counts as a big change.')}${f('split', s('split', [['Flexible', 'Flexible'], ['Locked', 'Locked']]), 'Locked keeps channel budgets fixed when the total changes.')}</div>
    <h3 class="cx-h">Region</h3>
    <div class="cx-2">${f('currency', s('currency', ['AUD', 'NZD', 'USD', 'GBP']))}${f('tz', s('tz', ['Australia/Melbourne', 'Australia/Sydney', 'Australia/Brisbane', 'Australia/Perth', 'Pacific/Auckland']))}</div>
    <h3 class="cx-h">Linked</h3>
    <div class="cl-dl">${accs.map(a => `<div class="cl-dr"><span>${chBadge(a.ch, false)} ${esc(CHANNELS[a.ch].name)}</span><span>${esc(a.name)}<span class="small muted"> ${esc(a.id)}${a.ignored ? ', ignored' : ''}</span></span></div>`).join('') || '<div class="cl-dr"><span>Ad accounts</span><span class="muted">None mapped</span></div>'}<div class="cl-dr"><span>HubSpot</span><span>${hsLink(c)}</span></div></div>
    <div class="tm-danger" style="margin-top:18px"><div><b>Archive client</b><div class="small muted">For clients who have left. Removes it from every list and stops alerts. History is kept and it can be restored.</div></div><button class="btn sm danger-o" data-act="cx-archive" data-id="${c.id}"${gate('Admin')}>Archive</button></div>`;
  cxSum();
}
function cxChanges() { const c = clientById(CX.id); return Object.keys(CX.v).filter(k => String(CX.v[k] ?? '') !== String((k === 'pilot' ? !!c.pilot : c[k]) ?? '')); }
function cxSum() { const n = cxChanges(); const s = $('#cx-sum'); if (s) s.textContent = n.length ? 'Changing ' + n.map(k => CX_LBL[k].toLowerCase()).join(', ') : ''; const b = $('#cx-save'); if (b && can('Editor')) b.disabled = !n.length; }
CHG['cx-v'] = el => { CX.v[el.dataset.k] = el.value; if (el.dataset.k === 'am' && CX.v.backup === el.value) CX.v.backup = ''; cxRender(); };
CHG['cx-pilot'] = el => { CX.v.pilot = el.checked; cxSum(); };
ACT['cx-save'] = () => {
  const c = clientById(CX.id); const ks = cxChanges(); if (!ks.length) return;
  ks.forEach(k => {
    if (k === 'pilot') { c.pilot = CX.v.pilot; logChange({ source: 'App', who: S.user, client: c.id, level: 'client', old: c.pilot ? 'Not pilot' : 'Pilot', new: c.pilot ? 'Pilot client' : 'Not pilot', status: 'applied', confirmedBy: S.user, confirmedAt: S.clock }); return; }
    CHG.cl({ dataset: { id: c.id, k }, value: CX.v[k] });
  });
  bump(); closeAllModals(); render(); toast(`${c.name}: ${ks.map(k => CX_LBL[k].toLowerCase()).join(', ')} saved. Logged.`);
};

/* ---- account edit panel ---- */
ACT['cx-acc'] = el => {
  const a = S.accounts.find(x => x.id === el.dataset.id); if (!a) return; const ro = can('Editor') ? '' : ' disabled';
  openModal({ title: `<span class="ap-overline fp-ov">${esc(CHANNELS[a.ch].name)} ad account</span><span class="fp-title">${esc(a.name)}</span>`, drawer: true, label: 'Edit ' + a.name,
    body: `<div class="f"><label for="cxa-c">Client</label>${sel([['', 'Not mapped']].concat(S.clients.map(c => [c.id, c.name])), a.client || '', `id="cxa-c"${ro}`)}<div class="small muted">Spend joins this client's ${esc(CHANNELS[a.ch].name)} pacing from the next load.</div></div>
      <div class="tm-sw">${sw(a.include !== false, `id="cxa-inc"${ro}`, '<b>Count in pacing</b>')}<div class="small muted">Off keeps it mapped but leaves its spend out, e.g. a brand account paid separately.</div></div>
      <div class="tm-sw">${sw(!!a.ignored, `id="cxa-ign"${ro}`, '<b>Ignore this account</b>')}<div class="small muted">For accounts that aren't a client's, like internal tests. No unmapped alerts.</div></div>
      <div class="f" style="margin-top:12px"><label>Details</label><div class="cl-dl"><div class="cl-dr"><span>Account ID</span><span>${esc(a.id)}</span></div><div class="cl-dr"><span>Spend this month</span><span>${fmtMoney(a.mtd)}</span></div><div class="cl-dr"><span>Spend ${DATA_DAY} Dec</span><span>${a.spendY == null ? 'No data' : fmtMoney(a.spendY)}</span></div><div class="cl-dr"><span>Last load</span><span>${fmtDT(a.lastLoad)}</span></div></div></div>`,
    foot: `<div class="fp-foot"><span class="sp"></span><button class="btn ghost" data-close>Cancel</button><button class="btn primary" data-act="cxa-save" data-id="${esc(a.id)}"${gate('Editor')}>Save</button></div>`,
    onMount: m => m.classList.add('fp', 'cx-fp') });
};
ACT['cxa-save'] = el => {
  const a = S.accounts.find(x => x.id === el.dataset.id); const c = $('#cxa-c').value || ''; const inc = $('#cxa-inc').checked; const ig = $('#cxa-ign').checked; let n = 0;
  if (c !== (a.client || '')) { CHG.map({ dataset: { id: a.id }, value: c }); n++; }
  if (inc !== (a.include !== false)) { CHG['map-inc']({ dataset: { id: a.id }, checked: inc }); n++; }
  if (ig !== !!a.ignored) { CHG['map-ign']({ dataset: { id: a.id }, checked: ig }); n++; }
  closeAllModals(); render(); if (n) toast('Account saved. Logged.');
};
