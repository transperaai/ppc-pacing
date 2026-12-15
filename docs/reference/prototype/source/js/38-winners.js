/* ================= Winners · one-screen list =================
   Purpose: "What's working that we should do more of this week?"
   4 columns: Client · Winner · Result · Uplift. Near-misses collapsed at the bottom. */
ROUTES.winners = () => {
  const F = UI.winF; F.who = F.who || 'all';
  const scan = winScan(); const all = scan.list;
  const mine = w => F.who === 'all' || w.client.am === S.user;
  const keep = w => mine(w) && (!F.ch || w.line.ch === F.ch) && (!F.level || w.lvl === +F.level);
  const list = all.filter(keep); const near = scan.near.filter(keep);
  const nClients = new Set(list.map(w => w.client.id)).size;
  const chs = [...new Set(all.map(w => w.line.ch))];
  const peerTxt = w => String(w.peer || '').replace(/^vs\s+/, '');
  const result = w => `<div class="wn-res"><b class="tnum">${KPIS[w.kpi].name} ${KPIS[w.kpi].fmt(w.value)}</b><span class="small muted">vs ${KPIS[w.kpi].fmt(w.avg)}, ${esc(peerTxt(w))}</span></div>`;
  const item = w => `<div class="wn-item"><span class="wn-n"><span class="win" aria-hidden="true">★</span>${esc(w.node.name)}<span class="wn-lvl">${esc(w.level)}</span></span>${w.path.length > 1 ? `<span class="small muted">${esc(w.path.slice(0, -1).join(' › '))}</span>` : ''}</div>`;
  const who = w => `<div class="wn-c"><a href="#client-${w.client.id}">${esc(w.client.name)}</a><span class="wn-cs">${chBadge(w.line.ch)}<span class="small muted">${esc(pname(w.client.am))}</span></span></div>`;
  const row = (w, nr) => `<div class="wn-row${nr ? ' near' : ''}">${who(w)}${item(w)}${result(w)}<div class="wn-up"><b>+${fmtPct(w.uplift, 0)}</b><span class="small muted">${nr ? `${fmtNum(w.conv)} conv, needs ${w.min[0]}` : `${fmtNum(w.conv)} conv`}</span></div></div>`;
  return `${pageHead('Winners', `Monday ${'7 Dec'} scan, 23 Nov to 6 Dec. Items beating their peers by more than ${val('winUplift')}% on the client's main KPI. Brand campaigns left out. ${coTag()}`, `<a class="btn" href="#slack">${ic('slack')}See in AM threads</a>`)}
    <div class="wn-bar"><p class="wn-sum"><b>${list.length} winner${list.length === 1 ? '' : 's'}</b> across ${nClients} client${nClients === 1 ? '' : 's'}</p><span class="sp"></span>
      ${sel([['', 'All channels']].concat(chs.map(k => [k, CHANNELS[k].name])), F.ch || '', 'data-chg="win-f" data-k="ch" aria-label="Channel"')}
      ${sel([['', 'All levels'], ['0', 'Campaigns'], ['1', 'Ad sets / ad groups'], ['2', 'Ads']], F.level, 'data-chg="win-f" data-k="level" aria-label="Level"')}
      <div class="seg" role="group" aria-label="Whose clients">${[['mine', 'Mine'], ['all', 'All AMs']].map(([k, t]) => `<button data-act="win-who" data-k="${k}" aria-pressed="${F.who === k}">${t}</button>`).join('')}</div></div>
    <div class="wn-list"><div class="wn-row wn-h"><span>Client</span><span>Winner</span><span>Result</span><span>Uplift</span></div>
      ${list.map(w => row(w)).join('') || `<div class="wn-empty muted">No winners${F.who === 'mine' ? ' for your clients' : ''} this week.</div>`}</div>
    ${near.length ? `<details class="wn-near"><summary><span>${ic('chev')}<b>${near.length} almost winner${near.length === 1 ? '' : 's'}</b></span><span class="small muted">Beating their peers, but not enough conversions or spend yet to be sure</span></summary>
      <div class="wn-list">${near.map(w => row(w, true)).join('')}</div></details>` : ''}`;
};
ACT['win-who'] = el => { UI.winF.who = el.dataset.k; render(); };
