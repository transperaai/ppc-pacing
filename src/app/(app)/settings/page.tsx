import Link from "next/link";
import { SlidersHorizontal } from "lucide-react";
import { Button, Card, EmptyState, Field, PageHeader, Select, SubText, Table, tableStyles } from "@/components/ui";
import styles from "./settings.module.css";
import { CHANNEL_LABELS, SIZE_BAND_LABELS, SIZE_BANDS, type Channel, type Client } from "@/lib/clients";
import { CATALOGUE, formatValue, type SettingDef } from "@/lib/settings/catalogue";
import { resolveSetting, SOURCE_LABELS, targetKey, type StoredSetting, type Target } from "@/lib/settings/resolve";
import { pageUserWith } from "@/server/page-access";
import { scopeLabel } from "@/server/settings/handlers";
import { supabaseDeps } from "@/server/supabase-deps";
import { SettingDialog, type DialogSetting, type DialogTarget } from "@/components/setting-dialog";

const toDialog = (d: SettingDef): DialogSetting => ({ key: d.key, label: d.label, kind: d.kind });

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

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ client?: string; channel?: string }> }) {
  await pageUserWith("settings.view");
  const deps = await supabaseDeps();
  const [stored, clients] = await Promise.all([deps.settingsStore.list(), deps.clients.list()]);
  const byId = new Map(clients.map((c) => [c.id, c]));
  const sections = [...new Set(CATALOGUE.map((d) => d.section))];
  const scoped = CATALOGUE.filter((d) => d.scopes.includes("client"));

  const exceptions = stored
    .filter((s) => s.target.scope === "client" || s.target.scope === "client_channel")
    .map((s) => ({ s, def: CATALOGUE.find((d) => d.key === s.key), client: byId.get((s.target as { clientId: string }).clientId) ?? null }))
    .sort((a, b) => (a.client?.name ?? "").localeCompare(b.client?.name ?? ""));

  const q = await searchParams;
  const asked = q.client ? byId.get(q.client) : undefined;
  const askedChannel = asked && q.channel && asked.channels.includes(q.channel as Channel) ? (q.channel as Channel) : null;

  return (
    <>
      <PageHeader
        eyebrow="Admin"
        title="Settings"
        description={
          <>
            Normal values apply to everyone. A size band, client or channel can have its own value; the most specific one wins.
            Every change is logged on <Link href="/change-log">Change log</Link> and can be restored in one click.
          </>
        }
      />
      <div className={styles.stack}>
        {sections.map((section) => {
          const defs = CATALOGUE.filter((d) => d.section === section);
          const banded = defs.some((d) => d.scopes.includes("size_band"));
          return (
            <Card key={section} title={section} padded={false}>
              <Table>
                <thead>
                  <tr>
                    <th>Setting</th>
                    <th>Normal value</th>
                    {banded && SIZE_BANDS.map((b) => <th key={b}>{SIZE_BAND_LABELS[b]}</th>)}
                    <th><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {defs.map((d) => {
                    const normal = resolveSetting(d.key, stored);
                    return (
                      <tr key={d.key}>
                        <td>
                          {d.label}
                          <SubText>{d.help}</SubText>
                        </td>
                        <td>
                          <strong>{formatValue(d, normal.value)}</strong>
                          <SubText>{normal.from === "default" ? "Default" : "Saved"}</SubText>
                        </td>
                        {banded &&
                          SIZE_BANDS.map((b) => {
                            const own = d.scopes.includes("size_band")
                              ? stored.find((s) => s.key === d.key && s.target.scope === "size_band" && s.target.sizeBand === b)
                              : undefined;
                            return <td key={b}>{own ? <strong>{formatValue(d, own.value)}</strong> : <span className={styles.muted}>normal</span>}</td>;
                          })}
                        <td className={tableStyles.actions}>
                          <SettingDialog trigger="Change" title={`Change: ${d.label}`} settings={[toDialog(d)]} targets={normalTargets(d, stored)} canRemove />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            </Card>
          );
        })}

        <Card
          title="Client and channel exceptions"
          description="Clients or channels that don't use the normal value. These move to each client's Settings tab when client pages arrive."
          padded={false}
          actions={
            clients.length ? (
              <SettingDialog trigger="Add an exception" title="Add a client or channel exception" settings={scoped.map(toDialog)} targets={exceptionTargets(clients, stored)} primary />
            ) : undefined
          }
        >
          {exceptions.length === 0 ? (
            <EmptyState icon={<SlidersHorizontal size={22} />} title="No exceptions">
              {clients.length ? "Every client uses the normal values." : "No clients yet. They arrive from HubSpot."}
            </EmptyState>
          ) : (
            <Table>
              <thead>
                <tr><th>Client</th><th>Setting</th><th>Value</th><th><span className="sr-only">Actions</span></th></tr>
              </thead>
              <tbody>
                {exceptions.map(({ s, def, client }) => (
                  <tr key={`${s.key}|${targetKey(s.target)}`}>
                    <td>{scopeLabel(s.target, client)}</td>
                    <td>{def?.label ?? s.key}</td>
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

        <Card title="Which value does a client use?" description="Pick a client, and a channel if you like, to see each value it uses and where it comes from." padded={false}>
          <form className={styles.lookup} method="get">
            <Field label="Client" className={styles.lookupField}>
              {(id) => (
                <Select id={id} name="client" defaultValue={asked?.id ?? ""}>
                  <option value="">Choose a client</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}{c.sizeBand ? ` (${SIZE_BAND_LABELS[c.sizeBand]})` : ""}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Channel" className={styles.lookupField}>
              {(id) => (
                <Select id={id} name="channel" defaultValue={askedChannel ?? ""}>
                  <option value="">All channels</option>
                  {Object.entries(CHANNEL_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>{label}</option>
                  ))}
                </Select>
              )}
            </Field>
            <Button type="submit" variant="primary">Show</Button>
          </form>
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
      </div>
    </>
  );
}
