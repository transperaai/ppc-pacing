import { z } from "zod";
import {
  cents,
  linesForEdit,
  money,
  planEdit,
  respreadLines,
  sameMoney,
  toStored,
  type EditContext,
  type EditLine,
  type EditPlan,
} from "@/lib/budget-edit";
import { clientView, agencyToday } from "@/lib/client-state";
import { CHANNEL_LABELS, type ChannelDeal, type Client } from "@/lib/clients";
import { COMPANY_PROPS, DEAL_PROPS, parseMoney } from "@/lib/hubspot/fields";
import type { Snapshot } from "@/lib/hubspot/reconcile";
import { monthOf, pace } from "@/lib/pacing";
import { channelShape } from "@/lib/pacing-view";
import { SPLIT_LOCKED_KEY, WRITE_BACK_OFF_KEY } from "@/lib/settings/catalogue";
import { resolveSetting } from "@/lib/settings/resolve";
import { addDays } from "@/lib/windsor-load";
import { hubspot } from "../connectors";
import { StaleBudget, type BudgetEdit, type Deps, type HeldChange, type SaveBudgetEdit } from "../deps";
import { guarded, jsonResponse } from "../guard";
import { linesOf } from "../pacing";
import { loadToday } from "../windsor/daily-load";
import { checkMismatches } from "./mismatch";
import { checkAfterWrite } from "./reconcile";

// Edit budget (ticket #13; F-06, F-09, F-10; AC-15). A save goes:
// 1. A channel with a big HubSpot change waiting (F-07) can't be edited until it's decided.
// 2. The rules (src/lib/budget-edit.ts): reason, the retyped amount, "client approved" for
//    big changes, channels add up, dated lines valid.
// 3. Stale-form check: HubSpot's values and the app's must still be what the form opened
//    with. If either changed, nothing is saved and the new value is shown.
// 4. A change starting on a later day waits (Scheduled) and is written on that day.
// 5. Write-back off: saved in the app only, "not written to HubSpot".
//    Write-back on: Client Channel Budget and Client Total Budget are written, then read
//    back. Only when both read back right does the app take the new budget; otherwise the
//    save is logged as failed, an out-of-sync alert opens, and pacing keeps the last
//    confirmed value until Retry.
// Every save is logged on Change log with who, when, old, new, why and the HubSpot result.
// The app's own writes are marked, so the HubSpot sync doesn't take them for a new change.

export const OUT_OF_SYNC = "out_of_sync";
/** How long the sync treats a value the app is writing as its own echo. */
const ECHO_WINDOW_MS = 10 * 60 * 1000;

type Who = { actorId?: string | null };

const label = (d: ChannelDeal) => (d.channel ? CHANNEL_LABELS[d.channel] : d.dealName);
const dayWords = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });
const linesText = (ls: { start: string; end: string; amount: number }[]) =>
  ls.map((l) => `${Number(l.start.slice(8))}–${Number(l.end.slice(8))} ${dayWords(l.end).split(" ")[1]} ${money(l.amount)}`).join(", ");

export const writeBackOff = async (deps: Deps) => resolveSetting(WRITE_BACK_OFF_KEY, await deps.settingsStore.list()).value === true;

/** Everything the pop-up and a save need for one client. */
export type EditWorld = {
  client: Client;
  deals: (ChannelDeal & { label: string })[];
  ctx: EditContext;
  held: HeldChange[];
  writeBackOff: boolean;
  monthLabel: string;
  /** Who last changed each channel's budget this month, so a stale-form message can say where the change came from. */
  lastSource: Map<string, "hubspot" | "app">;
};

export async function editWorld(deps: Deps, client: Client, today?: string): Promise<EditWorld> {
  const day = today ?? (await loadToday(deps));
  const m = monthOf(day);
  const [deals, links, stored, changes, lineRows, spendRows, held, off] = await Promise.all([
    deps.deals.list(),
    deps.linkedAccounts.list(),
    deps.settingsStore.list(),
    deps.budgetChanges.list(m.start),
    deps.budgetEdits.lines(m.start),
    deps.metrics.dailySpend(m.start, client.id),
    deps.budgetEdits.held({ status: "waiting" }),
    writeBackOff(deps),
  ]);
  const v = clientView(client, deals, agencyToday(deps.now()), new Set(links.map((l) => l.dealId)));
  const live = v.liveLines.filter((d) => d.channel).sort((a, b) => (b.monthlyBudget ?? 0) - (a.monthlyBudget ?? 0));
  const editDeals = live.map((d) => {
    const lines = linesOf(lineRows, d.id);
    const spend: Record<string, number> = {};
    for (const r of spendRows) if (r.clientId === client.id && r.channel === d.channel && r.date < day) spend[r.date] = r.spend;
    // The plan so far, day by day, as the pacing engine has it (so "planned before today" matches the board to the cent).
    const p = pace({ ...channelShape(day, d.monthlyBudget, changes.filter((x) => x.dealId === d.id), lines), spend, through: null });
    const cum = new Map(p.points.map((pt) => [pt.date, pt.plan]));
    return {
      ...d,
      label: label(d),
      edit: {
        id: d.id,
        label: label(d),
        budget: d.monthlyBudget,
        lines: linesForEdit({ monthStart: m.start, monthEnd: m.end, today: day, budget: d.monthlyBudget ?? 0, stored: lines?.lines ?? null, planTo: (x) => cum.get(x) ?? 0 }),
      },
    };
  });
  const splitLocked = resolveSetting(SPLIT_LOCKED_KEY, stored, { clientId: client.id, sizeBand: client.sizeBand }).value === true;
  const lastSource = new Map<string, "hubspot" | "app">();
  for (const c of [...changes].sort((a, b) => (a.recordedAt ?? "").localeCompare(b.recordedAt ?? ""))) lastSource.set(c.dealId, c.source);
  return {
    client,
    lastSource,
    deals: editDeals.map(({ edit: _, ...d }) => d),
    ctx: {
      sizeBand: client.sizeBand,
      total: client.totalBudget ?? null,
      splitLocked,
      deals: editDeals.map((d) => d.edit),
      today: day,
      monthStart: m.start,
      monthEnd: m.end,
      lastStart: monthOf(addDays(m.end, 1)).end,
    },
    held: held.filter((h) => h.clientId === client.id),
    writeBackOff: off,
    monthLabel: new Date(`${m.start}T00:00:00Z`).toLocaleDateString("en-AU", { month: "long", timeZone: "UTC" }),
  };
}

