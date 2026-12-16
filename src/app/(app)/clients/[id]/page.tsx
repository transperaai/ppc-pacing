import Link from "next/link";
import { notFound } from "next/navigation";
import { Check } from "lucide-react";
import { Card, Collapsible, DetailList, EmptyState, LinkTabs, Notice, PageHeader, StatTile, SubText, Table, TabCount, tableStyles } from "@/components/ui";
import { ChannelMark, ClientPill, LinePill, money, shortDate } from "@/components/client-bits";
import { can } from "@/lib/auth/permissions";
import { agencyToday, clientView, lineState } from "@/lib/client-state";
import { CHANNEL_LABELS, PPC_STATUS_LABELS, REMOVED_REASON_LABELS, SIZE_BAND_LABELS, type ChannelDeal, type Client } from "@/lib/clients";
import { formatWhen } from "@/lib/format";
import { describeChange } from "@/lib/settings/describe";
import { pageUserWith } from "@/server/page-access";
import { supabaseDeps } from "@/server/supabase-deps";
import styles from "../clients.module.css";
import { AdFigures, monthToDate } from "./ad-figures";
import { MuteDialog } from "./mute-dialog";

function Lines({ client, lines, today, linked }: { client: Client; lines: ChannelDeal[]; today: string; linked: Set<string> }) {
  return (
    <Table>
      <thead>
        <tr>
          <th>Channel</th>
          <th>HubSpot deal</th>
          <th>Account manager</th>
          <th>PPC Status</th>
          <th className={tableStyles.num}>Budget a month</th>
          <th>Pacing</th>
        </tr>
      </thead>
      <tbody>
        {lines.map((d) => {
          const s = lineState(client, d, { today, hasLinkedAccount: linked.has(d.id) });
          return (
            <tr key={d.id}>
              <td>
                <span className={styles.channel}>
                  {d.channel && <ChannelMark channel={d.channel} />}
                  <strong>{d.channel ? CHANNEL_LABELS[d.channel] : "No channel"}</strong>
                </span>
                {!d.channel && <SubText>Performance Channel is {d.performanceChannel ? `"${d.performanceChannel}"` : "empty"} in HubSpot</SubText>}
              </td>
              <td>
                {d.dealName}
                <SubText>#{d.hubspotDealId}</SubText>
              </td>
              <td>{d.accountManager ?? "—"}</td>
              <td>{PPC_STATUS_LABELS[d.ppcStatus]}</td>
              <td className={tableStyles.num}>{money(d.monthlyBudget)}</td>
              <td>
                <LinePill label={s.label} />
                <SubText>
                  {s.removed && d.removedReason
                    ? REMOVED_REASON_LABELS[d.removedReason]
                    : s.needsSetup
                      ? "Not paced until a channel is set in HubSpot"
                      : s.status === "paused"
                        ? client.ppcStatus === "paused" ? "Client is Paused: shown, no alerts" : "Shown, no alerts"
                        : s.status === "ended"
                          ? "Not paced, history kept"
                          : s.waitingForData
                            ? s.alerted ? "Paced and alerted once data arrives" : "Paced once data arrives; alerts muted"
                            : s.alerted ? "Paced and alerted" : "Paced, alerts muted"}
                </SubText>
              </td>
            </tr>
          );
        })}
      </tbody>
    </Table>
  );
}

/** One client (F-01, F-04, F-05): what HubSpot holds for it, how each channel is treated, and its history. */
const TABS = [
  { id: "plan", label: "Plan & pacing" },
  { id: "campaigns", label: "Campaigns" },
  { id: "activity", label: "Activity" },
] as const;

/**
 * Laid out as the prototype's client page: breadcrumb and title with its status, the AM, band
 * and HubSpot record under it, Mute alerts on the right; the headline figures; then the tabs.
 */
