/* ================= v5 KPIs tab (design-only redesign) =================
   Overrides clientKpisTab from 29-tab-hooks.js. Uses only what the engine already provides:
   overallEval (client-level, 7-day window vs overall targets), perfEval (per channel, vs target or 4-week baseline),
   overallMainKpi (main KPI with client-type fallback), alert settings via val(), and the existing KPI targets drawer (kt-edit).
   Layout: a scope switcher at the top (Overall, then each channel); everything below follows the selected scope. */
(function kpi_css() {
  if (document.getElementById('v5-tab-kpis')) return;
  const st = document.createElement('style'); st.id = 'v5-tab-kpis';
  st.textContent = `
.kpi_ .pp{white-space:normal;overflow:visible;text-overflow:clip}
.kpi_ .d-grey{background:var(--ink-muted)}
.kpi_bar{display:flex;align-items:flex-end;gap:var(--space-3);border-bottom:1px solid var(--border);margin-bottom:var(--space-5);flex-wrap:wrap}
.kpi_bar .ch-tabs{border-bottom:0;flex:1 1 auto;flex-wrap:wrap;min-width:0}
.kpi_bar .ch-tabs button{margin-bottom:-1px}
.kpi_bar .btn{margin-bottom:6px}
.kpi_ovl{display:inline-flex;align-items:center;gap:7px;white-space:nowrap}
.kpi_ovi{display:inline-grid;place-items:center;width:18px;height:18px;border-radius:4px;background:var(--surface-sunken);color:var(--ink);font-size:13px}
.kpi_ovi .ti{font-size:13px}
.kpi_hd{display:flex;align-items:flex-start;gap:var(--space-3);flex-wrap:wrap;margin-bottom:var(--space-4)}
.kpi_hd h2{margin:0;display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.kpi_hd p{margin:2px 0 0}
.kpi_grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:16px;align-items:stretch}
.kpi_sc{display:flex;flex-direction:column;gap:6px;border:1px solid var(--border);border-radius:var(--radius-lg);background:var(--surface);padding:var(--space-4) var(--space-5);min-width:0}
.kpi_sc.kpi_scb{border-color:var(--danger);background:var(--danger-tint)}
.kpi_sc.kpi_scw{border-color:var(--warning)}
.kpi_scl{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font:500 13px/20px var(--font-sans);color:var(--ink-muted)}
.kpi_scl .ti{color:var(--danger);font-size:16px}
.kpi_scv{font:600 22px/28px var(--font-sans);letter-spacing:-.3px;font-variant-numeric:tabular-nums;color:var(--ink)}
.kpi_hero .kpi_scv{font-size:28px;line-height:34px;letter-spacing:-.5px}
.kpi_scr{font:400 13px/20px var(--font-sans);color:var(--ink);font-variant-numeric:tabular-nums}
.kpi_scm{font:400 12px/18px var(--font-sans);color:var(--ink-muted);font-variant-numeric:tabular-nums}
.kpi_sc .kpi_pills{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:auto;padding-top:4px}
.kpi_sc .btn{align-self:flex-start;margin-top:auto}
.kpi_main{font:600 11px/16px var(--font-sans);color:var(--ink-muted);border:1px solid var(--border-strong);border-radius:var(--radius-pill);padding:0 7px}
.kpi_ghd{font:600 11px/16px var(--font-sans);letter-spacing:.6px;text-transform:uppercase;color:var(--ink-muted);grid-column:1/-1;margin-top:var(--space-2)}
/* hero card same size as others (client request) */
.kpi_pp-n{background:var(--surface-sunken);color:var(--ink-muted)}.kpi_pp-n .pp-d{background:var(--ink-muted)}
.kpi_po{display:flex;align-items:center;gap:var(--space-3);flex-wrap:wrap;font-size:14px;border:1px solid var(--border);border-radius:var(--radius-lg);padding:var(--space-5)}
.kpi_note{display:flex;gap:8px;align-items:flex-start;margin-top:var(--space-4);font-size:12px;line-height:18px;color:var(--ink-muted)}
.kpi_note .ti{font-size:16px;flex:none;margin-top:1px}
.kpi_po .ti{font-size:20px;color:var(--ink-muted)}
.kpi_empty{display:grid;justify-items:center;text-align:center;gap:var(--space-2);padding:32px var(--space-5)}
.kpi_empty .ti-target{font-size:28px;color:var(--ink-muted)}
.kpi_empty h2{margin:0}
.kpi_empty p{margin:0;max-width:520px}
.kpi_empty .row{justify-content:center;margin-top:var(--space-2)}
`;
  document.head.appendChild(st);
})();