// ---------- HubSpot ----------

type HsValues = { total: number | null; deals: Record<string, number | null> };

/** Read the client's Client Total Budget and its deals' Client Channel Budgets from HubSpot. */
export async function readHubspotBudgets(deps: Deps, client: Client, deals: ChannelDeal[], who: Who): Promise<HsValues> {
  const out: HsValues = { total: null, deals: {} };
  if (client.hubspotCompanyId) {
    const res = await hubspot.batchRead(deps.outbound, { object: "companies", ids: [client.hubspotCompanyId], properties: [COMPANY_PROPS.totalBudget] }, who);
    if (res.status !== 200) throw new Error(`HubSpot answered ${res.status} to reading the company.`);
    const co = ((res.body as { results?: { id: string; properties: Record<string, string | null> }[] }).results ?? [])[0];
    out.total = co ? parseMoney(co.properties[COMPANY_PROPS.totalBudget]) : null;
  }
  const ids = deals.map((d) => d.hubspotDealId).filter((x): x is string => !!x);
  if (ids.length) {
    const res = await hubspot.batchRead(deps.outbound, { object: "deals", ids, properties: [DEAL_PROPS.budget] }, who);
    if (res.status !== 200) throw new Error(`HubSpot answered ${res.status} to reading the deals.`);
    const got = (res.body as { results?: { id: string; properties: Record<string, string | null> }[] }).results ?? [];
    for (const d of deals) {
      const hit = got.find((g) => g.id === d.hubspotDealId);
      out.deals[d.id] = hit ? parseMoney(hit.properties[DEAL_PROPS.budget]) : null;
    }
  }
  return out;
}

const hsError = (body: unknown) => {
  const m = (body as { message?: string } | null)?.message;
  return typeof m === "string" && m ? m : "no reason given";
};

/** Write the changed budgets, then read them back. Returns why it didn't take, or null when HubSpot now holds every new value. */
async function writeAndReadBack(deps: Deps, w: EditWorld, plan: Pick<EditPlan, "changes">, who: Who): Promise<string | null> {
  const { client } = w;
  for (const c of plan.changes) {
    if (c.dealId === null) {
      if (!client.hubspotCompanyId) return `${client.name} has no HubSpot company to write the Client Total Budget to.`;
      const res = await hubspot.saveClientTotal(deps.outbound, { companyId: client.hubspotCompanyId, name: client.name, amount: c.after }, who);
      if (res.status !== 200) return `HubSpot refused the Client Total Budget (${res.status}): ${hsError(res.body)}`;
    } else {
      const d = w.deals.find((x) => x.id === c.dealId)!;
      if (!d.hubspotDealId) return `${d.label} has no HubSpot deal to write to.`;
      const res = await hubspot.saveChannelBudget(deps.outbound, { dealId: d.hubspotDealId, dealName: d.dealName, amount: c.after }, who);
      if (res.status !== 200) return `HubSpot refused the ${d.label} Client Channel Budget (${res.status}): ${hsError(res.body)}`;
    }
  }
  let back: HsValues;
  try {
    back = await readHubspotBudgets(deps, client, w.deals, who);
  } catch (e) {
    return `The values were sent but couldn't be read back: ${e instanceof Error ? e.message : String(e)}`;
  }
  for (const c of plan.changes) {
    const now = c.dealId === null ? back.total : back.deals[c.dealId];
    const what = c.dealId === null ? "Client Total Budget" : `${w.deals.find((x) => x.id === c.dealId)!.label} Client Channel Budget`;
    if (!sameMoney(now, c.after) || now === null) return `HubSpot's ${what} reads back as ${now === null ? "empty" : money(now)}, not ${money(c.after)}.`;
  }
  return null;
}

// ---------- Saving ----------

type Base = { total: number | null; deals: { dealId: string; budget: number | null }[] };

