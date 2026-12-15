/* ================= Utilities ================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ESC_MAP[c]);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sum = a => a.reduce((s, v) => s + (+v || 0), 0);
const round = (v, d = 0) => { const m = Math.pow(10, d); return Math.round(v * m) / m; };
const uid = (() => { let n = 1000; return p => (p || 'id') + (++n); })();

const fmtMoney = (v, opts = {}) => {
  if (v == null || isNaN(v)) return '—';
  const neg = v < 0; const a = Math.abs(v);
  const dec = opts.cents ? 2 : 0;
  const s = a.toLocaleString('en-AU', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  return (neg ? '−' : (opts.sign && v > 0 ? '+' : '')) + '$' + s;
};
const fmtK = v => v >= 1e6 ? '$' + (v / 1e6).toLocaleString('en-AU', { maximumFractionDigits: 1 }) + 'm' : v >= 1000 ? '$' + (v / 1000).toLocaleString('en-AU', { maximumFractionDigits: v >= 100000 ? 0 : 1 }) + 'k' : fmtMoney(v);
const fmtNum = (v, d = 0) => (v == null || isNaN(v) || !isFinite(v)) ? '—' : v.toLocaleString('en-AU', { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtPct = (v, d = 0, sign = false) => { if (v == null || isNaN(v) || !isFinite(v)) return '—'; const t = Math.abs(v * 100).toFixed(d); const z = +t === 0; return (z ? '' : v < 0 ? '−' : (sign && v > 0 ? '+' : '')) + t + '%'; };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/* Demo timestamps are minutes since 2026-12-01 00:00 Melbourne time (Dec 2026 starts on a Tuesday). */
const DAY_MIN = 1440;
const tsOf = (day, h = 0, m = 0) => (day - 1) * DAY_MIN + h * 60 + m; /* day of Dec */
const tsDate = ts => {
  /* supports negative (November) */
  let d = Math.floor(ts / DAY_MIN) + 1, month = 11, year = 2026;
  if (d < 1) { d = 30 + d; month = 10; }
  if (d > 31) { d = d - 31; month = 0; year = 2027; }
  const minOfDay = ((ts % DAY_MIN) + DAY_MIN) % DAY_MIN;
  return { d, month, year, h: Math.floor(minOfDay / 60), m: minOfDay % 60 };
};
const fmtDate = ts => { const x = tsDate(ts); return x.d + ' ' + MONTHS[x.month]; };
const fmtTime = ts => { const x = tsDate(ts); const h12 = ((x.h + 11) % 12) + 1; return h12 + ':' + String(x.m).padStart(2, '0') + (x.h < 12 ? ' am' : ' pm'); };
const fmtDT = ts => fmtDate(ts) + ', ' + fmtTime(ts);
const dowOf = ts => { const x = tsDate(ts); const date = new Date(Date.UTC(x.year, x.month, x.d)); return DOW[date.getUTCDay()]; };
const fmtAge = mins => {
  if (mins < 60) return Math.max(1, Math.round(mins)) + 'm';
  if (mins < DAY_MIN) return Math.floor(mins / 60) + 'h';
  const d = Math.floor(mins / DAY_MIN), h = Math.floor((mins % DAY_MIN) / 60);
  return d + 'd' + (h ? ' ' + h + 'h' : '');
};
const ago = (ts) => { const m = S.clock - ts; if (m < 2) return 'just now'; return fmtAge(m) + ' ago'; };
const dayLabel = d => d + ' Dec';

/* Seeded RNG (mulberry32) so sample data is stable */
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