/* ----- small helpers (presentation only) ----- */
const kpi_fmt = (k, v) => v == null || !isFinite(v) ? '—' : KPIS[k].fmt(v);
/* w = how much worse than the reference (positive = worse), as the engine computes it */
function kpi_diffPill(k, w, cls) {
  if (w == null || !isFinite(w)) return '';
  const up = KPIS[k].worse === 'higher' ? w > 0 : w < 0; /* is the value above the reference? */
  const word = Math.abs(w) < .005 ? 'on target' : w > 0 ? 'worse' : 'better';
  const c = cls || (w > 0 ? 'kpi_pp-n' : 'pp-ok');
  return `<span class="pp ${c}"><i class="pp-d" aria-hidden="true"></i>${Math.abs(w) < .005 ? '' : (up ? '▲' : '▼') + fmtPct(Math.abs(w), 0) + ' '}${word}</span>`;
}
const kpi_stateCls = st => st === 'breach' ? 'pp-danger' : st === 'watch' ? 'pp-warn' : null;
function kpi_statePill(st, N) {
  if (st === 'breach') return `<span class="pp pp-danger">${ic('alert')}On alert ${N} days</span>`;
  if (st === 'watch') return `<span class="pp pp-warn"><i class="pp-d" aria-hidden="true"></i>Watching 1 of ${N} days</span>`;
  if (st === 'low') return `<span class="pp kpi_pp-n"><i class="pp-d" aria-hidden="true"></i>Low volume</span>`;
  if (st === 'none') return `<span class="pp kpi_pp-n"><i class="pp-d" aria-hidden="true"></i>No target</span>`;
  return `<span class="pp pp-ok"><i class="pp-d" aria-hidden="true"></i>Within threshold</span>`;
}
/* which reference a channel KPI is shown against: target, or the 4-week average when there is no target
   (or when only the 4-week average is past the threshold under the "Both" rule) */
function kpi_ref(x) {
  const thr = x.cfg.threshold / 100;
  if (x.cfg.target == null) return { w: x.vsB, ref: x.baseline, lbl: '4-wk avg' };
  if ((x.state === 'breach' || x.state === 'watch') && !(x.vsT > thr) && x.vsB > thr) return { w: x.vsB, ref: x.baseline, lbl: '4-wk avg' };
  return { w: x.vsT, ref: x.cfg.target, lbl: 'target' };
}
const kpi_rank = st => ({ breach: 0, watch: 1, low: 3, ok: 2, none: 4 })[st] ?? 5;
function kpi_lineStatus(l) {
  if (!kpisOn(l)) return { cls: 'grey', txt: 'Pacing only — no KPIs' };
  const xs = Object.values(perfEval(l)).filter(x => x.state !== 'off');
  const b = xs.filter(x => x.state === 'breach').length, w = xs.filter(x => x.state === 'watch').length;
  if (b) return { cls: 'danger', txt: `${b} KPI${b > 1 ? 's' : ''} on alert` };
  if (w) return { cls: 'warn', txt: `${w} KPI${w > 1 ? 's' : ''} being watched` };
  return { cls: 'ok', txt: 'All KPIs within threshold' };
}

