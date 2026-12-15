/* ================= Nav order (final): heading over main pages, KPI targets under Winners, no Plan group ================= */
(function () {
  const by = r => NAV.find(n => n.r === r);
  const main = ['board', 'budget-changes', 'winners', 'performance', 'alerts-log', 'changelog'].map(by).filter(Boolean);
  const admin = NAV.filter(n => (n.g === 'admin' || (n.h && n.group)) && !main.includes(n));
  main.forEach(n => { if (n.g === 'admin') { n.g = 'plan'; const i = ADMIN_ROUTES.indexOf(n.r); if (i > -1) ADMIN_ROUTES.splice(i, 1); } });
  NAV.splice(0, NAV.length, { h: 'Workspace' }, ...main, ...admin);
})();
