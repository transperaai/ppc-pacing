/* ================= Constants & sample data ================= */
const DATA_DAY = 9;          /* data loaded through 9 Dec */
const MONTH_DAYS = 31;
const TODAY = 10;
const BASE_CLOCK = tsOf(10, 9, 40); /* Thu 10 Dec 9:40 am */

const CHANNELS = {
  google: { name: 'Google Ads', short: 'G', color: '#4285F4', levels: ['Campaign', 'Ad group', 'Ad'], budgetAt: 'Campaign (shared budgets possible)', isLost: true, freq: false, cpm: 115, ctr: .052, cvr: .05, field: 'google_ads_budget' },
  meta: { name: 'Meta', short: 'M', color: '#0866FF', levels: ['Campaign', 'Ad set', 'Ad'], budgetAt: 'Campaign (CBO / Advantage+) or ad set', isLost: false, freq: true, cpm: 13, ctr: .013, cvr: .025, field: 'meta_budget' },
  microsoft: { name: 'Microsoft Ads', short: 'Mi', color: '#00A4EF', levels: ['Campaign', 'Ad group', 'Ad'], budgetAt: 'Campaign (shared budgets possible)', isLost: true, freq: false, cpm: 85, ctr: .045, cvr: .05, field: 'microsoft_ads_budget' },
  linkedin: { name: 'LinkedIn', short: 'Li', color: '#0A66C2', levels: ['Campaign group', 'Campaign', 'Creative'], budgetAt: 'Campaign', isLost: false, freq: true, cpm: 62, ctr: .0065, cvr: .11, field: 'linkedin_budget' },
  tiktok: { name: 'TikTok', short: 'Tt', color: '#25F4EE', ink: '#111', levels: ['Campaign', 'Ad group', 'Ad'], budgetAt: 'Campaign or ad group', isLost: false, freq: false, cpm: 8.5, ctr: .009, cvr: .025, field: 'tiktok_budget' },
  pinterest: { name: 'Pinterest', short: 'Pi', color: '#E60023', levels: ['Campaign', 'Ad group', 'Pin / ad'], budgetAt: 'Campaign or ad group', isLost: false, freq: true, cpm: 7.5, ctr: .008, cvr: .03, field: 'pinterest_budget' },
  reddit: { name: 'Reddit', short: 'Rd', color: '#FF4500', levels: ['Campaign', 'Ad group', 'Ad'], budgetAt: 'Campaign or ad group', isLost: false, freq: true, cpm: 6.5, ctr: .006, cvr: .022, field: 'reddit_budget' },
  chatgpt: { name: 'ChatGPT ads', short: 'AI', color: '#10A37F', levels: ['Campaign'], budgetAt: 'Campaign (to be confirmed)', isLost: false, freq: false, cpm: 30, ctr: .03, cvr: .05, field: 'chatgpt_ads_budget', tbc: 'Campaign level only for now — to be confirmed in feasibility check, 18 Dec' }
};
const CH_KEYS = Object.keys(CHANNELS);
const chBadge = (k, withName = true) => { const c = CHANNELS[k]; return `<span class="ch"><i style="background:${c.color};color:${c.ink || '#fff'}">${esc(c.short)}</i>${withName ? esc(c.name) : ''}</span>`; };

const KPIS = {
  cpa: { name: 'CPA', worse: 'higher', fmt: v => fmtMoney(v, { cents: v < 100 }) },
  roas: { name: 'ROAS', worse: 'lower', fmt: v => (v == null || !isFinite(v)) ? '—' : v.toFixed(2) + '×' },
  cpm: { name: 'CPM', worse: 'higher', fmt: v => fmtMoney(v, { cents: true }), vol: 'impr' },
  cpc: { name: 'CPC', worse: 'higher', fmt: v => fmtMoney(v, { cents: true }) },
  ctr: { name: 'CTR', worse: 'lower', fmt: v => fmtPct(v, 2), vol: 'impr' },
  conv: { name: 'Conversions', worse: 'lower', fmt: v => fmtNum(v) },
  cvr: { name: 'Conv. rate', worse: 'lower', fmt: v => fmtPct(v, 2) },
  value: { name: 'Conv. value', worse: 'lower', fmt: v => fmtMoney(v) },
  islost: { name: 'IS lost (budget)', worse: 'higher', fmt: v => fmtPct(v, 1), only: ['google', 'microsoft'] },
  freq: { name: 'Frequency', worse: 'higher', fmt: v => (v == null || !isFinite(v)) ? '—' : v.toFixed(2), only: ['meta', 'linkedin', 'pinterest', 'reddit'] }
};
const KPI_KEYS = Object.keys(KPIS);
const kpiApplies = (k, ch) => !KPIS[k].only || KPIS[k].only.includes(ch);

const PEOPLE_SEED = [
  { id: 'joe', name: 'Joe Romeo', email: 'joe@aperitif.com.au', role: 'Admin', slack: '@joe', am: false, esc: false, title: 'Systems owner', active: true },
  { id: 'rachel', name: 'Rachel Kim', email: 'rachel@aperitif.com.au', role: 'Editor', slack: '@rachel.kim', am: false, esc: true, title: 'Head of Client Services', active: true },
  { id: 'dan', name: 'Dan Moretti', email: 'dan@aperitif.com.au', role: 'Admin', slack: '@dan.moretti', am: false, esc: true, title: 'PPC Director', active: true },
  { id: 'priya', name: 'Priya Nair', email: 'priya@aperitif.com.au', role: 'Editor', slack: '@priya', am: true, esc: false, title: 'Account Manager', active: true },
  { id: 'sam', name: 'Sam Okafor', email: 'sam@aperitif.com.au', role: 'Editor', slack: '@sam.okafor', am: true, esc: false, title: 'Account Manager', active: true },
  { id: 'leo', name: 'Leo Brennan', email: 'leo@aperitif.com.au', role: 'Editor', slack: '@leo', am: true, esc: false, title: 'Account Manager', active: true },
  { id: 'mia', name: 'Mia Tran', email: 'mia@aperitif.com.au', role: 'Editor', slack: '@mia.tran', am: true, esc: false, title: 'Account Manager', active: true },
  { id: 'jess', name: 'Jess Walker', email: 'jess@aperitif.com.au', role: 'Editor', slack: '@jess', am: true, esc: false, title: 'Account Manager', active: true },
  { id: 'hannah', name: 'Hannah Lee', email: 'hannah@aperitif.com.au', role: 'Viewer', slack: '@hannah', am: false, esc: false, title: 'Finance', active: true },
  { id: 'ollie', name: 'Ollie Grant', email: 'ollie@aperitif.com.au', role: 'Editor', slack: '@ollie', am: false, esc: false, title: 'Former PPC Specialist', active: false }
];
const AV_COLORS = ['#1d6fd6', '#5b3fc4', '#0d8a6a', '#c2185b', '#d98a00', '#0a66c2', '#6b4a00', '#3c4f66', '#8a3ffc'];
const initials = n => n.split(/\s+/).map(x => x[0]).slice(0, 2).join('').toUpperCase();
const avColor = id => AV_COLORS[hash(id) % AV_COLORS.length];

