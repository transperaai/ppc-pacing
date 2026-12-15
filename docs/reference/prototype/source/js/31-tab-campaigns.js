/* ================= Client page v5: Campaigns tab (design-only redesign) =================
   Same information and actions as the base tab: channel picker, needed vs current $/day,
   campaign → ad set → ad tree, spend, KPIs, status, platform budget with type and level,
   suggested daily budget, winner badges, expand all, read-only note.
   Re-uses the existing ACT handlers 'ctab', 'tree' and 'tree-all'. */
const CMP_TOOL = { google: 'Google Ads', meta: 'Meta Ads Manager', microsoft: 'Microsoft Advertising', linkedin: 'LinkedIn Campaign Manager', tiktok: 'TikTok Ads Manager', pinterest: 'Pinterest Ads Manager', reddit: 'Reddit Ads', chatgpt: 'the ChatGPT ads dashboard' };
function cmp_plural(w) { const s = String(w || '').toLowerCase(); if (s === 'pin / ad') return 'pins'; return s.endsWith('s') ? s : s + 's'; }
function cmp_kpiOf(m, ecom) { return { ctr: m.impr ? m.clicks / m.impr : NaN, cpa: m.conv ? m.spend / m.conv : NaN, roas: ecom && m.spend ? m.value / m.spend : NaN }; }
/* KPI pills: same metrics as the old table columns. full = all six; otherwise the 3 most relevant (CPA or ROAS by client type, conversions, CTR) */
function cmp_kpis(m, ecom, full) {
  const k = cmp_kpiOf(m, ecom);
  const kp = (nm, v, main) => `<span class="cmp_kp${main ? ' cmp_kp-main' : ''}"><span class="cmp_kp-n">${nm}</span><b>${v}</b></span>`;
  const cpa = isFinite(k.cpa) ? kp('CPA', fmtMoney(k.cpa, { cents: k.cpa < 100 }), !ecom) : '';
  const roas = isFinite(k.roas) && k.roas ? kp('ROAS', k.roas.toFixed(2) + '×', true) : '';
  const conv = kp('Conv.', fmtNum(m.conv)), ctr = kp('CTR', fmtPct(k.ctr, 2));
  const out = full ? [ecom ? roas : '', cpa, conv, ctr, kp('Clicks', fmtNum(m.clicks)), kp('Impr.', fmtNum(m.impr))] : [ecom ? roas : cpa, conv, ctr];
  return `<div class="cmp_kps${full ? '' : ' sm'}">${out.join('')}</div>`;
}
function cmp_status(l, n) {
  if (n.status === 'Active' && l.special === 'stopped') return `<span class="cmp_st cmp_st-warn"><i></i>Active, no delivery 9 Dec</span>`;
  return n.status === 'Active' ? `<span class="cmp_st cmp_st-ok"><i></i>Active</span>` : `<span class="cmp_st cmp_st-grey"><i></i>${esc(n.status)}</span>`;
}
/* platform budget: amount + type + level, as in the old budgetCell */
function cmp_budget(l, n) {
  if (n.sharedWith) return `<div class="cmp_bn"><span class="cmp_tag">Uses shared budget</span><div class="cmp_note">Shared with “${esc(n.sharedWith)}”</div></div>`;
  if (!n.budgetHolder) return '';
  const where = l.ch === 'meta' ? (n.level === 0 ? 'Campaign budget (CBO / Advantage+)' : 'Ad set budget (ABO)') : (CHANNELS[l.ch].levels[n.level] || '') + ' budget';
  const type = n.budgetType === 'lifetime' ? 'Lifetime' : n.sharedName ? 'Shared: ' + n.sharedName : 'Daily';
  const amt = n.budgetType === 'lifetime' ? fmtMoney(n.lifetimeBudget) : fmtMoney(n.currentBudget) + '<span class="cmp_u">/day</span>';
  return `<div class="cmp_bn"><div class="cmp_amt${n.status === 'Paused' ? ' muted' : ''}">${amt}</div><div class="cmp_tags"><span class="cmp_tag">${esc(type)}</span><span class="cmp_tag">${esc(where)}</span></div></div>`;
}
function cmp_suggest(n, s) {
  if (!s) return '';
  if (s.lifetime) return `<div class="cmp_sg"><div class="cmp_amt"><b>${fmtMoney(s.value)}</b><span class="cmp_u">/day</span></div><div class="cmp_note">to finish lifetime</div></div>`;
  const cur = n.currentBudget || 0; const d = s.value - cur; const big = cur > 0 && Math.abs(d) / cur > .1;
  return `<div class="cmp_sg${big ? ' big' : ''}"><div class="cmp_amt">${big ? `<span class="cmp_from">${fmtMoney(cur)}</span><span class="cmp_arr" aria-hidden="true">→</span>` : ''}<b>${fmtMoney(s.value)}</b><span class="cmp_u">/day</span></div>
    <div class="cmp_note ${d > 0 ? 'cmp_up' : d < 0 ? 'cmp_down' : ''}">${d === 0 ? 'No change' : fmtMoney(d, { sign: true }) + ' a day'}</div></div>`;
}
function cmp_bar(spend, tot, tip) {
  const w = tot > 0 ? clamp(spend / tot, 0, 1) : 0;
  return `<div class="cmp_bar" role="img" aria-label="${esc(tip)}" title="${esc(tip)}"><span style="width:${(w * 100).toFixed(1)}%"></span></div>`;
}
/* sum of suggested changes inside a node (used only to order rows, biggest change first) */
function cmp_change(n, sg) {
  let t = 0; const w = x => { const s = sg.perHolder[x.id]; if (s && !s.lifetime && x.budgetHolder) t += Math.abs(s.value - (x.currentBudget || 0)); (x.children || []).forEach(w); }; w(n); return t;
}
const CMP_LVL_IC = ['folder', 'stack-2', 'photo'];
function cmp_lv(C, level) { return `<span class="cmp_lv cmp_lv${level}">${ic(CMP_LVL_IC[level] || 'photo')}${esc(C.levels[level] || '')}</span>`; }
function cmp_kidsLabel(C, level, n) { const w = C.levels[level] || ''; return n + ' ' + (n === 1 ? w.toLowerCase() : cmp_plural(w)); }
function cmp_toggle(C, n) { const kids = n.children || []; if (!kids.length) return ''; const open = UI.expanded.has(n.id);
  return `<button class="cmp_tw" data-act="tree" data-id="${n.id}" aria-expanded="${open}">${ic(open ? 'chevd' : 'chev')}${open ? 'Hide ' + esc(cmp_plural(C.levels[n.level + 1] || '')) : 'Show ' + esc(cmp_kidsLabel(C, n.level + 1, kids.length))}</button>`; }
