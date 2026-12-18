import { z } from "zod";
import { money, parseAmount, sameMoney } from "@/lib/budget-edit";
import { HUBSPOT_CHANGE_HELD } from "@/lib/budget-check";
import type { ChannelDeal, Client } from "@/lib/clients";
import { env } from "@/lib/env";
import { COMPANY_PROPS, DEAL_PROPS, parseMoney } from "@/lib/hubspot/fields";
import type { Snapshot } from "@/lib/hubspot/reconcile";
import { appValuesFor, changeWords, channelLabel, escalationDue, isHeld, judgeClient, sizeBandFor, type HubspotBudgetChange } from "@/lib/hubspot-changes";
import { router } from "../connectors";
import { ROUTER_SEVERITY } from "@/lib/alert-router";
import { heldChange, heldChangeDm, heldChangeReminder, hubspotLink, smallChangeApplied, type BudgetWhere } from "@/lib/slack-messages";
import { SLACK_KEYS } from "@/lib/settings/catalogue";
import { resolveSetting } from "@/lib/settings/resolve";
import type { BudgetEdit, Deps, HeldChange } from "../deps";
import { guarded, jsonResponse } from "../guard";
import { escalationIds, mention, mentionTarget } from "../windsor/no-data-alert";
import { applyAppValues, writeBackOff, writeBackOld } from "./edit";
import { loadToday } from "../windsor/daily-load";
import { checkAfterWrite } from "./reconcile";

// HubSpot budget changes: apply or hold (ticket #14; F-07; AC-16). The HubSpot sync (webhook
// and 15-minute check) calls in here before it applies anything:
//
// 1. holdBigChanges: each budget HubSpot changed is judged (src/lib/hubspot-changes.ts). A big
//    change, or one that clashes with a change scheduled in the app, is held: the sync keeps the
//    app's value (pacing stays put), an alert opens and Slack tags the AM.
// 2. The sync applies the rest, then followSmallChanges turns them into app values the Edit budget
//    way (the monthly budget moves with a channel; a monthly-only change is shared across the
//    channels), writes what moved back to HubSpot, logs it and posts an FYI tagging the AM.
// 3. Confirm (reason + the new amount typed again) applies a held change; Keep old writes the old
//    value back to HubSpot. Both are logged, then the reconcile runs.
// 4. escalateHeld (every 15 minutes): after 24 hours the escalation contacts are tagged, then
//    reminded every 3 days until it's decided.
// The app's own HubSpot writes are marked, so none of this sees them as new changes (no echo loop).

/** Budget alerts go to their own Slack channel (settings inventory, alert routing). */
export const BUDGET_ALERTS_SLACK_CHANNEL = "#budget-alerts";

const BC_PREFIX = "BC";
const dayWords = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).replace(",", "");
const amount = (n: number | null) => (n === null ? "empty" : money(n));
const what = (c: { label: string; before: number | null; after: number | null }) => `${c.label} ${amount(c.before)} → ${amount(c.after)} (${changeWords(c.before, c.after)})`;
const budgetChangesLink = () => `${env.appUrl()}/budget-changes`;

type Who = { actorId?: string | null };

/** "Aussie Buckets · Google Ads" or "Aussie Buckets · Monthly budget". */
const subjectOf = (client: Client, deal: ChannelDeal | null | undefined) => `${client.name} · ${deal ? channelLabel(deal) : "Monthly budget"}`;
const budgetWhere = (client: Client, deal: ChannelDeal | null | undefined): BudgetWhere => ({
  subject: subjectOf(client, deal),
  budgetChangesLink: budgetChangesLink(),
  clientLink: `${env.appUrl()}/clients/${client.id}`,
  hubspot: hubspotLink(env.hubspotPortalId(), { companyId: client.hubspotCompanyId ?? null, dealId: deal?.hubspotDealId ?? null }),
});

