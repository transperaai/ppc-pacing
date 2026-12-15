/* ================= Change log ================= */
const LEVELS = { total: 'Client total', channel: 'Channel budget', flight: 'Flights', extra: 'Extra', split: 'Channel split', link: 'Campaign link', setting: 'Setting', mapping: 'Account mapping', client: 'Client', user: 'User', alert: 'Alert', sync: 'HubSpot sync', protection: 'Protection' };
const statusPillCL = s => `<span class="pill ${{ applied: 'ok', pending: 'warn', rejected: 'grey', scheduled: 'info', conflict: 'crit', restored: 'violet' }[s] || 'grey'}">${esc({ rejected: 'Kept current', pending: 'Waiting' }[s] || s[0].toUpperCase() + s.slice(1))}</span>`;
const fmtVal = v => typeof v === 'number' ? fmtMoney(v) : esc(v == null ? '—' : v);
function changeTable(ents, compact) {
  if (!ents.length) return '<div class="empty">No entries match</div>';
  return `<div class="scroll"><table class="t"><thead><tr><th>When</th><th>Source</th><th>Who</th>${compact ? '' : '<th>Client</th>'}<th>Level</th><th>Old → new</th><th>Effective</th><th>Confirmed</th><th>Status</th><th>Why / note</th><th></th></tr></thead><tbody>
  ${ents.map(e => `<tr><td class="nowrap">${fmtDate(e.ts)}<div class="xs muted">${fmtTime(e.ts)}</div></td>
    <td><span class="pill ${e.source === 'HubSpot' ? 'warn' : e.source === 'System' ? 'grey' : 'info'} nodot">${esc(e.source)}</span></td>
    <td class="nowrap">${e.who && e.who.startsWith('hs:') ? `${esc(e.who.slice(3))}<div class="xs muted">HubSpot user</div>` : e.who === 'system' ? '<span class="muted">System</span>' : who(e.who)}</td>
    ${compact ? '' : `<td class="nowrap">${e.client ? `<a href="#client-${e.client}">${esc(clientById(e.client) ? clientById(e.client).name : e.client)}</a>` : '<span class="muted">Global</span>'}${e.ch ? '<div class="xs muted">' + esc(CHANNELS[e.ch].name) + '</div>' : ''}</td>`}
    <td class="nowrap">${esc(LEVELS[e.level] || e.level)}${compact && e.ch ? '<div class="xs muted">' + esc(CHANNELS[e.ch].name) + '</div>' : ''}</td>
    <td style="min-width:200px"><span class="muted">${fmtVal(e.old)}</span> → <b>${fmtVal(e.new)}</b></td>
    <td class="nowrap">${e.effective != null ? fmtDate(e.effective) : '<span class="muted">—</span>'}</td>
    <td class="nowrap">${e.confirmedBy ? esc(pname(e.confirmedBy)) + '<div class="xs muted">' + fmtDT(e.confirmedAt) + '</div>' : '<span class="muted">—</span>'}</td>
    <td>${statusPillCL(e.status)}</td><td style="min-width:180px" class="small">${esc(e.note || '')}</td>
    <td>${e.setting && e.status !== 'restored' ? `<button class="btn sm" data-act="restore" data-id="${e.id}"${gate('Admin')} title="Restore the value before this change">${ic('restore')}Restore</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
}
ROUTES.changelog = () => {
  const F = UI.logF;
  const ents = S.changelog.filter(e => (!F.source || e.source === F.source) && (!F.who || e.who === F.who) && (!F.client || e.client === F.client) && (!F.type || e.level === F.type) && (!F.from || e.ts >= tsOf(+F.from)) && (!F.to || e.ts < tsOf(+F.to + 1))).sort((a, b) => b.ts - a.ts);
  const whos = [...new Set(S.changelog.map(e => e.who))];
  const days = [['', 'Any']].concat(Array.from({ length: 10 }, (_, i) => [String(i + 1), (i + 1) + ' Dec']));
  return `${pageHead('Change log', 'Unified log — budgets, flights, Extras, splits, settings, mappings, users. Nothing is overwritten: old and new values are kept with who, when and why.', `${coTag()}`)}
  <section class="card"><div class="filters" role="group" aria-label="Change log filters">
    ${sel([['', 'All sources'], 'App', 'HubSpot', 'System'], F.source, 'data-chg="lf" data-k="source" aria-label="Source"')}
    ${sel([['', 'All users']].concat(whos.map(w => [w, w.startsWith('hs:') ? w.slice(3) + ' (HubSpot)' : pname(w)])), F.who, 'data-chg="lf" data-k="who" aria-label="User"')}
    ${sel([['', 'All clients']].concat(S.clients.map(c => [c.id, c.name])), F.client, 'data-chg="lf" data-k="client" aria-label="Client"')}
    ${sel([['', 'All types']].concat(Object.entries(LEVELS)), F.type, 'data-chg="lf" data-k="type" aria-label="Type"')}
    <span class="small muted">From</span>${sel(days.map(d => d[0] === '' ? ['', 'Any'] : d).concat([]), F.from, 'data-chg="lf" data-k="from" aria-label="From date"').replace('<select class="in"', '<select class="in" style="width:auto"')}
    <span class="small muted">to</span>${sel(days, F.to, 'data-chg="lf" data-k="to" aria-label="To date"')}
    <span class="sp"></span><span class="muted small">${ents.length} entries</span></div>
    ${changeTable(ents)}</section>`;
};
CHG.lf = el => { UI.logF[el.dataset.k] = el.value; render(); };
ACT['restore'] = el => {
  const e = S.changelog.find(x => x.id === el.dataset.id); if (!e || !can('Admin')) return;
  const st = e.setting; const scope = { global: 'G', band: 'B', client: 'C', cc: 'CC' }[st.scope];
  openModal({ title: 'Restore setting?', body: `<p><b>${esc(SDK[st.key].label)}</b>${st.target ? ' · ' + esc(st.target) : ''}</p><p>Set back to <b>${st.key === 'kpiTemplates' ? 'the client types before this change' : st.old === undefined ? 'inherited value' : esc(fmtSetting(st.key, st.old))}</b> (from ${esc(String(e.new))}). The restore is logged too.</p>`,
    foot: `<button class="btn" data-close>Cancel</button><button class="btn primary" data-act="restore-ok" data-id="${e.id}">Restore</button>` });
};
ACT['restore-ok'] = el => {
  const e = S.changelog.find(x => x.id === el.dataset.id); const st = e.setting; const scope = { global: 'G', band: 'B', client: 'C', cc: 'CC' }[st.scope];
  if (st.key === 'kpiTemplates') { const cur = JSON.parse(JSON.stringify(S.kpiTemplates)); S.kpiTemplates = JSON.parse(st.old); e.status = 'restored'; ctLog(cur, 'Restored client types from ' + fmtDT(e.ts)); closeAllModals(); return toast('Client types restored · logged'); }
  setSetting(scope, st.target, st.key, st.old, { note: 'Restored from change log entry of ' + fmtDT(e.ts) });
  S.changelog[S.changelog.length - 1].status = 'restored';
  closeAllModals(); render(); toast('Setting restored · logged');
};