/* ----- scope: 'ov' (local to this tab) or a channel (shared via UI.clientTab) ----- */
function kpi_scope(c, l) { UI.kpi_scope = UI.kpi_scope || {}; return UI.kpi_scope[c.id] === 'ch' && l ? l.ch : 'ov'; }
function kpi_ovStatus(c) {
  const ov = overallEval(c); const ks = Object.values(BOARD_KPI_MAP).filter(k => ov[k] && !ov[k].na && ov[k].target != null);
  if (!ks.length) return { cls: 'grey', txt: 'No overall targets', n: 0 };
  const b = ks.filter(k => ov[k].state === 'breach').length, w = ks.filter(k => ov[k].state === 'watch').length;
  if (b) return { cls: 'danger', txt: `${b} KPI${b > 1 ? 's' : ''} on alert` };
  if (w) return { cls: 'warn', txt: `${w} KPI${w > 1 ? 's' : ''} being watched` };
  return { cls: 'ok', txt: 'All KPIs within threshold' };
}
const kpi_lc = t => /^[0-9]/.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1);
function kpi_rule(c, ch) {
  const thr = val('perfThreshold', c.id, ch || undefined);
  if (!ch) return `Alerts when an overall KPI is ${thr}% worse than its overall target on 2 days in a row, measured over a 7-day window. Figures are as reported by each ad platform.`;
  const cmp = val('perfCompare', c.id, ch), W = val('windowDays', c.id, ch), N = val('consecDays', c.id, ch);
  const ref = cmp.startsWith('Target') ? 'its target' : cmp.startsWith('Prior') ? 'its 4-week average' : 'its target or its 4-week average';
  return `Alerts when a KPI is ${thr}% worse than ${ref} for ${N} days in a row, measured over a ${W}-day window. KPIs without a target compare with their own 4-week average. Figures are as reported by ${CHANNELS[ch].name}.`;
}

/* ----- the tab ----- */
function clientKpisTab(c, lines, l) {
  const inc = lines.filter(x => x.include);
  const ovT = (S.overallTargets || {})[c.id] || {};
  const m = overallMainKpi(c);
  const ro = !can('Editor');
  const editBtn = (lbl, primary) => `<button class="btn sm${primary ? ' primary' : ''}" data-act="kt-edit" data-id="${c.id}">${ic('edit')}${ro ? 'View targets' : lbl}</button>`;
  if (!inc.some(kpisOn) && !Object.keys(ovT).length) {
    const tn = (S.kpiTemplates[typeIdOf(c)] || {}).name;
    const typ = m.k ? `${esc(c.name)} is ${tn ? `a ${esc(tn)} client, so its` : 'set up so its'} main KPI ${m.set ? 'is' : 'defaults to'} <b>${esc(KPIS[m.k].name)}</b>${m.set ? '' : ' (from Settings → Client types)'}. ` : '';
    return `<div class="kpi_"><div class="kpi_empty">${ic('target')}<h2>No KPI targets yet</h2>
      <p class="small muted">${typ}Set targets for the client overall and for each channel to see which KPIs are on target. Until then, only pacing alerts apply.</p>
      <div class="row">${editBtn('Set targets', true)}<a class="btn sm ghost" href="#performance">See all clients' KPI targets</a></div></div></div>`;
  }
  const sc = kpi_scope(c, l); const os = kpi_ovStatus(c);
  const tab = (key, label, st, sel) => `<button role="tab" data-act="kpi-scope" data-id="${c.id}" data-s="${key}" aria-pressed="${sel}" aria-selected="${sel}">${label}<i class="pp-d d-${st.cls}" title="${esc(st.txt)}" aria-label="${esc(st.txt)}"></i></button>`;
  const bar = `<div class="kpi_bar"><div class="seg ch-tabs" role="tablist" aria-label="KPI scope">${tab('ov', `<span class="kpi_ovl"><span class="kpi_ovi">${ic('grid')}</span>Overall</span>`, os, sc === 'ov')}${inc.map(x => tab(x.ch, chBadge(x.ch), kpi_lineStatus(x), sc === x.ch)).join('')}</div>${editBtn('Edit targets')}</div>`;
  return `<div class="kpi_">${bar}${sc === 'ov' ? kpi_overall(c, ovT, m, os) : kpi_channel(c, l)}</div>`;
}