/** What HubSpot says in a snapshot: each company's Client Total Budget and each deal's Client Channel Budget (undefined when not read). */
function hubspotValues(snap: Snapshot) {
  const totals = new Map<string, number | null>();
  for (const c of snap.companies) if (COMPANY_PROPS.totalBudget in c.properties) totals.set(c.id, parseMoney(c.properties[COMPANY_PROPS.totalBudget]));
  const deals = new Map<string, number | null>();
  for (const d of snap.deals) if (DEAL_PROPS.budget in d.properties) deals.set(d.id, parseMoney(d.properties[DEAL_PROPS.budget]));
  return { totals, deals };
}

/** Who made the change: the person on Test HubSpot in test mode; HubSpot doesn't say in a webhook. */
async function changedBy(deps: Deps, who: Who): Promise<string | null> {
  if (!who.actorId || !(await deps.testMode())) return null;
  const u = await deps.users.findById(who.actorId);
  return u ? (u.name ?? u.email) : null;
}

export type Judged = { snapshot: Snapshot; applied: HubspotBudgetChange[]; held: HeldChange[] };

/**
 * Judge every budget HubSpot changed (F-07). Held ones are recorded and taken out of the snapshot
 * (the app's value stays), so the sync only applies the small ones. Also keeps waiting changes
 * up to date: a newer HubSpot value replaces the waiting one, and HubSpot set back to the app's
 * value by hand closes it.
 */
export async function holdBigChanges(deps: Deps, raw: Snapshot, snap: Snapshot, who: Who = {}): Promise<Judged> {
  const [clients, deals, waiting, scheduled] = await Promise.all([
    deps.clients.list(),
    deps.deals.list(),
    deps.budgetEdits.held({ status: "waiting" }),
    deps.budgetEdits.list({ statuses: ["scheduled"] }),
  ]);
  const rawHs = hubspotValues(raw);
  const hs = hubspotValues(snap);

  // Waiting changes: HubSpot moved again, or was set back by hand.
  const stillWaiting: HeldChange[] = [];
  for (const h of waiting) {
    const client = clients.find((c) => c.id === h.clientId);
    const deal = h.dealId ? deals.find((d) => d.id === h.dealId) : null;
    const now = h.dealId ? (deal?.hubspotDealId ? rawHs.deals.get(deal.hubspotDealId) : undefined) : client?.hubspotCompanyId ? rawHs.totals.get(client.hubspotCompanyId) : undefined;
    if (now === undefined || !client) {
      stillWaiting.push(h);
      continue;
    }
    if (sameMoney(now, h.oldValue) && (now === null) === (h.oldValue === null)) {
      const done = await deps.budgetEdits.updateHeld(h.id, { status: "kept", resolvedBy: "HubSpot", reason: `Set back to ${amount(now)} in HubSpot`, resolvedAt: deps.now().toISOString() }, { whileWaiting: true });
      if (done) await closeHeldAlert(deps, client, deal ?? null, `Closed: HubSpot was set back to ${amount(now)}.`);
      continue;
    }
    if (!sameMoney(now, h.newValue) || (now === null) !== (h.newValue === null)) {
      const moved = await deps.budgetEdits.updateHeld(h.id, { newValue: now }, { whileWaiting: true });
      if (moved) stillWaiting.push(moved);
      continue;
    }
    stillWaiting.push(h);
  }

  const out: Judged = { snapshot: snap, applied: [], held: [] };
  const pin = { deals: new Map<string, number | null>(), totals: new Map<string, number | null>() };
  const by = await changedBy(deps, who);
  for (const client of clients) {
    if (!client.hubspotCompanyId || client.removedInHubspotAt || client.mergedInto) continue;
    const mine = deals.filter((d) => d.clientId === client.id);
    const dealValues = new Map<string, number | null | undefined>();
    for (const d of mine) if (d.hubspotDealId && hs.deals.has(d.hubspotDealId)) dealValues.set(d.id, hs.deals.get(d.hubspotDealId));
    const judged = judgeClient({
      client,
      deals: mine,
      hubspot: { total: hs.totals.has(client.hubspotCompanyId) ? hs.totals.get(client.hubspotCompanyId) : undefined, deals: dealValues },
      scheduled: scheduled.map((e) => ({ id: e.id, clientId: e.clientId, totalAfter: e.totalAfter, channels: e.channels })),
      waiting: {
        dealIds: new Set(stillWaiting.filter((h) => h.clientId === client.id && h.dealId).map((h) => h.dealId!)),
        total: stillWaiting.some((h) => h.clientId === client.id && h.field === "total"),
      },
    });
    if (!judged.length) continue;
    // A channel change moves the monthly budget itself (Edit budget's rule), so HubSpot's own total isn't taken as a second change.
    if (judged.some((c) => c.dealId !== null)) pin.totals.set(client.hubspotCompanyId, client.totalBudget ?? null);
    for (const c of judged) {
      if (!isHeld(c)) {
        out.applied.push(c);
        continue;
      }
      const deal = c.dealId ? mine.find((d) => d.id === c.dealId) : null;
      if (deal?.hubspotDealId) pin.deals.set(deal.hubspotDealId, c.before);
      else pin.totals.set(client.hubspotCompanyId, c.before);
      const h = await deps.budgetEdits.addHeld({ clientId: client.id, dealId: c.dealId, field: c.dealId ? "channel" : "total", oldValue: c.before, newValue: c.after, changedBy: by, conflictEditId: c.conflictEditId });
      out.held.push(h);
      await announceHeld(deps, { held: h, client, deal: deal ?? null, change: c, conflict: c.conflictEditId ? (scheduled.find((e) => e.id === c.conflictEditId) ?? null) : null, actorId: who.actorId ?? null });
    }
  }
  if (!pin.deals.size && !pin.totals.size) return out;
  const str = (v: number | null) => (v === null ? null : String(v));
  out.snapshot = {
    ...snap,
    companies: snap.companies.map((c) => (pin.totals.has(c.id) && COMPANY_PROPS.totalBudget in c.properties ? { ...c, properties: { ...c.properties, [COMPANY_PROPS.totalBudget]: str(pin.totals.get(c.id)!) } } : c)),
    deals: snap.deals.map((d) => (pin.deals.has(d.id) ? { ...d, properties: { ...d.properties, [DEAL_PROPS.budget]: str(pin.deals.get(d.id)!) } } : d)),
  };
  return out;
}

