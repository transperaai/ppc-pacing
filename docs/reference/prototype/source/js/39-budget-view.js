/* ================= Budget register as a view of the pacing board (SOW D3, D11) =================
   Same rows, filters and AM tabs as the board. Shows what's agreed (lines + Extras), what's set in the
   ad platforms next to what's needed, and HubSpot status. Replaces the separate Budgets & flights page.
   The one-off budget sheet import lives in Clients & accounts. */
(function () { const i = NAV.findIndex(n => n.r === 'budgets'); if (i >= 0) NAV.splice(i, 1); })();
const bvPacing = ROUTES.board;
const bvToggle = v => `<div class="seg bv-tog" role="group" aria-label="Board view"><button data-act="bv-view" data-k="pacing" aria-pressed="${v !== 'budgets'}">${ic('pulse')}Pacing</button><button data-act="bv-view" data-k="budgets" aria-pressed="${v === 'budgets'}">${ic('wallet')}Budgets</button></div>`;
ROUTES.board = () => {
  boardState();
  return bvPacing().replace('<div class="page-h bd-h"><div class="sp">', '<div class="page-h bd-h bv-h"><div class="sp">').replace(/(<div class="sub">[^<]*<\/div><\/div>)/, `$1${bvToggle('pacing')}`);
};
ROUTES.budgets = () => { boardState(); return bvRender(); };
ACT['bv-view'] = el => { location.hash = el.dataset.k === 'budgets' ? '#budgets' : '#board'; };
ACT['bv-mis'] = () => { UI.bd.mis = !UI.bd.mis; render(); };

