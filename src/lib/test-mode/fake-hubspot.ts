import { COMPANY_PROPS, DEAL_PROPS, TEST_PIPELINE_ID, TEST_PIPELINE_STAGES, TEST_STAGE_FOR } from "@/lib/hubspot/fields";
import { SEED, type SeedClient } from "./seed";

// Test mode's fake HubSpot portal (ticket #4). It starts as the seed (every company and
// Performance Pipeline deal in the seed reference) and can then be changed on the
// Test HubSpot page, the way someone would change the real portal. The app reads it
// through the same HubSpot calls it makes live, answered here in HubSpot's CRM v3/v4
// shapes. The property names are the ones Aperitif's HubSpot uses on the Performance
// Pipeline (src/lib/hubspot/fields.ts).

export type PortalObject = {
  type: "company" | "deal" | "owner";
  id: string;
  properties: Record<string, string | null>;
  /** Deals: the company it is associated with. */
  companyId: string | null;
  /** Deleted in the fake portal (HubSpot answers 404). */
  deletedAt: string | null;
  /** Companies: merged into this company (HubSpot answers with the survivor). */
  mergedInto: string | null;
};

const CREATED = "2026-11-03T22:14:05.000Z";

export function seedCompany(c: SeedClient): PortalObject {
  return {
    type: "company",
    id: c.hubspotCompanyId,
    properties: {
      [COMPANY_PROPS.name]: c.name,
      domain: c.domain,
      [COMPANY_PROPS.totalBudget]: String(c.totalBudget),
      [COMPANY_PROPS.owner]: null,
      [COMPANY_PROPS.mergedIds]: null,
    },
    companyId: null,
    deletedAt: null,
    mergedInto: null,
  };
}

export function seedDeals(c: SeedClient): PortalObject[] {
  return c.deals.map((d) => ({
    type: "deal",
    id: d.hubspotDealId,
    properties: {
      [DEAL_PROPS.name]: d.dealName,
      [DEAL_PROPS.pipeline]: TEST_PIPELINE_ID,
      [DEAL_PROPS.channel]: d.performanceChannel,
      [DEAL_PROPS.budget]: d.monthlyBudget === null ? null : String(d.monthlyBudget),
      [DEAL_PROPS.stage]: TEST_STAGE_FOR[d.ppcStatus],
      [DEAL_PROPS.accountManager]: c.accountManager,
    },
    companyId: c.hubspotCompanyId,
    deletedAt: null,
    mergedInto: null,
  }));
}

/**
 * A fake portal saved before the deal stage became the status (16 Dec 2026) has a
 * "ppc_status" label on each deal and no "dealstage". Read it as the matching stage, so
 * an existing test world keeps its clients instead of every deal reading as Ended.
 */
export function withStage(props: Record<string, string | null>): Record<string, string | null> {
  if (props[DEAL_PROPS.stage]) return props;
  const legacy = (props.ppc_status ?? "Active").trim().toLowerCase();
  const status = legacy === "paused" ? "paused" : legacy === "ended" ? "ended" : "active";
  return { ...props, [DEAL_PROPS.stage]: TEST_STAGE_FOR[status] };
}

/** An SEO-only company: in HubSpot, but with no Performance Pipeline deal, so never a client. */
export const SEO_ONLY: PortalObject[] = [
  {
    type: "company",
    id: "31800000199",
    properties: { [COMPANY_PROPS.name]: "Seeded SEO-only Co.", domain: "seeded-seo.example", [COMPANY_PROPS.totalBudget]: null, [COMPANY_PROPS.owner]: null, [COMPANY_PROPS.mergedIds]: null },
    companyId: null,
    deletedAt: null,
    mergedInto: null,
  },
  {
    type: "deal",
    id: "41900000999",
    properties: { [DEAL_PROPS.name]: "Seeded SEO-only Co. - SEO retainer", [DEAL_PROPS.pipeline]: "seo", [DEAL_PROPS.channel]: null, [DEAL_PROPS.budget]: null, [DEAL_PROPS.stage]: "closedwon", [DEAL_PROPS.accountManager]: "Sophie" },
    companyId: "31800000199",
    deletedAt: null,
    mergedInto: null,
  },
];