/** The alert and the Slack message for a change that was just held. */
async function announceHeld(deps: Deps, o: { held: HeldChange; client: Client; deal: ChannelDeal | null; change: HubspotBudgetChange; conflict: BudgetEdit | null; actorId: string | null }) {
  const { client, change, conflict } = o;
  const why = conflict
    ? `It clashes with ${conflict.actorName}'s change scheduled for ${dayWords(conflict.effectiveFrom)}${conflict.channels.find((c) => c.dealId === change.dealId) ? ` (${money(conflict.channels.find((c) => c.dealId === change.dealId)!.after)})` : ""}, so it's held whatever its size: pick which one stands.`
    : `That's a big change for a ${client.sizeBand ?? "medium"} client, so it's held.`;
  const detail = `HubSpot changed ${what(change)}. ${why} Pacing stays on ${amount(change.before)} until someone confirms it or keeps ${amount(change.before)} on Budget changes.`;
  const { alert } = await deps.alerts.open({
    type: HUBSPOT_CHANGE_HELD,
    prefix: BC_PREFIX,
    clientId: client.id,
    channel: o.deal?.channel ?? null,
    accountManager: client.accountManager ?? null,
    title: conflict ? `Conflicts with a scheduled change: ${subjectOf(client, o.deal)}` : `Big HubSpot change waiting: ${subjectOf(client, o.deal)}`,
    detail,
    route: "immediate",
    severity: "high",
    runId: null,
  });
  const m = heldChange(budgetWhere(client, o.deal), { change: `${amount(change.before)} → ${amount(change.after)} (${changeWords(change.before, change.after)})`, by: o.held.changedBy ?? null, why, oldAmount: amount(change.before) });
  await router
    .send(
      deps.outbound,
      { source: "app", test: await deps.testMode(), ref: alert.ref, title: m.title, layout: m.layout, severity: ROUTER_SEVERITY.high, link: budgetChangesLink(), command: `/pacing ${client.name}`, mentions: await mentionTarget(deps, client.accountManager ?? null) },
      { purpose: `Held HubSpot change ${alert.ref} to Slack` },
      { actorId: o.actorId },
    )
    .catch(() => null);
}