/** The change-log lines for a save. */
function logLines(w: EditWorld, plan: EditPlan, lineSets: SaveBudgetEdit["lineSets"]): SaveBudgetEdit["log"] {
  const out: SaveBudgetEdit["log"] = [];
  for (const c of plan.changes) {
    if (c.dealId === null) out.push({ subject: w.client.name, scopeLabel: "Client Total Budget", before: c.before, after: c.after });
    else out.push({ subject: `${w.client.name} · ${c.label}`, scopeLabel: "Client Channel Budget", before: c.before, after: c.after });
  }
  for (const s of lineSets) {
    const d = w.ctx.deals.find((x) => x.id === s.dealId)!;
    const after = s.lines.length ? s.lines : [{ start: w.ctx.monthStart, end: w.ctx.monthEnd, amount: plan.changes.find((c) => c.dealId === d.id)?.after ?? d.budget ?? 0 }];
    // One whole-month line before and after says no more than the Client Channel Budget row.
    if (d.lines.length <= 1 && after.length <= 1 && plan.changes.some((c) => c.dealId === d.id)) continue;
    out.push({ subject: `${w.client.name} · ${d.label}`, scopeLabel: "Budget lines", before: linesText(d.lines), after: linesText(after) });
  }
  return out;
}

/** What a save does to the app's budgets: budget changes from its day, or each dated channel's new lines. */
function appChanges(w: EditWorld, plan: EditPlan, startsOn: string) {
  const month = w.ctx.monthStart;
  const lineSets: SaveBudgetEdit["lineSets"] = plan.lineSets.map((s) => ({ dealId: s.dealId, month, lines: s.lines ? toStored(s.lines, w.ctx.today) : [] }));
  const budgetChanges = plan.changes
    .filter((c) => c.dealId !== null)
    .map((c) => ({ dealId: c.dealId!, effectiveFrom: startsOn, monthlyBudget: c.after, previousBudget: c.before }));
  return { lineSets, budgetChanges };
}

type Outcome = { status: BudgetEdit["status"]; editId: number; message: string; error?: string };

/**
 * Do a planned save: write HubSpot (unless write-back is off) and read it back, then save
 * in the app. Used by a new save, Retry and a scheduled change on its day.
 */
async function commit(deps: Deps, o: Parameters<typeof commitSave>[1]): Promise<Outcome> {
  const out = await commitSave(deps, o);
  if (out.status === "written" || out.status === "failed") {
    // Austin (PR 48): a reconcile after every HubSpot write, so a write can't fail silently.
    // It compares all of this client's budgets and stages with HubSpot, opens an out-of-sync
    // alert for anything that doesn't match and closes the ones that match again. It also
    // runs the budget mismatch check (ticket #15, F-08).
    const { run, drift } = await checkAfterWrite(deps, o.w.client.id, { actorId: o.actor.id });
    if (!run || run.result === "failed") {
      out.message += " The check against HubSpot after the save couldn't run; see Runs on System health.";
    } else if (out.status === "written" && drift.length) {
      out.message = "Saved and written to HubSpot, but the check after the save found the app and HubSpot still differ. See Things need attention.";
    }
  } else {
    // Ticket #15 (F-08): the client total and its channels may now add up, or stop adding up.
    await checkMismatches(deps, { clientIds: [o.w.client.id] });
  }
  return out;
}