/* Campaign naming templates */
const TPL = {
  google: {
    ecom: [['PMax – Shopping', ['All products', 'Best sellers', 'Gift sets']], ['Search – Brand', ['Brand exact', 'Brand phrase']], ['Search – Generic', ['Core terms', 'Long tail', 'Gift ideas']], ['Demand Gen – Remarketing', ['Cart abandoners', 'Site visitors 30d']]],
    lead: [['Search – Brand', ['Brand exact', 'Brand phrase']], ['Search – Services', ['Core services', 'Near me', 'Emergency']], ['PMax – Leads', ['Lead asset group']], ['Search – Competitors', ['Competitor names']]],
    ads: ['RSA – Benefits', 'RSA – Offer', 'RSA – Trust signals']
  },
  microsoft: {
    ecom: [['Search – Brand', ['Brand exact']], ['Search – Generic', ['Core terms', 'Long tail']], ['Audience Network', ['In-market']]],
    lead: [['Search – Brand', ['Brand exact', 'Brand phrase']], ['Search – Services', ['Core services', 'Near me']], ['Audience Network', ['In-market']]],
    ads: ['RSA – Imported', 'RSA – Offer', 'Multimedia ad']
  },
  meta: {
    ecom: [['Advantage+ Prospecting', ['Advantage+ audience']], ['Retargeting 30d', ['Website visitors 30d', 'Engaged IG 60d']], ['Lookalike 1% – Purchasers', ['LAL 1% AU', 'LAL 1–3% AU']], ['Catalog – DPA', ['Viewed not purchased']]],
    lead: [['Lead Form – Consult', ['Broad AU 25–54', 'Interest: Health']], ['Retargeting 30d', ['Website visitors 30d']], ['Advantage+ Prospecting', ['Advantage+ audience']]],
    ads: ['UGC video – 15s', 'Carousel – Bestsellers', 'Static – Offer']
  },
  linkedin: {
    lead: [['LinkedIn Lead Gen – CFOs', ['Sponsored content – CFO', 'Document ad – Guide']], ['Thought Leadership', ['Video – Founder', 'Article boost']], ['Retargeting – Site visitors', ['Conversation ads']]],
    ads: ['Single image – Report', 'Video – 30s', 'Carousel – 5 tips']
  },
  tiktok: {
    ecom: [['Spark Ads – Creators', ['Broad 18–44', 'Interest: Home']], ['Prospecting – Interests', ['Interest stack A']], ['Retargeting – Video viewers', ['Viewers 50% 30d']]],
    lead: [['Spark Ads – Creators', ['Broad 25–54']], ['Lead Gen – Instant form', ['Interest: Fitness', 'Custom audience']]],
    ads: ['Creator hook A', 'Creator hook B', 'Product demo']
  },
  pinterest: {
    ecom: [['Shopping – Catalog', ['Catalog – All', 'Catalog – Gifts']], ['Christmas gifting', ['Gift guides', 'Interest: Entertaining']], ['Consideration – Ideas', ['Interest: Home decor']]],
    ads: ['Pin – Gift box', 'Pin – Table setting', 'Video pin – 6s']
  },
  reddit: {
    ecom: [['Community – r/melbourne', ['r/melbourne', 'r/AusFood']], ['Conversation – Foodies', ['Interest: Cooking']]],
    ads: ['Promoted post A', 'Promoted post B']
  },
  chatgpt: { ecom: [['ChatGPT – Brand answers', []], ['ChatGPT – Category prompts', []]], lead: [['ChatGPT – Brand answers', []], ['ChatGPT – Category prompts', []]], ads: [] }
};

/* Client definitions. r = pace ratio vs expected; special: stopped | nodata | nobudget | missing */
const CLIENT_DEFS = [
  { id: 'harbour', name: 'Harbour Dental', am: 'priya', backup: 'mia', kind: 'lead', split: 'Flexible', hs: '18822301', lines: [
    { ch: 'google', budget: 8000, r: .99, winners: ['ad'] },
    { ch: 'meta', budget: 4000, r: 1.01 }] },
  { id: 'kettle', name: 'Kettle & Co', am: 'sam', backup: 'leo', kind: 'ecom', split: 'Flexible', hs: '18822302', lines: [
    { ch: 'google', budget: 20000, r: 1.02, winners: ['set'] },
    { ch: 'meta', budget: 14000, r: 1.23 },
    { ch: 'pinterest', budget: 4000, r: .97, winners: ['ad'] }] },
  { id: 'norte', name: 'Norte Solar', am: 'leo', backup: 'sam', kind: 'lead', split: 'Flexible', hs: '18822303', lines: [
    { ch: 'google', budget: 12000, r: .98, extraCamps: [['2027 Launch – Search', ['Launch – Core', 'Launch – Product terms']], ['2027 Launch – Brand + product', ['Brand + launch terms']]],
      newCamp: { name: 'Launch – PMax', sets: ['Launch asset group'], from: 8, daily: 160 }, winners: ['ad'],
      extras: [{ name: 'Launch teaser', reason: 'Teaser video bursts before the launch announcement', amount: 2500, start: 1, end: 6, r: .42 },
               { name: '2027 launch campaign', reason: 'Normal budget $12k/month + $15k extra in Dec for the 2027 product launch', amount: 15000, start: 1, end: 20, r: .97, link: true }] },
    { ch: 'meta', budget: 3500, r: .93 },
    { ch: 'microsoft', budget: 2500, r: .98 }] },
  { id: 'fernway', name: 'Fernway Homes', am: 'mia', backup: 'priya', kind: 'lead', split: 'Flexible', hs: '18822304', lines: [
    { ch: 'google', budget: 14000, r: 1.0, winners: ['ad'] },
    { ch: 'meta', budget: 10000, r: .96, budgetLevel: 'adset' },
    { ch: 'tiktok', budget: 6000, r: .92, special: 'stopped', lifetime: 0 }] },
  { id: 'bloom', name: 'Bloom Pilates', am: 'priya', backup: 'mia', kind: 'lead', split: 'Flexible', hs: '18822305', lines: [
    { ch: 'meta', budget: 2500, r: .83, perf: { freq: 1.45 }, winners: ['ad'] },
    { ch: 'tiktok', budget: 1000, r: 1.0 }] },
  { id: 'atlas', name: 'Atlas Legal', am: 'sam', backup: 'leo', kind: 'lead', split: 'Locked', hs: '18822306', lines: [
    { ch: 'google', budget: 16000, r: 1.03, rebase: { day: 5, old: 14000 }, shared: [0, 1, 'Search shared budget'], winners: ['set'] },
    { ch: 'microsoft', budget: 4000, r: .97, perf: { cpa: 1.42 } },
    { ch: 'linkedin', budget: 6000, r: 1.01, locked: true }] },
  { id: 'saltbush', name: 'Saltbush Wines', am: 'mia', backup: 'sam', kind: 'ecom', split: 'Flexible', hs: '18822307', lines: [
    { ch: 'google', budget: 12000, r: 1.04, flights: [[1, 13, 4000, 'Early December', 'Normal BAU pace before the gifting window'], [14, 24, 6500, 'Christmas push', 'Front-loading spend until Christmas — last shipping date 21 Dec'], [25, 31, 1500, 'Post-Christmas wind-down', 'Low demand between Christmas and New Year']] },
    { ch: 'meta', budget: 14000, r: 1.07, flights: [[1, 13, 4200, 'Early December', 'Warm up audiences ahead of the push'], [14, 24, 8300, 'Christmas push', 'Front-loading spend until Christmas'], [25, 31, 1500, 'Post-Christmas wind-down', 'Retargeting only after Christmas']], winners: ['ad'] },
    { ch: 'pinterest', budget: 6000, r: .93, flights: [[1, 15, 2400, 'Gift-guide season', 'Pinterest gift planning peaks early'], [16, 24, 3000, 'Christmas push', 'Front-loading spend until Christmas'], [25, 31, 600, 'Post-Christmas wind-down', 'Minimal spend']] }] },
  { id: 'kinfolk', name: 'Kinfolk Physio', am: 'leo', backup: 'priya', kind: 'lead', split: 'Flexible', hs: '18822308', lines: [
    { ch: 'google', budget: 3000, r: 1.0 },
    { ch: 'meta', budget: 1200, r: .66 }] },
  { id: 'larder', name: 'Larder Market', am: 'priya', backup: 'sam', kind: 'ecom', split: 'Flexible', hs: '18822309', pilot: true, lines: [
    { ch: 'google', budget: 9000, r: 1.0 },
    { ch: 'meta', budget: 6000, r: 1.02, perf: { roas: 1.45 }, winners: ['ad'] },
    { ch: 'reddit', budget: 1500, r: .95, special: 'nodata' },
    { ch: 'chatgpt', budget: 1500, r: .96 }] },
  { id: 'oakridge', name: 'Oakridge Builders', am: 'sam', backup: 'mia', kind: 'lead', split: 'Flexible', hs: '18822310', lines: [
    { ch: 'google', budget: 7000, r: .97 },
    { ch: 'microsoft', budget: 2000, r: 1.0 },
    { ch: 'meta', budget: 0, r: 0, special: 'missing', lastMonth: 2140 }] },
  { id: 'tidal', name: 'Tidal Swim School', am: 'mia', backup: 'leo', kind: 'lead', split: 'Flexible', hs: '18822311', lines: [
    { ch: 'google', budget: 2800, r: 1.0 },
    { ch: 'meta', budget: 2000, r: 1.03, flights: [[1, 14, 1200, 'Summer enrolment push', 'Term 1 enrolments open — push before school holidays'], [15, 31, 800, 'Holiday period', 'Lower demand over Christmas']] },
    { ch: 'tiktok', budget: 0, r: 0, special: 'nobudget' }] },
  { id: 'meridian', name: 'Meridian Finance', am: 'leo', backup: 'sam', kind: 'lead', split: 'Flexible', hs: '18822312', lines: [
    { ch: 'google', budget: 22000, r: .98, perf: { islost: 1 } },
    { ch: 'microsoft', budget: 6000, r: 1.0 },
    { ch: 'linkedin', budget: 12000, r: 1.04, winners: ['camp'] },
    { ch: 'meta', budget: 4000, r: .95 }] },
  { id: 'copper', name: 'Copper Kettle Cafes', am: 'sam', backup: 'priya', kind: 'ecom', split: 'Flexible', hs: '18822313', lines: [
    { ch: 'meta', budget: 4500, r: 1.0, winners: ['ad'] },
    { ch: 'google', budget: 3000, r: .98 }] },
  { id: 'wattle', name: 'Wattle Pet Supply', am: 'priya', backup: 'leo', kind: 'ecom', split: 'Flexible', hs: '18822314', lines: [
    { ch: 'google', budget: 10000, r: .92, perf: { roas: 1.3, islost: 2 }, winners: ['camp'] },
    { ch: 'meta', budget: 4000, r: 1.0 },
    { ch: 'tiktok', budget: 2000, r: .79 }] },
  { id: 'leaselab', name: 'Leaselab', am: 'leo', backup: 'mia', kind: 'lead', split: 'Flexible', hs: '18822315', lines: [
    { ch: 'google', budget: 10000, r: 1.0, flights: [[1, 18, 8000, 'Normal budget until wind-down', 'Normal lead volume until the office closes'], [19, 31, 2000, 'End-of-year decrease', 'End-of-year budget decrease — office closed 21 Dec to 4 Jan, keep brand only']] },
    { ch: 'linkedin', budget: 5000, r: .96, flights: [[1, 18, 4200, 'Normal budget until wind-down', 'Normal B2B activity'], [19, 31, 800, 'End-of-year decrease', 'Decision-makers on leave — minimal spend']] },
    { ch: 'meta', budget: 2500, r: 1.02 }] },
  { id: 'wco', name: 'W&Co', am: 'mia', backup: 'priya', kind: 'ecom', split: 'Flexible', hs: '18822316', lines: [
    { ch: 'meta', budget: 12000, r: .99, flights: [[1, 6, 2000, 'Week 1', 'Normal week'], [7, 13, 2500, 'Week 2 – Mid-month promo', '20% off sitewide 9–12 Dec'], [14, 20, 4500, 'Week 3 – Christmas promo', 'Gift bundles + free express shipping'], [21, 27, 2000, 'Week 4', 'BAU, retargeting heavy'], [28, 31, 1000, 'Week 5', 'Quiet week before Boxing Day stock-take']] },
    { ch: 'google', budget: 8000, r: 1.0, extras: [{ name: 'Boxing Day sale', reason: 'Extra $3k for the Boxing Day sale (26–31 Dec)', amount: 3000, start: 26, end: 31 }] },
    { ch: 'tiktok', budget: 2500, r: .99 }] }
];