async function closeHeldAlert(deps: Deps, client: Client, deal: ChannelDeal | null, reason: string) {
  await deps.alerts.close({ clientId: client.id, channel: deal?.channel ?? null, type: HUBSPOT_CHANGE_HELD, reason }).catch(() => null);
}

/**
 * After the sync has applied the small changes: the rest of the client follows, the Edit budget
 * way, and the AM gets an FYI. `before` is the app as it was before the sync applied them.
 */
export async function followSmallChanges(deps: Deps, applied: HubspotBudgetChange[], before: { clients: Client[]; deals: ChannelDeal[] }, how: string, who: Who = {}) {
  const ids = [...new Set(applied.map((c) => c.clientId))];
  for (const id of ids) {
    const was = before.clients.find((c) => c.id === id);
    const client = await deps.clients.get(id);
    if (!was || !client) continue;
    const changes = applied.filter((c) => c.clientId === id);
    const values = appValuesFor(was, before.deals, changes);
    // What the sync didn't already apply: the total after a channel change, or the channels after a total change.
    const follow = changes.some((c) => c.dealId !== null)
      ? values.total && values.total.after !== null
        ? [{ dealId: null, label: "Monthly budget", before: client.totalBudget ?? null, after: values.total.after }]
        : []
      : values.channels;
    const reason = `${how}: ${changes.map(what).join(", ")}. A small change, applied straight away${follow.length ? (follow[0].dealId === null ? "; the monthly budget moves by the same amount" : "; shared across the channels in proportion") : ""}.`;
    let note = "";
    if (follow.length) {
      const out = await applyAppValues(deps, client, { changes: follow, reason, actor: { id: null, name: "System" }, system: true, respread: changes.flatMap((c) => (c.dealId ? [c.dealId] : [])) });
      if (out.status === "failed") note = ` ${out.message}`;
    } else if (changes.some((c) => c.dealId)) {
      // No total to move, but a channel with dated lines still takes its new amount across its remaining days.
      await applyAppValues(deps, client, { changes: [], reason, actor: { id: null, name: "System" }, system: true, respread: changes.flatMap((c) => (c.dealId ? [c.dealId] : [])) }).catch(() => null);
    }
    await assignSizeBand(deps, id);
    const after = follow.find((f) => f.dealId === null);
    // Settings → Slack → Post small HubSpot changes (Austin, 18 Dec: these might get annoying).
    if (resolveSetting(SLACK_KEYS.smallHubspotChanges, await deps.settingsStore.list()).value === false) continue;
    const test = await deps.testMode();
    const hs = hubspotLink(env.hubspotPortalId(), { companyId: client.hubspotCompanyId ?? null });
    const text = smallChangeApplied({
      test,
      clientName: client.name,
      mention: await mention(deps, client.accountManager ?? null),
      changes: `${changes.map(what).join(", ")} in HubSpot. A small change, so it's applied`,
      follow: after ? `the monthly budget is ${amount(after.before)} → ${amount(after.after)}` : follow.length ? `split across the channels: ${follow.map((f) => `${f.label} ${amount(f.after)}`).join(" · ")}` : null,
      note: note.trim(),
      links: [{ text: "Open in PPC Pacing", url: `${env.appUrl()}/clients/${client.id}` }, ...(hs ? [hs] : [])],
    });
    await router.message(deps.outbound, { text, test, purpose: `HubSpot change applied FYI (${client.name}) to Slack` }, { actorId: who.actorId ?? null }).catch(() => null);
  }
}