async function commitSave(
  deps: Deps,
  o: { w: EditWorld; plan: EditPlan; mode: "client" | "channel"; dealId: string | null; reason: string; clientApproved: boolean; actor: { id: string | null; name: string }; system?: boolean; editId?: number; base: Base; hsSeen: HsValues | null; lines: unknown },
): Promise<Outcome> {
  const { w, plan } = o;
  const who = { actorId: o.actor.id };
  const startsOn = plan.startsOn;
  const { lineSets, budgetChanges } = appChanges(w, plan, startsOn);
  const totalChanged = plan.changes.some((c) => c.dealId === null);
  const common = {
    editId: o.editId,
    clientId: w.client.id,
    mode: o.mode,
    dealId: o.dealId,
    effectiveFrom: startsOn,
    reason: o.reason,
    clientApproved: o.clientApproved,
    big: plan.big,
    totalBefore: plan.totalBefore,
    totalAfter: totalChanged ? plan.totalAfter : null,
    channels: plan.changes.filter((c) => c.dealId !== null).map((c) => ({ dealId: c.dealId!, label: c.label, before: c.before, after: c.after })),
    lines: o.lines,
    actor: o.actor,
    system: o.system,
    expectTotal: o.base.total,
    expectDeals: o.base.deals,
    log: logLines(w, plan, lineSets),
  };

  const markFor = (kind: "writing" | "local", editId: number | null) =>
    plan.changes.flatMap((c) => {
      const d = c.dealId ? w.deals.find((x) => x.id === c.dealId) : null;
      const objectId = c.dealId ? d?.hubspotDealId : w.client.hubspotCompanyId;
      if (!objectId) return [];
      const seen = o.hsSeen ? (c.dealId ? o.hsSeen.deals[c.dealId] : o.hsSeen.total) : c.before;
      // HubSpot already holds the app's new value (a confirmed HubSpot change): nothing to keep apart.
      if (kind === "local" && sameMoney(seen ?? null, c.after)) return [];
      return [{ kind, objectType: c.dealId ? ("deal" as const) : ("company" as const), objectId, appValue: c.after, hubspotValue: seen ?? null, clientId: w.client.id, dealId: c.dealId, editId }];
    });
  const replaceMarks = async (objectIds: string[]) => {
    const old = (await deps.budgetEdits.marks()).filter((m) => objectIds.includes(m.objectId));
    await deps.budgetEdits.removeMarks(old.map((m) => m.id));
  };
  const touched = plan.changes.map((c) => (c.dealId ? w.deals.find((x) => x.id === c.dealId)?.hubspotDealId : w.client.hubspotCompanyId)).filter((x): x is string => !!x);

  const nothingToWrite = plan.changes.length === 0;
  if (w.writeBackOff || nothingToWrite) {
    const result = nothingToWrite ? "Nothing to write to HubSpot (dated lines only; HubSpot keeps the monthly total)" : "Not written to HubSpot (write-back is off)";
    const editId = await deps.budgetEdits.save({ ...common, status: "not_written", apply: true, budgetChanges, lineSets, hubspotResult: result, error: null });
    if (!nothingToWrite) {
      // HubSpot still holds its own value; the app keeps its own while HubSpot does (no echo, no revert).
      await replaceMarks(touched);
      await deps.budgetEdits.addMarks(markFor("local", editId));
    }
    return { status: "not_written", editId, message: nothingToWrite ? "Saved. HubSpot keeps the monthly total, which hasn't changed." : "Saved in the app. Not written to HubSpot: write-back is off." };
  }

  const markIds = await deps.budgetEdits.addMarks(markFor("writing", o.editId ?? null));
  let problem: string | null;
  try {
    problem = await writeAndReadBack(deps, w, plan, who);
  } catch (e) {
    problem = `HubSpot couldn't be reached: ${e instanceof Error ? e.message : String(e)}`;
  }
  try {
    if (problem) {
      const editId = await deps.budgetEdits.save({ ...common, status: "failed", apply: false, budgetChanges: [], lineSets: [], hubspotResult: "HubSpot write failed", error: problem });
      const firstDeal = plan.changes.find((c) => c.dealId)?.dealId;
      const ch = firstDeal ? (w.deals.find((d) => d.id === firstDeal)?.channel ?? null) : null;
      await deps.alerts.open({
        type: OUT_OF_SYNC,
        prefix: "OS",
        clientId: w.client.id,
        channel: ch,
        accountManager: w.client.accountManager ?? null,
        title: "HubSpot didn't save the last budget change",
        detail: `${problem} Pacing keeps using ${plan.changes.map((c) => `${c.label} ${money(c.before ?? 0)}`).join(", ")} until it's written. Press Retry on the client page or Budget changes.`,
        runId: null,
      });
      return { status: "failed", editId, message: "HubSpot didn't save it, so pacing keeps the old budget. Press Retry once it's sorted.", error: problem };
    }
    const editId = await deps.budgetEdits.save({ ...common, status: "written", apply: true, budgetChanges, lineSets, hubspotResult: "HubSpot: written", error: null });
    await replaceMarks(touched);
    await deps.alerts.close({ clientId: w.client.id, channel: null, type: OUT_OF_SYNC, reason: "Budget written to HubSpot" }).catch(() => null);
    for (const c of new Set(w.deals.map((d) => d.channel))) await deps.alerts.close({ clientId: w.client.id, channel: c, type: OUT_OF_SYNC, reason: "Budget written to HubSpot" }).catch(() => null);
    return { status: "written", editId, message: "Saved and written to HubSpot. Both values read back." };
  } finally {
    await deps.budgetEdits.removeMarks(markIds);
  }
}

// ---------- Ticket #14: HubSpot changes the app applies ----------

/**
 * Apply budget values the app works out itself (ticket #14): the monthly budget that follows a
 * HubSpot channel change, the channels that share a HubSpot monthly change, or a big HubSpot
 * change someone confirmed. Goes through the same save as Edit budget: written to HubSpot (unless
 * write-back is off) and read back, logged, then the reconcile. Channels with dated lines take
 * the change across their remaining days.
 */
