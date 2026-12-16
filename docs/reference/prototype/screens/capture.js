// Re-takes the prototype reference shots in this folder (1440 x 1000, light theme, sample data).
// Usage, from the repo root: node docs/reference/prototype/screens/capture.js
// Needs Playwright with Chromium (preinstalled in Claude's cloud sessions).
const path = require('path');
const { chromium } = require('playwright');
const page = path.resolve(__dirname, '..', 'prototype', 'index.html');
const out = __dirname;
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  await p.goto('file://' + page);
  await p.waitForTimeout(1200);
  const cid = 'harbour';
  const shot = async (name, hash, setup, full) => {
    await p.evaluate(([h, s]) => { const P = window.__proto; if (s) (new Function('UI', s))(P.UI); if (location.hash === '#' + h) P.render(); else location.hash = h; }, [hash, setup || '']);
    await p.waitForTimeout(800);
    await p.screenshot({ path: `${out}/${name}.png`, fullPage: !!full });
  };
  await shot('board', 'board');
  await shot('board-budgets', 'budgets');
  await shot('budget-changes', 'budget-changes');
  await shot('winners', 'winners');
  await shot('kpi-targets', 'performance');
  await shot('alerts-log', 'alerts-log');
  await shot('change-log', 'changelog');
  await shot('settings', 'app-settings');
  await shot('team', 'team');
  await shot('clients', 'clients', "if(UI.cxF) UI.cxF.tab='clients'");
  await shot('clients-ad-accounts', 'clients', "UI.cxF.tab='accounts'");
  await shot('clients-budget-import', 'clients', "UI.cxF.tab='import'");
  await shot('system-health', 'health', null, true);
  for (const [k, n] of [['pp','plan-and-pacing'],['campaigns','campaigns'],['kpis','kpis'],['activity','activity'],['settings','settings']]) {
    await shot('client-' + n, 'client-' + cid, `UI.clientTab2 = UI.clientTab2||{}; UI.clientTab2['${cid}']='${k}'`, true);
  }
  await b.close();
})();
