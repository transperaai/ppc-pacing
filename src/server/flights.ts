import { z } from "zod";
import { agencyToday, clientView } from "@/lib/client-state";
import { CHANNEL_LABELS } from "@/lib/clients";
import { extraDates, extraEndedLine, extraProblem, moneyWhole } from "@/lib/flights";
import { monthOf } from "@/lib/pacing";
import { addDays } from "@/lib/windsor-load";
import type { Deps } from "./deps";
import { guarded, jsonResponse } from "./guard";
import { pacingWorld } from "./pacing";
import { loadToday } from "./windsor/daily-load";

// Ticket #16 (F-11, F-12): Extras on top of the normal budget, and what the morning load does
// about them and about the 1st of the month.
//
// - Add an Extra / Edit Extras (Flight planner): name, amount, dates, reason, "client approved"
//   and the amount retyped. Extras live in the app only; HubSpot keeps the normal budget.
// - After each morning load: an Extra whose dates the figures have passed has ended. What it
//   spent (its linked campaigns' spend on its dates) and what was left are stored and its one line goes to the change log
//   ("Extra 'Boxing Day push' ended, $300.00 underspent"), and the 9:00 summary lists it once.
// - On the 1st: a "Budget missing" alert for each channel that spent last month and has no
//   budget now. Last month's Extras end with it; the normal budget carries over.

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date.");

const saveBody = z
  .object({
    id: z.string().uuid().nullable(),
    dealId: z.string().uuid(),
    name: z.string().max(80),
    amount: z.number(),
    start: date,
    end: date,
    reason: z.string().max(500),
    clientApproved: z.boolean(),
    campaigns: z.array(z.object({ id: z.string().min(1).max(200), name: z.string().max(300) }).strict()).max(200),
    /** The amount typed again, as a check (paste is blocked in the form). */
    retype: z.string().max(30),
    remove: z.boolean(),
  })
  .strict();


/** Flight planner: add, change or remove an Extra (Editors and Admins). */
export const saveExtra = guarded("flights.write", async (req, { user, deps }) => {
  const parsed = saveBody.safeParse(await req.json().catch(() => undefined));
  if (!parsed.success) return jsonResponse({ error: parsed.error.issues[0]?.message ?? "Check the form." }, 400);
  const x = parsed.data;
  const [clients, deals, links] = await Promise.all([deps.clients.list(), deps.deals.list(), deps.linkedAccounts.list()]);
  const deal = deals.find((d) => d.id === x.dealId);
  const client = deal && clients.find((c) => c.id === deal.clientId);
  if (!deal || !client || !deal.channel) return jsonResponse({ error: "That channel isn't in the app." }, 404);
  const view = clientView(client, deals, agencyToday(deps.now()), new Set(links.map((l) => l.dealId)));
  if (!view.active || !view.liveLines.some((d) => d.id === deal.id)) return jsonResponse({ error: "That channel isn't live, so it has no plan to add to." }, 409);
  const today = await loadToday(deps);
  const current = x.id ? (await deps.extras.list("0000-01-01")).find((e) => e.id === x.id && e.dealId === deal.id) : null;
  if (x.id && !current) return jsonResponse({ error: "That Extra has been removed or isn't on this channel." }, 404);
  if (current?.endedAt) return jsonResponse({ error: "This Extra has ended, so it's read-only." }, 409);
  // The campaigns must be this channel's (seen in its spend this month or last).
  if (!x.remove && x.campaigns.length) {
    const known = new Map((await deps.metrics.campaignSpend(`${addDays(monthOf(today).start, -1).slice(0, 8)}01`)).filter((r) => r.dealId === deal.id).map((r) => [r.campaignId, r.campaignName]));
    const stray = x.campaigns.find((c) => !known.has(c.id));
    if (stray) return jsonResponse({ error: `"${stray.name || stray.id}" isn't one of this channel's campaigns.` }, 400);
    x.campaigns = x.campaigns.map((c) => ({ id: c.id, name: known.get(c.id) ?? c.name }));
  }
  const problem = extraProblem(x, { today, existing: current ? { amount: current.amount, start: current.start, end: current.end } : null });
  if (problem) return jsonResponse({ error: problem }, 400);
  const entry = await deps.extras.save({
    id: x.id,
    dealId: deal.id,
    name: x.name.trim(),
    amount: x.amount,
    start: x.start,
    end: x.end,
    reason: x.reason.trim(),
    clientApproved: x.clientApproved,
    campaigns: x.remove ? [] : x.campaigns,
    remove: x.remove,
    actor: { id: user.id, name: user.name ?? user.email },
    subject: `${client.name} · ${CHANNEL_LABELS[deal.channel]}`,
  });
  return jsonResponse({ entry }, 201);
});