export default async function ClientPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const user = await pageUserWith("board.view");
  const { id } = await params;
  const asked = (await searchParams).tab;
  const tab = TABS.find((t) => t.id === asked)?.id ?? "plan";
  const deps = await supabaseDeps();
  const [client, all, deals, links] = await Promise.all([deps.clients.get(id), deps.clients.list(), deps.deals.list(), deps.linkedAccounts.list()]);
  const linked = new Set(links.map((l) => l.dealId));
  if (!client) notFound();
  const today = agencyToday();
  const v = clientView(client, deals, today, linked);
  const mergedFrom = all.filter((c) => c.mergedInto === client.id);
  const mergedInto = client.mergedInto ? all.find((c) => c.id === client.mergedInto) : null;
  const history = await deps.changeLog.list({ clientIds: [client.id, ...mergedFrom.map((c) => c.id)], limit: 100 });
  const mtd = await monthToDate(deps, client.id);
  const waiting = v.liveLines.filter((d) => lineState(client, d, { today, hasLinkedAccount: linked.has(d.id) }).waitingForData);

  const shortDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });
  return (
    <>
      <PageHeader
        eyebrow={<><Link href="/clients">Clients</Link> / {client.name}</>}
        title={
          <span className={styles.headerPills}>
            {client.name} <ClientPill view={v} />
          </span>
        }
        description={`${client.accountManager ?? "No AM in HubSpot"} · ${client.sizeBand ? `${SIZE_BAND_LABELS[client.sizeBand]} band` : "No size band"} · HubSpot #${client.hubspotCompanyId ?? "—"}`}
        actions={can(user.role, "clients.write") && v.active ? <MuteDialog clientId={client.id} name={client.name} current={client.muteUntil ?? null} today={today} /> : undefined}
      />
      <div className={styles.stack}>
        {!v.active && (
          <Notice tone="info">
            {client.removedReason
              ? `${REMOVED_REASON_LABELS[client.removedReason]}${mergedInto ? ` (${mergedInto.name})` : ""}. `
              : client.ppcStatus === "ended"
                ? "PPC Status is Ended in HubSpot. "
                : "Every channel is Ended in HubSpot. "}
            Not paced and no alerts. Everything below is kept; set it back to Active in HubSpot and it returns as it was.
          </Notice>
        )}
        {v.muted && client.muteUntil && <Notice tone="info">Alerts are muted until {shortDate(client.muteUntil)} (set in the app). Pacing carries on.</Notice>}

        <div className={styles.tiles}>
          <StatTile
            label="Spent / budget"
            value={<>{mtd.spent !== null ? money(Math.round(mtd.spent)) : "—"} <span className={styles.of}>/ {money(client.totalBudget)}</span></>}
            note={mtd.to ? `Month to date, to ${shortDay(mtd.to)}` : "Waiting for data"}
          />
        </div>

        <LinkTabs
          label="Client sections"
          tabs={TABS.map((t) => ({
            href: t.id === "plan" ? `/clients/${client.id}` : `/clients/${client.id}?tab=${t.id}`,
            label: t.id === "activity" ? <>{t.label} <TabCount>{history.length}</TabCount></> : t.label,
            current: t.id === tab,
          }))}
        />

        {tab === "campaigns" && (v.active ? <AdFigures deps={deps} client={client} deals={v.liveLines} part="campaigns" /> : <Notice tone="neutral">Not active, so no figures load.</Notice>)}

        {tab === "activity" && (
          <Card title="History" description="Every change to this client, from HubSpot and in the app, newest first. Kept whatever happens to the client." padded={false}>
            {history.length === 0 ? (
              <EmptyState title="No changes yet">Changes from HubSpot and the app show here as they happen.</EmptyState>
            ) : (
              <Table>
                <thead>
                  <tr><th>When</th><th>Who</th><th>What changed</th><th>Before → after</th><th>Why</th></tr>
                </thead>
                <tbody>
                  {history.map((e) => (
                    <tr key={e.id}>
                      <td style={{ whiteSpace: "nowrap" }}>{formatWhen(e.at)}</td>
                      <td>{e.actorName}{e.source === "app" && <SubText>In the app</SubText>}</td>
                      <td>{e.subject}<SubText>{e.scopeLabel}</SubText></td>
                      <td>{describeChange(e, e.before)} → <strong>{describeChange(e, e.after)}</strong></td>
                      <td>{e.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
        )}

        {tab === "plan" && <>
        {v.active && <AdFigures deps={deps} client={client} deals={v.liveLines} />}

        <div className={styles.grid}>
          <Card title="Channels" description="One line per Performance Pipeline deal in HubSpot." padded={false}>
            {v.liveLines.length ? (
              <Lines client={client} lines={v.liveLines} today={today} linked={linked} />
            ) : (
              <EmptyState title="No live channels">Ended and removed channels are in Not active below.</EmptyState>
            )}
          </Card>
          <div className={styles.stack}>
            <Card title="From HubSpot">
              <DetailList
                items={[
                  { label: "Company", value: `#${client.hubspotCompanyId ?? "—"}` },
                  { label: "PPC Status", value: PPC_STATUS_LABELS[client.ppcStatus ?? "active"] },
                  { label: "Account manager", value: client.accountManager ?? "None" },
                  { label: "Client Total Budget", value: `${money(client.totalBudget)} a month` },
                  { label: "Size band", value: client.sizeBand ? SIZE_BAND_LABELS[client.sizeBand] : "Not set" },
                  { label: "Mute alerts", value: v.muted && client.muteUntil ? `Until ${shortDate(client.muteUntil)}` : "Off" },
                  ...(mergedFrom.length ? [{ label: "Merged in", value: mergedFrom.map((c) => c.name).join(", ") }] : []),
                ]}
              />
            </Card>
            {v.active && waiting.length > 0 && (
              <Card title="Waiting for data" description="Pacing starts once each channel's ad account is linked and the next daily load brings in its spend.">
                <ol className={styles.steps}>
                  <li>
                    <span className={`${styles.stepDot} ${styles.stepDone}`}><Check size={12} /></span>
                    <span>Client and {v.liveLines.length} channel deal{v.liveLines.length === 1 ? "" : "s"} in from HubSpot</span>
                  </li>
                  <li>
                    <span className={styles.stepDot}>2</span>
                    <span>Link the Windsor ad accounts<SubText>{waiting.map((d) => CHANNEL_LABELS[d.channel!]).join(", ")} (a later update)</SubText></span>
                  </li>
                  <li>
                    <span className={styles.stepDot}>3</span>
                    <span>First daily load at 6:00 am</span>
                  </li>
                </ol>
              </Card>
            )}
          </div>
        </div>

        {v.endedLines.length > 0 && v.active && (
          <Collapsible title="Not active" count={v.endedLines.length} description="Ended or removed in HubSpot. Not paced, history kept.">
            <Lines client={client} lines={v.endedLines} today={today} linked={linked} />
          </Collapsible>
        )}
        {!v.active && v.endedLines.length > 0 && (
          <Card title="Channels (not active)" padded={false}>
            <Lines client={client} lines={v.endedLines} today={today} linked={linked} />
          </Card>
        )}

        </>}
      </div>
    </>
  );
}
