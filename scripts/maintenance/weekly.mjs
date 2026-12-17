// The weekly maintenance checks (ticket #24, maintenance kit A9, A15, A16, A19), run by
// GitHub Actions on Monday at 7:00 Melbourne ("Maintenance weekly"). Plain code, no AI:
// - regression tests (the workflow runs them and passes the outcome in),
// - installs use the lockfile (the workflow's frozen install outcome),
// - credentials and keys inside their warning window (registers),
// - each vendor feed against last week's saved copy, and watched AI models still offered,
// - vulnerability scan (pnpm audit + OSV-Scanner) against CISA's actively exploited list.
// A clean week: one green row on System health, nothing else. Findings: one alert through
// the shared router and the Claude maintenance task fired once with run type "weekly".
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { config, dollar, recordCheck, sql } from "./lib.mjs";
import { routerAuth, sendAlert } from "./router.mjs";
import { fireTask, payload } from "./fire-task.mjs";

export const WEEKLY_CHECK = "maintenance_weekly";
const DAY = 86_400_000;
const RANK = { critical: 0, high: 1, medium: 2, low: 3 };
export const worst = (fs) => fs.reduce((w, f) => (RANK[f.severity] < RANK[w] ? f.severity : w), "low");

/** Rows of the first markdown table in a register, as objects keyed by header. */
export function registerRows(md) {
  const lines = md.split("\n").filter((l) => l.trim().startsWith("|"));
  if (lines.length < 2) return [];
  const cells = (l) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
  const head = cells(lines[0]);
  return lines.slice(2).map((l) => Object.fromEntries(cells(l).map((c, i) => [head[i], c])));
}

const isoDate = (s) => (/\b(\d{4}-\d{2}-\d{2})\b/.exec(s ?? "") ?? [])[1] ?? null;
const days = (s) => Number((/(\d+)\s*day/.exec(s ?? "") ?? [])[1] ?? 30);

/**
 * Credentials whose expiry date is inside their warning window, and keys older than
 * key_age_months less a month (so the renewal is planned before the quarterly review).
 * Rows with no date are counted, not alerted: they show on System health.
 */
export function credentialFindings({ credentialsMd, keysMd, now, keyAgeMonths = 12 }) {
  const out = [];
  let undated = 0;
  for (const r of registerRows(credentialsMd)) {
    const d = isoDate(r.Expires);
    if (!d) {
      undated++;
      continue;
    }
    const left = Math.floor((Date.parse(`${d}T00:00:00Z`) - now.getTime()) / DAY);
    if (left <= days(r["Warning window"]))
      out.push({ check: "credentials", severity: left < 0 ? "critical" : left <= 7 ? "high" : "medium", summary: `${r.Credential} ${left < 0 ? "expired" : `expires in ${left} ${left === 1 ? "day" : "days"}`} (${d}).`, detail: `Renewal: ${r["Renewal steps"] || "see registers/credentials.md"}. Holder: ${r["Account holder"] || "not recorded"}.` });
  }
  for (const r of registerRows(keysMd)) {
    const d = isoDate(r.Created);
    if (!d) {
      undated++;
      continue;
    }
    const due = new Date(`${d}T00:00:00Z`);
    due.setUTCMonth(due.getUTCMonth() + keyAgeMonths);
    const left = Math.floor((due.getTime() - now.getTime()) / DAY);
    if (left <= 30) out.push({ check: "credentials", severity: left < 0 ? "high" : "medium", summary: `${r.Key} is due for rotation ${left < 0 ? `${-left} days ago` : `in ${left} days`} (created ${d}).`, detail: `How: ${r["How (or manual steps)"] || "see registers/keys.md"}.` });
  }
  return { findings: out, undated };
}

