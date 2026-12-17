import { z } from "zod";
import { env } from "@/lib/env";
import { COMPANY_PROPS, DEAL_PROPS, TEST_PIPELINE_ID, TEST_STAGE_FOR } from "@/lib/hubspot/fields";
import { seedCompany, seedDeals, type PortalObject } from "@/lib/test-mode/fake-hubspot";
import { SEED } from "@/lib/test-mode/seed";
import type { Deps } from "../deps";
import { guarded, jsonResponse } from "../guard";
import { loadSeed } from "../test-mode/handlers";
import { affected, type HubspotEvent } from "./webhook";
import { runCheck, syncChanged } from "./sync";
import { applyDueEdits, holdBigChange } from "../budget/edit";
import { REJECT_WRITES } from "@/lib/test-mode/fake-hubspot";

// What people do around the HubSpot sync: run the 15-minute check now, mute a
// client's alerts (app only), and, in test mode, change the fake HubSpot portal the
// way someone would change the real one, with the webhook delivered or dropped.

/** Vercel's schedule calls this every 15 minutes (vercel.json). */
export async function scheduledCheck(req: Request, deps: Deps): Promise<Response> {
  const secret = env.cronSecret();
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return jsonResponse({ error: "Not allowed." }, 401);
  const live = !(await deps.testMode());
  if (live && (!env.hubspotPipelineId() || !env.connectorCredentials().hubspot)) {
    return jsonResponse({ ok: true, skipped: "HubSpot is not connected yet." });
  }
  const run = await runCheck(deps);
  // Ticket #13: budget changes scheduled for today are written and applied.
  const scheduled = await applyDueEdits(deps);
  return jsonResponse({ ok: run.result === "succeeded", run: run.id, scheduled });
}

export const checkNow = guarded("jobs.runTest", async (_req, { user, deps }) => {
  if (!(await deps.testMode()) && (!env.hubspotPipelineId() || !env.connectorCredentials().hubspot)) {
    return jsonResponse({ error: "HubSpot is not connected yet. Switch test mode on to try the check on the fake portal." }, 409);
  }
  return jsonResponse(await runCheck(deps, { actorId: user.id }), 201);
});

const muteBody = z
  .object({
    clientId: z.string().min(1),
    until: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date.").nullable(),
    reason: z.string().trim().min(1, "Say why."),
  })
  .strict();

export const setMute = guarded("clients.write", async (req, { user, deps }) => {
  const parsed = muteBody.safeParse(await req.json().catch(() => undefined));
  if (!parsed.success) return jsonResponse({ error: parsed.error.issues[0]?.message ?? "Check the form." }, 400);
  const client = await deps.clients.get(parsed.data.clientId);
  if (!client) return jsonResponse({ error: "No such client." }, 404);
  if ((client.muteUntil ?? null) === parsed.data.until) return jsonResponse({ error: "Nothing changed." }, 409);
  const entry = await deps.hubspotSync.setMute({
    clientId: client.id,
    until: parsed.data.until,
    actor: { id: user.id, name: user.name ?? user.email },
    reason: parsed.data.reason,
  });
  return jsonResponse(entry, 201);
});

// ---- Test HubSpot (test mode only) ----

const status = z.enum(["active", "paused", "ended"]);
const webhook = z.enum(["send", "drop"]);

