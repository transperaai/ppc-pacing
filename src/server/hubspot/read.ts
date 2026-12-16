import { COMPANY_PROPERTY_LIST, COMPANY_PROPS, DEAL_PROPERTY_LIST, DEAL_PROPS, mergedIds } from "@/lib/hubspot/fields";
import type { HsDeal, HsObject, Snapshot } from "@/lib/hubspot/reconcile";
import { hubspot } from "../connectors";
import type { Deps } from "../deps";

// Reading HubSpot for the sync (F-01). Two ways in, one shape out (a Snapshot):
// - readCompanies: the webhook path. Reads the changed companies and deals one by one,
//   so it sees the change straight away (HubSpot's search lags by a few seconds).
// - readAll: the 15-minute check. Every Performance Pipeline deal, their companies, and
//   every company the app already has, so anything a webhook missed is caught.

type Who = { actorId?: string | null };
type Props = Record<string, string | null>;
type Obj = { id: string; properties: Props; associations?: Record<string, { results: { id: string }[] }> };

const chunks = <T,>(a: T[], n = 100) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

function ok(res: { status: number; body: unknown }, what: string) {
  if (res.status >= 200 && res.status < 300) return res.body;
  throw new Error(`HubSpot answered ${res.status} to ${what}.`);
}

async function batchRead(deps: Deps, object: "companies" | "deals", ids: string[], properties: string[], who: Who): Promise<Obj[]> {
  const out: Obj[] = [];
  for (const part of chunks([...new Set(ids)])) {
    if (!part.length) continue;
    const body = ok(await hubspot.batchRead(deps.outbound, { object, ids: part, properties }, who), `reading ${object}`) as { results?: Obj[] };
    out.push(...(body.results ?? []));
  }
  return out;
}

const assocIds = (o: Obj, key: string) => (o.associations?.[key]?.results ?? []).map((r) => String(r.id));

export async function readCompanies(deps: Deps, q: { companyIds: string[]; dealIds: string[]; pipelineId: string }, who: Who = {}): Promise<Snapshot> {
  const companyIds = new Set(q.companyIds);
  const goneDealIds: string[] = [];
  const [clients, deals] = await Promise.all([deps.clients.list(), deps.deals.list()]);
  const companyOfDeal = (hsId: string) => {
    const d = deals.find((x) => x.hubspotDealId === hsId);
    return d ? clients.find((c) => c.id === d.clientId)?.hubspotCompanyId : null;
  };

  for (const id of new Set(q.dealIds)) {
    const known = companyOfDeal(id);
    if (known) companyIds.add(known);
    const res = await hubspot.getObject(deps.outbound, { object: "deals", id, properties: DEAL_PROPERTY_LIST }, who);
    if (res.status === 404) {
      goneDealIds.push(id);
      continue;
    }
    for (const c of assocIds(ok(res, `reading deal ${id}`) as Obj, "companies")) companyIds.add(c);
  }

  const companies: HsObject[] = [];
  const missingCompanyIds: string[] = [];
  const dealIds = new Set<string>();
  const companyOf = new Map<string, string>();
  const done = new Set<string>();
  const queue = [...companyIds];
  while (queue.length) {
    const id = queue.shift()!;
    if (done.has(id)) continue;
    done.add(id);
    const res = await hubspot.getObject(deps.outbound, { object: "companies", id, properties: COMPANY_PROPERTY_LIST }, who);
    if (res.status === 404) {
      missingCompanyIds.push(id);
      continue;
    }
    const co = ok(res, `reading company ${id}`) as Obj;
    if (co.id !== id) {
      // Merged: HubSpot answers with the surviving company. Make sure the merge shows.
      const merged = new Set([...mergedIds(co.properties[COMPANY_PROPS.mergedIds]), id]);
      co.properties = { ...co.properties, [COMPANY_PROPS.mergedIds]: [...merged].join(";") };
      companyIds.add(co.id);
      if (done.has(co.id)) {
        const existing = companies.find((c) => c.id === co.id);
        if (existing) existing.properties[COMPANY_PROPS.mergedIds] = co.properties[COMPANY_PROPS.mergedIds];
        continue;
      }
      done.add(co.id);
    }
    companies.push({ id: co.id, properties: co.properties });
    for (const d of assocIds(co, "deals")) {
      dealIds.add(d);
      companyOf.set(d, co.id);
    }
  }

  const read = await batchRead(deps, "deals", [...dealIds], DEAL_PROPERTY_LIST, who);
  const pipelineDeals: HsDeal[] = read
    .filter((d) => d.properties[DEAL_PROPS.pipeline] === q.pipelineId)
    .map((d) => ({ id: d.id, properties: d.properties, companyId: companyOf.get(d.id) ?? null }));

  return { scope: { companyIds: [...companyIds] }, companies, missingCompanyIds, deals: pipelineDeals, goneDealIds };
}

export async function readAll(deps: Deps, q: { pipelineId: string }, who: Who = {}): Promise<Snapshot> {
  const found: Obj[] = [];
  let after: string | undefined;
  for (let page = 0; page < 200; page++) {
    const body = ok(await hubspot.searchPipelineDeals(deps.outbound, { pipelineId: q.pipelineId, properties: DEAL_PROPERTY_LIST, after }, who), "the deal search") as {
      results?: Obj[];
      paging?: { next?: { after?: string } };
    };
    found.push(...(body.results ?? []));
    after = body.paging?.next?.after;
    if (!after) break;
  }

  const companyOf = new Map<string, string>();
  for (const part of chunks(found.map((d) => d.id))) {
    if (!part.length) continue;
    const body = ok(await hubspot.dealCompanies(deps.outbound, part, who), "reading deal companies") as {
      results?: { from: { id: string }; to: { toObjectId: number | string }[] }[];
    };
    for (const r of body.results ?? []) if (r.to[0]) companyOf.set(String(r.from.id), String(r.to[0].toObjectId));
  }

  const known = (await deps.clients.list()).filter((c) => c.hubspotCompanyId && !c.mergedInto).map((c) => c.hubspotCompanyId!);
  const wanted = [...new Set([...companyOf.values(), ...known])];
  const companies = await batchRead(deps, "companies", wanted, COMPANY_PROPERTY_LIST, who);
  const returned = new Set(companies.map((c) => c.id));
  const absorbed = new Set(companies.flatMap((c) => mergedIds(c.properties[COMPANY_PROPS.mergedIds])));
  const missingCompanyIds = wanted.filter((id) => !returned.has(id) && !absorbed.has(id));

  return {
    scope: "all",
    companies: companies.map((c) => ({ id: c.id, properties: c.properties })),
    missingCompanyIds,
    deals: found.map((d) => ({ id: d.id, properties: d.properties, companyId: companyOf.get(d.id) ?? null })),
    goneDealIds: [],
  };
}