/** Entries of an RSS or Atom feed: id (guid, id or link) and title. */
export function feedEntries(xml) {
  const blocks = [...xml.matchAll(/<(item|entry)\b[\s\S]*?<\/\1>/g)].map((m) => m[0]);
  const text = (b, tag) => {
    const m = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`).exec(b);
    return m ? m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]+>/g, "").trim() : null;
  };
  return blocks
    .map((b) => {
      const href = (/<link\b[^>]*href="([^"]+)"/.exec(b) ?? [])[1];
      const id = text(b, "guid") ?? text(b, "id") ?? text(b, "link") ?? href ?? text(b, "title");
      return { id, title: (text(b, "title") ?? id ?? "").replace(/&amp;/g, "&").replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').slice(0, 200), link: href ?? text(b, "link") };
    })
    .filter((e) => e.id);
}

/**
 * New entries since last week's saved copy. The first week saves a baseline and reports
 * nothing; a feed that can't be read is a low finding (it may have moved).
 */
export function feedFindings(feeds, previous) {
  const out = [];
  const saved = {};
  for (const f of feeds) {
    if (f.error) {
      out.push({ check: "vendor", severity: "low", summary: `${f.vendor}'s feed couldn't be read.`, detail: `${f.url}: ${f.error}. It may have moved; update maintenance/checks/vendor-feeds.json.` });
      if (previous?.[f.vendor]) saved[f.vendor] = previous[f.vendor];
      continue;
    }
    saved[f.vendor] = f.entries.slice(0, 60).map((e) => e.id);
    const before = previous?.[f.vendor];
    if (!before) continue;
    const fresh = f.entries.filter((e) => !before.includes(e.id));
    if (fresh.length)
      out.push({ check: "vendor", severity: "low", summary: `${f.vendor}: ${fresh.length} new ${fresh.length === 1 ? "entry" : "entries"} since last week.`, detail: fresh.slice(0, 8).map((e) => `${e.title}${e.link ? ` (${e.link})` : ""}`).join("; ") });
  }
  return { findings: out, saved };
}

/** Watched models that OpenRouter no longer lists, or lists with a retirement date. */
export function modelFindings(models, watched, now) {
  const out = [];
  const byId = new Map(models.map((m) => [m.id, m]));
  for (const id of watched) {
    const m = byId.get(id);
    if (!m) out.push({ check: "models", severity: "high", summary: `${id} is no longer offered on OpenRouter.`, detail: "Run step 1 of procedures/model-switch.md." });
    else if (m.expiration_date) {
      const left = Math.floor((Date.parse(m.expiration_date) - now.getTime()) / DAY);
      out.push({ check: "models", severity: left <= 14 ? "high" : "medium", summary: `${id} retires on ${m.expiration_date.slice(0, 10)}.`, detail: "Run step 1 of procedures/model-switch.md." });
    }
  }
  return out;
}

/** High and critical advisories from pnpm audit (--json) and OSV-Scanner (--format json), flagged when actively exploited (CISA KEV). */
export function vulnerabilityFindings({ audit, osv, kevIds }) {
  const seen = new Map();
  for (const a of Object.values(audit?.advisories ?? {})) {
    if (!["high", "critical"].includes(a.severity)) continue;
    const cves = a.cves ?? [];
    seen.set(a.github_advisory_id ?? String(a.id), { pkg: a.module_name, severity: a.severity, title: a.title, cves, url: a.url });
  }
  for (const r of osv?.results ?? [])
    for (const p of r.packages ?? [])
      for (const v of p.vulnerabilities ?? []) {
        const sev = (v.database_specific?.severity ?? "").toLowerCase();
        if (!["high", "critical"].includes(sev)) continue;
        const cves = (v.aliases ?? []).filter((x) => x.startsWith("CVE-"));
        const key = (v.aliases ?? []).find((x) => x.startsWith("GHSA-")) ?? v.id;
        if (!seen.has(key)) seen.set(key, { pkg: p.package?.name, severity: sev, title: v.summary ?? v.id, cves, url: `https://osv.dev/vulnerability/${v.id}` });
      }
  const out = [];
  const list = [...seen.entries()];
  const exploited = list.filter(([, v]) => v.cves.some((c) => kevIds.has(c)));
  for (const [id, v] of exploited)
    out.push({ check: "vulnerabilities", severity: "critical", summary: `Actively exploited hole in ${v.pkg}: ${v.title}.`, detail: `${id} (${v.cves.join(", ")}) is on CISA's known exploited list. ${v.url ?? ""}`.trim() });
  const rest = list.filter((e) => !exploited.includes(e));
  if (rest.length)
    out.push({ check: "vulnerabilities", severity: "medium", summary: `${rest.length} high or critical ${rest.length === 1 ? "advisory" : "advisories"} for the next update round.`, detail: rest.slice(0, 10).map(([id, v]) => `${v.pkg}: ${v.title} (${id}, ${v.severity})`).join("; ") });
  return out;
}

/** A check that couldn't look is a finding too, so it reaches Slack rather than sitting on System health. */
export function uncheckedFindings(notes) {
  if (!notes.length) return [];
  return [{ check: "unchecked", severity: "low", summary: `${notes.length} weekly ${notes.length === 1 ? "check" : "checks"} couldn't look.`, detail: notes.join(" ") }];
}

export function weeklyTitle(fs) {
  const first = fs[0].summary.replace(/\.$/, "");
  return fs.length === 1 ? `Weekly checks: ${first}` : `Weekly checks found ${fs.length} things: ${first}, and ${fs.length - 1} more`;
}

const readJson = (p) => {
  if (!p || !existsSync(p)) return null;
  try {
    return JSON.parse(readFileSync(p, "utf8") || "null");
  } catch {
    return null;
  }
};

