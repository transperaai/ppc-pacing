import type { ChannelDeal, Client } from "@/lib/clients";
import type { ChannelPace } from "@/lib/pacing-view";
import { ROUND_TO_KEY } from "@/lib/settings/catalogue";
import { resolveSetting } from "@/lib/settings/resolve";
import { suggest, type Suggestions } from "@/lib/suggestions";
import type { Deps, StoredMetric } from "./deps";

// Ticket #19 (F-20, AC-09): a channel's budget suggestions from what's stored. Daily needed
// comes from the pacing engine (the same figure as the client page and the board); the
// budgets come from the newest day the Windsor load has for the channel. Read only: nothing
// here writes anywhere.

/**
 * Suggestions for one client channel. `rows` are the channel's stored rows from the start of
 * the month; a lifetime budget whose flight started earlier has its earlier spend read too.
 */
export async function channelSuggestions(
  deps: Deps,
  o: { client: Client; deal: ChannelDeal; pace: ChannelPace | null; rows: StoredMetric[] },
): Promise<{ suggestions: Suggestions; roundTo: number; through: string | null }> {
  const camps = o.rows.filter((r) => r.level === "campaign");
  const through = camps.map((r) => r.date).sort().at(-1) ?? null;
  const stored = await deps.settingsStore.list();
  const roundTo = resolveSetting(ROUND_TO_KEY, stored, { clientId: o.client.id, sizeBand: o.client.sizeBand, channel: o.deal.channel ?? undefined }).value as number;
  const newest = o.rows.filter((r) => r.date === through && r.level !== "ad");
  const pacing = o.pace?.kind === "paced" ? o.pace.pacing : null;
  const needed = pacing && pacing.daysLeft > 0 ? pacing.perDayNeeded : null;

  // Lifetime flights that started before the rows we have: read back to the earliest start.
  const monthStart = o.rows.map((r) => r.date).sort()[0] ?? through ?? "";
  const earliest = newest.map((r) => r.budgetStart).filter((d): d is string => !!d && d < monthStart).sort()[0];
  const all = earliest ? (await deps.metrics.forClient(o.client.id, earliest)).filter((r) => r.dealId === o.deal.id) : o.rows;

  const suggestions = suggest({
    rows: newest,
    needed,
    through: through ?? "",
    roundTo,
    spentSince: (h, from) =>
      Math.round(all.filter((r) => r.level === h.level && r.accountId + ":" + r.entityId === h.key && r.date >= from && r.date <= through!).reduce((s, r) => s + r.spend * 100, 0)) / 100,
  });
  return { suggestions, roundTo, through };
}
