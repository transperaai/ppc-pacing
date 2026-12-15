/* ================= Team v2: fits the screen, details in a side panel ================= */
const ROLE_TXT = {
  Viewer: 'Sees everything except Settings, System health and Team. Can use Slack commands.',
  Editor: 'Also changes budgets, Extras, clients, account mapping and KPI targets.',
  Admin: 'Everything, including Settings, Team and System health.'
};
ROUTES.team = () => {
  if (!can('Admin')) return pageHead('Team', 'Who can sign in, and what they can do') + lockScreen('Admin');
  const F = UI.tmF || (UI.tmF = { q: '', role: '' });
  const esc0 = val('escContacts');
  const q = F.q.trim().toLowerCase();
  const all = S.people.filter(p => (!F.role || p.role === F.role) && (!q || (p.name + ' ' + p.email + ' ' + (p.slack || '')).toLowerCase().includes(q)));
  const act = all.filter(p => p.active), off = all.filter(p => !p.active);
  const cnt = r => S.people.filter(p => p.active && p.role === r).length;
  const row = p => {
    const n = S.clients.filter(c => c.am === p.id).length, nb = S.clients.filter(c => c.backup === p.id).length;
    return `<tr class="tm-r${p.active ? '' : ' off'}">
      <td class="tm-p">${avatarSm(p.id)}<div><div class="tm-n">${esc(p.name)}${p.id === S.user ? ' <span class="small muted">(you)</span>' : ''}</div><div class="small muted">${esc(p.email)}</div><div class="small muted">${esc(p.slack || '')}</div></div></td>
      <td class="tm-role">${p.active ? sel(['Viewer', 'Editor', 'Admin'], p.role, `data-chg="tm" data-id="${p.id}" data-k="role" aria-label="Role for ${esc(p.name)}" ${p.id === S.user ? 'disabled title="You can\'t change your own role"' : ''}`).replace('class="in"', 'class="in sm"') : `<span class="muted">${esc(p.role)}</span>`}</td>
      <td class="tm-c">${n ? `<b class="tnum">${n}</b>` : '<span class="muted">0</span>'}${nb ? `<span class="small muted"> +${nb} backup</span>` : ''}</td>
      <td class="tm-am">${sw(!!p.am, `data-chg="tm-b" data-id="${p.id}" aria-label="${esc(p.name)} is an account manager"${p.active ? '' : ' disabled'}`, '<span class="tm-sl">Account manager</span>')}</td>
      <td class="tm-es">${sw(esc0.includes(p.id), `data-chg="tm-esc" data-id="${p.id}" aria-label="${esc(p.name)} is an escalation contact"${p.active ? '' : ' disabled'}`, '<span class="tm-sl">Escalation contact</span>')}</td>
      <td class="tm-e"><button class="btn sm" data-act="tm-edit" data-id="${p.id}">${p.active ? 'Edit' : 'View'}</button></td></tr>`;
  };
  return `${pageHead('Team', 'Who can sign in with Google, and what they can do.', `<button class="btn primary" data-act="invite">${ic('plus')}Invite</button>`)}
  <div class="tm-roles">${['Viewer', 'Editor', 'Admin'].map(r => `<button class="tm-rc${F.role === r ? ' on' : ''}" data-act="tm-role" data-k="${r}" aria-pressed="${F.role === r}"><span class="tm-rh"><b>${r}s</b><span class="tm-rn">${cnt(r)}</span></span><span class="small muted">${esc(ROLE_TXT[r])}</span></button>`).join('')}</div>
  <section class="card tm-card"><div class="tm-bar"><span class="small muted">${act.length} active${F.role ? ' ' + F.role.toLowerCase() + (act.length === 1 ? '' : 's') : ''}</span>${F.role ? '<button class="sg-lk small" data-act="tm-role" data-k="">Show everyone</button>' : ''}<span class="sp"></span>
    <div class="search-s">${ic('search')}<input class="in" type="search" placeholder="Search people" aria-label="Search people" value="${esc(F.q)}" data-inp="tm-q"></div></div>
    <table class="t tm-t"><colgroup><col class="c1"><col class="c2"><col class="c3"><col class="c7"><col class="c8"><col class="c6"></colgroup>
    <thead><tr><th>Person</th><th>Role</th><th>Clients</th><th>Account manager</th><th>Escalation ${qm('Tagged in Slack when a big budget change isn\'t confirmed after ' + val('escalateAfter') + ' hours.')}</th><th></th></tr></thead>
    <tbody>${act.map(row).join('') || '<tr><td colspan="6" class="sg-empty">No one matches</td></tr>'}</tbody></table>
    ${off.length ? `<details class="tm-off"><summary>${ic('chev')}Deactivated <span class="muted">(${off.length})</span></summary><table class="t tm-t"><colgroup><col class="c1"><col class="c2"><col class="c3"><col class="c7"><col class="c8"><col class="c6"></colgroup><tbody>${off.map(row).join('')}</tbody></table></details>` : ''}</section>`;
};
ACT['tm-role'] = el => { const F = UI.tmF; F.role = F.role === el.dataset.k ? '' : el.dataset.k; render(); };
INP['tm-q'] = el => { UI.tmF.q = el.value; const pos = el.selectionStart; render(); const i = document.querySelector('[data-inp="tm-q"]'); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch (e) { } } };

