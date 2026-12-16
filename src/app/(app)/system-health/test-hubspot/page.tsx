import Link from "next/link";
import { Notice, PageHeader } from "@/components/ui";
import { DEAL_PROPS, COMPANY_PROPS } from "@/lib/hubspot/fields";
import { SEED } from "@/lib/test-mode/seed";
import { pageUserWith } from "@/server/page-access";
import { supabaseDeps } from "@/server/supabase-deps";
import { TestPortal, type PortalCompany } from "./test-portal";

/**
 * Test HubSpot (ticket #4, test mode only): the fake HubSpot portal. Change it here the
 * way someone would change Aperitif's HubSpot, and choose whether the webhook arrives
 * or is dropped, to see the app follow within seconds or at the 15-minute check.
 */
export default async function TestHubspotPage() {
  await pageUserWith("systemHealth.view");
  const deps = await supabaseDeps();
  const [testMode, portal, clients] = await Promise.all([deps.testMode(), deps.testPortal.list(), deps.clients.list()]);
  const header = (
    <PageHeader
      eyebrow={<Link href="/system-health">System health</Link>}
      title="Test HubSpot"
      description="A fake HubSpot portal for test mode. Change a company or deal here as you would in HubSpot; the app hears about it through the same webhook and 15-minute check it uses for the real one. Nothing here touches Aperitif's HubSpot."
    />
  );
  if (!testMode) {
    return (
      <>
        {header}
        <Notice tone="info">Switch test mode on (System health) to use the test portal.</Notice>
      </>
    );
  }

  const companies: PortalCompany[] = portal
    .filter((o) => o.type === "company")
    .map((c) => ({
      id: c.id,
      name: c.properties[COMPANY_PROPS.name] ?? `Company ${c.id}`,
      status: c.properties[COMPANY_PROPS.status] ?? "",
      totalBudget: c.properties[COMPANY_PROPS.totalBudget],
      gone: c.deletedAt ? "Deleted" : c.mergedInto ? `Merged into #${c.mergedInto}` : null,
      inApp: clients.find((x) => x.hubspotCompanyId === c.id && !x.mergedInto)?.id ?? null,
      deals: portal
        .filter((d) => d.type === "deal" && d.companyId === c.id)
        .map((d) => ({
          id: d.id,
          name: d.properties[DEAL_PROPS.name] ?? `Deal ${d.id}`,
          channel: d.properties[DEAL_PROPS.channel] ?? "",
          budget: d.properties[DEAL_PROPS.budget],
          status: d.properties[DEAL_PROPS.status] ?? "",
          am: d.properties[DEAL_PROPS.accountManager] ?? "",
          inPipeline: d.properties[DEAL_PROPS.pipeline] === "performance",
          gone: d.deletedAt ? "Deleted" : null,
        })),
    }))
    .sort((a, b) => Number(!!a.gone) - Number(!!b.gone) || a.name.localeCompare(b.name));

  const missingSeed = SEED.filter((s) => !portal.some((o) => o.type === "company" && o.id === s.hubspotCompanyId && !o.deletedAt)).map((s) => ({ id: s.id, name: s.name }));
  const ams = [...new Set([...SEED.map((s) => s.accountManager), ...portal.flatMap((o) => (o.type === "deal" && o.properties[DEAL_PROPS.accountManager] ? [o.properties[DEAL_PROPS.accountManager]!] : []))])].sort();

  return (
    <>
      {header}
      <TestPortal companies={companies} missingSeed={missingSeed} ams={ams} />
    </>
  );
}