/* v2: the rest of the 67-client book — invented names, deterministic */
const GEN_NAMES = ['Bayside Optometry', 'Rivergum Plumbing', 'Lumen Skin Clinic', 'Hartley & Co Accountants', 'Greenline Solar', 'Pocket Espresso', 'Northshore Physio', 'Coastal Kitchens', 'Ironbark Gym', 'Little Fern Childcare',
  'Marlow Furniture', 'Summit Roofing', 'Velvet & Oak Interiors', 'Banjo Bikes', 'Seabreeze Holidays', 'Citrus Dental', 'Kinship Legal', 'Oak & Ember Pizza', 'Brightside Tutoring', 'Maple Lane Vet',
  'Sandstone Homes', 'Quill Stationery', 'Tallowwood Timber', 'Juniper Florist', 'Redgum Removals', 'Swell Surf Co', 'Harbourline Ferries', 'Peppertree Catering', 'Nimbus Cloud IT', 'Gumtree Garden Supply',
  'Wildflower Weddings', 'Blue Gum Chiropractic', 'Crestview Real Estate', 'Pebble Bay Resort', 'Lantern Learning', 'Fable Bookstore', 'Saltwater Swim Club', 'Ember Hot Yoga', 'Larkspur Skincare', 'Granite Benchtops',
  'Waratah Windows', 'Hillside Aged Care', 'Orchard Lane Cider', 'Cobalt Car Care', 'Southern Cross Storage', 'Mosaic Tiles Co', 'Riverbend Vineyard', 'Thistle & Bloom', 'Kestrel Drones', 'Bellbird Pet Food', 'Driftwood Motel'];
const GEN_AMS = [].concat(Array(9).fill('priya'), Array(9).fill('sam'), Array(10).fill('leo'), Array(9).fill('mia'), Array(14).fill('jess'));
(function genClients() {
  const AMS = ['priya', 'sam', 'leo', 'mia', 'jess'];
  GEN_NAMES.forEach((name, i) => {
    const R = rng(hash('gen:' + name));
    const kind = R() < .42 ? 'ecom' : 'lead';
    const am = GEN_AMS[i % GEN_AMS.length];
    const pool = kind === 'ecom' ? ['google', 'meta', 'meta', 'google', 'tiktok', 'pinterest', 'microsoft'] : ['google', 'meta', 'google', 'microsoft', 'linkedin', 'meta', 'tiktok'];
    const n = 1 + Math.floor(R() * 2.6);
    const chs = [];
    while (chs.length < n) { const c = pool[Math.floor(R() * pool.length)]; if (!chs.includes(c)) chs.push(c); }
    const lines = chs.map((ch, j) => {
      const budget = Math.round((1500 + R() * (j === 0 ? 14000 : 6000)) / 500) * 500;
      const roll = R();
      const r = roll < .86 ? .965 + R() * .045 : roll < .93 ? .82 + R() * .04 : roll < .98 ? 1.045 + R() * .025 : .68 + R() * .04;
      const ld = { ch, budget, r };
      if (j === 0 && R() < .14) { const a = Math.round(budget * .62 / 100) * 100; ld.flights = [[1, 18, a, 'Pre-Christmas push', 'Front-loading before the holiday close'], [19, 31, budget - a, 'Holiday period', 'Lower demand over Christmas — budget decrease']]; }
      return ld;
    });
    CLIENT_DEFS.push({ id: 'g' + String(i + 1).padStart(2, '0'), name, am, backup: AMS[(AMS.indexOf(am) + 1) % AMS.length], kind, split: R() < .1 ? 'Locked' : 'Flexible', hs: String(18822400 + i), lines, generated: true });
  });
})();