/* side panel: everything about one person */
let TM = null;
ACT['tm-edit'] = el => {
  const p = person(el.dataset.id); if (!p) return;
  TM = { id: p.id, role: p.role, slack: p.slack || '', am: !!p.am, esc: val('escContacts').includes(p.id) };
  openModal({ title: `<span class="ap-overline fp-ov">Team</span><span class="fp-title">${esc(p.name)}</span>`, drawer: true, label: 'Edit ' + p.name,
    body: '<div id="tm-root"></div>',
    foot: `<div class="fp-foot"><span class="fp-sum small" id="tm-sum"></span><button class="btn ghost" data-close>${p.active ? 'Cancel' : 'Close'}</button>${p.active ? '<button class="btn primary" data-act="tm-save" id="tm-save">Save</button>' : ''}</div>`,
    onMount: m => { m.classList.add('fp', 'tm-fp'); tmRender(); }, onClose: () => { TM = null; } });
};
function tmRender() {
  const p = person(TM.id); const me = p.id === S.user; const ro = !p.active ? ' disabled' : '';
  const owned = S.clients.filter(c => c.am === p.id), backup = S.clients.filter(c => c.backup === p.id);
  $('#tm-root').innerHTML = `<div class="tm-who">${avatarSm(p.id)}<div><div class="small muted">${esc(p.email)}</div><div class="small muted">${esc(p.title || '')}</div></div></div>
    <div class="f"><label>Role</label><div class="tm-rl">${['Viewer', 'Editor', 'Admin'].map(r => `<label class="tm-ro${TM.role === r ? ' on' : ''}"><input type="radio" name="tm-role" value="${r}" data-chg="tm-r" ${TM.role === r ? 'checked' : ''}${me || ro ? ' disabled' : ''}><span><b>${r}</b><span class="small muted">${esc(ROLE_TXT[r])}</span></span></label>`).join('')}</div>${me ? '<div class="small muted">You can\'t change your own role.</div>' : ''}</div>
    <div class="f"><label for="tm-sl">Slack user</label><input class="in" id="tm-sl" value="${esc(TM.slack)}" data-inp="tm-sl" placeholder="@name"${ro}><div class="small muted">Used to tag them in Slack.</div></div>
    <div class="tm-sw">${sw(TM.am, `data-chg="tm-am"${ro}`, '<b>Account manager</b>')}<div class="small muted">Shows in the AM filters and gets an AM thread in Slack.</div></div>
    <div class="tm-sw">${sw(TM.esc, `data-chg="tm-esc2"${ro}`, '<b>Escalation contact</b>')}<div class="small muted">Tagged when a big budget change isn't confirmed after ${val('escalateAfter')} hours.</div></div>
    <div class="f"><label>Clients</label>${owned.length || backup.length ? `<details class="tm-cld"><summary>${owned.length} client${owned.length === 1 ? '' : 's'}${backup.length ? `, backup for ${backup.length}` : ''}</summary><div class="tm-cl">${owned.map(c => `<a href="#client-${c.id}">${esc(c.name)}</a>`).join('')}${backup.map(c => `<a href="#client-${c.id}" class="bk">${esc(c.name)} <span class="small muted">backup</span></a>`).join('')}</div></details>` : '<div class="small muted">None. Clients are assigned on Clients & accounts.</div>'}</div>
    ${me ? '' : `<div class="tm-danger">${p.active ? `<div><b>Deactivate</b><div class="small muted">Signs them out and turns off their Slack commands. Their history is kept.</div></div><button class="btn sm danger-o" data-act="tm-active" data-id="${p.id}">Deactivate</button>` : `<div><b>Deactivated</b><div class="small muted">They can't sign in. Reactivate to restore access with their old role.</div></div><button class="btn sm" data-act="tm-active" data-id="${p.id}">Reactivate</button>`}</div>`}`;
  tmSum();
}
function tmChanges() {
  const p = person(TM.id); const o = [];
  if (TM.role !== p.role) o.push(`role to ${TM.role}`);
  if (TM.slack.trim() !== (p.slack || '')) o.push('Slack user');
  if (TM.am !== !!p.am) o.push(TM.am ? 'now an account manager' : 'no longer an account manager');
  if (TM.esc !== val('escContacts').includes(p.id)) o.push(TM.esc ? 'now an escalation contact' : 'no longer an escalation contact');
  return o;
}
function tmSum() { const s = $('#tm-sum'); if (!s) return; const c = tmChanges(); s.textContent = c.length ? 'Changing ' + c.join(', ') : 'No changes yet'; const b = $('#tm-save'); if (b) b.disabled = !c.length; }
CHG['tm-r'] = el => { TM.role = el.value; tmRender(); };
INP['tm-sl'] = el => { TM.slack = el.value; tmSum(); };
CHG['tm-am'] = el => { TM.am = el.checked; tmSum(); };
CHG['tm-esc2'] = el => { TM.esc = el.checked; tmSum(); };
ACT['tm-save'] = () => {
  const p = person(TM.id); const c = tmChanges(); if (!c.length) return;
  const log = (old, nw) => logChange({ source: 'App', who: S.user, level: 'user', old: p.name + ' ' + old, new: nw, status: 'applied', confirmedBy: S.user, confirmedAt: S.clock });
  if (TM.role !== p.role) { log('role: ' + p.role, TM.role); p.role = TM.role; }
  if (TM.slack.trim() !== (p.slack || '')) { log('Slack: ' + (p.slack || '—'), TM.slack.trim()); p.slack = TM.slack.trim(); }
  if (TM.am !== !!p.am) { log(p.am ? 'account manager' : 'not account manager', TM.am ? 'Account manager' : 'Not account manager'); p.am = TM.am; }
  const cur = val('escContacts');
  if (TM.esc !== cur.includes(p.id)) setSetting('G', null, 'escContacts', TM.esc ? cur.concat(p.id) : cur.filter(x => x !== p.id));
  bump(); closeAllModals(); render(); toast(`${p.name}: ${c.join(', ')}. Logged.`);
};
ACT['tm-active'] = (orig => el => { const inPanel = !!el.closest('.tm-fp'); orig(el); if (inPanel) closeAllModals(); })(ACT['tm-active']);