const cmp_winB = () => `<span class="cmp_win" title="Winner — Monday scan 7 Dec">${ic('trophy')}Winner</span>`;
/* budget + suggestion columns: only where the budget sits */
function cmp_budCols(l, n, ctx) {
  const bud = cmp_budget(l, n), sug = cmp_suggest(n, ctx.sg.perHolder[n.id]);
  return `<div class="cmp_c">${bud ? `<div class="cmp_lab">Budget in platform</div>${bud}` : ''}</div><div class="cmp_c">${sug ? `<div class="cmp_lab">Suggested daily</div>${sug}` : ''}</div>`;
}
function cmp_spendCol(n, ctx, C) {
  return `<div class="cmp_c cmp_spend"><div class="cmp_lab">Spent this month</div><div class="cmp_amt">${fmtMoney(n.m.spend)}</div>${cmp_bar(n.m.spend, ctx.tot, `${n.name}: ${fmtMoney(n.m.spend)} of ${fmtMoney(ctx.tot)} ${C.name} spend this month`)}</div>`;
}
function cmp_ad(l, n, ctx) {
  const C = CHANNELS[l.ch];
  return `<div class="cmp_ad">${cmp_lv(C, n.level)}<span class="cmp_adn">${esc(n.name)}</span>${ctx.wins.has(n.id) ? cmp_winB() : ''}${n.status !== 'Active' ? cmp_status(l, n) : ''}
    ${cmp_kpis(n.m, ctx.ecom, false)}<span class="cmp_ads-sp tnum">${fmtMoney(n.m.spend)}</span></div>`;
}
function cmp_set(l, n, ctx) {
  const C = CHANNELS[l.ch]; const kids = n.children || []; const holder = n.budgetHolder || n.sharedWith;
  return `<div class="cmp_set${holder ? ' hb' : ''}">
    <div class="cmp_main">${cmp_lv(C, n.level)}<div class="cmp_snm">${esc(n.name)}${ctx.wins.has(n.id) ? ' ' + cmp_winB() : ''}</div>
      ${n.status !== 'Active' || l.special === 'stopped' ? `<div class="cmp_meta">${cmp_status(l, n)}</div>` : ''}
      <div class="cmp_line">${cmp_kpis(n.m, ctx.ecom, false)}${cmp_toggle(C, n)}</div></div>
    ${cmp_spendCol(n, ctx, C)}${holder ? cmp_budCols(l, n, ctx) : ''}
    ${kids.length && UI.expanded.has(n.id) ? `<div class="cmp_ads">${kids.map(k => cmp_ad(l, k, ctx)).join('')}</div>` : ''}
  </div>`;
}
function cmp_camp(l, n, ctx) {
  const C = CHANNELS[l.ch]; const kids = n.children || [];
  const nAds = sum(kids.map(k => (k.children || []).length));
  const counts = kids.length ? `<span class="cmp_cnt">${esc(cmp_kidsLabel(C, 1, kids.length))}</span>${nAds ? `<span class="cmp_cnt">${esc(cmp_kidsLabel(C, 2, nAds))}</span>` : ''}` : '';
  const setLevel = !n.budgetHolder && !n.sharedWith && kids.some(k => k.budgetHolder);
  const budCols = setLevel ? `<div class="cmp_c"><div class="cmp_lab">Budget in platform</div><div class="cmp_note">Set on each ${esc((C.levels[1] || '').toLowerCase())}</div></div><div class="cmp_c"></div>` : cmp_budCols(l, n, ctx);
  return `<article class="cmp_camp${n.status === 'Paused' ? ' paused' : ''}">
    <div class="cmp_ch">
      <div class="cmp_main">${cmp_lv(C, 0)}<h3 class="cmp_nm">${esc(n.name)}${ctx.wins.has(n.id) ? ' ' + cmp_winB() : ''}</h3>
        <div class="cmp_meta">${cmp_status(l, n)}${counts}</div></div>
      ${cmp_spendCol(n, ctx, C)}${budCols}
    </div>
    <div class="cmp_line">${cmp_kpis(n.m, ctx.ecom, true)}${cmp_toggle(C, n)}</div>
    ${kids.length && UI.expanded.has(n.id) ? `<div class="cmp_nest">${kids.map(k => cmp_set(l, k, ctx)).join('')}</div>` : ''}
  </article>`;
}
function cmp_summary(l, sg, p) {
  const C = CHANNELS[l.ch];
  const head = `<div class="cmp_hd"><h2>${esc(C.name)} daily budgets</h2><p class="small muted">Do the budgets set in ${esc(C.name)} add up to what this channel needs per day to land on plan?</p></div>`;
  if (sg.needed == null) return `<section class="cmp_card">${head}<div class="cmp_verdict cmp_t-grey">${ic('info')}<span>${esc(sg.note || 'No budget suggestion for this status')}</span></div></section>`;
  const need = sg.needed, cur = sg.currentTotal || 0; const d = cur - need; const rel = cur > 0 ? d / cur : (need > 0 ? -1 : 0);
  const cat = chPace(p).cat;
  const tone = Math.abs(rel) <= .1 ? 'ok' : cat === 'crit' ? 'danger' : d > 0 ? 'warn' : 'info';
  const verdict = Math.abs(rel) <= .1 ? `Budgets are about right. Keep the campaigns below as they are.`
    : d > 0 ? `Budgets are ${fmtMoney(d)}/day too high. Lower the campaigns below.` : `Budgets are ${fmtMoney(-d)}/day too low. Raise the campaigns below.`;
  const mx = Math.max(need, cur) * 1.12 || 1;
  return `<section class="cmp_card">${head}
    <div class="cmp_verdict cmp_t-${tone}">${ic(tone === 'ok' ? 'check' : 'alert')}<span>${verdict}</span>${pill(cat, chPace(p).txt, paceTip(p.expected, p.spent))}</div>
    <p class="cmp_sent">To land on plan this channel needs about <b class="tnum">${fmtMoney(need)}/day</b>. Active daily budgets total <b class="tnum">${fmtMoney(cur)}/day</b>${cur && Math.abs(need / cur - 1) >= .005 ? ` <span class="muted">(${fmtPct(Math.abs(need / cur - 1))} ${need < cur ? 'less' : 'more'} than now)</span>` : ''}.</p>
    <div class="cmp_big" role="img" aria-label="Active daily budgets ${fmtMoney(cur)} a day, needed ${fmtMoney(need)} a day">
      <span class="cmp_big-f" style="width:${(cur / mx * 100).toFixed(1)}%;background:${PACE_FILL[tone]}"></span>
      <i class="cmp_big-t" style="left:${(need / mx * 100).toFixed(1)}%"><b>Needed ${fmtMoney(need)}/day</b></i>
    </div>
    <div class="cmp_big-leg"><span><b class="cmp_sw" style="background:${PACE_FILL[tone]}"></b>Active daily budgets now <b class="tnum">${fmtMoney(cur)}/day</b></span><span><b class="cmp_sw cmp_sw-t"></b>Needed to land on plan <b class="tnum">${fmtMoney(need)}/day</b></span></div>
  </section>`;
}
function clientCampaignsTab(c, lines, l, chPick) {
  const C = CHANNELS[l.ch]; const sg = suggestions(l); const p = pacing(l);
  const ecom = c.kind === 'ecom'; const tot = sum(l.tree.map(n => n.m.spend));
  const ctx = { sg, wins: winnerIds(), ecom, tot };
  const tabs = `<div class="seg ch-tabs cmp_tabs" role="tablist" aria-label="Channel">${lines.map(x => { const cp = chPace(pacing(x)); return `<button role="tab" data-act="ctab" data-id="${c.id}" data-tab="${x.ch}" aria-pressed="${x.ch === l.ch}" aria-selected="${x.ch === l.ch}">${chBadge(x.ch)}<i class="pp-d d-${PCLS[cp.cat]}" title="${esc(cp.txt)}" aria-label="${esc(cp.txt)}"></i></button>`; }).join('')}</div>`;
  const active = l.tree.filter(n => n.status !== 'Paused').map(n => ({ n, ch: cmp_change(n, sg) })).sort((a, b) => b.ch - a.ch || b.n.m.spend - a.n.m.spend).map(x => x.n);
  const paused = l.tree.filter(n => n.status === 'Paused');
  UI.cmp_paused = UI.cmp_paused || new Set(); const pOpen = UI.cmp_paused.has(l.id);
  const totM = { spend: tot, impr: sum(l.tree.map(n => n.m.impr)), clicks: sum(l.tree.map(n => n.m.clicks)), conv: sum(l.tree.map(n => n.m.conv)), value: sum(l.tree.map(n => n.m.value)) };
  const help = 'Levels: ' + C.levels.join(' → ') + '. Budgets sit at ' + C.budgetAt + '. Read-only: suggestions are applied by staff in the ad platform.' + (C.tbc ? ' ' + C.tbc + '.' : '');
  const anyKids = l.tree.some(n => n.children && n.children.length);
  return `<div class="cmp_wrap">${tabs}
  ${cmp_summary(l, sg, p)}
  <section class="cmp_card">
    <div class="cmp_hd cmp_hd-row"><div><h2>${esc(C.levels[0] === 'Campaign' ? 'Campaigns' : cmp_plural(C.levels[0]).replace(/^./, s => s.toUpperCase()))} ${qm(help)}</h2><p class="small muted">Where ${esc(C.name)} spend is going and the suggested daily budget for each. Biggest suggested change first.</p></div>
      ${anyKids ? `<button class="btn sm" data-act="tree-all" data-id="${l.id}">${ic('chevd')}Expand all</button>` : ''}</div>
    <div class="cmp_ro">${ic('info')}<span>Make changes in ${esc(CMP_TOOL[l.ch] || 'the ad platform')}. This tool is read-only and never edits campaigns or budgets.</span></div>
    ${l.tree.length ? `<div class="cmp_list">
      ${active.map(n => cmp_camp(l, n, ctx)).join('')}
      ${paused.length ? `<button class="cmp_pz" data-act="cmp_paused" data-id="${l.id}" aria-expanded="${pOpen}">${ic(pOpen ? 'chevd' : 'chev')}${paused.length} paused ${esc(paused.length === 1 ? C.levels[0].toLowerCase() : cmp_plural(C.levels[0]))}</button>
        ${pOpen ? paused.map(n => cmp_camp(l, n, ctx)).join('') : ''}` : ''}
      <div class="cmp_tot"><div class="cmp_ch">
        <div class="cmp_main"><h3 class="cmp_nm">${esc(C.name)} total</h3></div>
        <div class="cmp_c cmp_spend"><div class="cmp_lab">Spent this month</div><div class="cmp_amt"><b>${fmtMoney(tot)}</b></div></div>
        <div class="cmp_c"><div class="cmp_lab">Active daily budgets</div><div class="cmp_amt">${fmtMoney(sg.currentTotal || 0)}<span class="cmp_u">/day</span></div></div>
        <div class="cmp_c"><div class="cmp_lab">Needed daily</div><div class="cmp_amt">${sg.needed != null ? `<b>${fmtMoney(sg.needed)}</b><span class="cmp_u">/day</span>` : '<span class="muted">No suggestion</span>'}</div></div></div>
        <div class="cmp_line">${cmp_kpis(totM, ecom, true)}</div>
      </div></div>` : `<p class="muted">No campaigns found for this channel.</p>`}
  </section></div>`;
}
ACT['cmp_paused'] = el => { UI.cmp_paused = UI.cmp_paused || new Set(); const id = el.dataset.id; UI.cmp_paused.has(id) ? UI.cmp_paused.delete(id) : UI.cmp_paused.add(id); render(); const b = $(`[data-act="cmp_paused"][data-id="${CSS.escape(id)}"]`); if (b) b.focus(); };