const portalBody = z.discriminatedUnion("action", [
  z.object({ action: z.literal("update_deal"), dealId: z.string(), webhook, ppcStatus: status.optional(), accountManager: z.string().trim().min(1).optional(), channel: z.string().optional(), budget: z.number().nonnegative().nullable().optional(), pipeline: z.string().optional() }).strict(),
  z.object({ action: z.literal("update_company"), companyId: z.string(), webhook, ppcStatus: status.optional(), totalBudget: z.number().nonnegative().nullable().optional(), name: z.string().trim().min(1).optional() }).strict(),
  z.object({ action: z.literal("set_account_manager"), companyId: z.string(), accountManager: z.string().trim().min(1, "Choose an account manager."), webhook }).strict(),
  z.object({ action: z.literal("delete_deal"), dealId: z.string(), webhook }).strict(),
  z.object({ action: z.literal("delete_company"), companyId: z.string(), webhook }).strict(),
  z.object({ action: z.literal("merge_companies"), survivorId: z.string(), absorbedId: z.string(), webhook }).strict(),
  z.object({ action: z.literal("add_seed_company"), clientId: z.string(), webhook }).strict(),
  z
    .object({
      action: z.literal("create_company"),
      webhook,
      name: z.string().trim().min(1, "Give the company a name."),
      totalBudget: z.number().nonnegative().nullable(),
      ppcStatus: status,
      deals: z
        .array(z.object({ channel: z.string(), budget: z.number().nonnegative().nullable(), ppcStatus: status, accountManager: z.string().trim().min(1, "Choose an account manager.") }).strict())
        .min(1, "Add at least one deal."),
    })
    .strict(),
  z.object({ action: z.literal("reset_without"), clientIds: z.array(z.string()) }).strict(),
  // Ticket #13: make the fake portal refuse the app's writes to a deal or company, to see a failed write.
  z.object({ action: z.literal("reject_writes"), objectType: z.enum(["company", "deal"]), id: z.string(), reject: z.boolean() }).strict(),
  // Ticket #13 (Given for scenario 5): a big HubSpot change, held as ticket #14's rule will hold it.
  z.object({ action: z.literal("hold_big_change"), dealId: z.string(), budget: z.number().positive() }).strict(),
  // Ticket #15 (Given for scenario 3): HubSpot drifts from the app. The value changes here, no
  // webhook is sent and the app keeps its own value (as it does for a save made with
  // write-back off), so only the nightly reconcile can find it.
  z.object({ action: z.literal("make_drift"), objectType: z.enum(["company", "deal"]), id: z.string(), budget: z.number().nonnegative(), webhook: webhook.optional() }).strict(),
]);

type PortalBody = z.infer<typeof portalBody>;

const nextId = (portal: PortalObject[], type: "company" | "deal") =>
  String(Math.max(type === "company" ? 31_800_000_500 : 41_900_005_000, ...portal.filter((o) => o.type === type).map((o) => Number(o.id))) + 1);