/* ---------- seed generator ---------- */
function acctId(ch, n) {
  const r = rng(hash(ch + n));
  const d = k => Array.from({ length: k }, () => Math.floor(r() * 10)).join('');
  switch (ch) {
    case 'google': return d(3) + '-' + d(3) + '-' + d(4);
    case 'meta': return 'act_' + d(10);
    case 'microsoft': return 'F' + d(8);
    case 'linkedin': return 'urn:li:sponsoredAccount:' + d(9);
    case 'tiktok': return '7' + d(18);
    case 'pinterest': return '5497' + d(8);
    case 'reddit': return 't2_' + d(8);
    default: return 'oa_' + d(12);
  }
}

/* Planned daily spend for the BAU layer (replace-type flights), optionally with a mid-month rebase */
function bauPlanned(line, d) {
  if (line.rebase && !line.flighted) {
    if (d < line.rebase.day) return line.rebase.old / MONTH_DAYS;
    const before = sum((line.groups.bau || []).slice(0, line.rebase.day - 1).map(v => v || 0));
    return Math.max(0, (line.bau - before) / (MONTH_DAYS - line.rebase.day + 1));
  }
  for (const f of line.flights) if (d >= f.start && d <= f.end) {
    const len = f.end - f.start + 1;
    if (f.rebase && f.rebase.day > f.start) { if (d < f.rebase.day) return f.rebase.old / len; return Math.max(0, f.amount - f.rebase.old * (f.rebase.day - f.start) / len) / (f.end - f.rebase.day + 1); }
    return f.amount / len;
  }
  return 0;
}
/* A mid-month change to a channel with periods is spread over the remaining days from that day,
   in proportion to how many of those days each period has. Earlier days keep their old plan. */
function spreadIntoPeriods(l, newBau, fromDay) {
  const fs = l.flights; const delta = newBau - sum(fs.map(f => f.amount)); if (Math.abs(delta) < .5) return;
  const rem = fs.map(f => Math.max(0, f.end - Math.max(f.start, fromDay) + 1)); const tot = sum(rem);
  const live = fs.map((f, i) => i).filter(i => rem[i] > 0); if (!live.length) { fs[fs.length - 1].amount += delta; return; }
  let left = delta;
  live.forEach((i, n) => { const f = fs[i]; const d = n === live.length - 1 ? left : Math.round(delta * rem[i] / tot); left -= d;
    if (f.start < fromDay && !f.rebase) f.rebase = { day: fromDay, old: f.amount };
    f.added = { day: fromDay, amt: ((f.added && f.added.amt) || 0) + d }; f.amount = Math.max(0, f.amount + d); });
}
const extraPlanned = (x, d) => (d >= x.start && d <= x.end) ? x.amount / (x.end - x.start + 1) : 0;
const plannedDaily = (line, d) => bauPlanned(line, d) + sum((line.extras || []).map(x => extraPlanned(x, d)));

