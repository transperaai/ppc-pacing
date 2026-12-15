/* ================= Settings inventory (§5) ================= */
/* scope: G global, B size band, C client, CC client+channel. tag: SOW | CO | PROP */
const SECTIONS = [
  { k: 'A', name: 'Data & schedule', role: 'Admin' }, { k: 'B', name: 'Pacing thresholds', role: 'Admin' }, { k: 'C', name: 'Alert routing', role: 'Admin', tag: 'CO' },
  { k: 'D', name: 'Performance alerts', role: 'Editor' }, { k: 'E', name: 'Winners', role: 'Admin' }, { k: 'F', name: 'Budget suggestions', role: 'Admin' },
  { k: 'G', name: 'Budgets', role: 'Editor' }, { k: 'H', name: 'Budget-change controls', role: 'Admin', tag: 'CO' }, { k: 'I', name: 'Size bands', role: 'Admin', tag: 'CO' },
  { k: 'J', name: 'Slack', role: 'Admin' }, { k: 'K', name: 'Clients', role: 'Editor' }, { k: 'L', name: 'Account mapping', role: 'Editor' },
  { k: 'M', name: 'Team & users', role: 'Admin' }, { k: 'N', name: 'HubSpot sync', role: 'Admin', tag: 'CO' }, { k: 'O', name: 'AI', role: 'Admin' }, { k: 'P', name: 'Protections', role: 'Admin' }
];
const AI_PROMPT = 'You answer questions about PPC pacing and performance for Aperitif staff. Use only the figures provided by the pacing tool. Never suggest you can change anything in ad platforms. Be brief; cite client, channel and dates. Every figure you state is re-checked by code before posting.';
const SD = [
  /* A */
  { k: 'loadTime', s: 'A', label: 'Data load time', type: 'time', def: '06:00', scopes: ['G'], tag: 'SOW', help: 'Daily Windsor.ai load (Australia/Melbourne).' },
  { k: 'reloadDays', s: 'A', label: 'Reload previous days', type: 'number', def: 2, unit: 'days', scopes: ['G'], tag: 'SOW', help: 'Late conversions and adjustments are picked up.' },
  { k: 'staleHours', s: 'A', label: 'Stale-data threshold', type: 'number', def: 30, unit: 'hours', scopes: ['G'], tag: 'SOW', help: 'Figures older than this are labelled “out of date”.' },
  { k: 'channelsEnabled', s: 'A', label: 'Channels enabled', type: 'channels', def: CH_KEYS.slice(), scopes: ['G'], tag: 'SOW' },
  { k: 'refreshLimit', s: 'A', label: 'Refresh rate limit', type: 'number', def: 1, unit: 'client at a time', scopes: ['G'], tag: 'SOW', help: 'For /pacing refresh.' },
  { k: 'summaryDays', s: 'A', label: 'Summary days', type: 'select', opts: ['Weekdays', 'Every day'], def: 'Weekdays', scopes: ['G'], tag: 'SOW' },
  /* B */
  { k: 'onLower', s: 'B', label: 'On-track lower bound', type: 'pct', def: -10, scopes: ['G', 'B', 'C', 'CC'], tag: 'SOW' },
  { k: 'onUpper', s: 'B', label: 'On-track upper bound', type: 'pct', def: 5, scopes: ['G', 'B', 'C', 'CC'], tag: 'SOW' },
  { k: 'underTo', s: 'B', label: 'Underpacing to (then critical)', type: 'pct', def: -25, scopes: ['G', 'B', 'C', 'CC'], tag: 'SOW' },
  { k: 'overTo', s: 'B', label: 'Overpacing to (then critical)', type: 'pct', def: 15, scopes: ['G', 'B', 'C', 'CC'], tag: 'SOW' },
  { k: 'critForecast', s: 'B', label: 'Critical overspend forecast', type: 'pct', def: 110, unit: '% of budget', scopes: ['G', 'B', 'C', 'CC'], tag: 'SOW' },
  { k: 'forecastDays', s: 'B', label: 'Forecast window', type: 'number', def: 7, unit: 'days', scopes: ['G', 'C', 'CC'], tag: 'SOW', help: 'Recent pace vs plan, applied to the remaining flight plan.' },
  { k: 'stoppedLookback', s: 'B', label: 'Spend-stopped lookback', type: 'number', def: 3, unit: 'days', scopes: ['G', 'C', 'CC'], tag: 'SOW' },
  { k: 'budgetMissing', s: 'B', label: 'Budget-missing check on day 1', type: 'bool', def: true, scopes: ['G', 'C'], tag: 'SOW' },
  { k: 'noBudgetAlert', s: 'B', label: 'Spend-with-no-budget alert', type: 'bool', def: true, scopes: ['G', 'C'], tag: 'SOW' },
  { k: 'unmappedAlert', s: 'B', label: 'Unmapped account alert', type: 'bool', def: true, scopes: ['G'], tag: 'SOW' },
  /* C routing is a table */
  { k: 'routing', s: 'C', label: 'Routing per alert type', type: 'routing', def: null, scopes: ['G'], tag: 'CO' },
  /* D */
  { k: 'perfThreshold', s: 'D', label: 'Worse than reference by', type: 'pct', def: 20, scopes: ['G', 'CC'], tag: 'SOW' },
  { k: 'perfCompare', s: 'D', label: 'Compare to', type: 'select', opts: ['Target', 'Prior-weeks avg', 'Both (either breaches)'], def: 'Both (either breaches)', scopes: ['G', 'CC'], tag: 'SOW' },
  { k: 'baselineWeeks', s: 'D', label: 'Baseline weeks', type: 'number', def: 4, unit: 'weeks', scopes: ['G', 'CC'], tag: 'SOW' },
  { k: 'consecDays', s: 'D', label: 'Consecutive days', type: 'number', def: 2, unit: 'days', scopes: ['G', 'CC'], tag: 'SOW' },
  { k: 'windowDays', s: 'D', label: 'Window', type: 'number', def: 7, unit: 'days', scopes: ['G', 'CC'], tag: 'SOW' },
  { k: 'minConv', s: 'D', label: 'Minimum conversions', type: 'number', def: 10, scopes: ['G', 'CC'], tag: 'SOW' },
  { k: 'minImpr', s: 'D', label: 'Minimum impressions (CTR/CPM)', type: 'number', def: 1000, scopes: ['G', 'CC'], tag: 'SOW' },
  { k: 'boardKpis', s: 'D', label: 'Board KPI columns', type: 'multi', opts: ['Conversions', 'CPA', 'ROAS', 'CTR', 'CPM', 'CPC', 'Conv. rate', 'Conv. value'], def: ['Conversions', 'CPA', 'ROAS', 'CTR'], scopes: ['G'], tag: 'CO', help: 'KPI columns on the pacing board — overall per client and per channel.' },
  { k: 'kpiTemplates', s: 'D', label: 'Client types', type: 'clienttypes', def: null, scopes: ['G'], tag: 'CO', help: 'Each type sets the default main KPI and the KPIs switched on when applied in KPI targets. Clients without an explicit main KPI use their type’s default.' },
  { k: 'allowBaseline', s: 'D', label: 'Allow KPIs with no target (baseline only)', type: 'bool', def: true, scopes: ['G'], tag: 'PROP', help: 'Alerts only on drift vs the KPI’s own previous-4-weeks average.' },
  { k: 'perKpi', s: 'D', label: 'Per KPI on/off, target, main KPI', type: 'link', to: '#performance', scopes: ['CC'], tag: 'SOW', help: 'Set per client + channel on the Performance screen.' },
  /* E */
  { k: 'winnersOn', s: 'E', label: 'Winners scan', type: 'bool', def: true, scopes: ['G', 'CC'], tag: 'SOW', help: 'Scan rules (brand exclusion, peer comparison per level, ad-level minimums) are a change order tweak to D7.' },
  { k: 'scanDay', s: 'E', label: 'Scan day', type: 'select', opts: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], def: 'Monday', scopes: ['G'], tag: 'SOW' },
  { k: 'winLookback', s: 'E', label: 'Lookback', type: 'number', def: 14, unit: 'days', scopes: ['G', 'CC'], tag: 'SOW' },
  { k: 'winUplift', s: 'E', label: 'Uplift threshold', type: 'pct', def: 30, scopes: ['G', 'CC'], tag: 'SOW' },
  { k: 'winMinConv', s: 'E', label: 'Campaign / ad set: minimum conversions', type: 'number', def: 10, scopes: ['G', 'CC'], tag: 'SOW' },
  { k: 'winMinSpend', s: 'E', label: 'Campaign / ad set: or minimum spend', type: 'money', def: 500, scopes: ['G', 'CC'], tag: 'SOW' },
  { k: 'winExcludeBrand', s: 'E', label: 'Exclude brand campaigns', type: 'bool', def: true, scopes: ['G', 'C'], tag: 'CO', help: 'Brand campaigns are left out of candidates and of the channel average.' },
  { k: 'winBrandKw', s: 'E', label: 'Brand keywords (comma-separated)', type: 'text', def: 'Brand', scopes: ['G', 'C'], tag: 'CO', help: 'Campaign name contains any of these words (case-insensitive).' },
  { k: 'winCmpCamp', s: 'E', label: 'Campaigns compared against', type: 'select', opts: ['Client channel average (excl. brand)'], def: 'Client channel average (excl. brand)', scopes: ['G'], tag: 'CO' },
  { k: 'winCmpSet', s: 'E', label: 'Ad sets / ad groups compared against', type: 'select', opts: ['Other ad sets in the same campaign', 'Client channel average (excl. brand)'], def: 'Other ad sets in the same campaign', scopes: ['G', 'CC'], tag: 'CO' },
  { k: 'winCmpAd', s: 'E', label: 'Ads compared against', type: 'select', opts: ['Other ads in the same ad set', 'Other ads in the same campaign', 'Client channel average (excl. brand)'], def: 'Other ads in the same ad set', scopes: ['G', 'CC'], tag: 'CO' },
  { k: 'winAdMinConv', s: 'E', label: 'Ad level: minimum conversions', type: 'number', def: 5, scopes: ['G', 'CC'], tag: 'CO' },
  { k: 'winAdMinSpend', s: 'E', label: 'Ad level: or minimum spend', type: 'money', def: 250, scopes: ['G', 'CC'], tag: 'CO' },
  { k: 'winOutcomes', s: 'E', label: 'Outcome tracking (Scaled / Not now / Ignore)', type: 'bool', def: false, scopes: ['G'], tag: 'NTH', help: 'Left out of Build 1. If wanted later, a single "Acted on" tick per winner.' },
  { k: 'winLevels', s: 'E', label: 'Levels scanned', type: 'multi', opts: ['Campaign', 'Ad set / ad group', 'Ad'], def: ['Campaign', 'Ad set / ad group', 'Ad'], scopes: ['G', 'CC'], tag: 'SOW' },
  /* F */
  { k: 'suggestOn', s: 'F', label: 'Budget suggestions', type: 'bool', def: true, scopes: ['G', 'CC'], tag: 'SOW' },
  { k: 'suggestLevel', s: 'F', label: 'Suggest at level', type: 'select', opts: ['Where the budget lives', 'Campaign', 'Ad set'], def: 'Where the budget lives', scopes: ['G', 'CC'], tag: 'SOW' },
  { k: 'roundTo', s: 'F', label: 'Round to nearest', type: 'money', def: 5, scopes: ['G', 'CC'], tag: 'SOW' },
  { k: 'includeLifetime', s: 'F', label: 'Include lifetime budgets', type: 'bool', def: true, scopes: ['G', 'CC'], tag: 'SOW' },
  /* G */
  { k: 'gTotal', s: 'G', label: 'Client monthly total', type: 'link', to: '#budgets', scopes: ['C'], tag: 'CO' },
  { k: 'gChannels', s: 'G', label: 'Channel budgets (normal budget + Extras)', type: 'link', to: '#budgets', scopes: ['CC'], tag: 'SOW' },
  { k: 'gFlights', s: 'G', label: 'Extras: name, reason, dates, amount, on top of the normal budget', type: 'link', to: '#budgets', scopes: ['CC'], tag: 'CO' },
  { k: 'gEffective', s: 'G', label: 'Default effective date for edits', type: 'select', opts: ['Today', '1st of next month'], def: 'Today', scopes: ['G'], tag: 'CO' },
  { k: 'gType', s: 'G', label: 'Budget type', type: 'select', opts: ['Monthly', 'Lifetime'], def: 'Monthly', scopes: ['G', 'CC'], tag: 'SOW' },
  { k: 'gSplit', s: 'G', label: 'Channel split mode (Flexible / Locked)', type: 'link', to: '#clients', scopes: ['C'], tag: 'CO' },
  { k: 'gChLock', s: 'G', label: 'Per-channel lock', type: 'link', to: '#budgets', scopes: ['CC'], tag: 'PROP' },
  { k: 'gInclude', s: 'G', label: 'Include in pacing', type: 'bool', def: true, scopes: ['G', 'C', 'CC'], tag: 'SOW' },
  { k: 'gCommentReq', s: 'G', label: 'Ask for a reason (“why”) on every change', type: 'select', opts: ['Optional', 'Required'], def: 'Optional', scopes: ['G'], tag: 'CO' },
  /* H */
  { k: 'bigJumpPct', s: 'H', label: 'Big change: percentage', type: 'pct', def: 75, scopes: ['G', 'B', 'C'], tag: 'CO', help: 'A change is big when both the % and the $ floor are reached. Big app changes need the amount typed in; big HubSpot changes wait for confirmation.' },
  { k: 'bigJumpFloor', s: 'H', label: 'Big change: dollar floor', type: 'money', def: 3000, scopes: ['G', 'B', 'C'], tag: 'CO' },
  { k: 'retypeUp', s: 'H', label: 'Retype required for increases', type: 'bool', def: true, scopes: ['G', 'B', 'C'], tag: 'CO' },
  { k: 'retypeDown', s: 'H', label: 'Retype required for decreases', type: 'bool', def: false, scopes: ['G', 'B', 'C'], tag: 'CO' },
  { k: 'confirmHs', s: 'H', label: 'Confirm HubSpot changes', type: 'select', opts: ['All changes', 'Only big changes'], def: 'Only big changes', scopes: ['G', 'B', 'C'], tag: 'CO' },
  { k: 'whoConfirms', s: 'H', label: 'Who can confirm', type: 'select', opts: ['Any Editor', 'Admins only'], def: 'Any Editor', scopes: ['G'], tag: 'CO' },
  { k: 'escalateAfter', s: 'H', label: 'Escalate unconfirmed after', type: 'number', def: 24, unit: 'hours', scopes: ['G', 'B', 'C'], tag: 'CO' },
  { k: 'escContacts', s: 'H', label: 'Escalation contacts', type: 'people', def: ['rachel', 'dan'], scopes: ['G'], tag: 'CO' },
  { k: 'repingDays', s: 'H', label: 'Re-ping every', type: 'number', def: 3, unit: 'days', scopes: ['G', 'B', 'C'], tag: 'CO' },
  { k: 'maxRepings', s: 'H', label: 'Max re-pings', type: 'select', opts: ['None (until resolved)', '3', '5', '10'], def: 'None (until resolved)', scopes: ['G'], tag: 'CO' },
  { k: 'writeOn1st', s: 'H', label: 'Write next-month changes on the 1st', type: 'bool', def: true, scopes: ['G'], tag: 'CO', help: 'Extras expire; only the normal budget carries over unless new Extras exist.' },
  /* I */
  { k: 'bands', s: 'I', label: 'Size bands', type: 'bands', def: null, scopes: ['G'], tag: 'CO' },
  /* J */
  { k: 'slackWorkspace', s: 'J', label: 'Workspace', type: 'text', def: 'aperitif.slack.com', scopes: ['G'], tag: 'SOW', readonly: true },
  { k: 'pacingChannel', s: 'J', label: 'Pacing channel', type: 'text', def: '#pacing', scopes: ['G'], tag: 'SOW' },
  { k: 'budgetChannel', s: 'J', label: 'Budget-alerts channel', type: 'select', opts: ['#ppc-team', '#budget-alerts'], def: '#ppc-team', scopes: ['G'], tag: 'CO', help: 'Channel, not DMs — so nobody changes budgets quietly.' },
  { k: 'summaryTime', s: 'J', label: 'Summary time', type: 'time', def: '09:00', scopes: ['G'], tag: 'SOW' },
  { k: 'amThreads', s: 'J', label: 'AM thread replies', type: 'bool', def: true, scopes: ['G'], tag: 'SOW' },
  { k: 'threadVsDm', s: 'J', label: 'AM detail as', type: 'select', opts: ['Thread reply', 'Direct message'], def: 'Thread reply', scopes: ['G'], tag: 'SOW' },
  { k: 'dashLinks', s: 'J', label: 'Dashboard links on every message', type: 'bool', def: true, scopes: ['G'], tag: 'SOW' },
  { k: 'quietHours', s: 'J', label: 'Quiet hours (20:00–07:00)', type: 'bool', def: false, scopes: ['G'], tag: 'PROP' },
  { k: 'winnersThreads', s: 'J', label: 'Monday winners in AM threads', type: 'bool', def: true, scopes: ['G'], tag: 'SOW' },
  { k: 'flightInSlack', s: 'J', label: 'Show flight / Extra name + reason in status lines', type: 'bool', def: true, scopes: ['G'], tag: 'CO' },
  /* K, L, M managed elsewhere */
  { k: 'kClients', s: 'K', label: 'Status, AM, backup AM, size band override, currency, time zone, pilot flag, HubSpot link', type: 'link', to: '#clients', scopes: ['C'], tag: 'SOW' },
  { k: 'kMute', s: 'K', label: 'Mute alerts until date', type: 'link', to: '#clients', scopes: ['C'], tag: 'PROP' },
  { k: 'lMapping', s: 'L', label: 'Account → client + channel; include / exclude; ignore', type: 'link', to: '#clients', scopes: ['G'], tag: 'SOW' },
  { k: 'mTeam', s: 'M', label: 'Role, Slack user, Google email, AM flag, escalation flag, active', type: 'link', to: '#team', scopes: ['G'], tag: 'SOW' },
  /* N */
  { k: 'hsConnection', s: 'N', label: 'Connection', type: 'hsconn', def: null, scopes: ['G'], tag: 'CO' },
  { k: 'hsMapping', s: 'N', label: 'Field mapping', type: 'hsmap', def: null, scopes: ['G'], tag: 'CO' },
  { k: 'hsDirection', s: 'N', label: 'Sync direction', type: 'select', opts: ['Two-way', 'HubSpot → app only', 'App → HubSpot only'], def: 'Two-way', scopes: ['G'], tag: 'CO' },
  { k: 'hsInterval', s: 'N', label: 'Check interval', type: 'number', def: 15, unit: 'min', scopes: ['G'], tag: 'CO', help: 'Webhook first; poll as fallback.' },
  { k: 'hsScope', s: 'N', label: 'Write access scope', type: 'select', opts: ['Budget fields only'], def: 'Budget fields only', scopes: ['G'], tag: 'CO', readonly: true },
  /* O */
  { k: 'askOn', s: 'O', label: '/pacing ask', type: 'bool', def: true, scopes: ['G'], tag: 'SOW' },
  { k: 'aiModel', s: 'O', label: 'Model', type: 'select', opts: ['Claude Sonnet (default)', 'Claude Haiku (lower cost)', 'Claude Opus (highest quality)'], def: 'Claude Sonnet (default)', scopes: ['G'], tag: 'SOW' },
  { k: 'aiPrompt', s: 'O', label: 'System prompt', type: 'textarea', def: AI_PROMPT, scopes: ['G'], tag: 'SOW' },
  { k: 'aiCap', s: 'O', label: 'Daily AI spend cap', type: 'money', def: 5, unit: 'A$', scopes: ['G'], tag: 'SOW' },
  /* P */
  { k: 'testMode', s: 'P', label: 'Test mode', type: 'bool', def: false, scopes: ['G'], tag: 'SOW', help: 'Messages go to #pacing-test; no AM pings.' },
  { k: 'cutoff', s: 'P', label: 'Emergency cut-off', type: 'link', to: '#health', scopes: ['G'], tag: 'SOW', help: 'Pauses the system, signs users out, disables keys.' },
  { k: 'maintRecipients', s: 'P', label: 'Maintenance-agent alert recipients', type: 'people', def: ['joe', 'dan'], scopes: ['G'], tag: 'SOW' },
  { k: 'backupSched', s: 'P', label: 'Backup schedule', type: 'text', def: 'Daily 2:00 am · 30-day retention', scopes: ['G'], tag: 'SOW', readonly: true },
  { k: 'capacityWarn', s: 'P', label: 'Capacity warning level', type: 'pct', def: 80, scopes: ['G'], tag: 'SOW' }
];
const SDK = Object.fromEntries(SD.map(d => [d.k, d]));
