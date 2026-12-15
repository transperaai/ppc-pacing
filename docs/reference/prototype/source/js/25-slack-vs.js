/* ================= Slack: New vs current (Tina) ================= */
const TINA_PROBLEMS = ['One very long wall for the whole team; nobody is tagged.', 'Grouped by channel, so one client is scattered across sections.', 'Account names instead of client names; the same client can appear twice because accounts aren’t rolled up.', 'No plan context: planned flights look like under/overpacing.', 'No link to act.'];
const mk = n => `<span class="mk" tabindex="0" role="note" title="${esc(TINA_PROBLEMS[n - 1])}" aria-label="Problem ${n}: ${esc(TINA_PROBLEMS[n - 1])}">${n}</span>`;
function acctName(c, ch) {
  const v = hash(c.id + ch) % 5;
  const chn = { google: 'Google Ads', meta: 'Meta Ad Account', microsoft: 'Bing', linkedin: 'LinkedIn', tiktok: 'TikTok', pinterest: 'Pinterest', reddit: 'Reddit', chatgpt: 'OpenAI' }[ch];
  return [c.name + ' - ' + chn, c.name.toUpperCase(), c.name + ' | Active', c.name + ' (AU)', c.name.toLowerCase().replace(/[^a-z]+/g, '') + '.com.au'][v];
}
function tinaPost() {
  const groups = [['Google Ads', ['google']], ['Meta Ads', ['meta']], ['Additional Channels', [['microsoft', 'Bing Ads'], ['chatgpt', 'ChatGPT Ads'], ['linkedin', 'LinkedIn Ads'], ['tiktok', 'TikTok Ads']]]];
  const rows = ch => Object.values(S.lines).filter(l => l.ch === ch && l.include).map(l => {
    const c = clientById(l.client); const spent = sum(l.daily.map(v => v || 0)); const bud = l.budget;
    const v = bud ? spent / (bud * DATA_DAY / MONTH_DAYS) - 1 : 0; /* Tina: straight line, no flights */
    return { l, c, spent, bud, v, name: acctName(c, ch) };
  });
  let flightMarked = false, dupMarked = false;
  const line = (r, extraNote = '') => {
    let m = '';
    if (!flightMarked && (r.l.flighted || r.l.extras.length) && Math.abs(pacing(r.l).variance) < .1) { m = mk(4); flightMarked = true; }
    const note = r.l.special === 'nodata' ? ' — No data since 08/12/2026, check if paused or disconnected' : r.l.ch === 'chatgpt' ? ' — AgencyAnalytics read failed: no AgencyAnalytics Client ID in Budgets, previous spend kept' : '';
    return `<li>${esc(r.name)} — ${fmtMoney(r.spent, { cents: true })} / ${fmtMoney(r.bud, { cents: true })}, ${fmtPct(r.v, 0, true)}${esc(note)}${extraNote}${m}</li>`;
  };
  const block = (ch, label, first) => {
    const rs = rows(ch);
    const crit = rs.filter(r => r.spent === 0 && r.bud > 0 || Math.abs(r.v) > .25 || r.l.special === 'nodata');
    const over = rs.filter(r => !crit.includes(r) && r.v > .05).sort((a, b) => a.v - b.v);
    const under = rs.filter(r => !crit.includes(r) && r.v < -.05).sort((a, b) => b.v - a.v);
    /* duplicate account example: Wattle TikTok listed twice (two unmapped-together accounts) */
    let underHtml = under.map(r => line(r)).join('');
    if (ch === 'tiktok') { const w = rs.find(r => r.c.id === 'wattle'); if (w && !dupMarked) { dupMarked = true; underHtml = underHtml.replace(line(w), '') + `<li>WATTLE PET SUPPLY — ${fmtMoney(w.spent * .64, { cents: true })} / ${fmtMoney(w.bud * .6, { cents: true })}, ${fmtPct(w.v - .03, 0, true)}${mk(3)}</li><li>Wattle Pet Supply | Active — ${fmtMoney(w.spent * .36, { cents: true })} / ${fmtMoney(w.bud * .4, { cents: true })}, ${fmtPct(w.v + .03, 0, true)}</li>`; } }
    const g = (ico, t, items) => `<div class="grp"><b>${ico} ${t}</b>${items ? `<ul>${items}</ul>` : '<div style="color:#616061">No flagged rows.</div>'}</div>`;
    return `<h4>${esc(label)}${first ? mk(2) : ''}</h4>${g('🔴', 'Critical', crit.map(r => line(r)).join(''))}${g('⚠️', 'Overpacing', over.map(r => line(r)).join(''))}${g('⚠️', 'Underpacing', underHtml)}`;
  };
  let body = '';
  groups.forEach(([gl, chs], gi) => {
    if (gi < 2) body += block(chs[0], gl, gi === 0);
    else { body += `<h4 style="margin-top:14px">${gl}</h4>`; chs.forEach(([ch, l]) => { body += block(ch, l, false); }); }
  });
  return `<div class="tina"><div class="msg"><div class="av" style="background:#7c5cbf">T</div><div style="min-width:0;flex:1"><div><span class="who">Tina</span><span class="sl-app">APP</span><span class="tm">9:01 AM</span></div>
    <div class="tx"><p><b>10.12.26 Pacing Check</b>${mk(1)}</p>${body}<p style="color:#616061;margin-top:10px">End of report.${mk(5)}</p></div></div></div></div>`;
}
function newPost() {
  const all = S.clients.filter(c => c.status !== 'Churned').map(clientSummary);
  const act = all.filter(x => x.cat === 'crit').length, off = all.filter(x => x.cat === 'over' || x.cat === 'under').length;
  const threads = AM_IDS.map(a => {
    const xs = all.filter(x => x.c.am === a && x.cat !== 'on').sort((p, q) => ({ crit: 0, over: 1, under: 2 })[p.cat] - ({ crit: 0, over: 1, under: 2 })[q.cat]);
    const onN = all.filter(x => x.c.am === a && x.cat === 'on').length;
    const lines = xs.map(x => {
      const chips = x.ps.filter(p => CAT(p.status) !== 'on').map(p => `${CHANNELS[p.line.ch].short} ${p.status === 'nodata' ? 'no data' : p.status === 'stopped' ? 'stopped' : p.status === 'nobudget' || p.status === 'missing' ? 'no budget' : fmtPct(p.variance, 0, true)}`).join(' · ');
      const plan = x.ps.map(p => { const sl = statusLine(p); const i = sl.indexOf(' · Flight: '); const j = sl.indexOf(' · BAU '); return i > -1 ? sl.slice(i + 3) : j > -1 ? sl.slice(j + 3) : ''; }).find(Boolean);
      return `<li><span style="color:${x.cat === 'crit' ? '#e01e5a' : '#e8a400'}">${x.cat === 'crit' ? '●' : x.cat === 'over' ? '▲' : '▼'}</span> <b>${esc(x.c.name)}</b> — ${esc(chips)}${plan ? ` · <span style="color:#616061">${esc(plan)}</span>` : ''} <a class="sl-link" href="#client-${x.c.id}">Open ›</a></li>`;
    }).join('');
    return `<details class="nthread" ${a === 'priya' || a === 'sam' ? 'open' : ''}><summary class="thread">${ic('chevd')} ${mention(a)} — ${xs.length} need you · ${onN} on track</summary><div class="replies"><div class="tx">${xs.length ? `<ul>${lines}</ul>` : '<p>All on track.</p>'}<p><a class="sl-link" href="#board" data-act="board-am" data-am="${a}">Open board ›</a></p></div></div></details>`;
  }).join('');
  const imm = alerts().filter(a => a.route === 'immediate' && ['cover', 'stopped'].includes(a.type)).slice(0, 2);
  return `<div class="sl-main newpost"><div class="sl-feed" style="max-height:none">
    <div class="msg"><div class="av" style="background:#1d6fd6">PB</div><div style="min-width:0;flex:1"><div><span class="who">Pacing Bot</span><span class="sl-app">APP</span><span class="tm">9:00 AM</span></div>
      <div class="tx"><p><b>Pacing check · Thu 10 Dec</b> · data to 9 Dec</p><p><b>${all.length}</b> clients · <b style="color:#e01e5a">${act}</b> need action · <b>${off}</b> off pace · <b>${S.pending.length}</b> budget changes waiting <a class="sl-link" href="#board">Open board ›</a></p></div>
      ${threads}</div></div>
    ${imm.map(a => `<div class="msg"><div class="av" style="background:#1d6fd6">PB</div><div style="min-width:0;flex:1"><div><span class="who">Pacing Bot</span><span class="sl-app">APP</span><span class="tm">${fmtTime(a.first)}</span> <span class="pill critx nodot" style="height:18px">Immediate</span></div><div class="tx"><p><b>${esc(a.typeName)}</b> · <span class="kbd">${esc(a.ref)}</span> ${mention(a.owner)}</p><div class="att crit"><p>${esc(statusLine(pacing(a.line)))}</p><a class="sl-link" href="#client-${a.client}">View in dashboard ›</a></div></div></div></div>`).join('')}
  </div></div>`;
}
function slackVs() {
  return `<div class="note info" style="margin-bottom:14px">${ic('info')}<span>Tina is switched off when the new tool goes live, so nobody gets two messages.</span></div>
  <div class="vs"><div><div class="vs-h"><h3>Today (current bot)</h3><span class="pill grey nodot">#ppc-team · 9:01</span></div>
    <div class="scroll" style="max-height:640px;overflow-y:auto;border-radius:10px">${tinaPost()}</div>
    <div class="problems">${TINA_PROBLEMS.map((t, i) => `<div><span class="mk">${i + 1}</span><span>${esc(t)}</span></div>`).join('')}</div></div>
    <div><div class="vs-h"><h3>New 9:00 post</h3><span class="pill info nodot">${esc(pacingCh())} · 9:00</span>${coTag()}</div>${newPost()}
    <div class="problems">${['Short summary; detail in one thread per AM, each AM tagged', 'Grouped by client, every channel on one line', 'Client names from the register; accounts rolled up', 'Flight / Extra name and reason shown, pacing follows the plan', 'Every line links to the app'].map((t, i) => `<div><span class="mk" style="background:var(--ok)">${i + 1}</span><span>${esc(t)}</span></div>`).join('')}</div></div></div>`;
}