/* Seed strong performers on non-brand items so the Monday scan finds winners at each level */
function applyWinnerSeeds(tree, specs, R) {
  const nb = tree.filter(c => !/brand/i.test(c.name) && c.status !== 'Paused' && c.children && c.children.length);
  const boost = n => { if (n.children && n.children.length) n.children.forEach(boost); else n.q = 2.3 + R() * .2; };
  specs.forEach(sp => {
    if (sp === 'camp' && nb[0]) boost(nb[0]);
    if (sp === 'set') { const c = nb.find(x => x.children.length >= 2); if (c) boost(c.children[0]); }
    if (sp === 'ad') { for (const c of nb) { const st = c.children.find(x => x.children.length >= 2); if (st) { st.children[0].q = 2.4 + R() * .2; break; } } }
  });
}
function buildLine(client, def, ci) {
  const R = rng(hash(client.id + def.ch));
  const C = CHANNELS[def.ch];
  const id = client.id + '-' + def.ch;
  const flights = def.flights ? def.flights.map((f, i) => ({ id: id + '-f' + (i + 1), start: f[0], end: f[1], amount: f[2], name: f[3] || ('Flight ' + (i + 1)), reason: f[4] || '' }))
    : [{ id: id + '-f1', start: 1, end: MONTH_DAYS, amount: def.budget, name: 'BAU', reason: 'Even spread across the month' }];
  const extras = (def.extras || []).map((x, i) => ({ id: id + '-x' + (i + 1), name: x.name, reason: x.reason, amount: x.amount, start: x.start, end: x.end, campaigns: [], _link: !!x.link, _r: x.r || def.r }));
  const line = {
    id, client: client.id, ch: def.ch, bau: def.budget, budget: def.budget + sum(extras.map(x => x.amount)), flights, extras, flighted: !!def.flights,
    rebase: def.rebase ? { day: def.rebase.day, old: def.rebase.old } : null,
    locked: !!def.locked, include: true, budgetType: 'monthly', resplit: null,
    special: def.special || null, lastMonth: def.lastMonth || 0, budgetLevel: def.budgetLevel || 'campaign',
    daily: [], groups: { bau: [] }, kpiDaily: [], tree: [], perf: def.perf || {}
  };
  const f = () => .85 + R() * .3;
  const rates = { cpm: C.cpm * f(), ctr: C.ctr * f(), cvr: C.cvr * f(), aov: client.kind === 'ecom' ? 95 + R() * 120 : 0, leadValue: 140 + R() * 260 };
  line.rates = rates;
  /* daily spend: BAU plan + Extras (no campaign linking in phase 1 — combined line only) */
  extras.forEach(x => { if (x._link) line.groups[x.id] = []; });
  if (def.newCamp) line.groups.newc = [];
  for (let d = 1; d <= DATA_DAY; d++) {
    const noise = () => (.86 + R() * .28);
    let bauV = bauPlanned(line, d) * def.r * noise();
    extras.forEach(x => { if (x._link) line.groups[x.id].push(round(extraPlanned(x, d) * x._r * noise(), 2)); else bauV += extraPlanned(x, d) * x._r * noise(); });
    if (def.newCamp) line.groups.newc.push(d >= def.newCamp.from ? round(def.newCamp.daily * noise(), 2) : 0);
    if (def.special === 'nobudget') bauV = 22 + R() * 12;
    if (def.special === 'missing') bauV = 0;
    if (def.special === 'stopped' && d === DATA_DAY) bauV = 0;
    line.groups.bau.push(round(bauV, 2));
  }
  if (def.special === 'nodata') Object.values(line.groups).forEach(g => { g[DATA_DAY - 1] = null; });
  line.daily = line.groups.bau.map((v, i) => v == null ? null : round(sum(Object.values(line.groups).map(g => g[i] || 0)), 2));
  /* tree */
  const tpl = TPL[def.ch];
  const camps = (tpl[client.kind] || tpl.ecom || tpl.lead).slice();
  const nCamp = def.ch === 'chatgpt' ? 2 : clamp(2 + Math.floor(R() * 3), 2, Math.min(4, camps.length));
  const tree = [];
  const mkCamp = (cname, sets, c, group) => {
    const camp = { id: id + '-c' + c, level: 0, name: cname, status: 'Active', children: [], w: c === 0 ? 1.6 : (.5 + R()), group };
    if (def.ch === 'chatgpt') { camp.q = .8 + R() * .4; return camp; }
    const nSet = clamp(Math.min(sets.length, 1 + Math.floor(R() * 3)), 1, 3);
    for (let s = 0; s < nSet; s++) {
      const set = { id: camp.id + '-s' + s, level: 1, name: sets[s], status: 'Active', children: [], w: .5 + R() };
      const nAd = 1 + Math.floor(R() * 3);
      for (let a = 0; a < nAd; a++) {
        const ad = { id: set.id + '-a' + a, level: 2, name: tpl.ads[(a + s + c) % tpl.ads.length], status: 'Active', w: .4 + R(), q: .82 + R() * .36 };
        set.children.push(ad);
      }
      camp.children.push(set);
    }
    return camp;
  };
  for (let c = 0; c < nCamp; c++) tree.push(mkCamp(camps[c][0], camps[c][1], c, 'bau'));
  if (nCamp >= 3 && def.ch !== 'chatgpt' && !def.special && R() < .4) { tree[nCamp - 1].status = 'Paused'; tree[nCamp - 1].w = .05; }
  const linkX = extras.find(x => x._link);
  if (def.extraCamps) def.extraCamps.forEach(ec => { const cp = mkCamp(ec[0], ec[1], tree.length, linkX ? linkX.id : 'bau'); tree.push(cp); });
  if (def.newCamp) { const cp = mkCamp(def.newCamp.name, def.newCamp.sets, tree.length, 'newc'); cp.firstSeen = def.newCamp.from; tree.push(cp); }
  extras.forEach(x => { delete x._r; delete x._link; });
  applyWinnerSeeds(tree, def.winners || [], R);
  line.tree = tree;
  /* leaves with share inside their spend group */
  const leaves = [];
  const walk = (node, share, group) => {
    const kids = node.children || [];
    if (!kids.length) { node.group = group; leaves.push({ node, share }); return; }
    const tw = sum(kids.map(k => k.w));
    kids.forEach(k => walk(k, share * k.w / tw, group));
  };
  const groupsOf = {};
  tree.forEach(t => { (groupsOf[t.group] = groupsOf[t.group] || []).push(t); });
  Object.entries(groupsOf).forEach(([g, ts]) => { const tw = sum(ts.map(t => t.w)); ts.forEach(t => walk(t, t.w / tw, g)); });
  for (const lf of leaves) {
    const q = lf.node.q;
    lf.node.rates = { cpm: rates.cpm * (.88 + R() * .24), ctr: rates.ctr * Math.sqrt(q), cvr: rates.cvr * Math.sqrt(q), aov: rates.aov * (.9 + R() * .2) };
    lf.node.share = lf.share;
  }
  line.leaves = leaves.map(l => l.node);
  const perfSave = line.perf; line.perf = {};
  computeLineMetrics(line);
  const base = lineKpiFromAgg(aggDays(line, 1, DATA_DAY), def.ch);
  line.perf = perfSave;
  computeLineMetrics(line);
  computeCampDaily(line);
  /* winners scan dataset (23 Nov – 6 Dec) per leaf */
  for (const lf of line.leaves) {
    const g = line.groups[lf.group] || line.groups.bau;
    const avgDaily = (sum(g.map(v => v || 0)) / DATA_DAY || (def.lastMonth || 0) / 30) * lf.share;
    const sp = avgDaily * 14 * (.9 + R() * .2);
    const impr = sp / lf.rates.cpm * 1000, clicks = impr * lf.rates.ctr, conv = clicks * lf.rates.cvr;
    lf.scan = { spend: sp, impr, clicks, conv, value: conv * (client.kind === 'ecom' ? lf.rates.aov : rates.leadValue) };
  }
  /* KPI baselines (prior 4 weeks avg) & targets */
  line.baseline = {}; line.targets = {};
  for (const k of KPI_KEYS) {
    if (!kpiApplies(k, def.ch)) continue;
    const b = base[k];
    line.baseline[k] = (k === 'conv' || k === 'value' ? b * 7 / DATA_DAY : b) * (.95 + R() * .1);
    let t = b;
    if (k === 'conv' || k === 'value') t = b * 7 / DATA_DAY * (.95 + R() * .1);
    line.targets[k] = KPIS[k].worse === 'higher' ? t * (1.02 + R() * .06) : t * (.94 + R() * .05);
  }
  if (line.perf.islost) { line.baseline.islost = .09; line.targets.islost = .13; }
  if (line.perf.freq) { line.baseline.freq = 2.0; line.targets.freq = 2.4; }
  /* current budgets on budget-holding entities */
  const holders0 = line.budgetLevel === 'adset' ? tree.flatMap(c => c.children) : tree;
  holders0.forEach(h => {
    h.budgetHolder = true;
    if (h.status === 'Paused') { h.currentBudget = 0; return; }
    const yd = h.m && h.m.spend ? h.m.spend / DATA_DAY : 0;
    h.currentBudget = Math.max(5, Math.round(yd * (.85 + R() * .3) / 5) * 5);
  });
  if (def.shared && tree.length > def.shared[1]) { const a = tree[def.shared[0]], b = tree[def.shared[1]]; a.sharedName = def.shared[2]; a.currentBudget += b.currentBudget || 0; b.budgetHolder = false; b.sharedWith = a.name + ' (' + def.shared[2] + ')'; }
  if (def.lifetime != null && tree[def.lifetime]) { const t = tree[def.lifetime]; t.budgetType = 'lifetime'; t.lifetimeBudget = Math.round(def.budget * .45 / 100) * 100; t.lifetimeEnd = 31; }
  return line;
}

/* daily KPI metrics, summed from leaves so children sum to parents */
function leafDaySpend(line, lf, d) { const g = line.groups[lf.group] || line.groups.bau; const v = g[d - 1]; return v == null ? null : v * lf.share; }
function computeCampDaily(line) {
  line.campDaily = {};
  const leavesOf = n => (n.children && n.children.length) ? n.children.flatMap(leavesOf) : [n];
  line.tree.forEach(cp => {
    const lfs = leavesOf(cp);
    line.campDaily[cp.id] = Array.from({ length: DATA_DAY }, (_, i) => { const vs = lfs.map(lf => leafDaySpend(line, lf, i + 1)); return vs.some(v => v == null) ? null : round(sum(vs), 2); });
  });
}
function computeLineMetrics(line) {
  const kind = (CLIENT_DEFS.find(c => c.id === line.client) || {}).kind;
  const R = rng(hash(line.id + 'kpi'));
  line.kpiDaily = [];
  const cvrMultOn = d => d >= 3 ? (line.perf.cpa ? 1 / line.perf.cpa : line.perf.roas ? 1 / line.perf.roas : 1) : 1;
  for (let d = 1; d <= DATA_DAY; d++) {
    const sp = line.daily[d - 1];
    const row = { d, spend: sp, impr: 0, clicks: 0, conv: 0, value: 0, reach: 0, islost: null };
    if (sp == null) { row.missing = true; line.kpiDaily.push(row); continue; }
    const freqMult = d >= 3 && line.perf.freq ? line.perf.freq : 1;
    for (const lf of line.leaves) {
      const s = leafDaySpend(line, lf, d) || 0;
      const im = s / lf.rates.cpm * 1000, cl = im * lf.rates.ctr, cv = cl * lf.rates.cvr * cvrMultOn(d);
      row.impr += im; row.clicks += cl; row.conv += cv;
      row.value += cv * (kind === 'ecom' ? lf.rates.aov : line.rates.leadValue);
    }
    row.reach = row.impr / ((1.7 + R() * .4) * freqMult);
    if (CHANNELS[line.ch].isLost) {
      let v = .05 + R() * .05;
      if (line.perf.islost === 1) v = d >= 9 ? .45 : .06 + R() * .015;
      if (line.perf.islost === 2 && d >= 3) v = .2 + R() * .04;
      row.islost = v;
    }
    line.kpiDaily.push(row);
  }
  /* MTD per leaf: cents at leaf, last leaf of each group absorbs rounding so groups sum exactly */
  const groupLeaves = {};
  line.leaves.forEach(lf => { (groupLeaves[lf.group] = groupLeaves[lf.group] || []).push(lf); });
  Object.entries(groupLeaves).forEach(([g, lfs]) => {
    const gTotal = sum((line.groups[g] || []).map(v => v || 0));
    let acc = 0;
    lfs.forEach((lf, i) => {
      const s = i === lfs.length - 1 ? round(gTotal - acc, 2) : round(gTotal * lf.share, 2);
      acc = round(acc + s, 2);
      let im = 0, cl = 0, cv = 0, val = 0;
      for (let d = 1; d <= DATA_DAY; d++) {
        const ls = leafDaySpend(line, lf, d); if (ls == null) continue;
        const i2 = ls / lf.rates.cpm * 1000, c2 = i2 * lf.rates.ctr, v2 = c2 * lf.rates.cvr * cvrMultOn(d);
        im += i2; cl += c2; cv += v2; val += v2 * (kind === 'ecom' ? lf.rates.aov : line.rates.leadValue);
      }
      const yd = leafDaySpend(line, lf, DATA_DAY);
      lf.m = { spend: s, impr: Math.round(im), clicks: Math.round(cl), conv: Math.round(cv), value: round(val, 0), yday: yd == null ? null : round(yd, 2) };
    });
  });
  const roll = node => {
    if (!node.children || !node.children.length) return node.m;
    const ms = node.children.map(roll);
    node.m = { spend: round(sum(ms.map(m => m.spend)), 2), impr: sum(ms.map(m => m.impr)), clicks: sum(ms.map(m => m.clicks)), conv: sum(ms.map(m => m.conv)), value: sum(ms.map(m => m.value)), yday: ms.some(m => m.yday == null) ? null : round(sum(ms.map(m => m.yday)), 2) };
    return node.m;
  };
  line.tree.forEach(roll);
}

