#!/usr/bin/env node
// Daily backup freshness check (A20, ticket #23). Asks Supabase for the project's backups
// and reads the last weekly copy, then reports one result to System health:
// green when the daily backup is under 30 hours old and the weekly copy under 8 days;
// red when the daily backup is missing or older; amber when only the weekly copy is late.
//
//   SUPABASE_ACCESS_TOKEN=… SUPABASE_PROJECT_REF=… node scripts/maintenance/check-backups.mjs
import { API, config, recordCheck, sql } from "./lib.mjs";

const cfg = config();
const res = await fetch(`${API}/projects/${cfg.ref}/database/backups`, { headers: { authorization: `Bearer ${cfg.token}` } });
if (!res.ok) throw new Error(`Supabase answered ${res.status} to listing backups.`);
const body = await res.json();
const daily = (body.backups ?? []).filter((b) => b.status === "COMPLETED").map((b) => b.inserted_at).sort().pop() ?? null;
const [copy] = await sql(cfg, "select checked_at from public.health_checks where check_name = 'weekly_copy' and not is_test order by checked_at desc limit 1");
const now = Date.now();
const hours = (iso) => (iso ? (now - Date.parse(iso)) / 3_600_000 : Infinity);
const fmt = (iso) => (iso ? new Date(iso).toISOString().slice(0, 16).replace("T", " ") + " UTC" : "none");
const dailyOk = hours(daily) < 30;
const copyOk = hours(copy?.checked_at) < 24 * 8;
const status = !dailyOk ? "red" : copyOk ? "green" : "amber";
const detail = `Supabase daily backup ${fmt(daily)}${dailyOk ? "" : " (older than 30 hours)"}; weekly copy outside ${fmt(copy?.checked_at)}${copyOk ? "" : " (older than 8 days)"}. ${body.backups?.length ?? 0} daily backups kept.`;
console.log(`${status}: ${detail}`);
await recordCheck(cfg, { name: "backups", status, detail, data: { daily, weeklyCopy: copy?.checked_at ?? null, pitr: body.pitr_enabled ?? null } });