/* one stat card: o = { name, val, refs:[lines], muted:[lines], pills, state, main, hero, extra } */
function kpi_card(o) {
  const cls = o.state === 'breach' ? ' kpi_scb' : o.state === 'watch' ? ' kpi_scw' : '';
  return `<div class="kpi_sc${o.hero ? ' kpi_hero' : ''}${cls}"><div class="kpi_scl">${o.state === 'breach' ? ic('alert') : ''}${o.main ? '<span class="kpi_main">Main</span>' : ''}<span>${esc(o.name)}</span>${o.tip || ''}</div>
    <div class="kpi_scv">${o.val}</div>${(o.refs || []).map(t => `<div class="kpi_scr">${t}</div>`).join('')}${(o.muted || []).map(t => `<div class="kpi_scm">${t}</div>`).join('')}
    ${o.pills ? `<div class="kpi_pills">${o.pills}</div>` : ''}${o.extra || ''}</div>`;
}
const kpi_dirTxt = k => KPIS[k].worse === 'higher' ? 'Lower is better' : 'Higher is better';
const kpi_byState = (a, b, sa, sb) => kpi_rank(sa) - kpi_rank(sb) || KPI_KEYS.indexOf(a) - KPI_KEYS.indexOf(b);

function kpi_overall(c, ovT, m, os) {
  const ov = overallEval(c);
  const blendTip = qm('All channels blended, as reported by each platform. Conversions add up each platform’s own reported conversions, so a conversion credited by two platforms can count twice.');
  const head = `<div class="kpi_hd"><div><h2>Overall: ${esc(kpi_lc(os.txt))} ${blendTip}</h2><p class="small muted">Is the money working across all channels? Last 7 days to ${DATA_DAY} Dec, compared with the client's overall targets.</p></div></div>`;
  const keys = Object.values(BOARD_KPI_MAP).filter(k => ov[k] && !ov[k].na && ovT[k] != null);
  const mk = m.k && ov[m.k] && !ov[m.k].na ? m.k : null;
  let hero;
  if (mk) {
    const o = ov[mk]; const has = o.target != null;
    hero = kpi_card({ hero: true, main: true, name: KPIS[mk].name, tip: m.set ? '' : qm('Default for ' + m.typ + ' clients. Change it in Settings → Client types or in the KPI targets drawer.'),
      val: kpi_fmt(mk, o.cur), refs: [has ? 'Target ' + kpi_fmt(mk, o.target) : 'No overall target set'], muted: [kpi_dirTxt(mk)], state: has ? o.state : null,
      pills: has ? kpi_diffPill(mk, o.diff, kpi_stateCls(o.state)) + kpi_statePill(o.state, 2) : '',
      extra: has ? '' : `<button class="btn sm" data-act="kt-edit" data-id="${c.id}">Set a target</button>` });
  } else hero = kpi_card({ hero: true, main: true, name: 'Not chosen', val: '—', refs: ['No main KPI chosen for this client'], extra: `<button class="btn sm" data-act="kt-edit" data-id="${c.id}">Choose main KPI</button>` });
  const rest = keys.filter(k => k !== mk).sort((a, b) => kpi_byState(a, b, ov[a].state, ov[b].state));
  const cards = rest.map(k => { const o = ov[k]; return kpi_card({ name: KPIS[k].name, val: kpi_fmt(k, o.cur), refs: ['Target ' + kpi_fmt(k, o.target)], muted: [kpi_dirTxt(k)], state: o.state,
    pills: kpi_diffPill(k, o.diff, kpi_stateCls(o.state)) + kpi_statePill(o.state, 2) }); }).join('');
  const none = !keys.length ? `<div class="kpi_note">${ic('info')}<span>No overall targets set, so only each channel's own KPIs are checked. Pick a channel above to see them.</span></div>` : '';
  return `<section>${head}<div class="kpi_grid">${hero}${cards}</div>${none}<div class="kpi_note">${ic('info')}<span>${esc(kpi_rule(c))}</span></div></section>`;
}

