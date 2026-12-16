import { PPC_STATUS_LABELS } from "@/lib/clients";
import { SEED } from "./seed";

// Saved fake HubSpot CRM v3 responses for test mode, generated from the seed. The
// property names are the ones Aperitif's HubSpot uses on the Performance Pipeline
// (confirm the internal names when HubSpot access arrives, ticket #4).

const CREATED = "2026-11-03T22:14:05.000Z";
const UPDATED = "2026-12-12T01:40:11.000Z";

export function fakeHubspotCompanies() {
  return {
    results: SEED.map((c) => ({
      id: c.hubspotCompanyId,
      properties: {
        name: c.name,
        domain: c.domain,
        client_total_budget: String(c.totalBudget),
        ppc_status: PPC_STATUS_LABELS[c.ppcStatus],
        size_band: c.sizeBand[0].toUpperCase() + c.sizeBand.slice(1),
        createdate: CREATED,
        hs_lastmodifieddate: UPDATED,
      },
      createdAt: CREATED,
      updatedAt: UPDATED,
      archived: false,
    })),
    paging: null,
  };
}

function dealObject(companyId: string, am: string, d: (typeof SEED)[number]["deals"][number]) {
  return {
    id: d.hubspotDealId,
    properties: {
      dealname: d.dealName,
      pipeline: "performance",
      performance_channel: d.performanceChannel,
      client_channel_budget: d.monthlyBudget === null ? null : String(d.monthlyBudget),
      ppc_status: PPC_STATUS_LABELS[d.ppcStatus],
      account_manager: am,
      createdate: CREATED,
      hs_lastmodifieddate: UPDATED,
    },
    associations: { companies: { results: [{ id: companyId, type: "deal_to_company" }] } },
    createdAt: CREATED,
    updatedAt: UPDATED,
    archived: false,
  };
}

export function fakeHubspotDeals() {
  return { results: SEED.flatMap((c) => c.deals.map((d) => dealObject(c.hubspotCompanyId, c.accountManager, d))), paging: null };
}

/** PATCH /crm/v3/objects/deals/{id}: HubSpot answers with the deal as saved. */
export function fakeHubspotDealUpdate(dealId: string, properties: Record<string, unknown>) {
  for (const c of SEED) {
    const d = c.deals.find((x) => x.hubspotDealId === dealId);
    if (d) {
      const deal = dealObject(c.hubspotCompanyId, c.accountManager, d);
      return { status: 200, body: { ...deal, properties: { ...deal.properties, ...properties, hs_lastmodifieddate: new Date().toISOString() } } };
    }
  }
  return { status: 404, body: { status: "error", message: "resource not found", category: "OBJECT_NOT_FOUND" } };
}
