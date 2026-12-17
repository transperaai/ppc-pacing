// A23 (ticket #24): a pull request that changes code must keep its docs current. Each rule
// pairs code with the register or document that describes it; if the code changed and
// none of its docs did, the check fails and names what to update. A pull request labelled
// "docs-not-needed" (for a change the docs truly don't cover) passes with a note.
//
//   node scripts/maintenance/docs-check.mjs <changed files, one per line, on stdin>
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const RULES = [
  { what: "scheduled jobs", code: [/^vercel\.json$/, /^src\/app\/api\/cron\//, /^\.github\/workflows\/(?!ci\.yml)/], docs: [/^maintenance\/registers\/jobs\.md$/] },
  { what: "environment variables and keys", code: [/^src\/lib\/env\.ts$/, /^\.env\.example$/], docs: [/^maintenance\/registers\/(keys|credentials)\.md$/, /^docs\/RUNBOOK\.md$/] },
  { what: "dependencies", code: [/^package\.json$/], docs: [/^maintenance\/registers\/dependencies\.md$/, /^pnpm-lock\.yaml$/] },
  { what: "services the app calls", code: [/^src\/server\/outbound\/http\.ts$/, /^src\/server\/connectors\.ts$/], docs: [/^maintenance\/registers\/(dependencies|sources|keys)\.md$/] },
  { what: "the database", code: [/^supabase\/migrations\//], docs: [/^docs\/RUNBOOK\.md$/, /^maintenance\/registers\//, /^docs\/adr\//] },
  { what: "rules the acceptance criteria pin", code: [/^src\/lib\/(pacing|kpis|winners|suggestions|flights|alerts|alert-level|budget-check)\.ts$/], docs: [/^maintenance\/acceptance-criteria\.md$/, /^tests\/acceptance\//] },
];

export function docsCheck(changed, o = { labels: [] }) {
  const missing = [];
  for (const r of RULES) {
    const touched = changed.filter((f) => r.code.some((re) => re.test(f)));
    if (!touched.length) continue;
    if (changed.some((f) => r.docs.some((re) => re.test(f)))) continue;
    missing.push({ what: r.what, files: touched, update: r.docs.map((re) => re.source.replace(/\\\//g, "/").replace(/^\^|\$$/g, "").replace(/\\\./g, ".")) });
  }
  return { ok: !missing.length || o.labels.includes("docs-not-needed"), missing, waived: missing.length > 0 && o.labels.includes("docs-not-needed") };
}

function main() {
  const changed = readFileSync(0, "utf8").split("\n").map((s) => s.trim()).filter(Boolean);
  const labels = (process.env.PR_LABELS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const r = docsCheck(changed, { labels });
  for (const m of r.missing) console.log(`${r.waived ? "Note" : "Missing"}: ${m.what} changed (${m.files.join(", ")}) but none of ${m.update.join(", ")} did.`);
  if (r.waived) console.log('Waived by the "docs-not-needed" label.');
  if (!r.ok) {
    console.log('Update the matching register or doc in this pull request, or label it "docs-not-needed" if the docs truly don\'t cover the change.');
    process.exit(1);
  }
  if (!r.missing.length) console.log("Docs kept current.");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