/** Make the change in the fake portal; returns the webhook events HubSpot would send for it. */
function change(portal: PortalObject[], b: Exclude<PortalBody, { action: "reset_without" | "reject_writes" | "hold_big_change" | "make_drift" }>): { save: PortalObject[]; events: HubspotEvent[] } | string {
  const find = (type: "company" | "deal", id: string) => portal.find((o) => o.type === type && o.id === id && !o.deletedAt);
  const now = new Date().toISOString();
  switch (b.action) {
    case "update_deal": {
      const d = find("deal", b.dealId);
      if (!d) return "That deal isn't in the test portal.";
      const p = { ...d.properties };
      const events: HubspotEvent[] = [];
      const set = (k: string, v: string | null) => {
        if (p[k] === v) return;
        p[k] = v;
        events.push({ subscriptionType: "deal.propertyChange", objectId: d.id });
      };
      // HubSpot has no PPC Status: the deal stage is the status (Closed won, Paused, Cancelled).
      if (b.ppcStatus) set(DEAL_PROPS.stage, TEST_STAGE_FOR[b.ppcStatus]);
      if (b.accountManager) set(DEAL_PROPS.accountManager, b.accountManager);
      if (b.channel !== undefined) set(DEAL_PROPS.channel, b.channel || null);
      if (b.budget !== undefined) set(DEAL_PROPS.budget, b.budget === null ? null : String(b.budget));
      if (b.pipeline) set(DEAL_PROPS.pipeline, b.pipeline);
      if (!events.length) return "Nothing changed.";
      return { save: [{ ...d, properties: p }], events: events.slice(0, 1) };
    }
    case "update_company": {
      const c = find("company", b.companyId);
      if (!c) return "That company isn't in the test portal.";
      const p = { ...c.properties };
      if (b.totalBudget !== undefined) p[COMPANY_PROPS.totalBudget] = b.totalBudget === null ? null : String(b.totalBudget);
      if (b.name) p[COMPANY_PROPS.name] = b.name;
      // A client's status is its deals' stages: pausing or ending a client moves every deal.
      const stage = b.ppcStatus ? TEST_STAGE_FOR[b.ppcStatus] : null;
      const moved = stage ? portal.filter((o) => o.type === "deal" && o.companyId === c.id && !o.deletedAt && o.properties[DEAL_PROPS.stage] !== stage).map((o) => ({ ...o, properties: { ...o.properties, [DEAL_PROPS.stage]: stage } })) : [];
      return {
        save: [{ ...c, properties: p }, ...moved],
        events: [{ subscriptionType: "company.propertyChange", objectId: c.id }, ...moved.map((d) => ({ subscriptionType: "deal.propertyChange", objectId: d.id }))],
      };
    }
    case "set_account_manager": {
      // How an AM handover is done in HubSpot: the Account Manager on each of the client's deals.
      const deals = portal.filter((o) => o.type === "deal" && o.companyId === b.companyId && !o.deletedAt && o.properties[DEAL_PROPS.accountManager] !== b.accountManager);
      if (!deals.length) return "Nothing changed.";
      return {
        save: deals.map((d) => ({ ...d, properties: { ...d.properties, [DEAL_PROPS.accountManager]: b.accountManager } })),
        events: deals.map((d) => ({ subscriptionType: "deal.propertyChange", objectId: d.id })),
      };
    }
    case "delete_deal": {
      const d = find("deal", b.dealId);
      if (!d) return "That deal isn't in the test portal.";
      return { save: [{ ...d, deletedAt: now }], events: [{ subscriptionType: "deal.deletion", objectId: d.id }] };
    }
    case "delete_company": {
      const c = find("company", b.companyId);
      if (!c) return "That company isn't in the test portal.";
      // HubSpot keeps the deals but drops their company association.
      const deals = portal.filter((o) => o.type === "deal" && o.companyId === c.id && !o.deletedAt).map((o) => ({ ...o, companyId: null }));
      return { save: [{ ...c, deletedAt: now }, ...deals], events: [{ subscriptionType: "company.deletion", objectId: c.id }] };
    }
    case "merge_companies": {
      const s = find("company", b.survivorId);
      const a = find("company", b.absorbedId);
      if (!s || !a || s.id === a.id) return "Choose two different companies in the test portal.";
      const merged = [s.properties[COMPANY_PROPS.mergedIds], a.id].filter(Boolean).join(";");
      const deals = portal.filter((o) => o.type === "deal" && o.companyId === a.id && !o.deletedAt).map((o) => ({ ...o, companyId: s.id }));
      return {
        save: [{ ...s, properties: { ...s.properties, [COMPANY_PROPS.mergedIds]: merged } }, { ...a, mergedInto: s.id }, ...deals],
        events: [{ subscriptionType: "company.merge", primaryObjectId: s.id, mergedObjectIds: [a.id], newObjectId: s.id }],
      };
    }
    case "add_seed_company": {
      const seed = SEED.find((c) => c.id === b.clientId);
      if (!seed) return "No such seeded client.";
      if (find("company", seed.hubspotCompanyId)) return `${seed.name} is already in the test portal.`;
      return { save: [seedCompany(seed), ...seedDeals(seed)], events: [{ subscriptionType: "company.creation", objectId: seed.hubspotCompanyId }] };
    }
    case "create_company": {
      const id = nextId(portal, "company");
      const co: PortalObject = {
        type: "company",
        id,
        properties: {
          [COMPANY_PROPS.name]: b.name,
          [COMPANY_PROPS.totalBudget]: b.totalBudget === null ? null : String(b.totalBudget),
          [COMPANY_PROPS.owner]: null,
          [COMPANY_PROPS.mergedIds]: null,
        },
        companyId: null,
        deletedAt: null,
        mergedInto: null,
      };
      let next = Number(nextId(portal, "deal"));
      const deals = b.deals.map((d): PortalObject => ({
        type: "deal",
        id: String(next++),
        properties: {
          [DEAL_PROPS.name]: `${b.name} - ${d.channel || "No channel"}`,
          [DEAL_PROPS.pipeline]: TEST_PIPELINE_ID,
          [DEAL_PROPS.channel]: d.channel || null,
          [DEAL_PROPS.budget]: d.budget === null ? null : String(d.budget),
          [DEAL_PROPS.stage]: TEST_STAGE_FOR[b.ppcStatus === "active" ? d.ppcStatus : b.ppcStatus],
          [DEAL_PROPS.accountManager]: d.accountManager,
        },
        companyId: id,
        deletedAt: null,
        mergedInto: null,
      }));
      return { save: [co, ...deals], events: [{ subscriptionType: "company.creation", objectId: id }] };
    }
  }
}

