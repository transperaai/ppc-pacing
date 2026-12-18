"use client";
import { EmptyState, Notice, Pill, SubText } from "@/components/ui";
import { SettingDialog, type DialogTarget } from "@/components/setting-dialog";
import { LiveSettings, useLiveSettings } from "@/components/live-settings";
import { UrlSwitch } from "@/components/url-controls";
import { can, type Role } from "@/lib/auth/permissions";
import { CHANNEL_LABELS, type Client } from "@/lib/clients";
import { formatValue, SETTING_GROUPS, type SettingDef } from "@/lib/settings/catalogue";
import { targetKey, type StoredSetting, type Target } from "@/lib/settings/resolve";
import { CLIENT_SCOPED, clientNormal, currentAt, exceptionWhere, valueWithout } from "@/lib/settings/view";
import styles from "../../settings/settings.module.css";
import own from "./client-settings.module.css";

/**
 * The client page's Settings tab (F-22), laid out as the prototype's: "Settings for <client>" with
 * "Only changed (n)" on the right, then each group's settings. Every row shows the normal value;
 * "Change" sets the client's own value (all channels or one channel), "Use normal" goes back.
 * Editors and Admins change them; Viewers see them.
 */
type Props = { client: Client; stored: StoredSetting[]; role: Role; only: boolean };

/**
 * Speed (17 Dec): drawn in the browser so a change shows the moment it's saved. The page passes
 * only the normal, size-band and this client's own values, never another client's.
 */
export function ClientSettings(props: Props) {
  return (
    <LiveSettings stored={props.stored}>
      <ClientSettingsBody {...props} />
    </LiveSettings>
  );
}

function ClientSettingsBody({ client, stored: fromServer, role, only }: Props) {
  const stored = useLiveSettings()?.stored ?? fromServer;
  const canEdit = can(role, "clientSettings.write");
  const mine = (key: string) =>
    stored.filter((s) => s.key === key && (s.target.scope === "client" || s.target.scope === "client_channel") && s.target.clientId === client.id);
  const total = CLIENT_SCOPED.filter((d) => mine(d.key).length > 0).length;

  const targets = (d: SettingDef): DialogTarget[] => {
    const ts: Target[] = [];
    if (d.scopes.includes("client")) ts.push({ scope: "client", clientId: client.id });
    if (d.scopes.includes("client_channel")) for (const ch of client.channels) ts.push({ scope: "client_channel", clientId: client.id, channel: ch });
    return ts.map((t) => ({ id: targetKey(t), label: t.scope === "client_channel" ? `${client.name}, ${CHANNEL_LABELS[t.channel]} only` : `${client.name}, all channels`, target: t, current: currentAt(stored, t) }));
  };

  const row = (d: SettingDef) => {
    const ov = mine(d.key);
    if (only && !ov.length) return null;
    const normal = formatValue(d, clientNormal(d, stored, client.sizeBand).value);
    return (
      <div key={d.key} id={`cs-${d.key}`} className={styles.row}>
        <div className={styles.rowText}>
          <span className={styles.rowName}>
            {d.label}
            {ov.length > 0 && <Pill status="brand" dot={false}>Changed</Pill>}
          </span>
          <SubText>{d.help}</SubText>
          <SubText>Normal: {normal}</SubText>
        </div>
        <div className={own.right}>
          {ov.map((o) => {
            const where = exceptionWhere(o.target);
            const label = `${client.name}, ${where.toLowerCase().startsWith("all") ? "all channels" : where}`;
            const without = formatValue(d, valueWithout(d.key, stored, o.target, client.sizeBand).value);
            const t: DialogTarget = { id: targetKey(o.target), label, target: o.target, current: currentAt(stored, o.target) };
            return (
              <div key={targetKey(o.target)} className={own.override}>
                <SubText>{where}</SubText>
                <span className={styles.value}>{formatValue(d, o.value)}</span>
                {canEdit && <SettingDialog mode="useNormal" trigger="Use normal" title={`Use normal: ${label}, ${d.label}`} settings={[{ key: d.key, label: d.label, kind: d.kind, options: d.options }]} targets={[t]} normal={without} />}
              </div>
            );
          })}
          {canEdit && (
            <SettingDialog
              trigger="Change"
              title={`${client.name}: ${d.label}`}
              settings={[{ key: d.key, label: d.label, kind: d.kind, options: d.options }]}
              targets={targets(d)}
              normal={normal}
            />
          )}
        </div>
      </div>
    );
  };

  const groups = SETTING_GROUPS.map((g) => ({ g, defs: CLIENT_SCOPED.filter((d) => d.group === g.id) })).filter((x) => x.defs.length);
  const shown = groups.map(({ g, defs }) => ({ g, rows: defs.map(row).filter(Boolean) })).filter((x) => x.rows.length);

  return (
    <div className={own.wrap}>
      <div className={own.top}>
        <div>
          <h2 className={own.title}>Settings for {client.name}</h2>
          <SubText>Everything uses the normal values from Settings unless you change it here. Changes apply straight away and are logged.</SubText>
        </div>
        <UrlSwitch name="only" label={`Only changed (${total})`} on={only} />
      </div>
      {!canEdit && <Notice tone="neutral">Only Editors and Admins can change a client&apos;s settings.</Notice>}
      {shown.length === 0 ? (
        <EmptyState title="Nothing changed for this client">It uses the normal values.</EmptyState>
      ) : (
        shown.map(({ g, rows }) => (
          <section key={g.id} className={own.group} aria-label={g.name}>
            <h3 className={own.groupHead}>{g.name}</h3>
            {rows}
          </section>
        ))
      )}
    </div>
  );
}
