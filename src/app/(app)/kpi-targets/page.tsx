import { PageHeader } from "@/components/ui";
import { can } from "@/lib/auth/permissions";
import { formatKpi, KPIS, OVERALL, overallMain, setupProgress, TEMPLATES } from "@/lib/kpis";
import { CHANNEL_LABELS } from "@/lib/clients";
import { editorOf, kpiWorld } from "@/server/kpis";
import { pageUserWith } from "@/server/page-access";
import { supabaseDeps } from "@/server/supabase-deps";
import { KpiTargetsView, type KpiTargetRow } from "./kpi-targets-view";

/**
 * KPI targets (F-18), laid out as the prototype's: the title and what it's for, how many
 * clients are complete with a bar, Incomplete / Complete / All with the AM switch and search,
 * then one row per client (channels, owner, type, main KPI, channels with a main KPI, status,
 * Set up or Edit). Picking rows offers "Apply client type template". Today's KPI alerts are on
 * the pacing board, not here.
 */
export default async function KpiTargetsPage() {
  const user = await pageUserWith("board.view");
  const deps = await supabaseDeps();
  const kw = await kpiWorld(deps);
  const rows: KpiTargetRow[] = kw.clients
    .map((c) => {
      const channels = c.channels.map((x) => x.channel);
      const p = setupProgress(c.setup, channels);
      const m = overallMain(c.setup);
      const target = m.kpi && !m.fromType ? (c.setup.scopes[OVERALL]?.kpis.find((l) => l.kpi === m.kpi)?.target ?? null) : null;
      return {
        id: c.client.id,
        name: c.client.name,
        am: c.client.accountManager ?? null,
        type: c.setup.clientType ? TEMPLATES[c.setup.clientType].name : null,
        main: m.kpi ? { name: KPIS[m.kpi].name, target: target === null ? null : formatKpi(m.kpi, target), fromType: m.fromType } : null,
        channels: channels.map((ch) => ({ channel: ch, label: CHANNEL_LABELS[ch], main: c.setup.scopes[ch]?.main && !p.missing.includes(ch) ? KPIS[c.setup.scopes[ch]!.main!].name : null })),
        have: p.have,
        of: p.of,
        complete: p.complete,
        editor: editorOf(c, kw.rules),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
  return (
    <>
      <PageHeader title="KPI targets" description="Set each client's main KPI and targets. Today's KPI alerts are on the pacing board." />
      <KpiTargetsView rows={rows} canEdit={can(user.role, "kpiTargets.write")} />
    </>
  );
}
