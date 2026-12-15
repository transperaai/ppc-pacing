/* ================= Clients & accounts ================= */
const lockScreen = need => `<div class="card lockscreen">${ic('lock')}<h2>${need === 'Admin' ? 'Admins only' : 'Editors only'}</h2><p class="muted">You’re viewing as <b>${S.role}</b>. ${need === 'Admin' ? 'Settings, System health and Team are visible to Admins.' : ''} Use the role switcher in the top bar (demo only) to change role.</p></div>`;
ROUTES.clients = () => {
  const tab = UI.clientsTab || 'register';
  const ro = can('Editor') ? '' : 'disabled title="Editors only"';
  const amOpts = S.people.filter(p => p.active && (p.am || p.role !== 'Viewer')).map(p => [p.id, p.name]);
  const unm = S.accounts.filter(a => !a.client && !a.ignored);
  const body = tab === 'register' ? `<div class="scroll"><table class="t"><thead><tr><th>Client</th><th>AM</th><th>Backup AM</th><th>Status</th><th>Currency</th><th>Time zone</th><th>Size band</th><th>Split mode ${coTag()}</th><th>Mute alerts until ${coTag('PROP')}</th><th>Pilot</th><th>HubSpot</th></tr></thead><tbody>
    ${S.clients.map(c => `<tr><td class="first nowrap"><a href="#client-${c.id}">${esc(c.name)}</a><div class="xs muted">${fmtMoney(c.total)}/month</div></td>
      <td>${sel(amOpts, c.am, `data-chg="cl" data-id="${c.id}" data-k="am" aria-label="Account manager" ${ro}`).replace('class="in"', 'class="in sm"')}</td>
      <td>${sel(amOpts, c.backup, `data-chg="cl" data-id="${c.id}" data-k="backup" aria-label="Backup AM" ${ro}`).replace('class="in"', 'class="in sm"')}</td>
      <td>${sel(['Active', 'Paused', 'Offboarding', 'Churned'], c.status, `data-chg="cl" data-id="${c.id}" data-k="status" aria-label="Status" ${ro}`).replace('class="in"', 'class="in sm"')}</td>
      <td>${sel(['AUD', 'NZD', 'USD', 'GBP'], c.currency, `data-chg="cl" data-id="${c.id}" data-k="currency" aria-label="Currency" ${ro}`).replace('class="in"', 'class="in sm"')}</td>
      <td>${sel(['Australia/Melbourne', 'Australia/Sydney', 'Australia/Brisbane', 'Australia/Perth', 'Pacific/Auckland'], c.tz, `data-chg="cl" data-id="${c.id}" data-k="tz" aria-label="Time zone" ${ro}`).replace('class="in"', 'class="in sm"')}</td>
      <td>${sel([['', 'Auto · ' + bandName(autoBand(c.total))]].concat(S.bands.map(b => [b.id, b.name + ' (override)'])), c.bandOverride || '', `data-chg="cl" data-id="${c.id}" data-k="bandOverride" aria-label="Size band" ${ro}`).replace('class="in"', 'class="in sm"')}</td>
      <td>${sel(['Flexible', 'Locked'], c.split, `data-chg="cl" data-id="${c.id}" data-k="split" aria-label="Split mode" ${ro}`).replace('class="in"', 'class="in sm"')}</td>
      <td>${sel([['', 'Not muted'], ['14', '14 Dec'], ['18', '18 Dec'], ['31', '31 Dec']], c.muteUntil || '', `data-chg="cl" data-id="${c.id}" data-k="muteUntil" aria-label="Mute alerts until" ${ro}`).replace('class="in"', 'class="in sm"')}</td>
      <td>${sw(c.pilot, `data-chg="cl-pilot" data-id="${c.id}" aria-label="Pilot client" ${ro}`)}</td><td class="nowrap">${hsLink(c)}</td></tr>`).join('')}</tbody></table></div>`
  : `<div class="filters"><input class="in q" type="search" placeholder="Filter accounts…" aria-label="Filter accounts" value="${esc(UI.mapF)}" data-inp="map-q"><span class="sp"></span><span class="small">${unm.length ? `<span class="pill warn">${unm.length} unmapped</span>` : '<span class="pill ok">All mapped</span>'}</span></div>
    <div class="scroll"><table class="t"><thead><tr><th>Channel</th><th>Windsor account</th><th>Client</th><th>Mapped channel</th><th>Include in pacing</th><th>Ignore</th><th class="num">Spend 9 Dec</th><th class="num">MTD</th><th>Last load</th></tr></thead><tbody>
    ${S.accounts.filter(a => !UI.mapF || (a.name + a.id).toLowerCase().includes(UI.mapF.toLowerCase())).sort((a, b) => (!!a.client - !!b.client) || (a.ignored - b.ignored)).map(a => `<tr class="${!a.client && !a.ignored ? 'unmapped' : ''}"><td>${chBadge(a.ch)}</td>
      <td><b>${esc(a.name)}</b><div class="xs muted"><code>${esc(a.id)}</code></div>${!a.client && !a.ignored ? `<div class="xs" style="color:var(--warn-ink)">Unmapped since ${fmtDate(a.firstSeen || tsOf(10))} · ${esc(S.alertRefs['unmapped|' + a.id] || '')}${a.suggested ? ' · suggested: ' + esc(clientById(a.suggested).name) : ''}</div>` : a.note ? `<div class="xs muted">${esc(a.note)}</div>` : ''}</td>
      <td>${sel([['', '— Not mapped —']].concat(S.clients.map(c => [c.id, c.name])), a.client || '', `data-chg="map" data-id="${esc(a.id)}" aria-label="Client for ${esc(a.name)}" ${ro} ${a.ignored ? 'disabled' : ''}`).replace('class="in"', 'class="in sm"')}</td>
      <td>${a.client ? esc(CHANNELS[a.mappedCh || a.ch].name) : '<span class="muted">—</span>'}</td>
      <td>${sw(a.include && !a.ignored, `data-chg="map-inc" data-id="${esc(a.id)}" aria-label="Include ${esc(a.name)} in pacing" ${ro} ${a.ignored ? 'disabled' : ''}`)}</td>
      <td>${sw(a.ignored, `data-chg="map-ign" data-id="${esc(a.id)}" aria-label="Ignore ${esc(a.name)}" ${ro}`)}</td>
      <td class="num">${a.spendY == null ? '<span class="pill crit">No data</span>' : fmtMoney(a.spendY)}</td><td class="num">${fmtMoney(a.mtd)}</td><td class="nowrap small">${fmtDT(a.lastLoad)}</td></tr>`).join('')}</tbody></table></div>`;
  return `${pageHead('Clients & accounts', 'Client register and Windsor.ai account mapping. Every Windsor ad account maps to one client + one channel; unmapped accounts are flagged until mapped.', gateHint('Editor'))}
  <section class="card"><div class="tabs" role="tablist"><button role="tab" aria-selected="${tab === 'register'}" data-act="cl-tab" data-t="register">${ic('building')}Client register <span class="muted">${S.clients.length}</span></button><button role="tab" aria-selected="${tab === 'mapping'}" data-act="cl-tab" data-t="mapping">${ic('link')}Account mapping ${unm.length ? `<span class="pill warn nodot">${unm.length}</span>` : ''}</button></div>${body}</section>`;
};
ACT['cl-tab'] = el => { UI.clientsTab = el.dataset.t; render(); };
CHG.cl = el => {
  const c = clientById(el.dataset.id); const k = el.dataset.k; const old = c[k];
  let v = el.value; if (k === 'bandOverride') v = v || null; if (k === 'muteUntil') v = v ? +v : null;
  c[k] = v;
  const show = x => k === 'am' || k === 'backup' ? pname(x) : k === 'bandOverride' ? (x ? bandName(x) : 'Auto') : k === 'muteUntil' ? (x ? x + ' Dec' : 'Not muted') : x;
  logChange({ source: 'App', who: S.user, client: c.id, level: k === 'split' ? 'split' : 'client', old: show(old), new: show(v), status: 'applied', confirmedBy: S.user, confirmedAt: S.clock, note: { am: 'Account manager', backup: 'Backup AM', status: 'Status', currency: 'Currency', tz: 'Time zone', bandOverride: 'Size band override', split: 'Channel split mode', muteUntil: 'Mute alerts until' }[k] });
  bump(); render(); toast('Saved · ' + esc(c.name));
};
CHG['cl-pilot'] = el => { const c = clientById(el.dataset.id); c.pilot = el.checked; logChange({ source: 'App', who: S.user, client: c.id, level: 'client', old: c.pilot ? 'Not pilot' : 'Pilot', new: c.pilot ? 'Pilot client' : 'Not pilot', status: 'applied', confirmedBy: S.user, confirmedAt: S.clock }); bump(); render(); };
INP['map-q'] = el => { clearTimeout(pfT); pfT = setTimeout(() => { UI.mapF = el.value; render(); const i = $('[data-inp="map-q"]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 200); };
CHG.map = el => {
  const a = S.accounts.find(x => x.id === el.dataset.id); const old = a.client;
  a.client = el.value || null; a.mappedCh = a.client ? a.ch : null;
  logChange({ source: 'App', who: S.user, client: a.client || old, ch: a.ch, level: 'mapping', old: old ? clientById(old).name : 'Unmapped', new: a.client ? clientById(a.client).name + ' · ' + CHANNELS[a.ch].name : 'Unmapped', status: 'applied', confirmedBy: S.user, confirmedAt: S.clock, note: a.id + ' ' + a.name });
  if (a.client && !old) { const key = 'unmapped|' + a.id; S.closedAlerts.unshift({ ref: S.alertRefs[key] || 'UM', type: 'unmapped', client: a.client, ch: a.ch, first: S.alertSeed[key] || S.clock, closed: S.clock, by: pname(S.user) + ' — mapped', sev: 'warn' }); }
  bump(); render(); toast(a.client ? `Mapped to <b>${esc(clientById(a.client).name)}</b> · ${esc(CHANNELS[a.ch].name)} — spend joins pacing from the next load` : 'Unmapped');
};
CHG['map-inc'] = el => { const a = S.accounts.find(x => x.id === el.dataset.id); a.include = el.checked; logChange({ source: 'App', who: S.user, client: a.client, ch: a.ch, level: 'mapping', old: a.include ? 'Excluded' : 'Included', new: a.include ? 'Included in pacing' : 'Excluded from pacing', status: 'applied', confirmedBy: S.user, confirmedAt: S.clock, note: a.id }); bump(); render(); };
CHG['map-ign'] = el => { const a = S.accounts.find(x => x.id === el.dataset.id); a.ignored = el.checked; logChange({ source: 'App', who: S.user, client: a.client, ch: a.ch, level: 'mapping', old: a.ignored ? 'Active' : 'Ignored', new: a.ignored ? 'Ignored' : 'Not ignored', status: 'applied', confirmedBy: S.user, confirmedAt: S.clock, note: a.id + ' ' + a.name }); bump(); render(); };

/* ================= Team ================= */
ROUTES.team = () => {
  if (!can('Admin')) return pageHead('Team', 'Employees, roles and Slack users') + lockScreen('Admin');
  return `${pageHead('Team', 'Google sign-in · roles: Viewer (see all except Settings, System health, Team; use Slack commands) · Editor (+ budgets, clients, mappings, KPI targets, flights) · Admin (everything).', `<button class="btn primary" data-act="invite">${ic('plus')}Invite</button>`)}
  <section class="card"><div class="scroll"><table class="t"><thead><tr><th>Name</th><th>Google email</th><th>Role</th><th>Slack user</th><th>Account manager</th><th class="num">Clients managed</th><th>Escalation contact ${coTag()}</th><th>Status</th><th></th></tr></thead><tbody>
  ${S.people.map(p => `<tr class="${p.active ? '' : 'sub'}"><td class="nowrap">${who(p.id)}<div class="xs muted" style="margin-left:30px">${esc(p.title || '')}</div></td><td class="small">${esc(p.email)}</td>
    <td>${sel(['Viewer', 'Editor', 'Admin'], p.role, `data-chg="tm" data-id="${p.id}" data-k="role" aria-label="Role for ${esc(p.name)}" ${p.id === S.user || !p.active ? 'disabled' : ''}`).replace('class="in"', 'class="in sm"')}</td>
    <td><input class="in sm" style="width:130px" value="${esc(p.slack)}" data-chg="tm" data-id="${p.id}" data-k="slack" aria-label="Slack handle for ${esc(p.name)}"></td>
    <td>${sw(p.am, `data-chg="tm-b" data-id="${p.id}" data-k="am" aria-label="${esc(p.name)} is account manager"`)}</td>
    <td class="num">${S.clients.filter(c => c.am === p.id).length || '<span class="muted">—</span>'}${S.clients.filter(c => c.backup === p.id).length ? `<div class="xs muted">+${S.clients.filter(c => c.backup === p.id).length} backup</div>` : ''}</td>
    <td>${sw(val('escContacts').includes(p.id), `data-chg="tm-esc" data-id="${p.id}" aria-label="${esc(p.name)} is escalation contact"`)}</td>
    <td>${p.active ? '<span class="pill ok">Active</span>' : '<span class="pill grey">Deactivated</span>'}</td>
    <td>${p.id === S.user ? '<span class="muted small">You</span>' : `<button class="btn sm ${p.active ? 'danger-o' : ''}" data-act="tm-active" data-id="${p.id}">${p.active ? 'Deactivate' : 'Reactivate'}</button>`}</td></tr>`).join('')}
  </tbody></table></div></section>
  <div class="note" style="margin-top:12px">${ic('info')}<span>Escalation contacts are @-mentioned in ${esc(val('budgetChannel'))} when a pending budget change is unconfirmed after ${val('escalateAfter')} h, and on every ${val('repingDays')}-day re-ping. Who confirms: any Editor.</span></div>`;
};
CHG.tm = el => { const p = person(el.dataset.id); const k = el.dataset.k; const old = p[k]; p[k] = el.value; logChange({ source: 'App', who: S.user, level: 'user', old: p.name + ' ' + k + ': ' + old, new: el.value, status: 'applied', confirmedBy: S.user, confirmedAt: S.clock }); bump(); render(); toast('Saved · ' + esc(p.name)); };
CHG['tm-b'] = el => { const p = person(el.dataset.id); p.am = el.checked; logChange({ source: 'App', who: S.user, level: 'user', old: p.name, new: p.am ? 'Account manager' : 'Not account manager', status: 'applied', confirmedBy: S.user, confirmedAt: S.clock }); bump(); render(); };
CHG['tm-esc'] = el => { const cur = val('escContacts').slice(); const id = el.dataset.id; setSetting('G', null, 'escContacts', el.checked ? cur.concat(id) : cur.filter(x => x !== id)); render(); toast('Escalation contacts updated'); };
ACT['tm-active'] = el => { const p = person(el.dataset.id); p.active = !p.active; logChange({ source: 'App', who: S.user, level: 'user', old: p.name + (p.active ? ' deactivated' : ' active'), new: p.active ? 'Reactivated' : 'Deactivated — signed out, Slack commands disabled', status: 'applied', confirmedBy: S.user, confirmedAt: S.clock }); bump(); render(); toast(esc(p.name) + (p.active ? ' reactivated' : ' deactivated')); };
ACT['invite'] = () => openModal({ title: 'Invite a team member', body: `<form data-form="invite" id="inv" class="stack"><div class="f"><label for="inv-n">Name</label><input class="in" id="inv-n" required></div><div class="f"><label for="inv-e">Google email</label><input class="in" id="inv-e" type="email" required placeholder="name@aperitif.com.au"></div><div class="f"><label for="inv-r">Role</label>${sel(['Viewer', 'Editor', 'Admin'], 'Viewer', 'id="inv-r"')}</div><div class="f"><label for="inv-s">Slack handle</label><input class="in" id="inv-s" placeholder="@name"></div><div id="inv-err"></div></form>`, foot: '<button class="btn" data-close>Cancel</button><button class="btn primary" type="submit" form="inv">Send invite</button>' });
SUB['invite'] = () => {
  const n = $('#inv-n').value.trim(), e = $('#inv-e').value.trim();
  if (!n || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) { $('#inv-err').innerHTML = `<div class="note crit">${ic('alert')}<span>Enter a name and a valid Google email.</span></div>`; return; }
  const id = 'u' + uid(''); S.people.push({ id, name: n, email: e, role: $('#inv-r').value, slack: $('#inv-s').value.trim() || '@' + n.split(' ')[0].toLowerCase(), am: false, esc: false, title: 'Invited', active: true });
  logChange({ source: 'App', who: S.user, level: 'user', old: '—', new: 'Invited ' + n + ' as ' + $('#inv-r').value, status: 'applied', confirmedBy: S.user, confirmedAt: S.clock });
  closeAllModals(); bump(); render(); toast('Invite sent to ' + esc(e));
};