(() => {
  if (document.getElementById('v5-tab-campaigns')) return;
  const st = document.createElement('style'); st.id = 'v5-tab-campaigns';
  st.textContent = `
.cmp_wrap{display:grid;gap:var(--space-5)}
.cmp_tabs{margin-bottom:0}
.cmp_card{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-lg);padding:20px;min-width:0}
.cmp_hd{margin-bottom:var(--space-4)}
.cmp_hd h2{margin:0;font:600 15px/22px var(--font-sans);color:var(--ink);display:flex;align-items:center;gap:6px}
.cmp_hd p{margin:2px 0 0}
.cmp_hd-row{display:flex;align-items:flex-start;gap:var(--space-4);justify-content:space-between}
.cmp_hd-row .btn{flex:none}
.cmp_verdict{display:flex;align-items:center;flex-wrap:wrap;gap:8px 10px;font:600 17px/24px var(--font-sans)}
.cmp_verdict .ti{font-size:20px}
.cmp_t-ok{color:var(--success-ink)}.cmp_t-warn{color:var(--warning-ink)}.cmp_t-info{color:var(--info-ink)}.cmp_t-danger{color:var(--danger-ink)}.cmp_t-grey{color:var(--ink-muted);font-weight:500;font-size:14px}
.cmp_sent{margin:6px 0 0;font-size:13px;color:var(--ink)}
.cmp_big{position:relative;height:16px;border-radius:var(--radius-pill);background:var(--surface-sunken);margin:34px 0 0}
.cmp_big-f{position:absolute;left:0;top:0;bottom:0;border-radius:var(--radius-pill);opacity:.8}
.cmp_big-t{position:absolute;top:-6px;bottom:-6px;width:2px;margin-left:-1px;background:var(--ink);border-radius:1px}
.cmp_big-t b{position:absolute;bottom:calc(100% + 3px);left:50%;transform:translateX(-50%);font:600 11px/14px var(--font-sans);color:var(--ink);white-space:nowrap}
.cmp_big-leg{display:flex;flex-wrap:wrap;gap:6px 20px;margin-top:12px;font-size:12px;color:var(--ink-muted)}
.cmp_big-leg span{display:inline-flex;align-items:center;gap:6px}
.cmp_big-leg b.tnum{color:var(--ink);font-weight:600}
.cmp_sw{display:inline-block;width:14px;height:8px;border-radius:4px;opacity:.8}
.cmp_sw-t{width:2px;height:14px;border-radius:1px;background:var(--ink);opacity:1}
.cmp_ro{display:flex;gap:8px;align-items:flex-start;padding:10px 12px;border-radius:var(--radius-md);background:var(--surface-sunken);color:var(--ink-muted);font-size:13px;line-height:20px;margin-bottom:var(--space-4)}
.cmp_ro .ti{font-size:16px;line-height:20px;flex:none}
.cmp_list{display:grid;gap:var(--space-4)}
.cmp_camp{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-lg);padding:16px 20px;display:grid;gap:12px;min-width:0}
.cmp_ch{display:grid;grid-template-columns:minmax(0,1fr) 180px 210px 150px;gap:16px;align-items:start}
.cmp_main{min-width:0;display:grid;gap:8px;justify-items:start;align-content:start}
.cmp_nm{margin:0;font:600 15px/22px var(--font-sans);color:var(--ink);overflow-wrap:anywhere;white-space:normal}
.cmp_meta{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.cmp_lv{display:inline-flex;align-items:center;gap:4px;height:20px;padding:0 8px 0 6px;border-radius:var(--radius-pill);font:600 11px/20px var(--font-sans);white-space:nowrap}
.cmp_lv .ti{font-size:13px}
.cmp_lv0{background:var(--ink);color:var(--surface)}
.cmp_lv1{background:var(--surface);color:var(--ink);border:1px solid var(--border-strong)}
.cmp_lv2{background:none;color:var(--ink-muted);padding:0 4px 0 0;height:18px}
.cmp_cnt{display:inline-flex;align-items:center;height:22px;padding:0 9px;border-radius:var(--radius-pill);border:1px solid var(--border);font:400 12px/20px var(--font-sans);color:var(--ink-muted);white-space:nowrap}
.cmp_st{display:inline-flex;align-items:center;gap:6px;font:500 12px/18px var(--font-sans);padding:2px 10px;border-radius:var(--radius-pill);white-space:normal}
.cmp_st i{width:7px;height:7px;border-radius:50%;flex:none}
.cmp_st-ok{background:var(--success-tint);color:var(--success-ink)}.cmp_st-ok i{background:var(--success)}
.cmp_st-warn{background:var(--warning-tint);color:var(--warning-ink)}.cmp_st-warn i{background:var(--warning)}
.cmp_st-grey{background:var(--surface-sunken);color:var(--ink-muted)}.cmp_st-grey i{background:var(--ink-muted)}
.cmp_win{display:inline-flex;align-items:center;gap:4px;vertical-align:2px;padding:1px 9px;border-radius:var(--radius-pill);background:var(--gold-tint);color:var(--gold-ink);border:1px solid var(--gold);font:600 12px/16px var(--font-sans);white-space:nowrap}
.cmp_win .ti{font-size:13px}
.cmp_line{display:flex;flex-wrap:wrap;align-items:center;gap:8px 16px}
.cmp_line .cmp_tw{margin-left:auto}
.cmp_kps{display:flex;flex-wrap:wrap;gap:6px}
.cmp_kp{display:inline-flex;align-items:baseline;gap:5px;height:24px;line-height:24px;padding:0 10px;border-radius:var(--radius-pill);background:var(--surface-sunken);font-size:12px;color:var(--ink);font-variant-numeric:tabular-nums;white-space:nowrap}
.cmp_kp-n{color:var(--ink-muted)}
.cmp_kp b{font-weight:600}
.cmp_kp-main{background:var(--surface);box-shadow:inset 0 0 0 1px var(--border-strong);font-size:13px}
.cmp_kps.sm .cmp_kp{height:22px;line-height:22px;font-size:11.5px;padding:0 8px;background:var(--surface)}
.cmp_kps.sm .cmp_kp-main{font-size:12px}
.cmp_tw,.cmp_pz{display:inline-flex;align-items:center;gap:4px;border:0;background:none;padding:2px 4px;font:500 13px/20px var(--font-sans);color:var(--ink);cursor:pointer;border-radius:var(--radius-sm)}
.cmp_tw:hover,.cmp_pz:hover{text-decoration:underline}
.cmp_tw:focus-visible,.cmp_pz:focus-visible{outline:2px solid var(--focus-ring);outline-offset:2px}
.cmp_tw .ti,.cmp_pz .ti{font-size:16px}
.cmp_c{text-align:right;min-width:0}
.cmp_lab{font-size:12px;line-height:16px;color:var(--ink-muted);margin-bottom:4px}
.cmp_amt{font:500 15px/22px var(--font-sans);color:var(--ink);font-variant-numeric:tabular-nums;display:flex;justify-content:flex-end;align-items:baseline;gap:6px;flex-wrap:wrap}
.cmp_amt b{font-weight:600}
.cmp_spend .cmp_amt{font-size:17px;font-weight:600}
.cmp_u{font-size:12px;color:var(--ink-muted);font-weight:400;margin-left:-4px}
.cmp_bar{position:relative;height:12px;border-radius:var(--radius-pill);background:var(--surface-sunken);margin-top:8px;overflow:hidden}
.cmp_bar span{position:absolute;left:0;top:0;bottom:0;border-radius:var(--radius-pill);background:var(--ink-muted);opacity:.7}
.cmp_tags{display:grid;justify-items:end;gap:2px;margin-top:4px}
.cmp_tag{font:400 12px/16px var(--font-sans);color:var(--ink-muted);text-align:right}
.cmp_note{font-size:12px;line-height:16px;color:var(--ink-muted);margin-top:2px;overflow-wrap:anywhere}
.cmp_from{color:var(--ink-muted);font-weight:400}
.cmp_arr{color:var(--ink-muted)}
.cmp_sg.big .cmp_amt b{font-size:17px}
.cmp_up{color:var(--success-ink)}.cmp_down{color:var(--warning-ink)}
/* level 2: ad sets / ad groups, nested in a sunken container with a connector line */
.cmp_nest{position:relative;margin-left:24px;background:var(--surface-sunken);border-radius:var(--radius-md);padding:4px 16px;display:grid}
.cmp_nest::before{content:"";position:absolute;left:-14px;top:-12px;bottom:12px;width:2px;border-radius:1px;background:var(--border)}
.cmp_set{display:grid;grid-template-columns:minmax(0,1fr) 164px;gap:12px 16px;padding:12px 0;align-items:start}
.cmp_set.hb{grid-template-columns:minmax(0,1fr) 164px 194px 134px}
.cmp_set+.cmp_set{border-top:1px solid var(--border)}
.cmp_snm{font:500 14px/20px var(--font-sans);color:var(--ink);overflow-wrap:anywhere}
.cmp_set .cmp_spend .cmp_amt{font-size:14px;font-weight:500}
.cmp_set .cmp_bar{height:8px;background:var(--surface)}
.cmp_set .cmp_line .cmp_tw{margin-left:0}
/* level 3: ads, compact single-line rows */
.cmp_ads{grid-column:1/-1;margin-left:24px;border-left:2px solid var(--border);padding-left:12px;display:grid;gap:2px}
.cmp_ad{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;padding:4px 0;font-size:13px;line-height:20px}
.cmp_adn{color:var(--ink);overflow-wrap:anywhere;min-width:0}
.cmp_ad .cmp_kps{margin-left:auto}
.cmp_ads-sp{min-width:72px;text-align:right;font-weight:500;color:var(--ink)}
.cmp_camp.paused .cmp_nm,.cmp_camp.paused .cmp_amt,.cmp_camp.paused .cmp_kps{opacity:.65}
.cmp_pz{margin:var(--space-2) 0 0;color:var(--ink-muted);justify-self:start}
.cmp_tot{display:grid;gap:12px;padding:16px 20px 0;border-top:1px solid var(--border-strong);margin-top:var(--space-2)}
@media (max-width:1279px){.cmp_ch{grid-template-columns:minmax(0,1fr) 150px 180px 130px;gap:12px}.cmp_set.hb{grid-template-columns:minmax(0,1fr) 140px 160px 120px}.cmp_set{grid-template-columns:minmax(0,1fr) 140px}}
@media (max-width:1100px){.cmp_ch,.cmp_set.hb{grid-template-columns:minmax(0,1fr) 140px 150px}.cmp_ch>.cmp_c:nth-child(4),.cmp_set.hb>.cmp_c:nth-child(4){grid-column:2/4}.cmp_nest{margin-left:12px;padding:4px 12px}.cmp_nest::before{left:-8px}.cmp_ads{margin-left:8px}}
`;
  document.head.appendChild(st);
})();