export const portalAction = guarded("jobs.runTest", async (req, { user, deps }) => {
  const parsed = portalBody.safeParse(await req.json().catch(() => undefined));
  if (!parsed.success) return jsonResponse({ error: parsed.error.issues[0]?.message ?? "Check the form." }, 400);
  if (!(await deps.testMode())) return jsonResponse({ error: "Switch test mode on first. The test portal is fake HubSpot." }, 409);
  const b = parsed.data;
  if (b.action === "reset_without") {
    return jsonResponse({ run: await loadSeed(deps, user.id, { without: b.clientIds }) }, 201);
  }
  if (b.action === "reject_writes") {
    const o = (await deps.testPortal.list()).find((x) => x.type === b.objectType && x.id === b.id && !x.deletedAt);
    if (!o) return jsonResponse({ error: "That isn't in the test portal." }, 409);
    await deps.testPortal.save([{ ...o, properties: { ...o.properties, [REJECT_WRITES]: b.reject ? "true" : null } }]);
    return jsonResponse({ rejectWrites: b.reject }, 201);
  }
  if (b.action === "hold_big_change") {
    const o = (await deps.testPortal.list()).find((x) => x.type === "deal" && x.id === b.dealId && !x.deletedAt);
    if (!o) return jsonResponse({ error: "That deal isn't in the test portal." }, 409);
    const problem = await holdBigChange(deps, user, { dealId: b.dealId, amount: b.budget });
    if (problem) return jsonResponse({ error: problem }, 409);
    // HubSpot now says the new amount; the app holds it (pacing stays on the old budget).
    await deps.testPortal.save([{ ...o, properties: { ...o.properties, [DEAL_PROPS.budget]: String(b.budget) } }]);
    await syncChanged(deps, { companyIds: [], dealIds: [b.dealId] }, { actorId: user.id });
    return jsonResponse({ held: true }, 201);
  }
  if (b.action === "make_drift") {
    const o = (await deps.testPortal.list()).find((x) => x.type === b.objectType && x.id === b.id && !x.deletedAt);
    if (!o) return jsonResponse({ error: "That isn't in the test portal." }, 409);
    const [clients, deals] = await Promise.all([deps.clients.list(), deps.deals.list()]);
    const deal = b.objectType === "deal" ? deals.find((d) => d.hubspotDealId === b.id) : null;
    const client = b.objectType === "company" ? clients.find((c) => c.hubspotCompanyId === b.id) : clients.find((c) => c.id === deal?.clientId);
    if (!client || (b.objectType === "deal" && !deal)) return jsonResponse({ error: "That isn't a client in the app." }, 409);
    const appValue = (b.objectType === "deal" ? deal!.monthlyBudget : client.totalBudget) ?? null;
    if (appValue !== null && Math.round(appValue * 100) === Math.round(b.budget * 100)) return jsonResponse({ error: "That's the value the app already has. Pick a different amount." }, 409);
    const prop = b.objectType === "deal" ? DEAL_PROPS.budget : COMPANY_PROPS.totalBudget;
    await deps.testPortal.save([{ ...o, properties: { ...o.properties, [prop]: String(b.budget) } }]);
    await deps.budgetEdits.addMarks([{ kind: "local", objectType: b.objectType, objectId: b.id, appValue, hubspotValue: b.budget, clientId: client.id, dealId: deal?.id ?? null, editId: null }]);
    return jsonResponse({ drift: true }, 201);
  }
  const done = change(await deps.testPortal.list(), b);
  if (typeof done === "string") return jsonResponse({ error: done }, 409);
  await deps.testPortal.save(done.save);
  if (b.webhook === "drop") return jsonResponse({ webhook: "dropped" }, 201);
  const run = await syncChanged(deps, affected(done.events), { actorId: user.id });
  return jsonResponse({ webhook: "sent", run }, 201);
});

/** Test mode only: set a deal's Client Channel Budget in the test portal and sync it, as if changed in HubSpot (ticket #16's month rollover). */
export async function setTestDealBudget(deps: Deps, hubspotDealId: string, budget: number | null, actorId: string): Promise<string | null> {
  const done = change(await deps.testPortal.list(), { action: "update_deal", dealId: hubspotDealId, webhook: "send", budget });
  if (typeof done === "string") return done;
  await deps.testPortal.save(done.save);
  await syncChanged(deps, affected(done.events), { actorId });
  return null;
}