/** The fake portal as the seed loads it. `without` leaves companies out (e.g. so Aussie Buckets can be created later). */
export function seedPortal(without: string[] = []): PortalObject[] {
  return [...SEED.filter((c) => !without.includes(c.id)).flatMap((c) => [seedCompany(c), ...seedDeals(c)]), ...SEO_ONLY];
}

type Answer = { status: number; body: unknown };

const NOT_FOUND: Answer = { status: 404, body: { status: "error", message: "resource not found", category: "OBJECT_NOT_FOUND" } };

const pick = (props: Record<string, string | null>, wanted: string[] | null) =>
  wanted ? Object.fromEntries(wanted.map((k) => [k, props[k] ?? null])) : { ...props };

function shape(o: PortalObject, wanted: string[] | null) {
  return { id: o.id, properties: { ...pick(o.properties, wanted), hs_object_id: o.id }, createdAt: CREATED, updatedAt: CREATED, archived: false };
}

/** Follow merges to the surviving company. */
function live(portal: PortalObject[], type: "company" | "deal", id: string): PortalObject | null {
  let o = portal.find((x) => x.type === type && x.id === id) ?? null;
  for (let i = 0; o && o.mergedInto && i < 5; i++) o = portal.find((x) => x.type === "company" && x.id === o!.mergedInto) ?? null;
  return o && !o.deletedAt ? o : null;
}

const dealsOf = (portal: PortalObject[], companyId: string) => portal.filter((x) => x.type === "deal" && !x.deletedAt && x.companyId === companyId);

/** Answer a HubSpot API call from the fake portal, or null when the app never makes that call. */
export function fakeHubspotAnswer(portal: PortalObject[], req: { method: string; url: string; body?: unknown }): Answer | null {
  const u = new URL(req.url);
  const path = u.pathname;
  const body = (req.body ?? {}) as { inputs?: { id: string }[]; properties?: string[]; filterGroups?: { filters: { propertyName: string; value: string }[] }[]; after?: string; limit?: number };

  const one = path.match(/^\/crm\/v3\/objects\/(companies|deals)\/(\d+)$/);
  if (one && req.method === "GET") {
    const type = one[1] === "companies" ? "company" : "deal";
    const o = live(portal, type, one[2]);
    if (!o) return NOT_FOUND;
    const wanted = u.searchParams.get("properties")?.split(",") ?? null;
    const assoc =
      type === "company"
        ? { deals: { results: dealsOf(portal, o.id).map((d) => ({ id: d.id, type: "company_to_deal" })) } }
        : { companies: { results: o.companyId ? [{ id: live(portal, "company", o.companyId)?.id ?? o.companyId, type: "deal_to_company" }] : [] } };
    return { status: 200, body: { ...shape(o, wanted), associations: assoc } };
  }

  const batch = path.match(/^\/crm\/v3\/objects\/(companies|deals)\/batch\/read$/);
  if (batch && req.method === "POST") {
    const type = batch[1] === "companies" ? "company" : "deal";
    const found = (body.inputs ?? []).map((i) => live(portal, type, i.id)).filter((o): o is PortalObject => !!o);
    const unique = [...new Map(found.map((o) => [o.id, o])).values()];
    return { status: 200, body: { status: "COMPLETE", results: unique.map((o) => shape(o, body.properties ?? null)), startedAt: CREATED, completedAt: CREATED } };
  }

  if (path === "/crm/v3/objects/deals/search" && req.method === "POST") {
    const pipeline = body.filterGroups?.[0]?.filters.find((f) => f.propertyName === "pipeline")?.value;
    const all = portal.filter((x) => x.type === "deal" && !x.deletedAt && (!pipeline || x.properties[DEAL_PROPS.pipeline] === pipeline));
    const start = Number(body.after ?? 0);
    const limit = body.limit ?? 100;
    const page = all.slice(start, start + limit);
    const next = start + limit < all.length ? { next: { after: String(start + limit) } } : undefined;
    return { status: 200, body: { total: all.length, results: page.map((o) => shape(o, body.properties ?? null)), ...(next ? { paging: next } : {}) } };
  }

  if (path === "/crm/v4/associations/deals/companies/batch/read" && req.method === "POST") {
    const results = (body.inputs ?? []).flatMap((i) => {
      const d = live(portal, "deal", i.id);
      if (!d || !d.companyId) return [];
      const co = live(portal, "company", d.companyId);
      return co ? [{ from: { id: d.id }, to: [{ toObjectId: Number(co.id), associationTypes: [{ category: "HUBSPOT_DEFINED", typeId: 5, label: "Primary" }] }] }] : [];
    });
    return { status: 200, body: { status: "COMPLETE", results } };
  }

  const pipe = path.match(/^\/crm\/v3\/pipelines\/deals\/([^/]+)$/);
  if (pipe && req.method === "GET") {
    if (pipe[1] !== TEST_PIPELINE_ID) return NOT_FOUND;
    return { status: 200, body: { id: TEST_PIPELINE_ID, label: "Performance Pipeline", displayOrder: 2, archived: false, stages: TEST_PIPELINE_STAGES.map((s, i) => ({ ...s, displayOrder: i, archived: false })) } };
  }

  const owner = path.match(/^\/crm\/v3\/owners\/(\d+)$/);
  if (owner && req.method === "GET") {
    const o = portal.find((x) => x.type === "owner" && x.id === owner[1]);
    return o ? { status: 200, body: { id: o.id, firstName: o.properties.firstName, lastName: o.properties.lastName ?? "", email: o.properties.email } } : NOT_FOUND;
  }

  const patch = path.match(/^\/crm\/v3\/objects\/(companies|deals)\/(\d+)$/);
  if (patch && req.method === "PATCH") return fakeHubspotWrite(portal, req).answer;

  return null;
}

