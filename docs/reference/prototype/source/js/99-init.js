/* ================= Init ================= */
(function init() {
  S = seedState();
  closeEndedExtras();
  seedOverallTargets();
  const u = store.get('user', 'priya'); if (['priya', 'rachel', 'joe'].includes(u)) S.user = u; else S.user = 'priya';
  const mine = store.get('mine', null); if (typeof mine === 'boolean') UI.mine = mine;
  const role = store.get('role', 'Admin'); if (['Viewer', 'Editor', 'Admin'].includes(role)) S.role = role;
  const th = store.get('theme', null); if (th === 'dark' || th === 'light') { if (!document.documentElement.dataset.theme) document.documentElement.dataset.theme = th; }
  if (!location.hash) { const v = store.get('view', '#board'); if (typeof v === 'string' && /^#[a-z0-9-]+$/.test(v)) history.replaceState(null, '', v); }
  bump();
  /* read-only test hook used by the Playwright checks; non-enumerable */
  Object.defineProperty(window, '__proto', { value: Object.freeze({ state: () => S, pacing, alerts, layers, perfEval, winners, winScan, suggestions, clientPacing, render, UI }), enumerable: false });
  render(false);
  window.addEventListener('resize', () => { if (innerWidth > 900) ACT['nav-close'](); });
})();