/** Ticket #14: the size band follows the client total (Small under $5k, Medium $5k–$20k, Large over $20k). A client with no total keeps its band. */
export async function assignSizeBand(deps: Deps, clientId: string) {
  const c = await deps.clients.get(clientId);
  if (!c) return;
  const band = sizeBandFor(c.totalBudget);
  if (band && band !== c.sizeBand) await deps.clients.setSizeBand(c.id, band);
}

// ---------- Escalation ----------

/** Held changes nobody has decided: the escalation contacts are tagged after 24 hours, then reminded every 3 days. */
export async function escalateHeld(deps: Deps, who: Who = {}): Promise<{ escalated: number; reminded: number }> {
  const now = deps.now();
  const [waiting, clients, deals, alerts] = await Promise.all([deps.budgetEdits.held({ status: "waiting" }), deps.clients.list(), deps.deals.list(), deps.alerts.list({ status: ["open", "known"] })]);
  let escalated = 0;
  let reminded = 0;
  for (const h of waiting) {
    const due = escalationDue(h, now);
    if (!due) continue;
    const client = clients.find((c) => c.id === h.clientId);
    if (!client) continue;
    const deal = h.dealId ? (deals.find((d) => d.id === h.dealId) ?? null) : null;
    const alert = alerts.find((a) => a.type === HUBSPOT_CHANGE_HELD && a.clientId === client.id && a.channel === (deal?.channel ?? null));
    const stamp = now.toISOString();
    const n = due === "remind" ? h.reminders + 1 : 0;
    const saved = await deps.budgetEdits.updateHeld(h.id, due === "escalate" ? { escalatedAt: stamp } : { reminders: n, lastRemindedAt: stamp }, { whileWaiting: true });
    if (!saved) continue;
    if (alert) await deps.alerts.markEscalated(alert.id);
    const waited = Math.floor((now.getTime() - Date.parse(h.createdAt)) / 3_600_000);
    const where = budgetWhere(client, deal);
    const change = `${amount(h.oldValue)} → ${amount(h.newValue)} (${changeWords(h.oldValue, h.newValue)})`;
    const m = heldChangeReminder(where, { escalated: due === "escalate", waitedHours: waited, change, by: h.changedBy ?? null, oldAmount: amount(h.oldValue) });
    const test = await deps.testMode();
    // A reminder is a fresh post: its own reference, so the router doesn't count it as a repeat of the held alert.
    const ref = `${alert?.ref ?? `${BC_PREFIX}-${h.id}`}-${due === "escalate" ? "ESC" : `R${n}`}`;
    await router
      .send(
        deps.outbound,
        { source: "app", test, ref, title: m.title, layout: m.layout, severity: ROUTER_SEVERITY.high, link: budgetChangesLink(), command: `/pacing ${client.name}`, mentions: await mentionTarget(deps, client.accountManager ?? null) },
        { purpose: `${due === "escalate" ? "Escalation" : `Reminder ${n}`} for held HubSpot change to Slack` },
        { actorId: who.actorId ?? null },
      )
      .catch(() => null);
    // Escalation contacts are told privately, not tagged in the channel (Austin, 18 Dec).
    if (due === "escalate") {
      const { ids } = await escalationIds(deps);
      if (ids.length) await router.dm(deps.outbound, { users: ids, text: heldChangeDm(where, { waitedHours: waited, change }), test, purpose: "Escalation of a held HubSpot change: private message" }, { actorId: who.actorId ?? null }).catch(() => null);
    }
    if (due === "escalate") escalated++;
    else reminded++;
  }
  return { escalated, reminded };
}