function kpi_channel(c, l) {
  const nm = CHANNELS[l.ch].name; const st = kpi_lineStatus(l);
  if (!kpisOn(l)) return `<section><div class="kpi_hd"><div><h2>${esc(nm)}: pacing only</h2><p class="small muted">Only pacing alerts apply to this channel.</p></div></div>
    <div class="kpi_po">${ic('target')}<span>No KPIs tracked on ${esc(nm)} — it's pacing only.</span><button class="btn sm" data-act="kt-edit" data-id="${c.id}">${can('Editor') ? 'Set targets' : 'View targets'}</button></div></section>`;
  const minC = val('minConv', c.id, l.ch), minI = val('minImpr', c.id, l.ch);
  const xs = Object.values(perfEval(l)).filter(x => x.state !== 'off');
  const main = xs.find(x => x.cfg.main) || xs[0];
  const lowNote = x => { if (x.state !== 'low') return ''; const impr = KPIS[x.k].vol === 'impr' || ['cpc', 'freq', 'islost'].includes(x.k);
    return `<div class="kpi_scm">Not enough volume yet: ${impr ? fmtNum(x.impr) + ' of ' + fmtNum(minI) + ' impressions' : fmtNum(Math.round(x.vol)) + ' of ' + fmtNum(minC) + ' conversions'}</div>`; };
  const card = (x, hero) => { const r = kpi_ref(x); const noT = x.cfg.target == null;
    return kpi_card({ hero, main: hero, name: KPIS[x.k].name, val: kpi_fmt(x.k, x.cur), state: x.state,
      refs: [noT ? 'vs 4-wk avg ' + kpi_fmt(x.k, x.baseline) : 'Target ' + kpi_fmt(x.k, x.cfg.target)],
      muted: (noT ? ['No target set'] : ['4-wk avg ' + kpi_fmt(x.k, x.baseline)]).concat(!noT && r.lbl !== 'target' ? ['Change shown vs 4-wk avg'] : [], hero ? [kpi_dirTxt(x.k)] : []),
      pills: (x.state === 'low' ? '' : kpi_diffPill(x.k, r.w, kpi_stateCls(x.state))) + kpi_statePill(x.state, x.N), extra: lowNote(x) }); };
  const rest = xs.filter(x => x !== main).sort((a, b) => kpi_byState(a.k, b.k, a.state, b.state));
  return `<section><div class="kpi_hd"><div><h2>${esc(nm)}: ${esc(kpi_lc(st.txt))}</h2><p class="small muted">Last 7 days to ${DATA_DAY} Dec on ${esc(nm)}, ${hasTargets(l) ? 'compared with its targets, or its 4-week average where there is no target' : 'compared with each KPI\'s own 4-week average, as no targets are set'}.</p></div></div>
    <div class="kpi_grid">${card(main, true)}${rest.map(x => card(x, false)).join('')}</div><div class="kpi_note">${ic('info')}<span>${esc(kpi_rule(c, l.ch))}</span></div></section>`;
}

ACT['kpi-scope'] = el => {
  const id = el.dataset.id, s = el.dataset.s; UI.kpi_scope = UI.kpi_scope || {};
  if (s === 'ov') UI.kpi_scope[id] = 'ov'; else { UI.kpi_scope[id] = 'ch'; UI.clientTab[id] = s; }
  render(); const b = $(`[data-act="kpi-scope"][data-s="${s}"]`); if (b) b.focus({ preventScroll: true });
};
