import Link from "next/link";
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
    <div className="stack">
      <div className="card">
        <h1 style={{ fontSize: 22, marginTop: 0 }}>Settings</h1>
        <p className="muted">
          Normal values apply to everyone. A size band, client or channel can have its own value; the most specific one wins.
          Every change is logged on <Link href="/change-log">Change log</Link> and can be restored in one click.
        </p>
      </div>

      {sections.map((section) => {
        const defs = CATALOGUE.filter((d) => d.section === section);
        const banded = defs.some((d) => d.scopes.includes("size_band"));
        return (
          <section className="card" key={section}>
            <h2>{section}</h2>
            <table>
              <thead>
                <tr>
                  <th>Setting</th>
                  <th>Normal value</th>
                  {banded && SIZE_BANDS.map((b) => <th key={b}>{SIZE_BAND_LABELS[b]}</th>)}
                  <th />
                </tr>
              </thead>
              <tbody>
                {defs.map((d) => {
                  const normal = resolveSetting(d.key, stored);
                  return (
                    <tr key={d.key}>
                      <td>
                        {d.label}
                        <div className="muted">{d.help}</div>
                      </td>
                      <td>
                        <strong>{formatValue(d, normal.value)}</strong>
                        <div className="muted">{normal.from === "default" ? "Normal value (default)" : "Normal value"}</div>
                      </td>
                      {banded &&
                        SIZE_BANDS.map((b) => {
                          const own = d.scopes.includes("size_band")
                            ? stored.find((s) => s.key === d.key && s.target.scope === "size_band" && s.target.sizeBand === b)
                            : undefined;
                          return <td key={b}>{own ? formatValue(d, own.value) : <span className="muted">normal</span>}</td>;
                        })}
                      <td>
                        <SettingDialog trigger="Change" title={`Change: ${d.label}`} settings={[toDialog(d)]} targets={normalTargets(d, stored)} canRemove />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        );
      })}

      <section className="card">
        <h2>Client and channel exceptions</h2>
        <p className="muted">Clients or channels that don&apos;t use the normal value. These move to each client&apos;s Settings tab when client pages arrive.</p>
        {exceptions.length === 0 ? (
          <p className="empty">No exceptions. Every client uses the normal values.</p>
        ) : (
          <table>
            <thead>
              <tr><th>Client</th><th>Setting</th><th>Value</th><th /></tr>
            </thead>
            <tbody>
              {exceptions.map(({ s, def, client }) => (
                <tr key={`${s.key}|${targetKey(s.target)}`}>
                  <td>{scopeLabel(s.target, client)}</td>
                  <td>{def?.label ?? s.key}</td>
                  <td>{formatValue(def, s.value)}</td>
                  <td>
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
          </table>
        )}
        <div style={{ marginTop: 12 }}>
          {clients.length ? (
            <SettingDialog trigger="Add an exception" title="Add a client or channel exception" settings={scoped.map(toDialog)} targets={exceptionTargets(clients, stored)} primary />
          ) : (
            <p className="muted">No clients yet. They arrive from HubSpot.</p>
          )}
        </div>
      </section>

      <section className="card">
        <h2>Which value does a client use?</h2>
        <form className="row" method="get">
          <select name="client" defaultValue={asked?.id ?? ""} aria-label="Client">
            <option value="">Choose a client</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}{c.sizeBand ? ` (${SIZE_BAND_LABELS[c.sizeBand]})` : ""}
              </option>
            ))}
          </select>
          <select name="channel" defaultValue={askedChannel ?? ""} aria-label="Channel">
            <option value="">All channels</option>
            {Object.entries(CHANNEL_LABELS).map(([k, label]) => (
              <option key={k} value={k}>{label}</option>
            ))}
          </select>
          <button type="submit">Show</button>
        </form>
        {asked && (
          <table style={{ marginTop: 12 }}>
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
          </table>
        )}
        {q.channel && asked && !askedChannel && <p className="muted">{asked.name} doesn&apos;t run that channel, so this shows its client-wide values.</p>}
      </section>
    </div>
  );
}