export type SettleResult = { ended: { extraId: string; line: string }[]; budgetMissing: string[] };

/**
 * After the morning load: close Extras whose dates the figures have passed (their one line,
 * once), and on the 1st raise Budget missing for channels that spent last month with no
 * budget now. Muted clients and paused channels raise nothing.
 */
export async function settleFlights(deps: Deps, o: { runId: number | null }): Promise<SettleResult> {
  const world = await pacingWorld(deps);
  const out: SettleResult = { ended: [], budgetMissing: [] };
  const end = async (w: typeof world) => {
    const stored = new Map(w.extras.map((x) => [x.id, x]));
    for (const cp of w.clients) {
      for (const { deal, pace } of cp.channels) {
        for (const e of pace.pacing?.extras ?? []) {
          const row = e.id ? stored.get(e.id) : undefined;
          if (!row || row.endedAt || !e.ended || e.spent === null || e.unspent === null) continue;
          const line = extraEndedLine(row.name, e.unspent);
          if (await deps.extras.end({ id: row.id, spent: e.spent, unspent: e.unspent, line, subject: `${cp.client.name} · ${CHANNEL_LABELS[deal.channel!]}` })) out.ended.push({ extraId: row.id, line });
        }
      }
    }
  };
  // Last month's Extras still open (the 1st's load has its last day): close them on last month's plan.
  const month = monthOf(world.today);
  const prev = monthOf(addDays(month.start, -1));
  if ((await deps.extras.list(prev.start)).some((x) => !x.endedAt && x.end < month.start)) await end(await pacingWorld(deps, { month: prev.start }));
  await end(world);
  for (const cp of world.clients) {
    for (const { deal, pace } of cp.channels) {
      // Budget missing fires on the 1st only.
      if (world.today !== monthOf(world.today).start || pace.kind !== "budget_missing") continue;
      const muted = cp.client.muteUntil && cp.client.muteUntil >= world.today;
      if (muted) continue;
      const label = CHANNEL_LABELS[deal.channel!];
      const { created } = await deps.alerts.open({
        type: "budget_missing",
        prefix: "BM",
        clientId: cp.client.id,
        channel: deal.channel,
        accountManager: deal.accountManager ?? cp.client.accountManager ?? null,
        title: `Budget missing on ${label}`,
        detail: `${cp.client.name} ${label} spent last month but has no budget this month. Set its Client Channel Budget in HubSpot, or pause the deal.`,
        runId: o.runId,
      });
      if (created) out.budgetMissing.push(`${cp.client.name} ${label}`);
    }
  }
  return out;
}

/** The summary's flight lines (ticket #12 posts the real summary; the practice one in test mode uses these now). */
export async function summaryFlights(deps: Deps) {
  const world = await pacingWorld(deps);
  const deals = new Map(world.clients.flatMap((c) => c.channels.map((x) => [x.deal.id, { client: c.client, deal: x.deal }] as const)));
  // Ended lines not yet listed, including last month's Extras that closed on the 1st.
  const prev = monthOf(addDays(monthOf(world.today).start, -1));
  const ended = (await deps.extras.list(prev.start))
    .filter((x) => x.endedAt && !x.endedReportedAt && deals.has(x.dealId))
    .map((x) => {
      const d = deals.get(x.dealId)!;
      return { id: x.id, clientId: d.client.id, text: `${d.client.name} ${CHANNEL_LABELS[d.deal.channel!]}: ${extraEndedLine(x.name, x.endedUnspent ?? 0)}` };
    });
  const missing = world.clients.flatMap((c) => c.channels.filter((x) => x.pace.kind === "budget_missing").map((x) => `${c.client.name} ${CHANNEL_LABELS[x.deal.channel!]}`));
  return { today: world.today, extras: world.extras, ended, missing };
}

/** "Extra: Boxing Day push $2,000 (10–19 Dec)". */
export const extraShort = (x: { name: string; amount: number; start: string; end: string }) => `${x.name} ${moneyWhole(x.amount)} (${extraDates(x.start, x.end)})`;
