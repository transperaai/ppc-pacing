/* ================= Client page · Activity tab (redesign, presentation only) =================
   Same data as before: the client's change-log entries (S.changelog), plus a "Needs attention"
   card built from what is already open for the client (S.pending, alerts(), hsSync, re-splits).
   No new data, no seeding, no new actions: buttons reuse existing handlers. */
(function act_css() {
  if (document.getElementById('v5-tab-activity')) return;
  const s = document.createElement('style'); s.id = 'v5-tab-activity';
  s.textContent = `
.act_wrap{display:flex;flex-direction:column;gap:var(--space-5)}
.act_card{border:1px solid var(--border);border-radius:var(--radius-lg);background:var(--surface);padding:20px}
.act_h{display:flex;align-items:baseline;gap:var(--space-3);flex-wrap:wrap}
.act_h h2{margin:0;font:600 15px/22px var(--font-sans);color:var(--ink)}
.act_sub{margin:2px 0 var(--space-4);color:var(--ink-muted);font-size:13px;line-height:20px}
.act_cnt{font:500 12px/18px var(--font-sans);color:var(--ink-muted);background:var(--surface-sunken);border-radius:var(--radius-pill);padding:0 8px;font-variant-numeric:tabular-nums}
/* needs attention */
.act_na{list-style:none;margin:0;padding:0;display:flex;flex-direction:column}
.act_na>li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:var(--space-2) var(--space-4);align-items:start;padding:var(--space-3) 0;border-top:1px solid var(--border)}
.act_na>li:first-child{border-top:0;padding-top:0}
.act_na>li:last-child{padding-bottom:0}
.act_na_t{font-weight:600;color:var(--ink);line-height:20px}
.act_na_d{color:var(--ink-muted);font-size:13px;line-height:20px;margin-top:2px}
.act_na_btns{display:flex;gap:var(--space-2);flex-wrap:wrap;justify-content:flex-end}
@media (max-width:1100px){.act_na>li{grid-template-columns:minmax(0,1fr)}.act_na_btns{justify-content:flex-start}}
/* pills */
.act_pills{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}
.act_pill{display:inline-flex;align-items:center;gap:5px;font:500 12px/18px var(--font-sans);padding:1px 9px;border-radius:var(--radius-pill);background:var(--surface-sunken);color:var(--ink-muted);white-space:nowrap;font-variant-numeric:tabular-nums}
.act_pill i.ti{font-size:13px}
.act_pill .ch{gap:5px}.act_pill .ch i{width:14px;height:14px;font-size:8px}
.act_pill .act_dot{width:7px;height:7px;border-radius:50%;background:currentColor;flex:none}
.act_pill--danger{background:var(--danger-tint);color:var(--danger-ink)}
.act_pill--warning{background:var(--warning-tint);color:var(--warning-ink)}
.act_pill--success{background:var(--success-tint);color:var(--success-ink)}
.act_pill--info{background:var(--info-tint);color:var(--info-ink)}
.act_ref{font-family:var(--font-mono);font-size:11.5px;letter-spacing:0}
/* timeline */
.act_day{margin-top:var(--space-5)}
.act_day:first-of-type{margin-top:0}
.act_dayh{display:flex;align-items:baseline;gap:var(--space-2);font:600 13px/20px var(--font-sans);color:var(--ink);margin:0 0 var(--space-2)}
.act_dayh span{font-weight:400;color:var(--ink-muted)}
.act_tl{list-style:none;margin:0;padding:0;position:relative}
.act_ev{position:relative;display:grid;grid-template-columns:32px minmax(0,1fr) auto;gap:0 var(--space-3);padding:0 0 var(--space-4)}
.act_ev:last-child{padding-bottom:0}
.act_ev::before{content:"";position:absolute;left:15.5px;top:34px;bottom:2px;width:1px;background:var(--border)}
.act_ev:last-child::before{display:none}
.act_ic{width:32px;height:32px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:var(--surface-sunken);color:var(--ink-muted);border:1px solid var(--border);font-size:16px;box-sizing:border-box}
.act_ic--danger{background:var(--danger-tint);color:var(--danger-ink);border-color:transparent}
.act_ic--warning{background:var(--warning-tint);color:var(--warning-ink);border-color:transparent}
.act_ic--success{background:var(--success-tint);color:var(--success-ink);border-color:transparent}
.act_body{min-width:0;padding-top:5px}
.act_sum{color:var(--ink);line-height:22px}
.act_sum b{font-weight:600}
.act_time{color:var(--ink-muted);font-size:12px;line-height:22px;padding-top:5px;white-space:nowrap;font-variant-numeric:tabular-nums;text-align:right}
.act_money{display:flex;align-items:center;gap:var(--space-2);flex-wrap:wrap;margin-top:4px;font-variant-numeric:tabular-nums}
.act_money .act_old{color:var(--ink-muted)}
.act_money .act_new{font-weight:600;color:var(--ink)}
.act_money .act_arrow{color:var(--ink-muted)}
.act_was{display:grid;grid-template-columns:auto minmax(0,1fr);gap:2px var(--space-3);margin-top:6px;font-size:13px;line-height:20px}
.act_was dt{color:var(--ink-muted)}
.act_was dd{margin:0;color:var(--ink);overflow-wrap:anywhere}
.act_was dd.act_o{color:var(--ink-muted)}
.act_why{margin:var(--space-2) 0 0;padding:2px 0 2px var(--space-3);border-left:2px solid var(--border);color:var(--ink-muted);font-size:13px;line-height:20px;font-style:normal;overflow-wrap:anywhere}
.act_acts{margin-top:var(--space-2)}
.act_empty{color:var(--ink-muted);text-align:center;padding:var(--space-6) var(--space-4)}
.act_empty i.ti{display:block;font-size:22px;margin-bottom:var(--space-2)}
`;
  document.head.appendChild(s);
})();

