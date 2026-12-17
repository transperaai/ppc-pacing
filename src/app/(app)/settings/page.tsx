import Link from "next/link";
import { Activity, SearchCheck, ShieldCheck, SlidersHorizontal, Target as TargetIcon, Users } from "lucide-react";
import { Card, Collapsible, EmptyState, PageHeader, Pill, SectionNav, SubText, Table, tableStyles } from "@/components/ui";
import { ClientLookup } from "./client-lookup";
import styles from "./settings.module.css";
import { CHANNEL_LABELS, SIZE_BAND_LABELS, SIZE_BANDS, type Channel, type Client } from "@/lib/clients";
import { CATALOGUE, formatValue, type SettingDef } from "@/lib/settings/catalogue";
import { describeChange } from "@/lib/settings/describe";
import { formatWhen } from "@/lib/format";
import { resolveSetting, SOURCE_LABELS, targetKey, type StoredSetting, type Target } from "@/lib/settings/resolve";
import { pageUserWith } from "@/server/page-access";
import { scopeLabel } from "@/server/settings/handlers";
import { supabaseDeps } from "@/server/supabase-deps";
import { SettingDialog, type DialogSetting, type DialogTarget } from "@/components/setting-dialog";

const toDialog = (d: SettingDef): DialogSetting => ({ key: d.key, label: d.label, kind: d.kind });

/**
 * The prototype's settings groups, in its order. A group shows once a ticket adds a setting
 * to it; each catalogue section sits under one group (as a sub-heading when a group has several).
 */
const GROUPS = [
  { id: "pacing", name: "Pacing", about: "When a client counts as off pace, and what gets flagged.", icon: <Activity size={16} />, sections: ["Pacing thresholds", "Budget suggestions"] },
  { id: "kpis", name: "KPI alerts", about: "When a KPI counts as off target, and how much volume it needs first.", icon: <TargetIcon size={16} />, sections: ["KPI alerts"] },
  { id: "connections", name: "Connections and safety", about: "Who can sign in, how HubSpot is read, and the switches that keep things safe.", icon: <ShieldCheck size={16} />, sections: ["Sign-in", "HubSpot", "Protections and system"] },
] as const;
type View = (typeof GROUPS)[number]["id"] | "overrides" | "lookup";

function currentAt(stored: StoredSetting[], target: Target): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  for (const d of CATALOGUE) {
    const hit = stored.find((s) => s.key === d.key && targetKey(s.target) === targetKey(target));
    out[d.key] = hit ? formatValue(d, hit.value) : null;
  }
  return out;
}

function normalTargets(def: SettingDef, stored: StoredSetting[]): DialogTarget[] {
  const targets: DialogTarget[] = [];
  const global: Target = { scope: "global" };
  const globalNow = currentAt(stored, global);
  // The global row always has a value: the saved one or the built-in default.
  globalNow[def.key] ??= formatValue(def, def.default) + " (default)";
  targets.push({ id: "global", label: "Everyone (normal value)", target: global, current: globalNow });
  if (def.scopes.includes("size_band")) {
    for (const b of SIZE_BANDS) {
      const t: Target = { scope: "size_band", sizeBand: b };
      targets.push({ id: targetKey(t), label: `${SIZE_BAND_LABELS[b]} size band`, target: t, current: currentAt(stored, t) });
    }
  }
  return targets;
}

function exceptionTargets(clients: Client[], stored: StoredSetting[]): DialogTarget[] {
  return clients.flatMap((c) => {
    const ts: Target[] = [{ scope: "client", clientId: c.id }, ...c.channels.map((ch): Target => ({ scope: "client_channel", clientId: c.id, channel: ch }))];
    return ts.map((t) => ({
      id: targetKey(t),
      label: t.scope === "client" ? `${c.name}: all channels` : `${c.name}: ${CHANNEL_LABELS[(t as { channel: Channel }).channel]} only`,
      target: t,
      current: currentAt(stored, t),
    }));
  });
}

/** A band or client value is an override of the normal one. */
const isOverride = (s: StoredSetting) => s.target.scope !== "global";

type Params = { group?: string; client?: string; channel?: string };

/**
 * Settings, laid out as the prototype's: the groups on the left, one group's settings on the
 * right (name and help on the left of each row, the value and Change on the right, its
 * overrides under the name), then the group's recent changes. Overrides lists every
 * band, client and channel value in one place.
 */
