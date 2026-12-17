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

/** Request size kept under the Management API's limit, measured as sent (the SQL inside JSON). */
const MAX_REQUEST_BYTES = 800_000;
/** A field bigger than this is sent in pieces of this size and joined in the database. */
const PIECE_CHARS = 200_000;

const wireSize = (v) => JSON.stringify(JSON.stringify(v)).length;

/** Split rows into batches that each fit in one request. A row too big for one request goes alone. */
function batches(rows) {
  const out = [];
  let cur = [];
  let size = 2;
  for (const r of rows) {
    const n = wireSize(r) + 1;
    if (cur.length && size + n > MAX_REQUEST_BYTES) {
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

/**
 * Insert one row that is too big for a single request (a large HTTP log response, say): the row
 * goes in with its big fields empty, then each big field is sent in pieces, joined and set.
 */
async function insertBigRow(cfg, s, t, row, project) {
  if (row.id === undefined) throw new Error(`A row in ${t} is too big for one request and has no id to fill it in by.`);
  const big = Object.keys(row).filter((k) => wireSize(row[k]) > PIECE_CHARS);
  const slim = { ...row };
  for (const k of big) slim[k] = null;
  await sql(cfg, `insert into ${s}.${ident(t)} select * from json_populate_recordset(null::${s}.${ident(t)}, ${dollar(JSON.stringify([slim]))}::json)`, project);
  for (const k of big) {
    const text = typeof row[k] === "string" ? row[k] : JSON.stringify(row[k]);
    await sql(cfg, `truncate ${s}._pieces`, project);
    for (let i = 0, part = 0; i < text.length; i += PIECE_CHARS, part++) {
      await sql(cfg, `insert into ${s}._pieces values (${part}, ${dollar(text.slice(i, i + PIECE_CHARS))})`, project);
    }
    // The column's own type turns the joined text back into the value (jsonb, text, …).
    const [{ type }] = await sql(cfg, `select format_type(atttypid, atttypmod) as type from pg_attribute where attrelid = '${s}.${ident(t)}'::regclass and attname = ${dollar(k)}`, project);
    await sql(cfg, `update ${s}.${ident(t)} set ${ident(k)} = (select string_agg(txt, '' order by part) from ${s}._pieces)::${type} where id::text = ${dollar(String(row.id))}`, project);
  }
}

const cfg = config();
const file = arg("file");
if (!file || file === true) throw new Error("Give the backup with --file.");
const schema = arg("schema", "restore_test");
if (!/^restore_[a-z0-9_]+$/.test(schema)) throw new Error("The test schema's name must start with restore_ (it is dropped and made again).");
const project = arg("project", cfg.ref);
const backup = JSON.parse(gunzipSync(readFileSync(file)).toString("utf8"));
const s = ident(schema);

await sql(cfg, `drop schema if exists ${s} cascade; create schema ${s}; create table ${s}._pieces (part int, txt text);`, project);
const actual = {};
try {
for (const [t, rows] of Object.entries(backup.tables)) {
  // Same columns and defaults as the live table; no foreign keys, so tables restore in any order.
  await sql(cfg, `create table ${s}.${ident(t)} (like public.${ident(t)} including defaults)`, project);
  for (const batch of batches(rows)) {
    if (batch.length === 1 && wireSize(batch[0]) > MAX_REQUEST_BYTES) {
      await insertBigRow(cfg, s, t, batch[0], project);
      continue;
    }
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