/* Storage: convenience only */
const store = {
  get(k, d) { try { const v = localStorage.getItem('aperitif-proto:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('aperitif-proto:' + k, JSON.stringify(v)); } catch (e) { /* ignore */ } }
};

/* Icons (inline SVG, stroke) */
const ICON_PATHS = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  wallet: '<path d="M3 7a2 2 0 0 1 2-2h13v4"/><path d="M3 7v10a2 2 0 0 0 2 2h15V9H5a2 2 0 0 1-2-2z"/><circle cx="16" cy="14" r="1.2"/>',
  inbox: '<path d="M3 13h5l1.5 3h5L16 13h5"/><path d="M5 5h14l2 8v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-5z"/>',
  bell: '<path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4"/><path d="M12 13v4M8.5 20h7M10 17h4"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
  slack: '<rect x="10" y="3" width="3.5" height="8" rx="1.75"/><rect x="10.5" y="13" width="3.5" height="8" rx="1.75"/><rect x="3" y="10.5" width="8" height="3.5" rx="1.75"/><rect x="13" y="10" width="8" height="3.5" rx="1.75"/>',
  building: '<rect x="4" y="3" width="16" height="18" rx="1.5"/><path d="M9 7h1M14 7h1M9 11h1M14 11h1M9 15h1M14 15h1M10 21v-3h4v3"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18.5 20a6.5 6.5 0 0 0-3-5.5"/>',
  cog: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  pulse: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
  note: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h5"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  unlock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  alert: '<path d="M12 3 2 20h20z"/><path d="M12 10v4.5M12 17.5v.5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  sync: '<path d="M20 12a8 8 0 0 1-14 5.3M4 12a8 8 0 0 1 14-5.3"/><path d="M18 3v4h-4M6 21v-4h4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  chev: '<path d="m9 6 6 6-6 6"/>',
  chevd: '<path d="m6 9 6 6 6-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  split: '<path d="M12 3v18M5 8l-3 4 3 4M19 8l3 4-3 4"/>',
  flight: '<path d="M3 6h7v5H3zM12 9h9v6h-9zM6 15h6v4H6z"/>',
  hub: '<circle cx="12" cy="12" r="3"/><circle cx="5" cy="5" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="18" cy="19" r="2"/><path d="m7 6.5 3 3.5M17.5 7.5 14.2 10.4M16.7 17.4l-2.5-3.1"/>',
  stop: '<circle cx="12" cy="12" r="9"/><rect x="9" y="9" width="6" height="6" rx="1"/>',
  power: '<path d="M12 3v8"/><path d="M6.3 6.8a8 8 0 1 0 11.4 0"/>',
  flask: '<path d="M9 3h6M10 3v6L4.5 19a1.3 1.3 0 0 0 1.2 2h12.6a1.3 1.3 0 0 0 1.2-2L14 9V3"/><path d="M7 15h10"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  restore: '<path d="M4 12a8 8 0 1 0 2.3-5.6L4 8.7"/><path d="M4 4v4.7h4.7"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  send: '<path d="M4 12 20 4l-6 16-3-7z"/><path d="m11 13 9-9"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  db: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 17l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/>',
  play: '<path d="M7 4v16l13-8z"/>',
  forward: '<path d="M4 5v14l8-7zM12 5v14l8-7z"/>',
  up: '<path d="M12 19V5M5 12l7-7 7 7"/>',
  down: '<path d="M12 5v14M5 12l7 7 7-7"/>',
  party: '<path d="M4 20l4-12 8 8z"/><path d="M14 4l1 2M19 5l-2 1M20 10l-2-.5"/>',
  mute: '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="m16 9 6 6M22 9l-6 6"/>'
};
const TI = { grid: 'layout-grid', wallet: 'wallet', inbox: 'inbox', bell: 'bell', target: 'target', trophy: 'trophy', history: 'history', slack: 'brand-slack', building: 'building', users: 'users', cog: 'settings', pulse: 'activity', note: 'notes', search: 'search', menu: 'menu-2', x: 'x', lock: 'lock', unlock: 'lock-open', check: 'check', alert: 'alert-triangle', info: 'info-circle', sync: 'refresh', clock: 'clock', chev: 'chevron-right', chevd: 'chevron-down', plus: 'plus', edit: 'pencil', trash: 'trash', split: 'arrows-split-2', flight: 'calendar-time', hub: 'arrows-exchange', stop: 'player-stop', power: 'power', flask: 'flask', download: 'download', ext: 'external-link', restore: 'restore', user: 'user', send: 'send', sun: 'sun', moon: 'moon', bolt: 'bolt', eye: 'eye', db: 'database', link: 'link', copy: 'copy', sparkle: 'sparkles', play: 'player-play', forward: 'player-track-next', mute: 'volume-off', up: 'arrow-up', down: 'arrow-down', party: 'confetti' };
/* Tabler Icons outline webfont (imported by the kit's bundle.css) */
const ic = (n, cls = '') => `<i class="ti ti-${TI[n] || n}${cls ? ' ' + cls : ''}" aria-hidden="true"></i>`;

/* Toasts */
function toast(msg, kind = '', icon = 'check') {
  const t = document.createElement('div');
  t.className = 'toast ' + kind;
  t.innerHTML = ic(icon) + '<span>' + msg + '</span>';
  const box = $('#toasts'); box.appendChild(t); while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => { t.style.transition = 'opacity .3s'; t.style.opacity = '0'; setTimeout(() => t.remove(), 320); }, 3800);
}

/* Modal with focus trap */
let modalStack = [];
function openModal({ title, sub = '', body, foot = '', wide = false, drawer = false, onMount, onClose, label }) {
  const root = $('#modal-root');
  const ov = document.createElement('div');
  ov.className = 'overlay' + (drawer ? ' drawer-ov' : '');
  const id = uid('m');
  ov.innerHTML = `<div class="modal${wide ? ' wide' : ''}${drawer ? ' drawer' : ''}" role="dialog" aria-modal="true" aria-labelledby="${id}-t">
    <div class="modal-h"><div class="sp"><h2 id="${id}-t">${title}</h2>${sub ? `<div class="muted small" style="margin-top:4px">${sub}</div>` : ''}</div>
    <button class="btn ghost icon sm" data-close aria-label="Close dialog">${ic('x')}</button></div>
    <div class="modal-b">${body}</div>${foot ? `<div class="modal-f">${foot}</div>` : ''}</div>`;
  const prev = document.activeElement;
  root.appendChild(ov);
  const m = { ov, prev, onClose };
  modalStack.push(m);
  ov.addEventListener('mousedown', e => { if (e.target === ov) closeModal(); });
  ov.addEventListener('click', e => { if (e.target.closest('[data-close]')) { e.preventDefault(); closeModal(); } });
  if (onMount) onMount(ov.querySelector('.modal'), ov);
  const f = focusables(ov);
  const first = f.find(x => x.matches('input,select,textarea')) || f[1] || f[0];
  if (first) first.focus();
  return m;
}
function focusables(el) { return $$('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])', el).filter(x => x.offsetParent !== null); }
function closeModal() {
  const m = modalStack.pop(); if (!m) return;
  m.ov.remove();
  if (m.onClose) m.onClose();
  if (m.prev && m.prev.isConnected && m.prev.focus) m.prev.focus();
}
function closeAllModals() { while (modalStack.length) closeModal(); }
document.addEventListener('keydown', e => {
  const m = modalStack[modalStack.length - 1];
  if (!m) return;
  if (e.key === 'Escape') { e.preventDefault(); closeModal(); return; }
  if (e.key === 'Tab') {
    const f = focusables(m.ov); if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
});

/* Parse money input */
const parseMoney = s => { const v = parseFloat(String(s).replace(/[^0-9.\-]/g, '')); return isNaN(v) ? 0 : v; };