export async function applyAppValues(
  deps: Deps,
  client: Client,
  o: {
    changes: { dealId: string | null; label: string; before: number | null; after: number }[];
    reason: string;
    actor: { id: string | null; name: string };
    system: boolean;
    respread?: string[];
    /** What HubSpot holds now, where it isn't the change's `before` (a confirmed HubSpot change already holds its new value). */
    hubspotHolds?: { dealId: string | null; value: number | null };
  },
): Promise<Outcome> {
  const w = await editWorld(deps, client);
  const today = w.ctx.today;
  const lineSets: EditPlan["lineSets"] = [];
  for (const c of o.changes) {
    if (!c.dealId) continue;
    const d = w.ctx.deals.find((x) => x.id === c.dealId);
    if (d && d.lines.length > 1) lineSets.push({ dealId: d.id, lines: respreadLines(d.lines, c.after, today) });
  }
  // A channel HubSpot already changed (the sync applied it) whose dated lines still add up to the old amount.
  for (const dealId of o.respread ?? []) {
    const d = w.ctx.deals.find((x) => x.id === dealId);
    if (d && d.lines.length > 1 && !lineSets.some((x) => x.dealId === dealId)) lineSets.push({ dealId, lines: respreadLines(d.lines, d.budget ?? 0, today) });
  }
  const total = o.changes.find((c) => c.dealId === null);
  const plan: EditPlan = {
    changes: o.changes.map((c) => ({ ...c, big: false })),
    totalBefore: client.totalBudget ?? null,
    totalAfter: total ? total.after : (client.totalBudget ?? 0),
    retypeAmount: 0,
    big: false,
    needsApproval: false,
    startsOn: today,
    lineSets,
    errors: {},
  };
  const base: Base = { total: client.totalBudget ?? null, deals: w.deals.map((d) => ({ dealId: d.id, budget: d.monthlyBudget })) };
  const channelOnly = o.changes.length === 1 && o.changes[0].dealId !== null;
  let hsSeen: HsValues | null = null;
  if (o.hubspotHolds) {
    const held = o.hubspotHolds;
    hsSeen = { total: total ? total.before : (client.totalBudget ?? null), deals: Object.fromEntries(o.changes.flatMap((c) => (c.dealId ? [[c.dealId, c.before]] : []))) };
    if (held.dealId) hsSeen.deals[held.dealId] = held.value;
    else hsSeen.total = held.value;
  }
  return commit(deps, { w, plan, mode: channelOnly ? "channel" : "client", dealId: channelOnly ? o.changes[0].dealId : null, reason: o.reason, clientApproved: false, actor: o.actor, system: o.system, base, hsSeen, lines: null });
}

/**
 * Keep the old value of a held HubSpot change (ticket #14): write it back to HubSpot and read it
 * back, marked as the app's own so the sync doesn't take it for a new change (no echo loop). With
 * write-back off the app keeps its value and HubSpot keeps the new one, marked so it isn't asked again.
 * Returns why it didn't take, or null.
 */
export async function writeBackOld(
  deps: Deps,
  client: Client,
  o: { dealId: string | null; value: number | null; hubspotNow: number | null; actorId: string | null },
): Promise<{ problem: string | null; written: boolean }> {
  const w = await editWorld(deps, client);
  const d = o.dealId ? w.deals.find((x) => x.id === o.dealId) : null;
  const objectId = o.dealId ? d?.hubspotDealId : client.hubspotCompanyId;
  if (!objectId) return { problem: "There's no HubSpot record to write to.", written: false };
  const objectType = o.dealId ? ("deal" as const) : ("company" as const);
  if (w.writeBackOff) {
    const old = (await deps.budgetEdits.marks()).filter((m) => m.objectId === objectId);
    await deps.budgetEdits.removeMarks(old.map((m) => m.id));
    await deps.budgetEdits.addMarks([{ kind: "local", objectType, objectId, appValue: o.value, hubspotValue: o.hubspotNow, clientId: client.id, dealId: o.dealId, editId: null }]);
    return { problem: null, written: false };
  }
  if (o.value === null) return { problem: "There's no old amount to write back.", written: false };
  const markIds = await deps.budgetEdits.addMarks([{ kind: "writing", objectType, objectId, appValue: o.value, hubspotValue: o.hubspotNow, clientId: client.id, dealId: o.dealId, editId: null }]);
  try {
    const problem = await writeAndReadBack(deps, w, { changes: [{ dealId: o.dealId, label: d?.label ?? "Monthly budget", before: o.hubspotNow, after: o.value, big: false }] }, { actorId: o.actorId });
    return { problem, written: !problem };
  } catch (e) {
    return { problem: `HubSpot couldn't be reached: ${e instanceof Error ? e.message : String(e)}`, written: false };
  } finally {
    await deps.budgetEdits.removeMarks(markIds);
  }
}

// ---------- The endpoints ----------

const money0 = z.number().finite().nonnegative();
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const editBody = z
  .object({
    clientId: z.string().min(1),
    mode: z.enum(["client", "channel"]),
    total: money0.nullable().optional(),
    channels: z.array(z.object({ dealId: z.string(), amount: money0.nullable() }).strict()).optional(),
    dealId: z.string().optional(),
    lines: z.array(z.object({ start: day, end: day, amount: money0, plannedBefore: money0, name: z.string().nullable().optional() }).strict()).max(31).optional(),
    startsOn: day.optional(),
    reason: z.string().max(1000),
    retype: z.string().max(40),
    clientApproved: z.boolean(),
    base: z.object({ total: z.number().nullable(), deals: z.array(z.object({ dealId: z.string(), budget: z.number().nullable() }).strict()) }).strict(),
  })
  .strict();

type StaleItem = { label: string; was: number | null; now: number | null; where: "hubspot" | "app" };

function staleMessage(items: StaleItem[]) {
  // Name the channel first: the monthly budget usually moved because a channel did.
  const first = items.find((x) => !/monthly budget|Client Total/i.test(x.label)) ?? items[0];
  const where = first.where === "hubspot" ? "in HubSpot" : "in the app (someone else saved)";
  return `${first.label} changed to ${first.now === null ? "empty" : money(first.now)} ${where} while you were editing. Nothing was saved. Close and open Edit budget again to start from the new value.`;
}

