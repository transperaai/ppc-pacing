import { REJECT_WRITES } from "@/lib/test-mode/fake-hubspot";
import Link from "next/link";
import { Notice, PageHeader } from "@/components/ui";
import { PPC_STATUS_LABELS } from "@/lib/clients";
import { COMPANY_PROPS, DEAL_PROPS, stageStatuses, TEST_PIPELINE_ID, TEST_PIPELINE_STAGES } from "@/lib/hubspot/fields";
import type { PortalObject } from "@/lib/test-mode/fake-hubspot";
import { SEED } from "@/lib/test-mode/seed";
import { pageUserWith } from "@/server/page-access";
import { pageDeps } from "@/server/supabase-deps";
import { TestPortal, type PortalCompany } from "./test-portal";

/**
 * Test HubSpot (ticket #4, test mode only): the fake HubSpot portal. Change it here the
 * way someone would change Aperitif's HubSpot, and choose whether the webhook arrives
 * or is dropped, to see the app follow within seconds or at the 15-minute check.
 */
const STAGE_STATUS = stageStatuses(TEST_PIPELINE_STAGES);

/** Active, Paused or Ended when the stage means one; otherwise the stage's own name (a sales stage). */
function stageLabel(stage: string | null | undefined): string {
  const st = stage ? STAGE_STATUS[stage] : null;
  if (st) return PPC_STATUS_LABELS[st];
  return TEST_PIPELINE_STAGES.find((s) => s.id === stage)?.label ?? "";
}

/** A client's status follows its deals: Active if any is, else Paused, else Ended. */
function companyStatus(portal: PortalObject[], companyId: string): string {
  const st = portal.filter((o) => o.type === "deal" && o.companyId === companyId && !o.deletedAt && o.properties[DEAL_PROPS.pipeline] === TEST_PIPELINE_ID).map((d) => STAGE_STATUS[d.properties[DEAL_PROPS.stage] ?? ""] ?? null);
  if (st.includes("active")) return PPC_STATUS_LABELS.active;
  if (st.includes("paused")) return PPC_STATUS_LABELS.paused;
  return st.includes("ended") ? PPC_STATUS_LABELS.ended : "";
}

export default async function TestHubspotPage() {
  await pageUserWith("systemHealth.view");
  const deps = await pageDeps();
  const [testMode, portal, clients] = await Promise.all([deps.testMode(), deps.testPortal.list(), deps.clients.list()]);
  const header = (
    <PageHeader
      eyebrow={<Link href="/system-health/test-tools">System health · Test tools</Link>}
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
      status: companyStatus(portal, c.id),
      totalBudget: c.properties[COMPANY_PROPS.totalBudget],
      rejectWrites: c.properties[REJECT_WRITES] === "true",
      gone: c.deletedAt ? "Deleted" : c.mergedInto ? `Merged into #${c.mergedInto}` : null,
      inApp: clients.find((x) => x.hubspotCompanyId === c.id && !x.mergedInto)?.id ?? null,
      deals: portal
        .filter((d) => d.type === "deal" && d.companyId === c.id)
        .map((d) => ({
          id: d.id,
          name: d.properties[DEAL_PROPS.name] ?? `Deal ${d.id}`,
          channel: d.properties[DEAL_PROPS.channel] ?? "",
          budget: d.properties[DEAL_PROPS.budget],
          rejectWrites: d.properties[REJECT_WRITES] === "true",
          status: stageLabel(d.properties[DEAL_PROPS.stage]),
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