function aggDays(line, from, to) {
  const a = { spend: 0, impr: 0, clicks: 0, conv: 0, value: 0, reach: 0, islost: [], days: 0 };
  for (const row of line.kpiDaily) {
    if (row.d < from || row.d > to || row.missing) continue;
    a.spend += row.spend; a.impr += row.impr; a.clicks += row.clicks; a.conv += row.conv; a.value += row.value; a.reach += row.reach; a.days++;
    if (row.islost != null) a.islost.push(row.islost);
  }
  return a;
}
function lineKpiFromAgg(a, ch) {
  return {
    cpa: a.conv ? a.spend / a.conv : NaN, roas: a.spend ? a.value / a.spend : NaN, cpm: a.impr ? a.spend / a.impr * 1000 : NaN,
    cpc: a.clicks ? a.spend / a.clicks : NaN, ctr: a.impr ? a.clicks / a.impr : NaN, conv: a.conv, cvr: a.clicks ? a.conv / a.clicks : NaN,
    value: a.value, islost: a.islost.length ? sum(a.islost) / a.islost.length : NaN, freq: a.reach ? a.impr / a.reach : NaN
  };
}

function seedState() {
  const people = PEOPLE_SEED.map(p => Object.assign({}, p));
  const clients = CLIENT_DEFS.map((d, i) => ({
    id: d.id, name: d.name, am: d.am, backup: d.backup, status: 'Active', currency: 'AUD', tz: 'Australia/Melbourne',
    kind: d.kind, split: d.split, bandOverride: null, muteUntil: null, pilot: !!d.pilot, hs: d.hs,
    total: sum(d.lines.map(l => l.budget)), hsSync: 'synced', hsLast: tsOf(10, 6, 12)
  }));
  const lines = {};
  CLIENT_DEFS.forEach((d, ci) => d.lines.forEach(ld => { const ln = buildLine(clients[ci], ld, ci); lines[ln.id] = ln; }));
  clients.forEach(c => { c.total = sum(Object.values(lines).filter(l => l.client === c.id).map(l => l.budget)); });
  /* Meridian: LinkedIn 12k was moved from Meta (Flexible split) */
  const accounts = [];
  Object.values(lines).forEach((ln, i) => {
    const cl = clients.find(c => c.id === ln.client);
    accounts.push({ id: acctId(ln.ch, ln.id), ch: ln.ch, name: cl.name + (ln.ch === 'chatgpt' ? ' – OpenAI Ads' : ''), client: ln.client, mappedCh: ln.ch, include: true, ignored: false, lastLoad: ln.special === 'nodata' ? tsOf(9, 6, 4) : tsOf(10, 6, 4), spendY: ln.daily[DATA_DAY - 1], mtd: sum(ln.daily.map(v => v || 0)) });
  });
  accounts.push({ id: 'act_5592018834', ch: 'meta', name: 'Tidal Swim – Summer Enrol', client: null, mappedCh: null, include: true, ignored: false, lastLoad: tsOf(10, 6, 4), spendY: 46.2, mtd: 412.8, suggested: 'tidal', firstSeen: tsOf(8, 6, 4) });
  accounts.push({ id: '781-554-2093', ch: 'google', name: 'Seabird Swim Academy', client: null, mappedCh: null, include: true, ignored: false, lastLoad: tsOf(10, 6, 4), spendY: 88.4, mtd: 176.9, suggested: null, firstSeen: tsOf(9, 6, 4), newClient: true });
  accounts.push({ id: '552-118-0042', ch: 'google', name: 'Aperitif – Internal test', client: null, mappedCh: null, include: false, ignored: true, lastLoad: tsOf(10, 6, 4), spendY: 0, mtd: 0 });
  accounts.push({ id: 't2_9kq01xbe', ch: 'reddit', name: 'Kettle & Co – sandbox', client: 'kettle', mappedCh: 'reddit', include: false, ignored: false, lastLoad: tsOf(10, 6, 4), spendY: 0, mtd: 0, note: 'Excluded from pacing (sandbox)' });

  const settings = { global: {}, band: { S: { bigJumpPct: 100, bigJumpFloor: 1000 }, M: { bigJumpPct: 75, bigJumpFloor: 3000 }, L: { bigJumpPct: 50, bigJumpFloor: 5000 } }, client: { meridian: { bigJumpPct: 40 } }, cc: { 'bloom|meta': { underTo: -30 } } };
  const bands = [{ id: 'S', name: 'Small', min: 0, max: 5000 }, { id: 'M', name: 'Medium', min: 5000, max: 20000 }, { id: 'L', name: 'Large', min: 20000, max: null }];

  const st = {
    clock: BASE_CLOCK, role: 'Admin', user: 'priya', people, clients, lines, accounts, settings, bands, bandAuto: true,
    routing: defaultRouting(), perfCfg: {}, pending: [], pendingHistory: [], changelog: [], alerts: [], seq: { PA: 1048, PF: 312, BJ: 87, ND: 214, UM: 41, SY: 19 },
    slackEvents: [], scheduled: [], testMode: false, cutoff: false, hubspot: { lastSync: tsOf(10, 9, 30), queue: 0, failures: 1, connected: true },
    ai: { spendToday: 0.62, cap: 5, queries: 7 }, simIdx: 0, nextDay: 0, slackChannel: 'pacing', ui: {}
  };
  /* KPI setup: some lines pacing-only, some baseline-only (proposed), rest with targets */
  st.kpiTemplates = JSON.parse(JSON.stringify(KPI_TEMPLATES_DEFAULT));
  ['larder-chatgpt', 'larder-reddit', 'tidal-tiktok', 'oakridge-meta', 'bloom-tiktok', 'wco-tiktok', 'leaselab-meta', 'copper-google', 'fernway-tiktok'].forEach(id => { st.perfCfg[id] = Object.fromEntries(KPI_KEYS.map(k => [k, { on: false }])); });
  ['kinfolk-google', 'kinfolk-meta', 'tidal-google', 'tidal-meta', 'wco-meta', 'wco-google', 'leaselab-google', 'leaselab-linkedin', 'norte-meta', 'norte-microsoft', 'saltbush-pinterest'].forEach(id => {
    const ln = lines[id]; const kind = clients.find(c => c.id === ln.client).kind; const t = st.kpiTemplates[kind === 'ecom' ? 'ecom' : 'lead'];
    st.perfCfg[id] = {}; KPI_KEYS.forEach(k => { st.perfCfg[id][k] = t.kpis.includes(k) ? { on: true, target: null } : { on: false }; }); });
  /* Pending changes */
  st.pending.push({ id: 'pc-1', client: 'fernway', kind: 'hubspot', hsUser: 'Tom Hale', hsTeam: 'Sales', changes: [{ level: 'channel', ch: 'meta', old: 10000, new: 18000 }], detected: tsOf(5, 14, 10), status: 'pending', ref: 'BJ-0084' });
  /* Out of sync */
  const mer = clients.find(c => c.id === 'meridian');
  mer.hsSync = 'failed'; mer.hsError = 'HubSpot API 403 — property "linkedin_budget" is read-only for this app token'; mer.hsLast = tsOf(8, 11, 21);
  mer.hsValues = { linkedin: 11000, meta: 5000 };
  clients.find(c => c.id === 'fernway').hsSync = 'pending';

  /* Change log seed */
  const L = (o) => st.changelog.push(Object.assign({ id: uid('cl') }, o));
  L({ ts: tsOf(-3, 10, 12), source: 'App', who: 'mia', client: 'saltbush', ch: 'google', level: 'flight', old: 'Single flight 1–31 Dec · $12,000', new: '3 flights: 1–13 $4,000 · 14–24 $6,500 · 25–31 $1,500', effective: tsOf(1), confirmedBy: 'mia', confirmedAt: tsOf(-3, 10, 12), status: 'applied', note: 'Christmas push — front-loading spend until Christmas' });
  L({ ts: tsOf(-3, 10, 20), source: 'App', who: 'mia', client: 'saltbush', ch: 'meta', level: 'flight', old: 'Single flight 1–31 Dec · $14,000', new: '3 flights: 1–13 $4,200 · 14–24 $8,300 · 25–31 $1,500', effective: tsOf(1), confirmedBy: 'mia', confirmedAt: tsOf(-3, 10, 20), status: 'applied' });
  L({ ts: tsOf(-4, 14, 30), source: 'App', who: 'leo', client: 'norte', ch: 'google', level: 'extra', old: 12000, new: 29500, effective: tsOf(1), confirmedBy: 'leo', confirmedAt: tsOf(-4, 14, 30), status: 'applied', note: 'Added Extras on top of the normal budget $12,000: "Launch teaser" $2,500 (1–6 Dec) and "2027 launch campaign" $15,000 (1–20 Dec). Client total $18,000 → $35,500; synced to HubSpot.' });
  L({ ts: tsOf(-4, 11, 5), source: 'App', who: 'leo', client: 'leaselab', ch: 'google', level: 'flight', old: 'Single flight 1–31 Dec · $10,000', new: '1–18 Dec $8,000 · 19–31 Dec $2,000', effective: tsOf(1), confirmedBy: 'leo', confirmedAt: tsOf(-4, 11, 5), status: 'applied', note: 'End-of-year budget decrease — office closed 21 Dec to 4 Jan' });
  L({ ts: tsOf(-3, 16, 40), source: 'App', who: 'mia', client: 'wco', ch: 'meta', level: 'flight', old: 'Single flight 1–31 Dec · $12,000', new: '5 weekly flights: $2,000 · $2,500 · $4,500 · $2,000 · $1,000', effective: tsOf(1), confirmedBy: 'mia', confirmedAt: tsOf(-3, 16, 40), status: 'applied', note: 'Planned week by week: mid-month promo (wk 2) and Christmas promo (wk 3)' });
  L({ ts: tsOf(2, 10, 15), source: 'App', who: 'mia', client: 'wco', ch: 'google', level: 'extra', old: 8000, new: 11000, effective: tsOf(2), confirmedBy: 'mia', confirmedAt: tsOf(2, 10, 15), status: 'applied', note: 'Added Extra "Boxing Day sale" $3,000 (26–31 Dec).' });
  L({ ts: tsOf(-2, 15, 2), source: 'App', who: 'priya', client: 'larder', ch: 'chatgpt', level: 'mapping', old: 'Unmapped', new: 'Larder Market · ChatGPT ads', effective: tsOf(1), confirmedBy: 'priya', confirmedAt: tsOf(-2, 15, 2), status: 'applied' });
  L({ ts: tsOf(1, 6, 5), source: 'System', who: 'system', client: 'oakridge', ch: 'meta', level: 'alert', old: '—', new: 'Budget missing check raised PA-1036', effective: tsOf(1), status: 'applied' });
  L({ ts: tsOf(3, 11, 40), source: 'HubSpot', who: 'hs:Tom Hale', client: 'copper', ch: 'meta', level: 'channel', old: 4500, new: 9000, effective: null, confirmedBy: 'sam', confirmedAt: tsOf(3, 14, 2), status: 'rejected', note: 'Kept the current budget; HubSpot set back' });
  L({ ts: tsOf(4, 10, 2), source: 'HubSpot', who: 'hs:Nina Park', client: 'atlas', level: 'total', old: 24000, new: 26000, effective: tsOf(5), confirmedBy: 'sam', confirmedAt: tsOf(4, 15, 15), status: 'applied' });
  L({ ts: tsOf(4, 10, 2), source: 'HubSpot', who: 'hs:Nina Park', client: 'atlas', ch: 'google', level: 'channel', old: 14000, new: 16000, effective: tsOf(5), confirmedBy: 'sam', confirmedAt: tsOf(4, 15, 15), status: 'applied', note: 'Mid-month change: earlier spend kept, remainder spread over 5–31 Dec' });
  L({ ts: tsOf(5, 14, 10), source: 'HubSpot', who: 'hs:Tom Hale', client: 'fernway', ch: 'meta', level: 'channel', old: 10000, new: 18000, effective: null, status: 'pending', pendingId: 'pc-1' });
  L({ ts: tsOf(7, 9, 12), source: 'App', who: 'joe', client: 'bloom', ch: 'meta', level: 'setting', setting: { key: 'underTo', scope: 'cc', target: 'bloom|meta', old: undefined, new: -30 }, old: '−25% (inherited)', new: '−30%', effective: tsOf(7, 9, 12), confirmedBy: 'joe', confirmedAt: tsOf(7, 9, 12), status: 'applied', note: 'Seasonal studio closure — less sensitive' });
  L({ ts: tsOf(7, 9, 30), source: 'App', who: 'joe', level: 'setting', setting: { key: 'bigJumpPct', scope: 'client', target: 'meridian', old: undefined, new: 40 }, client: 'meridian', old: '50% (Large band)', new: '40%', effective: tsOf(7, 9, 30), confirmedBy: 'joe', confirmedAt: tsOf(7, 9, 30), status: 'applied' });
  L({ ts: tsOf(8, 11, 20), source: 'App', who: 'leo', client: 'meridian', ch: 'linkedin', level: 'split', old: 'LinkedIn $11,000 · Meta $5,000', new: 'LinkedIn $12,000 · Meta $4,000', effective: tsOf(8), confirmedBy: 'leo', confirmedAt: tsOf(8, 11, 20), status: 'applied', note: 'Flexible split — HubSpot write failed (see SY-0019)' });
  L({ ts: tsOf(8, 16, 45), source: 'App', who: 'sam', client: 'kettle', level: 'total', old: 38000, new: 42000, effective: tsOf(32), confirmedBy: 'sam', confirmedAt: tsOf(8, 16, 45), status: 'scheduled', note: 'January uplift — written to HubSpot on 1 Jan' });
  L({ ts: tsOf(9, 13, 5), source: 'App', who: 'joe', level: 'user', old: '—', new: 'Invited Hannah Lee as Viewer', effective: tsOf(9), confirmedBy: 'joe', confirmedAt: tsOf(9, 13, 5), status: 'applied' });
  L({ ts: tsOf(9, 10, 12), source: 'HubSpot', who: 'hs:Grace Liu', client: 'harbour', ch: 'google', level: 'channel', old: 7500, new: 8000, effective: tsOf(9), confirmedBy: 'auto', confirmedAt: tsOf(9, 10, 12), status: 'applied', note: 'Applied automatically: under the big-change threshold' });
  st.slackEvents.push({ ts: tsOf(9, 10, 12), ch: 'budget', kind: 'hs-auto', client: 'harbour', who: 'Grace Liu', changes: [{ level: 'channel', ch: 'google', old: 7500, new: 8000 }] });
  L({ ts: tsOf(9, 14, 20), source: 'App', who: 'leo', client: 'leaselab', ch: 'linkedin', level: 'split', old: 'LinkedIn $5,000 · Meta $2,500', new: 'LinkedIn $5,600 · Meta $1,900', effective: tsOf(10), confirmedBy: 'leo', confirmedAt: tsOf(9, 14, 20), status: 'applied', note: 'Shift budget to LinkedIn for year-end decision-maker push. LinkedIn’s extra $600 spread across its periods from 10 Dec.' });
  { const ll = st.lines['leaselab-linkedin'], lm = st.lines['leaselab-meta'];
    spreadIntoPeriods(ll, 5600, 10); ll.bau = 5600; ll.budget = 5600;
    lm.bau = 1900; lm.budget = 1900; lm.flights[0].amount = 1900; lm.rebase = { day: 10, old: 2500 }; }
  st.scheduled.push({ client: 'kettle', level: 'total', old: 38000, new: 42000, effective: tsOf(32), who: 'sam' });

  /* seeded first-seen dates & closed history */
  st.alertSeed = {
    'cover|kettle-meta': tsOf(6, 6, 5), 'over|harbour-meta': tsOf(8, 6, 5), 'cunder|kinfolk-meta': tsOf(4, 6, 5), 'under|bloom-meta': tsOf(7, 6, 5),
    'missing|oakridge-meta': tsOf(1, 6, 5), 'nobudget|tidal-tiktok': tsOf(3, 6, 5), 'under|wattle-tiktok': tsOf(9, 6, 5), 'unmapped|act_5592018834': tsOf(8, 6, 5), 'unmapped|781-554-2093': tsOf(9, 6, 5),
    'perf-cpa|atlas-microsoft': tsOf(9, 6, 5), 'perf-roas|larder-meta': tsOf(8, 6, 5), 'perf-roas|wattle-google': tsOf(9, 6, 5), 'perf-islost|wattle-google': tsOf(8, 6, 5), 'perf-freq|bloom-meta': tsOf(7, 6, 5),
    'sync|meridian': tsOf(8, 11, 21), 'pending|pc-1': tsOf(5, 14, 10), 'pending|pc-2': tsOf(9, 16, 6), 'pending|pc-3': tsOf(10, 7, 31), 'resplit|leaselab-linkedin': tsOf(9, 14, 20)
  };
  st.alertRefs = { 'cover|kettle-meta': 'PA-1041', 'missing|oakridge-meta': 'PA-1036', 'nobudget|tidal-tiktok': 'PA-1038', 'cunder|kinfolk-meta': 'PA-1039', 'under|bloom-meta': 'PA-1043', 'over|harbour-meta': 'PA-1045', 'unmapped|act_5592018834': 'UM-0041', 'unmapped|781-554-2093': 'UM-0042', 'sync|meridian': 'SY-0019', 'pending|pc-1': 'BJ-0084', 'pending|pc-2': 'BJ-0086', 'pending|pc-3': 'BJ-0087', 'resplit|leaselab-linkedin': 'BJ-0085' };
  st.alertState = {}; /* key -> {status:'known'|'resolved', by, at} */
  st.closedAlerts = [
    { ref: 'PA-1032', type: 'over', client: 'harbour', ch: 'google', first: tsOf(2, 6, 5), closed: tsOf(6, 6, 5), by: 'Auto — back on track', sev: 'warn' },
    { ref: 'ND-0212', type: 'nodata', client: 'fernway', ch: 'tiktok', first: tsOf(3, 6, 5), closed: tsOf(4, 6, 4), by: 'Auto — next load succeeded', sev: 'crit' },
    { ref: 'PA-1030', type: 'cover', client: 'saltbush', ch: 'meta', first: tsOf(1, 6, 5), closed: tsOf(2, 10, 15), by: 'Mia Tran — budget reduced in Meta', sev: 'critx' },
    { ref: 'BJ-0082', type: 'pending', client: 'copper', ch: 'meta', first: tsOf(3, 11, 40), closed: tsOf(3, 14, 2), by: 'Sam Okafor — rejected, reverted in HubSpot', sev: 'pk' },
    { ref: 'BJ-0083', type: 'pending', client: 'atlas', ch: null, first: tsOf(4, 10, 2), closed: tsOf(4, 15, 15), by: 'Sam Okafor — confirmed', sev: 'pk' },
    { ref: 'PF-0309', type: 'perf-cpa', client: 'norte', ch: 'google', first: tsOf(2, 6, 5), closed: tsOf(7, 6, 5), by: 'Auto — back within threshold', sev: 'warn' }
  ];
  /* Slack demo events (things that happened earlier) */
  st.slackEvents.push({ ts: tsOf(8, 11, 21), ch: 'budget', kind: 'sync-fail', client: 'meridian' });
  return st;
}

