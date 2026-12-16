import Link from "next/link";
import { Activity, Bell, Link2, SearchCheck, SlidersHorizontal, Target as TargetIcon, Trophy, Users, Wallet } from "lucide-react";
import type { ReactNode } from "react";
import { Card, Collapsible, EmptyState, Notice, PageHeader, Pill, SectionNav, SubText, Table } from "@/components/ui";
import { UrlSearch, UrlSwitch } from "@/components/url-controls";
import { ClientLookup } from "./client-lookup";
import styles from "./settings.module.css";
import { CHANNEL_LABELS, SIZE_BAND_LABELS, SIZE_BANDS, type Channel, type Client } from "@/lib/clients";
import { can, canSetAt } from "@/lib/auth/permissions";
import { CATALOGUE, formatValue, SETTING_GROUPS, type SettingDef, type SettingGroupId } from "@/lib/settings/catalogue";
import { resolveSetting, SOURCE_LABELS, targetKey, type StoredSetting, type Target } from "@/lib/settings/resolve";
import { changedOrExcepted, CLIENT_SCOPED, currentAt, exceptionOwner, exceptionsOf, isChangedFromDefault, matchesSearch, valueWithout } from "@/lib/settings/view";
import { formatWhen } from "@/lib/format";
import { pageUserWith } from "@/server/page-access";
import { supabaseDeps } from "@/server/supabase-deps";
import { SettingDialog, type DialogSetting, type DialogTarget } from "@/components/setting-dialog";
import { ChangeDetails } from "../change-log/change-details";
import { canRestoreChange, changeView } from "../change-log/view";

const toDialog = (d: SettingDef): DialogSetting => ({ key: d.key, label: d.label, kind: d.kind });

const ICONS: Record<SettingGroupId, ReactNode> = {
  pacing: <Activity size={16} />,
  kpi: <TargetIcon size={16} />,
  budgets: <Wallet size={16} />,
  winners: <Trophy size={16} />,
  slack: <Bell size={16} />,
  connections: <Link2 size={16} />,
};

/** Where a normal value can be set: everyone, or one size band (Admins only). */
function normalTargets(def: SettingDef, stored: StoredSetting[]): DialogTarget[] {
  const global: Target = { scope: "global" };
  const globalNow = currentAt(stored, global);
  globalNow[def.key] ??= formatValue(def, def.default) + " (default)";
  const targets: DialogTarget[] = [{ id: "global", label: "Everyone (normal value)", target: global, current: globalNow }];
  if (def.scopes.includes("size_band")) {
    for (const b of SIZE_BANDS) {
      const t: Target = { scope: "size_band", sizeBand: b };
      targets.push({ id: targetKey(t), label: `${SIZE_BAND_LABELS[b]} size band`, target: t, current: currentAt(stored, t) });
    }
  }
  return targets;
}

/** Settings with a normal value. A client-only one (the channel split lock) is set on the client's page. */
const SHOWN = CATALOGUE.filter((d) => d.scopes.includes("global"));

type Params = { group?: string; q?: string; changed?: string; client?: string; channel?: string };

/**
 * Settings (F-22), laid out as the prototype's: "Find a setting", the six groups, Overrides and
 * "Only changed" on the left; one group's everyday settings on the right with the rest under
 * "More settings", then the group's recent changes. Every value here is the normal value; client
 * and channel exceptions are set on the client's Settings tab and listed under Overrides.
 * Admins change values; Editors see it all read-only.
 */
