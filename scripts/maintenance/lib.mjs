// Shared helpers for the backup, restore and backup-check scripts (maintenance kit A20,
// ticket #23). Everything goes through Supabase's Management API (SQL over HTTPS), so the
// scripts need only SUPABASE_ACCESS_TOKEN and the project ref: no database password.

export const API = "https://api.supabase.com/v1";

export function config(env = process.env) {
  const token = env.SUPABASE_ACCESS_TOKEN;
  const ref = env.SUPABASE_PROJECT_REF;
  if (!token || !ref) throw new Error("Set SUPABASE_ACCESS_TOKEN and SUPABASE_PROJECT_REF.");
  return { token, ref };
}

/** Run SQL on a project. The endpoint answers with the last statement's rows. */
export async function sql(cfg, query, ref = cfg.ref) {
  const res = await fetch(`${API}/projects/${ref}/database/query`, {
    method: "POST",
    headers: { authorization: `Bearer ${cfg.token}`, "content-type": "application/json" },
    body: JSON.stringify({ query }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Supabase answered ${res.status}: ${text.slice(0, 300)}`);
  return JSON.parse(text);
}

export const ident = (name) => {
  if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new Error(`Unexpected table name: ${name}`);
  return `"${name}"`;
};

/** A dollar-quoted literal whose tag doesn't occur in the text. */
export function dollar(text) {
  let tag = "bk";
  while (text.includes(`$${tag}$`)) tag += "x";
  return `$${tag}$${text}$${tag}$`;
}

/**
 * Compare row counts recorded at backup time with the counts after a restore.
 * Returns each table's line and whether every table matches.
 */
export function compareCounts(expected, actual) {
  const tables = [...new Set([...Object.keys(expected), ...Object.keys(actual)])].sort();
  const lines = tables.map((t) => ({ table: t, backup: expected[t] ?? null, restored: actual[t] ?? null, match: expected[t] === actual[t] }));
  return { lines, matches: lines.every((l) => l.match), tables: lines.length, rows: lines.reduce((n, l) => n + (l.backup ?? 0), 0) };
}

/** Write a result row for System health (health_checks). */
export async function recordCheck(cfg, { name, status, detail, data }) {
  await sql(
    cfg,
    `insert into public.health_checks (check_name, status, detail, data) values (${dollar(name)}, ${dollar(status)}, ${dollar(detail)}, ${dollar(JSON.stringify(data ?? null))}::jsonb)`,
  );
}

export function arg(name, fallback = undefined, argv = process.argv) {
  const i = argv.indexOf(`--${name}`);
  if (i === -1) return fallback;
  const v = argv[i + 1];
  return v === undefined || v.startsWith("--") ? true : v;
}