async function getText(url) {
  const res = await fetch(url, { headers: { "user-agent": "ppc-pacing-maintenance-weekly" }, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

async function main() {
  const now = new Date();
  const env = process.env;
  const findings = [];
  const notes = [];
  const sorted = (f) => [...f].sort((a, b) => RANK[a.severity] - RANK[b.severity]);

  // Installs and regression tests (the workflow ran them; outcomes come in as env).
  if (env.INSTALL_OUTCOME && env.INSTALL_OUTCOME !== "success")
    findings.push({ check: "lockfile", severity: "high", summary: "Installing from the lockfile failed.", detail: "pnpm install --frozen-lockfile didn't succeed: the lockfile and package.json are out of step, or a package couldn't be fetched." });
  if (env.TESTS_OUTCOME && env.TESTS_OUTCOME !== "success")
    findings.push({ check: "regression", severity: "high", summary: "The regression tests failed.", detail: `See the workflow run for the failing criteria: ${env.RUN_URL ?? ""}`.trim() });

  // Credentials and keys.
  const cfg = readFileSync("maintenance/maintenance.config.yaml", "utf8");
  const keyAgeMonths = Number((/key_age_months:\s*(\d+)/.exec(cfg) ?? [])[1] ?? 12);
  const creds = credentialFindings({ credentialsMd: readFileSync("maintenance/registers/credentials.md", "utf8"), keysMd: readFileSync("maintenance/registers/keys.md", "utf8"), now, keyAgeMonths });
  findings.push(...creds.findings);
  if (creds.undated) notes.push(`${creds.undated} credentials and keys have no date in the registers, so they can't be checked for expiry.`);

  // Vendor feeds against last week's saved copy.
  const db = env.SUPABASE_ACCESS_TOKEN ? config(env) : null;
  let previous = null;
  if (db) {
    const rows = await sql(db, `select data from public.health_checks where check_name = ${dollar(WEEKLY_CHECK)} and not is_test order by checked_at desc limit 1`);
    previous = rows[0]?.data?.feeds ?? null;
  } else notes.push("Vendor feeds not compared: SUPABASE_ACCESS_TOKEN isn't set, so last week's copy can't be read.");
  const watch = JSON.parse(readFileSync("maintenance/checks/vendor-feeds.json", "utf8"));
  const feeds = await Promise.all(
    watch.feeds.map(async (f) => {
      try {
        return { ...f, entries: feedEntries(await getText(f.url)) };
      } catch (e) {
        return { ...f, error: e.message };
      }
    }),
  );
  const feedResult = feedFindings(feeds, previous);
  findings.push(...feedResult.findings);
  try {
    const models = JSON.parse(await getText(watch.models.url)).data ?? [];
    findings.push(...modelFindings(models, watch.models.watched, now));
  } catch (e) {
    notes.push(`OpenRouter's model list couldn't be read: ${e.message}`);
  }

  // Vulnerabilities.
  let kevIds = new Set();
  try {
    kevIds = new Set(JSON.parse(await getText("https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json")).vulnerabilities.map((v) => v.cveID));
  } catch (e) {
    notes.push(`CISA's known exploited list couldn't be read: ${e.message}`);
  }
  const audit = readJson(env.AUDIT_JSON);
  const osv = readJson(env.OSV_JSON);
  if (!audit) notes.push("pnpm audit gave no result.");
  if (!osv) notes.push("OSV-Scanner gave no result.");
  findings.push(...vulnerabilityFindings({ audit, osv, kevIds }));
  findings.push(...uncheckedFindings(notes));

  const all = sorted(findings);
  const week = now.toISOString().slice(0, 10).replace(/-/g, "");
  const ref = all.length ? `WK-${week}` : null;
  let router = null;
  let task = null;
  if (all.length) {
    const link = `${env.APP_URL ?? "https://ppc-pacing.vercel.app"}/system-health`;
    try {
      const res = await sendAlert(await routerAuth(env), { ref, title: weeklyTitle(all), severity: worst(all), link, command: `/diagnose ${ref}`, test: false, claudeCode: true });
      router = { status: res.body?.status ?? `answered ${res.status}` };
    } catch (e) {
      router = { status: "failed", error: e.message };
    }
    try {
      const res = await fireTask({ url: env.CLAUDE_TASK_FIRE_URL, token: env.CLAUDE_TASK_TOKEN, text: payload({ runType: "weekly", ref, link, findings: all }) });
      task = res.status < 300 ? { status: "fired", sessionUrl: res.body?.claude_code_session_url ?? null } : { status: "failed", error: `Answered ${res.status}` };
    } catch (e) {
      task = { status: env.CLAUDE_TASK_TOKEN ? "failed" : "not_connected", error: e.message };
    }
  }
  const level = !all.length ? "green" : ["critical", "high"].includes(worst(all)) ? "red" : "amber";
  const detail = all.length ? `${all.length} ${all.length === 1 ? "finding" : "findings"}: ${all.map((f) => f.summary).join(" ")}` : "Clean: tests passed, nothing expiring, no vendor changes, no high or critical holes.";
  const result = { ref, findings: all, notes, router, task, feeds: feedResult.saved };
  console.log(JSON.stringify({ ...result, feeds: Object.keys(result.feeds) }, null, 2));
  if (db) await recordCheck(db, { name: WEEKLY_CHECK, status: level, detail, data: result });
  if (router?.status === "failed") process.exit(1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch((e) => (console.error(e), process.exit(1)));