/** Test mode only: make every waiting change look `hours` older, then run the escalation check (time travel). */
export async function timeTravelHeld(deps: Deps, hours: number, who: Who = {}) {
  const shift = (iso: string | null) => (iso ? new Date(Date.parse(iso) - hours * 3_600_000).toISOString() : null);
  for (const h of await deps.budgetEdits.held({ status: "waiting" })) {
    await deps.budgetEdits.updateHeld(h.id, { createdAt: shift(h.createdAt)!, escalatedAt: shift(h.escalatedAt) ?? undefined, lastRemindedAt: shift(h.lastRemindedAt) ?? undefined }, { whileWaiting: true });
  }
  return escalateHeld(deps, who);
}

// ---------- Confirm and Keep old ----------

const decideBody = z
  .object({
    heldId: z.number().int().positive(),
    action: z.enum(["confirm", "keep"]),
    reason: z.string().max(1000),
    retype: z.string().max(40).optional(),
  })
  .strict();

/** Confirm a held HubSpot change (reason + the new amount typed again), or keep the old value (reason). */
export const decideHeld = guarded("budgets.write", async (req, { user, deps }) => {
  const parsed = decideBody.safeParse(await req.json().catch(() => undefined));
  if (!parsed.success) return jsonResponse({ error: parsed.error.issues[0]?.message ?? "Check the form." }, 400);
  const b = parsed.data;
  const h = (await deps.budgetEdits.held()).find((x) => x.id === b.heldId);
  if (!h || h.status !== "waiting") return jsonResponse({ error: "That change has already been decided. Refresh to see it." }, 409);
  const client = await deps.clients.get(h.clientId);
  if (!client) return jsonResponse({ error: "No such client." }, 404);
  const deals = await deps.deals.list();
  const deal = h.dealId ? (deals.find((d) => d.id === h.dealId) ?? null) : null;
  const errors: Record<string, string> = {};
  if (!b.reason.trim()) errors.reason = "Add a reason.";
  if (b.action === "confirm") {
    const typed = parseAmount(b.retype ?? "");
    if (h.newValue === null) errors.retype = "HubSpot's budget is empty, so there's nothing to confirm. Keep the old value instead.";
    else if (typed === null || !sameMoney(typed, h.newValue)) errors.retype = `Type ${money(h.newValue)} to confirm.`;
  }
  if (Object.keys(errors).length) return jsonResponse({ error: Object.values(errors)[0], errors }, 400);

  const actor = { id: user.id, name: user.name ?? user.email };
  const stamp = deps.now().toISOString();
  const reason = b.reason.trim();
  const label = deal ? channelLabel(deal) : "Monthly budget";
  // Claim it first, so two people can't both decide it.
  const claimed = await deps.budgetEdits.updateHeld(h.id, { status: b.action === "confirm" ? "confirmed" : "kept", resolvedBy: actor.name, reason, resolvedAt: stamp }, { whileWaiting: true });
  if (!claimed) return jsonResponse({ error: "That change has already been decided. Refresh to see it." }, 409);
  const unclaim = () => deps.budgetEdits.updateHeld(h.id, { status: "waiting", resolvedBy: null, reason: null, resolvedAt: null });

  if (b.action === "confirm") {
    const now = deal ? (deal.monthlyBudget ?? null) : (client.totalBudget ?? null);
    const values = appValuesFor(client, deals, [{ dealId: h.dealId, before: now, after: h.newValue }]);
    const changes = [
      ...(values.total && values.total.after !== null ? [{ dealId: null, label: "Monthly budget", before: values.total.before, after: values.total.after }] : []),
      ...values.channels.map((c) => ({ dealId: c.dealId, label: c.label, before: c.before, after: c.after })),
    ];
    const out = await applyAppValues(deps, client, { changes, reason: `Confirmed the HubSpot change ${what({ label, before: h.oldValue, after: h.newValue })}: ${reason}`, actor, system: false, hubspotHolds: { dealId: h.dealId, value: h.newValue } });
    if (out.status === "failed") {
      await unclaim();
      return jsonResponse({ error: out.message, status: out.status }, 502);
    }
    // The change it clashed with no longer applies.
    if (h.conflictEditId) await cancelScheduled(deps, client, h.conflictEditId, `Not applied: the HubSpot change to ${amount(h.newValue)} was confirmed instead`, actor);
    await closeHeldAlert(deps, client, deal, `Confirmed by ${actor.name}: ${reason}`);
    await assignSizeBand(deps, client.id);
    return jsonResponse({ status: "confirmed", message: `Confirmed. ${label} is ${amount(h.newValue)}${values.total && deal ? ` and the monthly budget ${amount(values.total.after)}` : ""} from today. ${out.message}` }, 201);
  }

  // Keep old: HubSpot goes back to the app's value.
  const keep = deal ? (deal.monthlyBudget ?? null) : (client.totalBudget ?? null);
  const back = await writeBackOld(deps, client, { dealId: h.dealId, value: keep, hubspotNow: h.newValue, actorId: user.id });
  if (back.problem) {
    await unclaim();
    return jsonResponse({ error: `HubSpot didn't take ${amount(keep)}, so nothing changed and it's still waiting. ${back.problem}` }, 502);
  }
  const result = back.written ? `HubSpot: set back to ${amount(keep)}` : "Not written to HubSpot (write-back is off)";
  await deps.budgetEdits.save({
    clientId: client.id,
    mode: deal ? "channel" : "client",
    dealId: deal?.id ?? null,
    effectiveFrom: await loadToday(deps),
    status: back.written ? "written" : "not_written",
    reason: `Kept ${amount(keep)} instead of the HubSpot change to ${amount(h.newValue)}: ${reason}`,
    clientApproved: false,
    big: true,
    totalBefore: client.totalBudget ?? null,
    totalAfter: null,
    channels: [],
    lines: null,
    hubspotResult: result,
    error: null,
    actor,
    apply: false,
    expectDeals: [],
    budgetChanges: [],
    lineSets: [],
    log: [{ subject: subjectOf(client, deal), scopeLabel: deal ? "Client Channel Budget" : "Client Total Budget", before: h.newValue, after: keep }],
  });
  await closeHeldAlert(deps, client, deal, `Kept ${amount(keep)} by ${actor.name}: ${reason}`);
  // Austin (PR 48): a reconcile after every HubSpot write.
  if (back.written) await checkAfterWrite(deps, client.id, { actorId: user.id });
  const off = await writeBackOff(deps);
  return jsonResponse({ status: "kept", message: off ? `Kept ${amount(keep)}. Write-back is off, so HubSpot still says ${amount(h.newValue)}; the app won't ask again unless HubSpot changes.` : `Kept ${amount(keep)}. HubSpot is set back and reads back ${amount(keep)}.` }, 201);
});

async function cancelScheduled(deps: Deps, client: Client, editId: number, why: string, actor: { id: string; name: string }) {
  const e = await deps.budgetEdits.get(editId);
  if (!e || e.status !== "scheduled") return;
  await deps.budgetEdits.save({
    editId: e.id,
    clientId: client.id,
    mode: e.mode,
    dealId: e.dealId,
    effectiveFrom: e.effectiveFrom,
    status: "cancelled",
    reason: e.reason,
    clientApproved: e.clientApproved,
    big: e.big,
    totalBefore: e.totalBefore,
    totalAfter: e.totalAfter,
    channels: e.channels,
    lines: e.lines,
    hubspotResult: why,
    error: null,
    actor,
    apply: false,
    expectDeals: [],
    budgetChanges: [],
    lineSets: [],
    log: [{ subject: client.name, scopeLabel: "Scheduled budget change", before: `${e.channels.map((c) => `${c.label} ${money(c.after)}`).join(", ") || `Monthly budget ${amount(e.totalAfter)}`} scheduled for ${dayWords(e.effectiveFrom)}`, after: why }],
  });
}
