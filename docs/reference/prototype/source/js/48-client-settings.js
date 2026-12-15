/* ================= Client page: Settings tab (client and channel overrides live here) ================= */
const csNormal = (c, k) => { const b = rawAt('B', bandOf(c), k); return b !== undefined ? b : sgGlobal(k); };
function clientSettingsTab(c, lines) {
  const st = UI.csF || (UI.csF = { only: false, add: null });
  const ro = !can('Admin');
  const groups = SG.filter(g => g.id !== 'conn').map(g => ({ g, keys: g.main.flatMap(x => x[1]).concat(g.id === 'budgets' ? SG_BANDSET : []).concat(g.adv).filter(k => SDK[k] && sgOverridable(k) && SDK[k].scopes.some(s => s === 'C' || s === 'CC')) })).filter(x => x.keys.length);
  const mine = k => { const out = []; const o = S.settings.client[c.id]; if (o && o[k] !== undefined) out.push({ sc: 'C', tg: c.id, v: o[k], label: 'All channels' });
    Object.entries(S.settings.cc).forEach(([t, ov]) => { const [cid, ch] = t.split('|'); if (cid === c.id && ov[k] !== undefined) out.push({ sc: 'CC', tg: t, v: ov[k], label: CHANNELS[ch].name + ' only' }); }); return out; };
  const total = groups.reduce((n, x) => n + x.keys.filter(k => mine(k).length).length, 0);
  const row = k => {
    const d = SDK[k]; const ov = mine(k); const adding = st.add && st.add.k === k;
    if (st.only && !ov.length && !adding) return '';
    const chOpts = [['C', 'All channels']].concat(d.scopes.includes('CC') ? lines.filter(l => !ov.some(o => o.tg === c.id + '|' + l.ch)).map(l => ['CC:' + l.ch, CHANNELS[l.ch].name + ' only']) : []).filter(o => o[0] !== 'C' || !ov.some(x => x.sc === 'C'));
    return `<div class="cs-row${ov.length ? ' on' : ''}" id="cs-${k}"><div class="cs-l"><div class="sg-n">${esc(sgName(k))}${ov.length ? '<span class="sg-cb">Changed</span>' : ''}</div>${sgHelp(k) ? `<div class="sg-h">${esc(sgHelp(k))}</div>` : ''}
      <div class="small muted cs-norm">Normal: ${esc(fmtSetting(k, csNormal(c, k)))}</div></div>
      <div class="cs-r">${ov.map(o => `<div class="cs-ov"><span class="small muted">${esc(o.label)}</span><span class="sg-c">${sgCtl(d, o.v, `data-chg="sg-ovset" data-k="${k}" data-sc="${o.sc}" data-tg="${esc(o.tg)}" aria-label="${esc(sgName(k))}, ${esc(o.label)}"${ro ? ' disabled' : ''}`)}</span>${ro ? '' : `<button class="btn sm ghost" data-act="sg-ovrm" data-k="${k}" data-sc="${o.sc}" data-tg="${esc(o.tg)}">Use normal</button>`}</div>`).join('')}
        ${adding ? `<div class="cs-ov cs-add">${chOpts.length > 1 ? sel(chOpts, chOpts[0][0], 'data-csch="1" aria-label="Which channels"').replace('class="in"', 'class="in sm"') : `<span class="small muted">${esc(chOpts[0] ? chOpts[0][1] : '')}</span>`}<span class="sg-c">${sgCtl(d, csNormal(c, k), `data-csv="1" aria-label="New value"`)}</span><button class="btn sm primary" data-act="cs-save" data-k="${k}"${chOpts.length ? '' : ' disabled'}>Save</button><button class="btn sm ghost" data-act="cs-cancel">Cancel</button></div>`
          : ro || !chOpts.length ? '' : `<button class="btn sm ghost" data-act="cs-add" data-k="${k}">${ov.length ? 'Add for a channel' : 'Change'}</button>`}</div></div>`;
  };
  return `<div class="cs-wrap"><div class="cs-top"><div><h2>Settings for ${esc(c.name)}</h2><p class="small muted">Everything uses the normal values from Settings unless you change it here. Changes apply straight away and are logged.</p></div>
    <label class="sg-tg">${sw(st.only, 'data-chg="cs-only" aria-label="Only show what\'s changed for this client"')}<span>Only changed (${total})</span></label></div>
    ${ro ? `<div class="note">${ic('lock')}<span>Only Admins can change settings.</span></div>` : ''}
    ${groups.map(({ g, keys }) => { const rows = keys.map(row).join(''); return rows ? `<section class="cs-g"><h3>${esc(g.name)}</h3>${rows}</section>` : ''; }).join('') || '<div class="sg-empty">Nothing changed for this client. It uses the normal values.</div>'}</div>`;
}
CHG['cs-only'] = el => { UI.csF.only = el.checked; render(); };
ACT['cs-add'] = el => { UI.csF.add = { k: el.dataset.k }; render(); };
ACT['cs-cancel'] = () => { UI.csF.add = null; render(); };
ACT['cs-save'] = el => {
  const k = el.dataset.k; const d = SDK[k]; const box = el.closest('.cs-add'); const cid = UI.param;
  const chS = box.querySelector('[data-csch]'); const pick = chS ? chS.value : 'C';
  const vi = box.querySelector('[data-csv]'); const v = d.type === 'bool' ? vi.checked : sgParse(d, vi);
  if (['number', 'pct', 'money'].includes(d.type) && (vi.value === '' || isNaN(v))) { vi.classList.add('err'); return; }
  if (pick === 'C') setSetting('C', cid, k, v); else setSetting('CC', cid + '|' + pick.slice(3), k, v);
  UI.csF.add = null; render(); toast(`${sgName(k)} changed for ${clientById(cid).name}. Logged.`);
};