/** Test HubSpot's "Refuse the app's writes" switch on a company or deal: the fake answers a write to it with an error. */
export const REJECT_WRITES = "test_reject_app_writes";

/** The only properties the app may write (F-06, F-09): Client Channel Budget on a deal, Client Total Budget on a company. */
const WRITABLE: Record<"company" | "deal", string[]> = { deal: [DEAL_PROPS.budget], company: [COMPANY_PROPS.totalBudget] };

/**
 * A write (PATCH) to the fake portal, the way HubSpot answers it: 200 with the object as
 * it now is, 404 when it's gone, 400 when Test HubSpot is set to refuse the app's writes
 * or the app tries to write a property it mustn't. `saved` is the object to store.
 */
export function fakeHubspotWrite(portal: PortalObject[], req: { method: string; url: string; body?: unknown }): { answer: Answer; saved: PortalObject | null } {
  const m = new URL(req.url).pathname.match(/^\/crm\/v3\/objects\/(companies|deals)\/(\d+)$/);
  if (!m || req.method !== "PATCH") return { answer: NOT_FOUND, saved: null };
  const type = m[1] === "companies" ? "company" : "deal";
  const o = live(portal, type, m[2]) ?? (type === "deal" ? seedPortal().find((x) => x.type === "deal" && x.id === m[2]) ?? null : null);
  if (!o) return { answer: NOT_FOUND, saved: null };
  const props = ((req.body as { properties?: Record<string, string> } | undefined)?.properties ?? {}) as Record<string, string>;
  const bad = Object.keys(props).find((k) => !WRITABLE[type].includes(k));
  if (bad) return { answer: { status: 400, body: { status: "error", message: `Property "${bad}" can't be written by this app.`, category: "VALIDATION_ERROR" } }, saved: null };
  if (o.properties[REJECT_WRITES] === "true") {
    return {
      answer: { status: 403, body: { status: "error", message: "This app's token doesn't have permission to change this property. A HubSpot admin needs to give the app access.", category: "MISSING_SCOPES" } },
      saved: null,
    };
  }
  const saved: PortalObject = { ...o, properties: { ...o.properties, ...props } };
  return { answer: { status: 200, body: { ...shape(saved, null), updatedAt: new Date().toISOString() } }, saved };
}
