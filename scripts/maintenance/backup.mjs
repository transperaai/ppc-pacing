#!/usr/bin/env node
// Weekly copy outside the hosting account (A20, ticket #23). Reads every table in the
// public schema through Supabase's Management API and writes one gzipped JSON file with
// each table's rows and row count. GitHub Actions runs it every Sunday and keeps the file
// as a workflow artifact for 90 days: outside Vercel and outside Supabase.
//
//   SUPABASE_ACCESS_TOKEN=… SUPABASE_PROJECT_REF=… node scripts/maintenance/backup.mjs --out backups [--record]
import { mkdirSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { arg, config, ident, recordCheck, sql } from "./lib.mjs";

const PAGE = 1000;

const cfg = config();
const out = arg("out", "backups");
const tables = (await sql(cfg, "select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by table_name")).map((r) => r.table_name);
const takenAt = new Date().toISOString();
const backup = { project: cfg.ref, takenAt, counts: {}, tables: {} };
for (const t of tables) {
  const rows = [];
  for (let offset = 0; ; offset += PAGE) {
    const [r] = await sql(cfg, `select coalesce(json_agg(t), '[]'::json) as rows from (select * from public.${ident(t)} order by ctid offset ${offset} limit ${PAGE}) t`);
    rows.push(...r.rows);
    if (r.rows.length < PAGE) break;
  }
  backup.tables[t] = rows;
  backup.counts[t] = rows.length;
  console.log(`${t}: ${rows.length}`);
}
mkdirSync(out, { recursive: true });
const file = `${out}/ppc-pacing-${takenAt.replace(/[:.]/g, "-")}.json.gz`;
writeFileSync(file, gzipSync(JSON.stringify(backup)));
const total = Object.values(backup.counts).reduce((a, b) => a + b, 0);
console.log(`Wrote ${file}: ${tables.length} tables, ${total} rows.`);
if (arg("record")) {
  await recordCheck(cfg, { name: "weekly_copy", status: "green", detail: `${tables.length} tables, ${total} rows copied outside Vercel and Supabase (GitHub Actions artifact, kept 90 days).`, data: { file, counts: backup.counts } });
}