/** Save an Edit budget form (F-06, F-10). */
export const saveBudgetEdit = guarded("budgets.write", async (req, { user, deps }) => {
  const parsed = editBody.safeParse(await req.json().catch(() => undefined));
  if (!parsed.success) return jsonResponse({ error: parsed.error.issues[0]?.message ?? "Check the form." }, 400);
  const b = parsed.data;
  const client = await deps.clients.get(b.clientId);
  if (!client) return jsonResponse({ error: "No such client." }, 404);
  const w = await editWorld(deps, client);
  const actor = { id: user.id, name: user.name ?? user.email };
  const who = { actorId: user.id };

  // One change at a time: a channel with a big HubSpot change waiting can't be edited (F-07).
  const touches = b.mode === "channel" ? [b.dealId] : w.deals.map((d) => d.id);
  const held = w.held.find((h) => h.field === "total" || touches.includes(h.dealId ?? ""));
  if (held) return jsonResponse({ error: "A big HubSpot change to this budget is waiting on Budget changes. Confirm it or keep the old value first.", held: true }, 409);

  const plan = planEdit(w.ctx, {
    mode: b.mode,
    total: b.total ?? null,
    channels: Object.fromEntries((b.channels ?? []).map((c) => [c.dealId, c.amount])),
    dealId: b.dealId,
    lines: b.lines as EditLine[] | undefined,
    startsOn: b.mode === "client" ? (b.startsOn ?? w.ctx.today) : w.ctx.today,
    reason: b.reason,
    retype: b.retype,
    clientApproved: b.clientApproved,
  });

  // Stale-form check, the app's side: what the form opened with must still be what the app has.
  const stale: StaleItem[] = [];
  const labelOf = (dealId: string | null) => (dealId ? `The ${w.deals.find((d) => d.id === dealId)?.label ?? "channel"} budget` : "The monthly budget");
  if (!sameMoney(b.base.total, client.totalBudget) || (b.base.total === null) !== (client.totalBudget == null)) stale.push({ label: labelOf(null), was: b.base.total, now: client.totalBudget ?? null, where: "app" });
  for (const x of b.base.deals) {
    const d = w.deals.find((y) => y.id === x.dealId);
    // A HubSpot change the sync already took in shows here too: say it came from HubSpot.
    if (d && !sameMoney(x.budget, d.monthlyBudget)) stale.push({ label: labelOf(d.id), was: x.budget, now: d.monthlyBudget, where: w.lastSource.get(d.id) === "hubspot" ? "hubspot" : "app" });
  }
  if (stale.length) return jsonResponse({ error: staleMessage(stale), stale }, 409);

  const errors = Object.entries(plan.errors);
  if (errors.length) return jsonResponse({ error: errors[0][1], errors: plan.errors }, 400);

  // Stale-form check, HubSpot's side. With a value the app holds while write-back is off, HubSpot is expected to still say what it said then.
  let hsSeen: HsValues | null = null;
  try {
    hsSeen = await readHubspotBudgets(deps, client, w.deals, who);
  } catch (e) {
    if (!w.writeBackOff) return jsonResponse({ error: `HubSpot couldn't be read, so nothing was saved. Try again in a minute. (${e instanceof Error ? e.message : String(e)})` }, 502);
  }
  if (hsSeen) {
    const marks = (await deps.budgetEdits.marks()).filter((m) => m.kind === "local");
    const expected = (objectId: string | null | undefined, app: number | null) => marks.find((m) => m.objectId === objectId)?.hubspotValue ?? app;
    const hsStale: StaleItem[] = [];
    if (client.hubspotCompanyId && !sameMoney(hsSeen.total, expected(client.hubspotCompanyId, b.base.total))) hsStale.push({ label: "Client Total Budget", was: b.base.total, now: hsSeen.total, where: "hubspot" });
    // Only the channels this save writes matter. A channel with a held change differs from HubSpot on purpose.
    for (const x of b.base.deals) {
      if (!touches.includes(x.dealId) || w.held.some((h) => h.dealId === x.dealId)) continue;
      const d = w.deals.find((y) => y.id === x.dealId);
      if (d?.hubspotDealId && x.dealId in hsSeen.deals && !sameMoney(hsSeen.deals[x.dealId], expected(d.hubspotDealId, x.budget))) {
        hsStale.push({ label: `The ${d.label} budget`, was: x.budget, now: hsSeen.deals[x.dealId], where: "hubspot" });
      }
    }
    if (hsStale.length) return jsonResponse({ error: staleMessage(hsStale), stale: hsStale }, 409);
  }

  const base: Base = { total: b.base.total, deals: b.base.deals };
  const lines = b.mode === "channel" ? (plan.lineSets[0]?.lines ?? null) : null;

  // A change starting on a later day waits for that day.
  if (b.mode === "client" && plan.startsOn > w.ctx.today) {
    const when = dayWords(plan.startsOn);
    const editId = await deps.budgetEdits.save({
      clientId: client.id,
      mode: b.mode,
      dealId: null,
      effectiveFrom: plan.startsOn,
      status: "scheduled",
      reason: b.reason.trim(),
      clientApproved: b.clientApproved,
      big: plan.big,
      totalBefore: plan.totalBefore,
      totalAfter: plan.changes.some((c) => c.dealId === null) ? plan.totalAfter : null,
      channels: plan.changes.filter((c) => c.dealId !== null).map((c) => ({ dealId: c.dealId!, label: c.label, before: c.before, after: c.after })),
      lines: null,
      hubspotResult: w.writeBackOff ? `Scheduled for ${when} (write-back is off)` : `Scheduled: written to HubSpot on ${when}`,
      error: null,
      actor,
      apply: false,
      expectTotal: base.total,
      expectDeals: base.deals,
      budgetChanges: [],
      lineSets: [],
      log: logLines(w, plan, []),
    });
    return jsonResponse({ status: "scheduled", editId, message: `Scheduled for ${when}. Listed on Budget changes until then.` }, 201);
  }

  try {
    const out = await commit(deps, { w, plan, mode: b.mode, dealId: b.mode === "channel" ? (b.dealId ?? null) : null, reason: b.reason.trim(), clientApproved: b.clientApproved, actor, base, hsSeen, lines });
    return jsonResponse(out, 201);
  } catch (e) {
    if (e instanceof StaleBudget) return jsonResponse({ error: staleMessage(e.now.map((x) => ({ label: labelOf(x.dealId ?? null), was: null, now: x.now, where: "app" as const }))), stale: e.now }, 409);
    throw e;
  }
});