function defaultRouting() {
  const r = {};
  const def = (mode, tag = true, ch = 'pacing') => ({ mode, tag, channel: ch });
  Object.assign(r, {
    cover: def('immediate'), stopped: def('immediate'), nodata: def('immediate'), nobudget: def('immediate'),
    under: def('summary'), cunder: def('summary'), over: def('summary'), unmapped: def('summary', false), missing: def('summary'),
    perf: def('summary'), winner: def('summary'), extraend: def('summary'), pending: def('immediate', true, 'budget'), sync: def('immediate', true, 'budget'), resplit: def('immediate', true, 'budget'), escalation: def('immediate', true, 'budget')
  });
  return r;
}
const ALERT_TYPES = {
  cover: { name: 'Critical overspend', prefix: 'PA', sev: 'critx' }, stopped: { name: 'Spend stopped', prefix: 'PA', sev: 'critx' }, nodata: { name: 'No data', prefix: 'ND', sev: 'crit' },
  nobudget: { name: 'Spend with no budget', prefix: 'PA', sev: 'crit' }, under: { name: 'Underpacing', prefix: 'PA', sev: 'warn' }, cunder: { name: 'Critical underpacing', prefix: 'PA', sev: 'crit' },
  over: { name: 'Overpacing', prefix: 'PA', sev: 'warn' }, unmapped: { name: 'Unmapped account', prefix: 'UM', sev: 'warn' }, missing: { name: 'Budget missing', prefix: 'PA', sev: 'warn' },
  perf: { name: 'Performance alert', prefix: 'PF', sev: 'warn' }, winner: { name: 'Winner', prefix: 'W', sev: 'ok' }, pending: { name: 'Big HubSpot change', prefix: 'BJ', sev: 'pk' },
  sync: { name: 'Budget out of sync', prefix: 'SY', sev: 'crit' }, extraend: { name: 'Extra ended', prefix: 'PA', sev: 'info' }, resplit: { name: 'Re-split needed', prefix: 'BJ', sev: 'pk' }, escalation: { name: 'Escalation', prefix: 'BJ', sev: 'pk' }
};
