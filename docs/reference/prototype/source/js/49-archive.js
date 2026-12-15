/* ================= Archive a client (and restore) ================= */
/* Archived clients leave every list, the board, alerts and Slack. Their history, HubSpot link and budget lines are kept and come back on restore. */
const isArchived = c => !!(c && c.archivedAt);
function archiveSummary(c) {
  const accs = S.accounts.filter(a => a.client === c.id);
  const waiting = (S.pending || []).filter(p => p.client === c.id && p.status === 'pending').length;
  return { accs, waiting };
}
ACT['cx-archive'] = el => {
  const c = clientById(el.dataset.id); if (!c) return;
  const { accs, waiting } = archiveSummary(c);
  closeAllModals();
  openModal({ title: `<span class="ap-overline fp-ov">Archive client</span><span class="fp-title">${esc(c.name)}</span>`, drawer: true, label: 'Archive ' + c.name,
    body: `${c.status === 'Active' ? `<div class="note warn" style="margin-bottom:14px">${ic('alert')}<span>${esc(c.name)} is still Active. Archive is for clients who have left. To stop alerts for a while, use Paused or Mute alerts instead.</span></div>` : ''}
      <div class="f"><label>What happens</label><ul class="ar-list">
        <li>Leaves the pacing board, Budgets view, KPI targets, Winners and every client list.</li>
        <li>No more alerts or Slack messages for this client.</li>
        <li>${accs.length ? `Its ${accs.length} ad account${accs.length === 1 ? ' is' : 's are'} unmapped and ignored, so spend won't flag as unmapped.` : 'It has no mapped ad accounts.'}</li>
        ${waiting ? `<li>${waiting} budget change${waiting === 1 ? '' : 's'} waiting in Budget changes ${waiting === 1 ? 'is' : 'are'} kept as they are.</li>` : ''}
        <li>History, the change log and the HubSpot link are kept. Nothing is deleted.</li>
        <li>You can restore it any time from Clients & accounts, Archived.</li></ul></div>
      <div class="f"><label for="ar-why">Why</label><textarea class="in" id="ar-why" rows="3" placeholder="Contract ended 30 Nov"></textarea></div>`,
    foot: `<div class="fp-foot"><span class="sp"></span><button class="btn ghost" data-close>Cancel</button><button class="btn danger" data-act="ar-ok" data-id="${c.id}"${gate('Admin')}>${ic('archive')}Archive client</button></div>`,
    onMount: m => { m.classList.add('fp', 'cx-fp'); const t = $('#ar-why'); if (t) t.focus(); } });
};
ACT['ar-ok'] = el => {
  const c = clientById(el.dataset.id); const why = ($('#ar-why').value || '').trim();
  if (!why) { $('#ar-why').classList.add('err'); $('#ar-why').focus(); return toast('Add a reason'); }
  const lines = Object.values(S.lines).filter(l => l.client === c.id);
  c._lines = lines; lines.forEach(l => delete S.lines[l.id]);
  const accs = S.accounts.filter(a => a.client === c.id);
  accs.forEach(a => { a.archivedFrom = c.id; a.client = null; a.ignored = true; });
  c.archivedAt = S.clock; c.archivedBy = S.user; c.archivedWhy = why; c.statusBefore = c.status;
  S.clients = S.clients.filter(x => x.id !== c.id); (S.archived = S.archived || []).push(c);
  logChange({ source: 'App', who: S.user, client: c.id, level: 'client', old: c.status, new: 'Archived' + (accs.length ? ` (${accs.length} ad account${accs.length === 1 ? '' : 's'} unmapped)` : ''), status: 'applied', confirmedBy: S.user, confirmedAt: S.clock, note: why });
  bump(); closeAllModals();
  if (location.hash === '#client-' + c.id) location.hash = '#clients'; else render();
  toast(`${c.name} archived. Logged.`);
};
ACT['ar-restore'] = el => {
  const c = (S.archived || []).find(x => x.id === el.dataset.id); if (!c) return;
  (c._lines || []).forEach(l => { S.lines[l.id] = l; }); delete c._lines;
  const accs = S.accounts.filter(a => a.archivedFrom === c.id);
  accs.forEach(a => { a.client = c.id; a.ignored = false; delete a.archivedFrom; });
  S.archived = S.archived.filter(x => x.id !== c.id);
  delete c.archivedAt; delete c.archivedBy; delete c.archivedWhy; S.clients.push(c);
  logChange({ source: 'App', who: S.user, client: c.id, level: 'client', old: 'Archived', new: c.status + (accs.length ? ` (${accs.length} ad account${accs.length === 1 ? '' : 's'} mapped again)` : ''), status: 'applied', confirmedBy: S.user, confirmedAt: S.clock, note: 'Restored' });
  bump(); render(); toast(`${c.name} restored. Logged.`);
};
/* archived client page */
const clientRouteV2 = ROUTES.client;
ROUTES.client = id => {
  const c = clientById(id);
  if (!isArchived(c)) return clientRouteV2(id);
  return `<div class="ap-overline" style="margin-bottom:4px"><a href="#clients" class="muted">Clients & accounts</a> / ${esc(c.name)}</div>
  <div class="cl-head"><div class="cl-id"><div class="ap-overline">Client</div><div class="cl-title"><h1>${esc(c.name)}</h1><span class="pp pp-grey">Archived</span></div>
    <div class="cl-meta small">Archived ${fmtDate(c.archivedAt)} by ${esc(pname(c.archivedBy))}</div></div>
    <div class="cl-btns"><button class="btn" data-act="ar-restore" data-id="${c.id}"${gate('Admin')}>${ic('restore')}Restore client</button></div></div>
  <section class="card nc-wait"><h2>This client is archived</h2><p class="muted">It isn't paced and gets no alerts. Its history is kept below and in the Change log.</p>
    <div class="cl-dl" style="margin-top:12px"><div class="cl-dr"><span>Why</span><span>${esc(c.archivedWhy || '')}</span></div><div class="cl-dr"><span>Status before</span><span>${esc(c.statusBefore || c.status)}</span></div><div class="cl-dr"><span>AM</span><span>${esc(pname(c.am))}</span></div><div class="cl-dr"><span>HubSpot</span><span>#${esc(c.hs || '')}</span></div><div class="cl-dr"><span>Ad accounts</span><span>${S.accounts.filter(a => a.archivedFrom === c.id).map(a => esc(CHANNELS[a.ch].name) + ' ' + esc(a.id)).join(', ') || 'None'}</span></div></div></section>
  <section class="card" style="margin-top:16px;padding:0"><div class="card-h" style="padding:14px 20px"><h3>Change history</h3></div>${changeTable(S.changelog.filter(e => e.client === c.id).sort((a, b) => b.ts - a.ts), true)}</section>`;
};