/* ----- helpers ----- */
const act_who = w => !w ? 'Someone' : w === 'system' ? 'The system' : w.startsWith('hs:') ? w.slice(3) : pname(w);
const act_pill = (inner, tone = '') => `<span class="act_pill${tone ? ' act_pill--' + tone : ''}">${inner}</span>`;
const act_ref = r => r ? act_pill(`<span class="act_ref">${esc(r)}</span>`) : '';
const act_sevTone = s => ({ critx: 'danger', crit: 'danger', warn: 'warning', pk: 'warning', info: 'info', ok: 'success' })[s] || '';
const act_dayKey = ts => Math.floor(ts / DAY_MIN);
function act_dayLabel(ts) {
  const k = act_dayKey(ts), today = act_dayKey(S.clock);
  const date = `${dowOf(ts)} ${fmtDate(ts)}`;
  if (k === today) return `Today <span>${date}</span>`;
  if (k === today - 1) return `Yesterday <span>${date}</span>`;
  return date;
}
function act_refOf(e) {
  if (e.pendingId) { const p = S.pending.concat(S.pendingHistory).find(x => x.id === e.pendingId); if (p) return p.ref; }
  const m = String(e.old || '').concat(' ', e.new || '', ' ', e.note || '').match(/\b[A-Z]{2}-\d{4}\b/);
  return m ? m[0] : '';
}
/* stored strings sometimes join parts with ' · ': show each part on its own row instead */
const act_lines = v => String(v == null ? '' : v).split(/\s+·\s+/).map(esc).join('<br>');
const act_chName = ch => ch && CHANNELS[ch] ? CHANNELS[ch].name : '';
const act_ICON = { total: 'wallet', channel: 'wallet', split: 'split', flight: 'flight', extra: 'calendar-plus', link: 'link', setting: 'cog', mapping: 'link', alert: 'bell', sync: 'sync', protection: 'lock', user: 'user', client: 'building' };