/** Re-plan a saved edit against the app as it is now (Retry, or a scheduled change on its day). */
function replan(w: EditWorld, e: BudgetEdit, today: string): EditPlan {
  const changes = [
    ...(e.totalAfter !== null ? [{ dealId: null, label: "Monthly budget", before: e.totalBefore, after: e.totalAfter, big: e.big }] : []),
    ...e.channels.map((c) => ({ dealId: c.dealId, label: c.label, before: c.before, after: c.after, big: e.big })),
  ];
  let lineSets: EditPlan["lineSets"] = [];
  if (e.mode === "channel" && e.dealId) {
    lineSets = [{ dealId: e.dealId, lines: (e.lines as EditLine[] | null) ?? null }];
  } else {
    // Channels with dated lines take the change across their remaining days, worked out on the day it applies.
    for (const c of e.channels) {
      const d = w.ctx.deals.find((x) => x.id === c.dealId);
      if (d && d.lines.length > 1) lineSets.push({ dealId: d.id, lines: respreadLines(d.lines, c.after, today) });
    }
  }
  return {
    changes,
    totalBefore: e.totalBefore,
    totalAfter: e.totalAfter ?? w.ctx.total ?? 0,
    retypeAmount: 0,
    big: e.big,
    needsApproval: false,
    startsOn: e.effectiveFrom > today ? e.effectiveFrom : today,
    lineSets,
    errors: {},
  };
}

const retryBody = z.object({ editId: z.number().int().positive() }).strict();

/** Retry a save HubSpot refused (F-09): write it again and read it back. */
export const retryBudgetEdit = guarded("budgets.write", async (req, { user, deps }) => {
  const parsed = retryBody.safeParse(await req.json().catch(() => undefined));
  if (!parsed.success) return jsonResponse({ error: "Choose a save to retry." }, 400);
  const e = await deps.budgetEdits.get(parsed.data.editId);
  if (!e || e.status !== "failed") return jsonResponse({ error: "That save isn't waiting for a retry." }, 404);
  const client = await deps.clients.get(e.clientId);
  if (!client) return jsonResponse({ error: "No such client." }, 404);
  const w = await editWorld(deps, client);
  if (w.writeBackOff) return jsonResponse({ error: "HubSpot write-back is off, so there's nothing to retry. Switch it on in Settings first." }, 409);
  const base: Base = { total: e.totalAfter !== null ? e.totalBefore : (client.totalBudget ?? null), deals: e.channels.map((c) => ({ dealId: c.dealId, budget: c.before })) };
  if (!sameMoney(base.total, client.totalBudget) || base.deals.some((x) => !sameMoney(x.budget, w.deals.find((d) => d.id === x.dealId)?.monthlyBudget))) {
    return jsonResponse({ error: "The budget has changed in the app since this save failed, so it can't be retried. Make the change again in Edit budget." }, 409);
  }
  const plan = replan(w, e, w.ctx.today);
  try {
    const out = await commit(deps, { w, plan, mode: e.mode, dealId: e.dealId, reason: e.reason, clientApproved: e.clientApproved, actor: { id: user.id, name: user.name ?? user.email }, editId: e.id, base, hsSeen: null, lines: e.lines });
    return jsonResponse(out, out.status === "written" ? 201 : 502);
  } catch (err) {
    if (err instanceof StaleBudget) return jsonResponse({ error: "The budget changed in the app, so it can't be retried. Make the change again in Edit budget." }, 409);
    throw err;
  }
});

/**
 * Scheduled changes due today (run with the HubSpot check, every 15 minutes): each is
 * written to HubSpot (unless write-back is off) and applied, as System. One whose budget
 * has changed since it was scheduled is cancelled and logged, never forced through.
 */
