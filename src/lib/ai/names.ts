// Ticket #21: the AI's queries take client and AM names as people type them, misspelt or
// not. A close name is matched; two close names are given back as "did you mean", never guessed.

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

function distance(a: string, b: string): number {
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0];
    d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cur = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
  }
  return d[b.length];
}

/** 0 (nothing alike) to 1 (the same), allowing for a misspelling and for a first word or a prefix ("muji" for "MUJI Online"). */
function score(query: string, name: string): number {
  const q = norm(query);
  const n = norm(name);
  if (!q || !n) return 0;
  if (q === n) return 1;
  if ((q.length >= 3 && n.startsWith(q)) || n.split(" ").some((w) => w === q)) return 0.95;
  const whole = 1 - distance(q, n) / Math.max(q.length, n.length);
  const words = n.split(" ").map((w) => 1 - distance(q, w) / Math.max(q.length, w.length));
  const prefix = 1 - distance(q, n.slice(0, q.length)) / q.length;
  return Math.max(whole, ...words.map((w) => w - 0.05), q.length >= 4 ? prefix - 0.05 : 0);
}

export type NameMatch = { match: string } | { suggestions: string[] } | { none: true };

/** The one name the query means, the close candidates when it could be two, or none. */
export function matchName(query: string, names: readonly string[]): NameMatch {
  const ranked = [...new Set(names)].map((n) => ({ n, s: score(query, n) })).sort((a, b) => b.s - a.s);
  const best = ranked[0];
  if (!best || best.s < 0.6) return { none: true };
  const close = ranked.filter((r) => r.s >= 0.6 && best.s - r.s < 0.08);
  if (best.s === 1 || close.length === 1) return { match: best.n };
  return { suggestions: close.slice(0, 3).map((r) => r.n) };
}
