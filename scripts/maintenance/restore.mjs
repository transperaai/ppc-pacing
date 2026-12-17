#!/usr/bin/env node
// Restore a backup into a test environment and prove it (A20, AC-13, ticket #23). The test
// environment is a fresh schema (default restore_test) beside the live tables, or another
// project with --project. Each table is created like the live one, filled from the backup,
// and its row count compared with the count recorded at backup time. The schema is dropped
// afterwards unless --keep. Exit code 1 if any count differs.
//
//   SUPABASE_ACCESS_TOKEN=… SUPABASE_PROJECT_REF=… node scripts/maintenance/restore.mjs --file backups/x.json.gz [--schema restore_test] [--record] [--keep]
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { arg, compareCounts, config, dollar, ident, recordCheck, sql } from "./lib.mjs";

/** Rows per insert, kept under the Management API's request size limit. */
const MAX_BATCH_BYTES = 1_000_000;

/** Split rows into batches whose JSON stays under MAX_BATCH_BYTES. */
function batches(rows) {
  const out = [];
  let cur = [];
  let size = 2;
  for (const r of rows) {
    const n = JSON.stringify(r).length + 1;
    if (cur.length && size + n > MAX_BATCH_BYTES) {
      out.push(cur);
      cur = [];
      size = 2;
    }
    cur.push(r);
    size += n;
  }
  if (cur.length) out.push(cur);
  return out;
}

const cfg = config();
const file = arg("file");
if (!file || file === true) throw new Error("Give the backup with --file.");
const schema = arg("schema", "restore_test");
if (!/^restore_[a-z0-9_]+$/.test(schema)) throw new Error("The test schema's name must start with restore_ (it is dropped and made again).");
const project = arg("project", cfg.ref);
const backup = JSON.parse(gunzipSync(readFileSync(file)).toString("utf8"));
const s = ident(schema);

await sql(cfg, `drop schema if exists ${s} cascade; create schema ${s};`, project);
const actual = {};
try {
for (const [t, rows] of Object.entries(backup.tables)) {
  // Same columns and defaults as the live table; no foreign keys, so tables restore in any order.
  await sql(cfg, `create table ${s}.${ident(t)} (like public.${ident(t)} including defaults)`, project);
  for (const batch of batches(rows)) {
    await sql(cfg, `insert into ${s}.${ident(t)} select * from json_populate_recordset(null::${s}.${ident(t)}, ${dollar(JSON.stringify(batch))}::json)`, project);
  }
  const [c] = await sql(cfg, `select count(*)::int as n from ${s}.${ident(t)}`, project);
  console.log(`restored ${t}: ${c.n}`);
  actual[t] = c.n;
}
} catch (e) {
  if (!arg("keep")) await sql(cfg, `drop schema if exists ${s} cascade`, project);
  throw e;
}
const result = compareCounts(backup.counts, actual);
for (const l of result.lines) console.log(`${l.match ? "ok  " : "DIFF"} ${l.table}: backup ${l.backup}, restored ${l.restored}`);
const when = new Date(backup.takenAt).toISOString().slice(0, 16).replace("T", " ");
const detail = result.matches
  ? `restored the ${when} UTC backup into ${schema}: ${result.tables} tables, ${result.rows} rows, every count matched.`
  : `restored the ${when} UTC backup into ${schema}: counts differ on ${result.lines.filter((l) => !l.match).map((l) => l.table).join(", ")}.`;
console.log(detail);
if (!arg("keep")) await sql(cfg, `drop schema if exists ${s} cascade`, project);
if (arg("record")) await recordCheck(cfg, { name: "restore_test", status: result.matches ? "green" : "red", detail, data: { file, lines: result.lines } });
process.exit(result.matches ? 0 : 1);