export async function applyDueEdits(deps: Deps, day?: string): Promise<{ applied: number; cancelled: number; failed: number }> {
  const today = day ?? (await loadToday(deps));
  const due = (await deps.budgetEdits.list({ statuses: ["scheduled"] })).filter((e) => e.effectiveFrom <= today).reverse();
  let applied = 0;
  let cancelled = 0;
  let failed = 0;
  for (const e of due) {
    const client = await deps.clients.get(e.clientId);
    if (!client) continue;
    const w = await editWorld(deps, client, today);
    const base: Base = { total: e.totalAfter !== null ? e.totalBefore : (client.totalBudget ?? null), deals: e.channels.map((c) => ({ dealId: c.dealId, budget: c.before })) };
    const actor = { id: e.actorId, name: e.actorName };
    const changedSince = !sameMoney(base.total, client.totalBudget) || base.deals.some((x) => !sameMoney(x.budget, w.deals.find((d) => d.id === x.dealId)?.monthlyBudget));
    if (changedSince) {
      await deps.budgetEdits.save({
        editId: e.id, clientId: client.id, mode: e.mode, dealId: e.dealId, effectiveFrom: e.effectiveFrom, status: "cancelled", reason: e.reason, clientApproved: e.clientApproved, big: e.big,
        totalBefore: e.totalBefore, totalAfter: e.totalAfter, channels: e.channels, lines: e.lines, hubspotResult: "Not applied: the budget changed after it was scheduled", error: null,
        actor, system: true, apply: false, expectDeals: [], budgetChanges: [], lineSets: [],
        log: [{ subject: client.name, scopeLabel: "Scheduled budget change", before: `${money(e.totalBefore ?? 0)} scheduled for ${dayWords(e.effectiveFrom)}`, after: "Not applied: the budget changed after it was scheduled" }],
      });
      cancelled++;
      continue;
    }
    const plan = replan(w, e, today);
    const out = await commit(deps, { w, plan, mode: e.mode, dealId: e.dealId, reason: e.reason, clientApproved: e.clientApproved, actor, system: true, editId: e.id, base, hsSeen: null, lines: e.lines }).catch((err) => {
      if (err instanceof StaleBudget) return null;
      throw err;
    });
    if (!out) cancelled++;
    else if (out.status === "failed") failed++;
    else applied++;
  }
  return { applied, cancelled, failed };
}

// ---------- The HubSpot sync's side (no echo loop) ----------

/**
 * Before the HubSpot sync compares HubSpot with the app, take out what is really the app's own:
 * - a value the app is writing right now (its webhook echo) reads as the app's current value;
 * - a value the app holds while write-back is off reads as the app's value, as long as
 *   HubSpot still says what it did then (if HubSpot moved on, that's a real change and it applies);
 * - a channel with a big HubSpot change waiting keeps the app's value until it's decided (F-07).
 */
export async function withoutAppValues(deps: Deps, snap: Snapshot): Promise<Snapshot> {
  const [marks, held, clients, deals] = await Promise.all([deps.budgetEdits.marks(), deps.budgetEdits.held({ status: "waiting" }), deps.clients.list(), deps.deals.list()]);
  if (!marks.length && !held.length) return snap;
  const now = deps.now().getTime();
  const expired = marks.filter((m) => m.kind === "writing" && now - Date.parse(m.createdAt) > ECHO_WINDOW_MS);
  const drop = new Set<number>(expired.map((m) => m.id));
  const keep = marks.filter((m) => !drop.has(m.id));

  const fix = (type: "company" | "deal", id: string, raw: string | null | undefined, appNow: number | null | undefined, heldHere: boolean): string | null | undefined => {
    const v = parseMoney(raw);
    if (heldHere) return appNow === null || appNow === undefined ? null : String(appNow);
    for (const m of keep.filter((x) => x.objectType === type && x.objectId === id)) {
      if (m.kind === "writing" && sameMoney(v, m.appValue)) return appNow === null || appNow === undefined ? null : String(appNow);
      if (m.kind === "local") {
        if (sameMoney(v, m.hubspotValue)) return appNow === null || appNow === undefined ? null : String(appNow);
        drop.add(m.id); // HubSpot has moved on: its change applies.
      }
    }
    return raw;
  };

  const out: Snapshot = {
    ...snap,
    companies: snap.companies.map((c) => {
      const app = clients.find((x) => x.hubspotCompanyId === c.id);
      const heldHere = !!app && held.some((h) => h.clientId === app.id && h.field === "total");
      if (!(COMPANY_PROPS.totalBudget in c.properties)) return c;
      return { ...c, properties: { ...c.properties, [COMPANY_PROPS.totalBudget]: fix("company", c.id, c.properties[COMPANY_PROPS.totalBudget], app?.totalBudget, heldHere) } };
    }),
    deals: snap.deals.map((d) => {
      const app = deals.find((x) => x.hubspotDealId === d.id);
      const heldHere = !!app && held.some((h) => h.dealId === app.id);
      if (!(DEAL_PROPS.budget in d.properties)) return d;
      return { ...d, properties: { ...d.properties, [DEAL_PROPS.budget]: fix("deal", d.id, d.properties[DEAL_PROPS.budget], app?.monthlyBudget, heldHere) } };
    }),
  };
  if (drop.size) await deps.budgetEdits.removeMarks([...drop]);
  return out;
}