/* Plain-English one-liner for an existing change-log entry */
function act_summary(e) {
  const w = `<b>${esc(act_who(e.who))}</b>`; const ch = esc(act_chName(e.ch));
  const inHs = e.source === 'HubSpot' ? ' in HubSpot' : '';
  const num = typeof e.old === 'number' && typeof e.new === 'number';
  switch (e.level) {
    case 'total': case 'channel': {
      const what = e.level === 'total' ? 'the client total' : `the ${ch} budget`;
      if (e.status === 'scheduled') return `${w} scheduled a change to ${what}`;
      if (!num) return `${w} changed ${what}${inHs}`;
      return `${w} ${e.new > e.old ? 'raised' : e.new < e.old ? 'lowered' : 'changed'} ${what}${inHs}`;
    }
    case 'split': return `${w} moved budget between channels${inHs}`;
    case 'flight': return `${w} changed the ${ch} flight plan`;
    case 'extra':
      if (e.who === 'system') return `An Extra on ${ch} ended`;
      if (num) return `${w} added Extras on ${ch}`;
      if (String(e.new).startsWith('Added')) return `${w} added an Extra on ${ch}`;
      if (e.new === 'Removed') return `${w} removed an Extra on ${ch}`;
      return `${w} changed an Extra on ${ch}`;
    case 'link': return `${w} changed which ${ch} campaigns count towards an Extra`;
    case 'mapping': return `${w} mapped an ad account to this client`;
    case 'setting': return `${w} changed a setting${ch ? ' for ' + ch : ''}`;
    case 'alert': { const nm = act_alertName(e);
      return e.who === 'system' ? `${nm ? esc(nm) + ' alert' : 'An alert'} was raised${ch ? ' on ' + ch : ''}` : `${w} resolved ${nm ? 'the ' + esc(nm.toLowerCase()) + ' alert' : 'an alert'}${ch ? ' on ' + ch : ''}`; }
    case 'sync': return `${w} retried the HubSpot write`;
    default: return `${w} changed ${esc((LEVELS[e.level] || e.level || 'something').toLowerCase())}`;
  }
}
/* what the alert was: stored on new entries; older ones are looked up by their ref */
function act_alertName(e) {
  let n = e.alertName;
  if (!n) { const m = String(e.old || '').match(/[A-Z]{1,2}-\d{4}/) || String(e.new || '').match(/[A-Z]{1,2}-\d{4}/);
    const ca = m && (S.closedAlerts || []).find(x => x.ref === m[0]);
    if (ca) n = ca.type.startsWith('perf-') ? (KPIS[ca.type.slice(5)] ? 'Performance · ' + KPIS[ca.type.slice(5)].name : 'Performance') : (ALERT_TYPES[ca.type] || {}).name;
    if (!n && /raised/i.test(String(e.new || ''))) n = String(e.new).replace(/\s*check raised.*$/i, '').replace(/\s*raised.*$/i, '').trim(); }
  return n ? n.replace(/^Performance · (.+)$/, '$1 performance') : '';
}
function act_statusPill(e) {
  const map = {
    pending: [ic('clock'), 'Waiting for confirmation'], conflict: [ic('split'), 'Conflict, waiting for a decision'],
    rejected: [ic('x'), 'Kept the current budget'], scheduled: [ic('calendar-event'), 'Takes effect ' + (e.effective != null ? fmtDate(e.effective) : 'later')],
    restored: [ic('restore'), 'Restored']
  };
  const m = map[e.status]; return m ? act_pill(m[0] + esc(m[1])) : '';
}
function act_event(e) {
  const num = typeof e.old === 'number' && typeof e.new === 'number';
  const isAlert = e.level === 'alert';
  const tone = isAlert ? (e.who === 'system' ? 'warning' : 'success') : '';
  const pills = [];
  pills.push(act_pill((e.source === 'HubSpot' ? ic('hub') : e.source === 'System' ? ic('cog') : ic('pointer')) + esc(e.source === 'System' ? 'Automatic' : e.source === 'HubSpot' ? 'HubSpot' : 'App')));
  if (e.ch && CHANNELS[e.ch]) pills.push(act_pill(chBadge(e.ch)));
  if (isAlert) pills.push(act_pill('<i class="act_dot"></i>' + (e.who === 'system' ? 'Opened' : 'Resolved'), tone));
  const st = act_statusPill(e); if (st) pills.push(st);
  if (e.confirmedBy && e.status !== 'pending' && e.status !== 'conflict' && (e.source === 'HubSpot' || e.confirmedBy !== e.who))
    pills.push(act_pill(ic('check') + esc(e.confirmedBy === 'auto' ? 'Applied automatically' : (e.status === 'rejected' ? 'Kept by ' : 'Confirmed by ') + pname(e.confirmedBy))));
  if (e.effective != null && e.status === 'applied' && ['total', 'channel', 'split', 'flight', 'extra'].includes(e.level) && act_dayKey(e.effective) !== act_dayKey(e.ts))
    pills.push(act_pill(ic('calendar-event') + 'Effective ' + esc(fmtDate(e.effective))));
  const ref = act_refOf(e); if (ref) pills.push(act_ref(ref));
  let detail = '';
  if (num && e.level !== 'alert') {
    const d = e.old ? (e.new - e.old) / e.old : null;
    detail = `<div class="act_money"><span class="act_old">${fmtMoney(e.old)}</span><span class="act_arrow" aria-label="to">→</span><span class="act_new">${fmtMoney(e.new)}</span>${d != null && isFinite(d) ? act_pill(fmtPct(d, 0, true)) : ''}</div>`;
  } else if (!isAlert && (e.old != null || e.new != null)) {
    const o = e.old == null || e.old === '—' ? '' : (typeof e.old === 'number' ? fmtMoney(e.old) : act_lines(e.old));
    detail = `<dl class="act_was">${o ? `<dt>Was</dt><dd class="act_o">${o}</dd>` : ''}<dt>Now</dt><dd>${typeof e.new === 'number' ? fmtMoney(e.new) : act_lines(e.new)}</dd></dl>`;
  } else if (isAlert && e.alertDetail) {
    detail = `<div class="act_was"><dd style="grid-column:1/-1" class="act_o">${act_lines(e.alertDetail)}</dd></div>`;
  } else if (isAlert && !/^resolved$/i.test(String(e.new || '').trim()) && !/check raised/i.test(String(e.new || ''))) {
    detail = `<div class="act_was"><dd style="grid-column:1/-1" class="act_o">${act_lines(String(e.new || '').replace(/\s*[A-Z]{2}-\d{4}\s*/, ' ').trim())}</dd></div>`;
  }
  const restore = e.setting && e.status !== 'restored' ? `<div class="act_acts"><button class="btn sm" data-act="restore" data-id="${e.id}"${gate('Admin')} title="Restore the value before this change">${ic('restore')}Restore previous value</button></div>` : '';
  return `<li class="act_ev" data-ev="${esc(e.id)}"><span class="act_ic${tone ? ' act_ic--' + tone : ''}" aria-hidden="true">${ic(act_ICON[e.level] || 'history')}</span>
    <div class="act_body"><div class="act_sum">${act_summary(e)}</div>${detail}<div class="act_pills">${pills.join('')}</div>${e.note ? `<p class="act_why">“${act_lines(e.note)}”</p>` : ''}${restore}</div>
    <time class="act_time">${fmtTime(e.ts)}</time></li>`;
}