/* what the platform budgets say against what is needed per day */
function bvPlatform(l) {
  const sg = suggestions(l); const need = sg.needed, cur = sg.currentTotal;
  if (need == null || !isFinite(need) || cur == null) return { txt: '<span class="muted">—</span>', mis: false };
  const rel = cur ? cur / need - 1 : 1; const ok = Math.abs(rel) <= .1;
  const tag = ok ? '<span class="pp pp-ok">Matches</span>' : `<span class="pp pp-warn">${rel > 0 ? 'Too high' : 'Too low'}</span>`;
  return { mis: !ok, txt: `<div class="bv-pl"><span class="tnum">${fmtMoney(Math.round(cur))}/day set</span><span class="small muted">needs ${fmtMoney(Math.round(need))}/day</span></div>${tag}` };
}
const bvLines = l => {
  const fs = (l.flights && l.flights.length ? l.flights : [{ start: 1, end: MONTH_DAYS, amount: l.bau }]).slice().sort((a, b) => a.start - b.start);
  const lines = fs.length === 1 ? `<span>All of December ${fmtMoney(fs[0].amount)}</span>` : fs.map(f => `<span>${f.start}–${f.end} Dec ${fmtMoney(f.amount)}</span>`).join('');
  const ex = l.extras.filter(x => !x.closed).map(x => `<span class="bv-ex">+ Extra ${esc(x.name)} ${fmtMoney(x.amount)}, ${x.start}–${x.end} Dec</span>`).join('');
  return `<div class="bv-lines">${lines}${ex}</div>`;
};
const bvSync = c => c.hsSync === 'failed' ? '<span class="pp pp-danger">Out of sync</span>' : c.hsSync === 'pending' ? '<span class="pp pp-warn">Waiting</span>' : '<span class="pp pp-ok">Synced</span>';
function bvRender() {
  const F = UI.bd;
  const all = S.clients.filter(c => c.status !== 'Churned');
  const linesOf = c => clientLines(c.id).filter(l => !F.ch || l.ch === F.ch);
  let rows = all.filter(c => (!F.am || c.am === F.am) && (!F.ch || clientLines(c.id).some(l => l.ch === F.ch)) && (!F.q || c.name.toLowerCase().includes(F.q.toLowerCase())))
    .map(c => ({ c, ls: linesOf(c).map(l => ({ l, pl: bvPlatform(l) })) }));
  const misN = rows.filter(r => r.ls.some(x => x.pl.mis)).length;
  if (F.mis) rows = rows.filter(r => r.ls.some(x => x.pl.mis));
  rows.sort((a, b) => a.c.name.localeCompare(b.c.name));
  const tot = sum(rows.map(r => r.c.total));
  UI.bvOpen = UI.bvOpen || {};
  const isOpen = r => UI.bvOpen[r.c.id] != null ? UI.bvOpen[r.c.id] : r.ls.some(x => x.pl.mis);   // open by default only where platform budgets are off
  const body = rows.map(r => { const { c, ls } = r; const open = isOpen(r); return `<tbody class="bv-client${open ? ' open' : ''}">
      <tr class="bv-row" data-id="${c.id}"><td class="bv-n"><span class="bv-nn"><button class="tw" data-act="bv-tog" data-id="${c.id}" aria-expanded="${open}" aria-label="${open ? 'Collapse' : 'Expand'} ${esc(c.name)}">${ic('chev')}</button><span class="bv-nt"><a href="#client-${c.id}">${esc(c.name)}</a><span class="small muted">${esc(pname(c.am))}</span></span></span></td>
        <td class="num"><b class="tnum">${fmtMoney(c.total)}</b></td><td class="small muted">${ls.length} channel${ls.length === 1 ? '' : 's'}</td><td>${open ? '' : (() => { const n = ls.filter(x => x.pl.mis).length; return n ? `<span class="pp pp-warn">${n} off</span>` : '<span class="pp pp-ok">All match</span>'; })()}</td>
        <td>${bvSync(c)}</td><td class="bv-act"><button class="btn sm" data-act="edit-budget" data-id="${c.id}"${gate('Editor')}>${ic('edit')}Edit</button></td></tr>
      ${!open ? '' : ls.map(({ l, pl }) => `<tr class="bv-sub" data-act="go" data-href="#client-${c.id}" tabindex="0"><td class="bv-sn">${chBadge(l.ch)}</td><td class="num tnum">${fmtMoney(l.budget)}</td><td>${bvLines(l)}</td><td class="bv-plc"><div class="bv-plw">${pl.txt}</div></td><td></td><td></td></tr>`).join('')}</tbody>`; }).join('');
  return `<div class="page-h bd-h bv-h"><div class="sp"><div class="ap-overline">Budget register</div><h1>December 2026 budgets</h1><div class="sub">What's agreed with each client, ex fees and GST, next to what's set in the ad platforms.</div></div>${bvToggle('budgets')}</div>
  <div class="bd-bar" role="group" aria-label="Filters">
    <div class="seg" role="group" aria-label="Account manager"><button data-act="bd-am" data-k="" aria-pressed="${!F.am}">All</button>${AM_IDS.map(a => `<button data-act="bd-am" data-k="${a}" aria-pressed="${F.am === a}">${esc(pname(a).split(' ')[0])}</button>`).join('')}</div>
    ${sel([['', 'All channels']].concat(CH_KEYS.map(k => [k, CHANNELS[k].name])), F.ch, 'data-chg="bd-f" data-k="ch" aria-label="Channel"')}
    <button class="q-link bv-misl${F.mis ? ' on' : ''}" data-act="bv-mis" aria-pressed="${!!F.mis}">${ic('alert')}<span>${misN} client${misN === 1 ? '' : 's'} with platform budgets off</span></button>
    <span class="sp"></span><div class="search-s">${ic('search')}<input class="in" type="search" placeholder="Search clients" aria-label="Search clients" value="${esc(F.q)}" data-inp="bd-q"></div></div>
  <section class="card bd-card"><div class="bd-tools"><span class="small muted">${rows.length} client${rows.length === 1 ? '' : 's'}, ${fmtMoney(tot)} a month</span><span class="sp"></span>
    <button class="btn sm ghost" data-act="bv-all" data-v="1">Expand all</button><button class="btn sm ghost" data-act="bv-all" data-v="0">Collapse all</button>
    <button class="btn sm ghost" data-act="bv-csv">${ic('download')}Export CSV</button></div>
  ${rows.length ? `<div class="scroll"><table class="bv"><thead><tr><th>Client / channel</th><th class="num">December</th><th>How it's set</th><th>In the ad platform</th><th>HubSpot</th><th></th></tr></thead>${body}</table></div>`
    : `<div class="bd-empty">${ic('mood-smile')}<span>No clients match these filters.</span></div>`}</section>`;
}
ACT['bv-csv'] = () => toast('Budget register exported as CSV (prototype)', 'ok', 'download');

/* ---------- one-off budget sheet import (setup), in Clients & accounts ---------- */
const bvClients = ROUTES.clients;
ROUTES.clients = () => {
  const html = bvClients();
  const card = `<section class="card bv-imp"><div class="card-h"><h3>Budget sheet import</h3><span class="small muted">One-off, at setup</span><span class="sp"></span><button class="btn sm" data-act="bv-import"${gate('Admin')}>${ic('download')}Import budget sheet</button></div>
    <div class="card-b small muted">Loads the current budget sheet into the budget register once. Problems in the sheet are listed for the client to fix; nothing is imported until you confirm.${S.budgetImport ? ` <b class="bv-done">Imported ${esc(fmtDT(S.budgetImport.at))} by ${esc(pname(S.budgetImport.by))}: ${S.budgetImport.n} lines.</b>` : ''}</div></section>`;
  const i = html.indexOf('<section'); return i < 0 ? html + card : html.slice(0, i) + card + html.slice(i);
};
ACT['bv-import'] = () => {
  if (!can('Admin')) return;
  const n = sum(S.clients.filter(c => c.status !== 'Churned').map(c => clientLines(c.id).length));
  const probs = [['Row 18', '"Harbor Dental" not found. Did you mean Harbour Dental?'], ['Row 41', 'Meta budget is blank for Bloom Pilates.'], ['Row 57', 'Channels add up to $11,500 but the total says $12,000 (Kinfolk).']];
  openModal({ title: 'Import budget sheet', sub: 'Aperitif budgets December 2026.xlsx', body: `<div class="stack">
      <div class="bv-sum"><div><b class="tnum">${n - probs.length}</b><span class="small muted">lines match the register</span></div><div><b class="tnum">${probs.length}</b><span class="small muted">problems to fix in the sheet</span></div></div>
      <div><h3>Problems</h3><ul class="bv-probs">${probs.map(([r, t]) => `<li><b>${r}</b> ${esc(t)}</li>`).join('')}</ul><p class="small muted">These lines are skipped. Fix them in the sheet and import again, or enter them in Edit budget.</p></div></div>`,
    foot: `<button class="btn" data-close>Cancel</button><button class="btn primary" data-act="bv-import-ok" data-n="${n - probs.length}">Import ${n - probs.length} lines</button>` });
};
ACT['bv-import-ok'] = el => {
  const n = +el.dataset.n; S.budgetImport = { at: S.clock, by: S.user, n };
  logChange({ source: 'App', who: S.user, level: 'import', old: '—', new: `Budget sheet imported: ${n} lines, 3 skipped`, effective: S.clock, confirmedBy: S.user, confirmedAt: S.clock, status: 'applied', note: 'One-off import at setup' });
  closeAllModals(); bump(); render(); toast(`Imported ${n} budget lines. 3 skipped, listed for the client to fix`, 'ok', 'check');
};

ACT['bv-tog'] = el => { UI.bvOpen = UI.bvOpen || {}; const id = el.dataset.id; UI.bvOpen[id] = el.getAttribute('aria-expanded') !== 'true'; render(); const b = $(`button[data-act="bv-tog"][data-id="${CSS.escape(id)}"]`); if (b) b.focus(); };
ACT['bv-all'] = el => { UI.bvOpen = UI.bvOpen || {}; const v = el.dataset.v === '1'; $$('tr.bv-row').forEach(r => { UI.bvOpen[r.dataset.id] = v; }); render(); };

/* Slack preview is temporary (prototype only): keep it under Admin */
(function () { const i = NAV.findIndex(n => n.r === 'slack'); if (i < 0) return; const it = NAV.splice(i, 1)[0]; it.g = 'admin'; const j = NAV.findIndex(n => n.r === 'notes'); NAV.splice(j < 0 ? NAV.length : j, 0, it); if (typeof ADMIN_ROUTES !== 'undefined' && !ADMIN_ROUTES.includes('slack')) ADMIN_ROUTES.push('slack'); })();
