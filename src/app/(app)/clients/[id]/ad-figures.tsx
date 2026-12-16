import type { ProfiledChannel } from "@/lib/windsor";
import { addDays } from "@/lib/windsor-load";
import type { Deps, StoredMetric } from "@/server/deps";
import { loadToday } from "@/server/windsor/daily-load";

// Shared helpers for the client page's Windsor figures (F-14, tickets #5 and #6): platform
// status and campaign-type words, how a budget reads, and month-to-date spend. The Campaigns
// tab (campaigns.tsx) shows them.

const money = (n: number | null | undefined, cents = true) =>
  n === null || n === undefined ? "—" : `$${n.toLocaleString("en-AU", { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 })}`;
const sum = (xs: number[]) => Math.round(xs.reduce((s, x) => s + x * 100, 0)) / 100;
const STATUS: Record<string, string> = {
  ENABLED: "Enabled",
  ACTIVE: "Active",
  Active: "Active",
  PAUSED: "Paused",
  Paused: "Paused",
  REMOVED: "Removed",
  ARCHIVED: "Archived",
  DELETED: "Deleted",
  Deleted: "Deleted",
  BudgetPaused: "Paused (budget)",
};
export const TYPE: Record<string, string> = {
  SEARCH: "Search",
  PERFORMANCE_MAX: "Performance Max",
  SHOPPING: "Shopping",
  DISPLAY: "Display",
  VIDEO: "Video",
  // Meta campaign objectives.
  OUTCOME_LEADS: "Leads",
  OUTCOME_SALES: "Sales",
  OUTCOME_TRAFFIC: "Traffic",
  OUTCOME_AWARENESS: "Awareness",
  OUTCOME_ENGAGEMENT: "Engagement",
  OUTCOME_APP_PROMOTION: "App promotion",
};
export const status = (s: string | null) => (s ? (STATUS[s] ?? s) : "—");

/** Daily budget per day, or a lifetime budget, as the platform sets it. */
export const budgetText = (r: StoredMetric) => (r.dailyBudget !== null ? `${money(r.dailyBudget)}/day` : r.lifetimeBudget !== null ? `${money(r.lifetimeBudget)} lifetime` : "—");

/** The last column: Google and Microsoft report impression share lost to budget; Meta and LinkedIn report frequency. */
export const LAST_COLUMN: Record<ProfiledChannel, "lost" | "frequency"> = { google_ads: "lost", microsoft: "lost", meta: "frequency", linkedin: "frequency" };
export const freq = (n: number | null) => (n === null ? "—" : n.toFixed(2));

/** Month-to-date spend across the client's loaded channels, for the Spent / budget tile. */
export async function monthToDate(deps: Deps, clientId: string): Promise<{ spent: number | null; to: string | null }> {
  const yesterday = addDays(await loadToday(deps), -1);
  const rows = (await deps.metrics.forClient(clientId, `${yesterday.slice(0, 8)}01`)).filter((r) => r.level === "campaign");
  return { spent: rows.length ? sum(rows.map((r) => r.spend)) : null, to: rows.map((r) => r.date).sort().at(-1) ?? null };
}