/* ----- Needs attention: only what is open for this client right now (existing data) ----- */
function act_attention(c, lines) {
  const items = [];
  S.pending.filter(p => p.client === c.id).forEach(p => {
    const e = escalation(p);
    const chg = p.changes.map(x => `${x.level === 'total' ? 'Client total' : esc(act_chName(x.ch))} ${fmtMoney(x.old)} → <b class="tnum">${fmtMoney(x.new)}</b>${x.app != null ? ` <span class="muted">(app value ${fmtMoney(x.app)})</span>` : ''}`).join('<br>');
    items.push({ key: 'pending|' + p.id, t: `Big budget change in HubSpot by ${esc(p.hsUser)}`,
      d: `${chg}<br>Pacing uses the current budget until it is confirmed.`,
      pills: [act_pill('<i class="act_dot"></i>Waiting for a person', 'warning'), act_pill(ic('clock') + 'Open ' + esc(fmtAge(e.age))), e.escalated ? act_pill(ic('alert') + 'Escalated', 'danger') : '', act_ref(p.ref)],
      btns: `<button class="btn sm primary" data-act="bc-review" data-id="${p.id}">Confirm</button>` });
  });
  if (c.hsSync === 'failed') items.push({ key: 'sync|' + c.id, t: 'Budget out of sync with HubSpot', d: `${act_lines(c.hsError || 'The last write to HubSpot failed.')} Pacing uses the app’s budget.`,
    pills: [act_pill('<i class="act_dot"></i>High', 'danger'), act_ref(S.alertRefs['sync|' + c.id])], btns: `<button class="btn sm" data-act="retry-sync" data-id="${c.id}"${gate('Editor')}>Retry HubSpot write</button>` });
  lines.filter(x => x.resplit).forEach(x => items.push({ t: `${esc(act_chName(x.ch))} flights need re-splitting`,
    d: `Budget changed ${fmtMoney(x.resplit.from)} → ${fmtMoney(x.resplit.to)} by ${esc(pname(x.resplit.who))}; flights still add up to ${fmtMoney(sum(x.flights.map(f => f.amount)))}.`,
    pills: [act_pill('<i class="act_dot"></i>Budget', 'warning'), act_pill(chBadge(x.ch)), act_ref(S.alertRefs['resplit|' + x.id])],
    btns: `<button class="btn sm" data-act="open-planner" data-id="${c.id}" data-ch="${x.ch}" data-job="spread">Re-spread</button>` }));
  alerts().filter(a => a.client === c.id && !['pending', 'sync', 'resplit'].includes(a.type)).forEach(a => items.push({ key: a.key,
    t: `${a.type === 'perf' ? esc(KPIS[a.kpi].name) + ' alert' : esc(a.typeName)}${a.ch ? ' on ' + esc(act_chName(a.ch)) : ''}`, d: act_lines(a.detail),
    pills: [act_pill('<i class="act_dot"></i>' + esc(sevLabel(a.sev)), act_sevTone(a.sev)), act_pill(ic('clock') + 'Open ' + esc(fmtAge(S.clock - a.first))), a.status === 'known' ? act_pill(ic('eye') + 'Marked known') : '', act_ref(a.ref)],
    btns: `${a.status === 'open' ? `<button class="btn sm ghost" data-act="al-known" data-key="${esc(a.key)}"${gate('Editor')}>Mark known</button>` : ''}<button class="btn sm" data-act="al-resolve" data-key="${esc(a.key)}"${gate('Editor')}>Resolve</button>` }));
  if (!items.length) return '';
  return `<section class="act_card" aria-labelledby="act-na-h"><div class="act_h"><h2 id="act-na-h">Needs attention</h2><span class="act_cnt">${items.length}</span></div>
    <p class="act_sub">What is still open for ${esc(c.name)} right now.</p>
    <ul class="act_na">${items.map(i => `<li${i.key && UI.alertFocus === i.key ? ' class="act_focus" id="act-focus"' : ''}><div><div class="act_na_t">${i.t}</div><div class="act_na_d">${i.d}</div><div class="act_pills">${i.pills.join('')}</div></div><div class="act_na_btns">${i.btns}</div></li>`).join('')}</ul></section>`;
}

function clientActivityTab(c, lines, l) {
  const ents = S.changelog.filter(e => e.client === c.id).sort((a, b) => b.ts - a.ts);
  const groups = [];
  ents.forEach(e => { const k = act_dayKey(e.ts); const g = groups[groups.length - 1]; if (g && g.k === k) g.items.push(e); else groups.push({ k, ts: e.ts, items: [e] }); });
  const tl = ents.length ? groups.map(g => `<div class="act_day"><h3 class="act_dayh">${act_dayLabel(g.ts)}</h3><ol class="act_tl">${g.items.map(act_event).join('')}</ol></div>`).join('')
    : `<div class="act_empty">${ic('history')}No changes have been made for ${esc(c.name)} yet.</div>`;
  return `<div class="act_wrap">${act_attention(c, lines)}
    <section class="act_card" aria-labelledby="act-tl-h"><div class="act_h"><h2 id="act-tl-h">What has happened</h2><span class="act_cnt">${ents.length}</span></div>
      <p class="act_sub">Every budget, flight, Extra and setting change for ${esc(c.name)}, newest first, with who made it and why. Nothing is overwritten.</p>
      ${tl}</section></div>`;
}