export default async function SettingsPage({ searchParams }: { searchParams: Promise<Params> }) {
  await pageUserWith("settings.view");
  const deps = await supabaseDeps();
  const [stored, clients, changes] = await Promise.all([deps.settingsStore.list(), deps.clients.list(), deps.changeLog.list()]);
  const byId = new Map(clients.map((c) => [c.id, c]));
  const scoped = CATALOGUE.filter((d) => d.scopes.includes("client"));
  const q = await searchParams;
  const view: View = q.client ? "lookup" : ((["pacing", "connections", "overrides", "lookup"] as const).find((v) => v === q.group) ?? "pacing");

  const overrides = stored
    .filter(isOverride)
    .map((s) => ({ s, def: CATALOGUE.find((d) => d.key === s.key), client: "clientId" in s.target ? (byId.get(s.target.clientId) ?? null) : null }))
    .sort((a, b) => (a.s.target.scope === "size_band" ? 0 : 1) - (b.s.target.scope === "size_band" ? 0 : 1) || (a.client?.name ?? "").localeCompare(b.client?.name ?? ""));
  const overrideLabel = (s: StoredSetting) => (s.target.scope === "size_band" ? `${SIZE_BAND_LABELS[s.target.sizeBand]} clients` : scopeLabel(s.target, "clientId" in s.target ? (byId.get(s.target.clientId) ?? null) : null));
  const changedCount = (sections: readonly string[]) =>
    CATALOGUE.filter((d) => sections.includes(d.section) && stored.some((s) => s.key === d.key)).length;

  const asked = q.client ? byId.get(q.client) : undefined;
  const askedChannel = asked && q.channel && asked.channels.includes(q.channel as Channel) ? (q.channel as Channel) : null;

  const row = (d: SettingDef) => {
    const normal = resolveSetting(d.key, stored);
    const own = overrides.filter((o) => o.s.key === d.key);
    return (
      <div key={d.key} className={styles.row}>
        <div className={styles.rowText}>
          <span className={styles.rowName}>
            {d.label}
            {normal.from !== "default" && <Pill status="brand" dot={false}>Changed</Pill>}
          </span>
          <SubText>{d.help}</SubText>
          {normal.from !== "default" && <SubText>Default {formatValue(d, d.default)}</SubText>}
          {own.length > 0 && (
            <Link href="/settings?group=overrides" className={styles.overrides}>
              {own.length} {own.length === 1 ? "override" : "overrides"}: {own.slice(0, 2).map((o) => `${overrideLabel(o.s)} ${formatValue(d, o.s.value)}`).join(", ")}
              {own.length > 2 ? ` and ${own.length - 2} more` : ""}
            </Link>
          )}
        </div>
        <div className={styles.rowValue}>
          <span className={styles.value}>{formatValue(d, normal.value)}</span>
          <SettingDialog trigger="Change" title={`Change: ${d.label}`} settings={[toDialog(d)]} targets={normalTargets(d, stored)} canRemove />
        </div>
      </div>
    );
  };

  let body;
  if (view === "overrides") {
    body = (
      <Card
        padded={false}
        title="Overrides"
        description="Every size band, client or channel that doesn't use the normal value. Change or remove them here."
        actions={clients.length ? <SettingDialog trigger="Add an exception" title="Add a client or channel exception" settings={scoped.map(toDialog)} targets={exceptionTargets(clients, stored)} /> : undefined}
      >
        {overrides.length === 0 ? (
          <EmptyState icon={<SlidersHorizontal size={22} />} title="No overrides">
            {clients.length ? "Every client uses the normal values." : "No clients yet. They arrive from HubSpot."}
          </EmptyState>
        ) : (
          <Table>
            <thead>
              <tr><th>Who</th><th>Setting</th><th>Normal</th><th>Their value</th><th><span className="sr-only">Actions</span></th></tr>
            </thead>
            <tbody>
              {overrides.map(({ s, def, client }) => (
                <tr key={`${s.key}|${targetKey(s.target)}`}>
                  <td>
                    {client ? <Link href={`/clients/${client.id}`}>{overrideLabel(s)}</Link> : overrideLabel(s)}
                    {s.target.scope === "size_band" && <SubText>Size band</SubText>}
                  </td>
                  <td>{def?.label ?? s.key}</td>
                  <td><SubText>{def ? formatValue(def, resolveSetting(def.key, stored).value) : "—"}</SubText></td>
                  <td><strong>{formatValue(def, s.value)}</strong></td>
                  <td className={tableStyles.actions}>
                    {def && (
                      <SettingDialog
                        trigger="Change"
                        title={`${scopeLabel(s.target, client)}: ${def.label}`}
                        settings={[toDialog(def)]}
                        targets={[{ id: targetKey(s.target), label: scopeLabel(s.target, client), target: s.target, current: currentAt(stored, s.target) }]}
                        canRemove
                      />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    );
  } else if (view === "lookup") {
    body = (
      <Card title="Which value does a client use?" description="Pick a client, and a channel if you like, to see each value it uses and where it comes from." padded={false}>
        <ClientLookup
          clients={clients.map((c) => ({ id: c.id, label: `${c.name}${c.sizeBand ? ` (${SIZE_BAND_LABELS[c.sizeBand]})` : ""}` }))}
          channels={Object.entries(CHANNEL_LABELS).map(([value, label]) => ({ value, label }))}
          client={asked?.id ?? ""}
          channel={askedChannel ?? ""}
        />
        {q.channel && asked && !askedChannel && <p className={styles.note}>{asked.name} doesn&apos;t run that channel, so this shows its client-wide values.</p>}
        {asked && (
          <Table>
            <thead>
              <tr>
                <th>
                  {asked.name}
                  {askedChannel ? ` · ${CHANNEL_LABELS[askedChannel]}` : ""}
                  {asked.sizeBand ? ` (${SIZE_BAND_LABELS[asked.sizeBand]} band)` : " (no size band)"}
                </th>
                <th>Uses</th>
                <th>Where it comes from</th>
              </tr>
            </thead>
            <tbody>
              {scoped.map((d) => {
                const eff = resolveSetting(d.key, stored, { clientId: asked.id, sizeBand: asked.sizeBand, channel: askedChannel });
                return (
                  <tr key={d.key}>
                    <td>{d.label}</td>
                    <td><strong>{formatValue(d, eff.value)}</strong></td>
                    <td>{SOURCE_LABELS[eff.from]}</td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
    );
  } else {
    const g = GROUPS.find((x) => x.id === view)!;
    const keys = new Set(CATALOGUE.filter((d) => (g.sections as readonly string[]).includes(d.section)).map((d) => d.key));
    const recent = changes.filter((e) => e.kind === "setting" && e.settingKey && keys.has(e.settingKey));
    body = (
      <>
        <Card padded={false} title={g.name} description={g.about} className={styles.group}>
          {g.sections.map((section) => {
            const defs = CATALOGUE.filter((d) => d.section === section);
            if (!defs.length) return null;
            return (
              <div key={section}>
                {g.sections.length > 1 && <h3 className={styles.sub}>{section}</h3>}
                {defs.map(row)}
              </div>
            );
          })}
        </Card>
        <Collapsible title={`Recent changes in ${g.name}`} count={recent.length}>
          {recent.length === 0 ? (
            <p className={styles.note}>No changes yet.</p>
          ) : (
            <Table>
              <thead>
                <tr><th>When</th><th>Who</th><th>Change</th><th>Before → after</th></tr>
              </thead>
              <tbody>
                {recent.slice(0, 20).map((e) => (
                  <tr key={e.id}>
                    <td style={{ whiteSpace: "nowrap" }}>{formatWhen(e.at)}</td>
                    <td>{e.actorName}</td>
                    <td>{e.subject}<SubText>{e.scopeLabel}</SubText></td>
                    <td style={{ whiteSpace: "nowrap" }}>{describeChange(e, e.before)} → <strong>{describeChange(e, e.after)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Collapsible>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Settings"
        description={<>Changes apply straight away, are logged on <Link href="/change-log">Change log</Link>, and can be restored.</>}
      />
      <SectionNav
        label="Settings groups"
        groups={[
          GROUPS.map((g) => ({ href: `/settings?group=${g.id}`, label: g.name, icon: g.icon, count: changedCount(g.sections), current: view === g.id })),
          [
            { href: "/settings?group=overrides", label: "Overrides", icon: <Users size={16} />, count: overrides.length, current: view === "overrides" },
            { href: "/settings?group=lookup", label: "Which value does a client use?", icon: <SearchCheck size={16} />, current: view === "lookup" },
          ],
        ]}
      >
        {body}
      </SectionNav>
    </>
  );
}