export default async function SettingsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const user = await pageUserWith("settings.view");
  const admin = can(user.role, "settings.write");
  const deps = await supabaseDeps();
  const [stored, clients, changes] = await Promise.all([deps.settingsStore.list(), deps.clients.list(), deps.changeLog.list()]);
  const byId = new Map(clients.map((c) => [c.id, c]));
  const changeById = new Map(changes.map((e) => [e.id, e]));
  const q = await searchParams;
  const search = (q.q ?? "").trim();
  const onlyChanged = q.changed === "1";
  const groups = SETTING_GROUPS.filter((g) => SHOWN.some((d) => d.group === g.id));
  type View = SettingGroupId | "overrides" | "lookup" | "results";
  const view: View = search || onlyChanged ? "results" : q.client ? "lookup" : (([...groups.map((g) => g.id), "overrides", "lookup"] as const).find((v) => v === q.group) ?? groups[0].id);

  const exceptions = exceptionsOf(stored)
    .map((s) => ({ s, def: CATALOGUE.find((d) => d.key === s.key), client: "clientId" in s.target ? (byId.get(s.target.clientId) ?? null) : null }))
    .filter((o): o is typeof o & { def: SettingDef } => !!o.def);
  const changedCount = (g: SettingGroupId) => SHOWN.filter((d) => d.group === g && changedOrExcepted(d, stored)).length;

  const row = (d: SettingDef, withGroup = false) => {
    const normal = resolveSetting(d.key, stored);
    const changed = isChangedFromDefault(d, stored);
    return (
      <div key={d.key} id={`s-${d.key}`} className={styles.row}>
        <div className={styles.rowText}>
          {withGroup && <span className={styles.groupName}>{SETTING_GROUPS.find((g) => g.id === d.group)?.name}</span>}
          <span className={styles.rowName}>
            {d.label}
            {changed && <Pill status="brand" dot={false}>Changed</Pill>}
          </span>
          <SubText>{d.help}</SubText>
          {changed && <SubText>Default {formatValue(d, d.default)}</SubText>}
        </div>
        <div className={styles.rowValue}>
          <span className={styles.value}>{formatValue(d, normal.value)}</span>
          {admin && <SettingDialog trigger="Change" title={`Change: ${d.label}`} settings={[toDialog(d)]} targets={normalTargets(d, stored)} canRemove />}
        </div>
      </div>
    );
  };

  const readOnly = !admin && (
    <Notice tone="neutral">
      Settings are read-only for Editors: only Admins change the normal values. You can set a client&apos;s own values on its Settings tab, from the client page.
    </Notice>
  );

  let body: ReactNode;
  if (view === "results") {
    const hits = SHOWN.filter((d) => matchesSearch(d, search) && (!onlyChanged || changedOrExcepted(d, stored)));
    body = (
      <Card
        padded={false}
        title={search ? `Settings matching “${search}”` : "Changed from default"}
        description={`${hits.length} setting${hits.length === 1 ? "" : "s"}${search && onlyChanged ? ", changed only" : ""}`}
        className={styles.group}
      >
        {hits.length ? hits.map((d) => row(d, true)) : <p className={styles.empty}>{search ? "No settings match. Try another word." : "Nothing has been changed from the defaults."}</p>}
      </Card>
    );
  } else if (view === "overrides") {
    // Grouped as the prototype: size bands first, then clients A to Z.
    const owners = new Map<string, typeof exceptions>();
    for (const o of exceptions) {
      const k = o.s.target.scope === "size_band" ? `band:${o.s.target.sizeBand}` : `client:${o.client?.name ?? ""}:${o.client?.id ?? ""}`;
      owners.set(k, [...(owners.get(k) ?? []), o]);
    }
    const order = [...owners.keys()].sort((a, b) => (a.startsWith("band") ? 0 : 1) - (b.startsWith("band") ? 0 : 1) || a.localeCompare(b));
    body = (
      <Card padded={false} title="Overrides" description="Every size band, client or channel that doesn't use the normal value, with the normal value beside it. To add one for a client, open the client and go to its Settings tab." className={styles.group}>
        {order.length === 0 ? (
          <EmptyState icon={<SlidersHorizontal size={22} />} title="No overrides">Every client uses the normal values.</EmptyState>
        ) : (
          order.map((k) => {
            const list = owners.get(k)!;
            const first = list[0];
            const owner = exceptionOwner(first.s.target, first.client);
            return (
              <div key={k} className={styles.owner}>
                <h3 className={styles.ownerHead}>
                  {first.client ? <Link href={`/clients/${first.client.id}?tab=settings`}>{owner}</Link> : owner}
                  {first.s.target.scope === "size_band" && <SubText>(size band)</SubText>}
                </h3>
                {list.map(({ s, def, client }) => {
                  const normal = valueWithout(def.key, stored, s.target, client?.sizeBand ?? null);
                  const editable = canSetAt(user.role, s.target.scope) && admin;
                  const where = s.target.scope === "client_channel" ? `${CHANNEL_LABELS[s.target.channel]} only` : null;
                  const label = `${owner}${where ? `, ${where}` : ""}`;
                  return (
                    <div key={`${s.key}|${targetKey(s.target)}`} className={styles.row}>
                      <div className={styles.rowText}>
                        <span className={styles.rowName}>
                          {def.label}
                          {where && <SubText>{where}</SubText>}
                        </span>
                        <SubText>Normal {formatValue(def, normal.value)}</SubText>
                      </div>
                      <div className={styles.rowValue}>
                        <span className={styles.value}>{formatValue(def, s.value)}</span>
                        {editable && (
                          <>
                            <SettingDialog trigger="Change" title={`${label}: ${def.label}`} settings={[toDialog(def)]} targets={[{ id: targetKey(s.target), label, target: s.target, current: currentAt(stored, s.target) }]} normal={formatValue(def, normal.value)} />
                            <SettingDialog mode="useNormal" trigger="Use normal" title={`${label}: use the normal ${def.label.toLowerCase()}`} settings={[toDialog(def)]} targets={[{ id: targetKey(s.target), label, target: s.target, current: currentAt(stored, s.target) }]} normal={formatValue(def, normal.value)} />
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })
        )}
      </Card>
    );
  } else if (view === "lookup") {
    const asked = q.client ? byId.get(q.client) : undefined;
    const askedChannel = asked && q.channel && asked.channels.includes(q.channel as Channel) ? (q.channel as Channel) : null;
    body = <Lookup clients={clients} asked={asked} askedChannel={askedChannel} channelAsked={!!q.channel} stored={stored} />;
  } else {
    const g = SETTING_GROUPS.find((x) => x.id === view)!;
    const defs = SHOWN.filter((d) => d.group === g.id);
    const main = defs.filter((d) => !d.more);
    const more = defs.filter((d) => d.more);
    const keys = new Set(defs.map((d) => d.key));
    const recent = changes.filter((e) => e.kind === "setting" && e.settingKey && keys.has(e.settingKey));
    const sections = [...new Set(main.map((d) => d.section))];
    body = (
      <>
        <Card padded={false} title={g.name} description={g.about} className={styles.group}>
          {sections.map((section) => (
            <div key={section || "main"}>
              {section && <h3 className={styles.sub}>{section}</h3>}
              {main.filter((d) => d.section === section).map((d) => row(d))}
            </div>
          ))}
          {more.length > 0 && (
            <Collapsible flush title="More settings" count={more.length}>
              {more.map((d) => row(d))}
            </Collapsible>
          )}
        </Card>
        <Collapsible title={`Recent changes in ${g.name}`} count={recent.length}>
          {recent.length === 0 ? (
            <p className={styles.note}>No changes yet.</p>
          ) : (
            <Table>
              <thead>
                <tr><th>When</th><th>Who</th><th>Change</th><th>Before → after</th><th><span className="sr-only">View</span></th></tr>
              </thead>
              <tbody>
                {recent.slice(0, 20).map((e) => {
                  const v = changeView(e, changeById);
                  return (
                    <tr key={e.id}>
                      <td style={{ whiteSpace: "nowrap" }}>{formatWhen(e.at)}</td>
                      <td>{e.actorName}</td>
                      <td>{e.subject}<SubText>{e.scopeLabel}</SubText></td>
                      <td style={{ whiteSpace: "nowrap" }}>
                        {v.before} → <strong>{v.after}</strong>
                        {v.action === "restored" && <> <Pill status="brand" dot={false}>Restored</Pill></>}
                        {v.restoredNote && <> <Pill status="neutral" dot={false}>Undone</Pill></>}
                      </td>
                      <td><ChangeDetails change={v} canRestore={canRestoreChange(user.role, e)} /></td>
                    </tr>
                  );
                })}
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
        top={<UrlSearch name="q" value={search} placeholder="Find a setting" drop={["client", "channel"]} />}
        foot={<UrlSwitch name="changed" label="Only changed" on={onlyChanged} drop={["client", "channel"]} />}
        groups={[
          groups.map((g) => ({ href: `/settings?group=${g.id}`, label: g.name, icon: ICONS[g.id], count: changedCount(g.id), current: view === g.id })),
          [
            { href: "/settings?group=overrides", label: "Overrides", icon: <Users size={16} />, count: exceptions.length, current: view === "overrides" },
            { href: "/settings?group=lookup", label: "Which value does a client use?", icon: <SearchCheck size={16} />, current: view === "lookup" },
          ],
        ]}
      >
        {readOnly}
        {body}
      </SectionNav>
    </>
  );
}

/** #2's "Which value does a client use?": each value a client (and channel) uses and where it comes from. */
function Lookup({ clients, asked, askedChannel, channelAsked, stored }: { clients: Client[]; asked: Client | undefined; askedChannel: Channel | null; channelAsked: boolean; stored: StoredSetting[] }) {
  return (
    <Card title="Which value does a client use?" description="Pick a client, and a channel if you like, to see each value it uses and where it comes from." padded={false}>
      <ClientLookup
        clients={clients.map((c) => ({ id: c.id, label: `${c.name}${c.sizeBand ? ` (${SIZE_BAND_LABELS[c.sizeBand]})` : ""}` }))}
        channels={Object.entries(CHANNEL_LABELS).map(([value, label]) => ({ value, label }))}
        client={asked?.id ?? ""}
        channel={askedChannel ?? ""}
      />
      {channelAsked && asked && !askedChannel && <p className={styles.note}>{asked.name} doesn&apos;t run that channel, so this shows its client-wide values.</p>}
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
            {CLIENT_SCOPED.map((d) => {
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
}
