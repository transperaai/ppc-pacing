import Link from "next/link";
import { BellRing } from "lucide-react";
import {
  Card,
  ChannelIcon,
  Count,
  EmptyState,
  FilterForm,
  LinkTabs,
  PageHeader,
  Pill,
  SearchField,
  Select,
  StatusDot,
  SubText,
  Table,
  TabCount,
  Tag,
  Toolbar,
  buttonClass,
} from "@/components/ui";
import { CHANNEL_ICON } from "@/components/channel-icon-map";
import { alertLevel, levelWord, toneRank } from "@/lib/alert-level";
import { ROUTE_LABELS, SEVERITY_LABELS, ageOf, alertTypeName, defaultWho, isMineAlert, ordinal, type AlertRouteKey } from "@/lib/alerts";
import { can } from "@/lib/auth/permissions";
import { CHANNEL_LABELS, type Channel } from "@/lib/clients";
import { formatWhen } from "@/lib/format";
import type { Alert, AlertStatus } from "@/server/deps";
import { pageUserWith } from "@/server/page-access";
import { supabaseDeps } from "@/server/supabase-deps";
import { AlertActions } from "./alert-actions";
import { ClickRow } from "./alert-row";
import styles from "./alerts.module.css";

type Tab = AlertStatus;
type Params = { tab?: string; who?: string; type?: string; ch?: string; route?: string; q?: string };

const TABS: { key: Tab; label: string }[] = [
  { key: "open", label: "Open" },
  { key: "known", label: "Known" },
  { key: "closed", label: "Closed" },
];
const SEVERITY_ORDER = { critical: 0, high: 1, warn: 2, info: 3 } as const;

const shortDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });
/** Under "how it was sent": how long it's been open, or for a Known alert when it reminds again. */
const sentLine = (a: Alert, now: Date) => (a.status === "known" ? `Known ${ageOf(a.knownAt ?? a.openedAt, now)} ago · reminds ${a.remindOn ? shortDay(a.remindOn) : "on the next load"}` : `${ageOf(a.openedAt, now)} open`);

/** Where a row goes: the client's Activity tab at this alert, or Clients & accounts for an unmapped account. */
const hrefFor = (a: Alert) => (a.clientId ? `/clients/${a.clientId}?tab=alerts&alert=${a.ref}#alert-${a.ref}` : "/clients/accounts");

/**
 * The Alerts log, laid out as the prototype's: Open / Known / Closed tabs with counts and
 * Mine / All AMs on the right, then the type, channel and "sent" filters with the count and
 * search, then one row per alert (client and AM, the alert with its reference, how it was
 * sent and for how long it's been open, Mark known and Resolve). A row opens the client's
 * Activity tab.
 */
export default async function AlertsLogPage({ searchParams }: { searchParams: Promise<Params> }) {
  const user = await pageUserWith("board.view");
  const p = await searchParams;
  const deps = await supabaseDeps();
  const [all, clients] = await Promise.all([deps.alerts.list(), deps.clients.list()]);
  const now = deps.now();
  const canEdit = can(user.role, "alerts.write");
  const tab: Tab = TABS.some((t) => t.key === p.tab) ? (p.tab as Tab) : "open";
  // Staff's to-do list (Austin, 17 Dec): AMs and escalation contacts open on their own open alerts.
  // Whose alerts: mine, all, or one AM, from the same account manager dropdown as the board (Austin, 17 Dec).
  const who = p.who?.trim() ? p.who.trim() : defaultWho(user);
  const clientName = new Map(clients.map((c) => [c.id, c.name]));

  const isMine = (a: Alert) => isMineAlert(a, user);
  const q = (p.q ?? "").trim().toLowerCase();
  const narrowed = all.filter(
    (a) =>
      (who === "all" || (who === "mine" ? isMine(a) : a.accountManager === who)) &&
      (!p.type || a.type === p.type) &&
      (!p.ch || a.channel === p.ch) &&
      (!q || `${a.clientId ? clientName.get(a.clientId) : a.title} ${a.ref} ${alertTypeName(a.type)}`.toLowerCase().includes(q)),
  );
  const list = narrowed
    .filter((a) => a.status === tab && (tab === "closed" || !p.route || a.route === p.route))
    .sort((a, b) =>
      tab === "closed"
        ? (b.closedAt ?? "").localeCompare(a.closedAt ?? "")
        : toneRank(alertLevel(a, now).tone) - toneRank(alertLevel(b, now).tone) || SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || a.openedAt.localeCompare(b.openedAt),
    );

  const ams = [...new Set(all.map((a) => a.accountManager).filter((a): a is string => !!a))].sort();
  const types = [...new Set(all.map((a) => a.type))].sort((a, b) => alertTypeName(a).localeCompare(alertTypeName(b)));
  const channels = [...new Set(all.map((a) => a.channel).filter((c): c is string => !!c))] as Channel[];
  const keep = { who: who === defaultWho(user) ? undefined : who, type: p.type, ch: p.ch, route: p.route, q: p.q };
  const href = (over: Record<string, string | undefined>) => {
    const s = new URLSearchParams(Object.entries({ tab: tab === "open" ? undefined : tab, ...keep, ...over }).filter(([, v]) => v) as [string, string][]);
    return `/alerts${s.size ? `?${s}` : ""}`;
  };

  return (
    <>
      <PageHeader
        title="Alerts log"
        description={who === "mine" ? "Your alerts to action: the clients you look after, and anything escalated to you. Every alert has its reference ID." : "Every alert with its reference ID. Open, known and closed."}
      />
      <div className={styles.bar}>
        <LinkTabs
          label="Alerts"
          tabs={TABS.map((t) => ({
            href: href({ tab: t.key === "open" ? undefined : t.key }),
            label: <>{t.label} <TabCount>{narrowed.filter((a) => a.status === t.key).length}</TabCount></>,
            current: t.key === tab,
          }))}
        />
      </div>
      <FilterForm action="/alerts" keep={{ tab: tab === "open" ? undefined : tab }}>
        <Toolbar
          className={styles.toolbar}
          start={
            <>
              <Select name="who" defaultValue={who} aria-label="Account manager" className={styles.select}>
                <option value="mine">My alerts</option>
                <option value="all">All account managers</option>
                {ams.map((a) => <option key={a} value={a}>{a}</option>)}
              </Select>
              <Select name="type" defaultValue={p.type ?? ""} aria-label="Alert type" className={styles.select}>
                <option value="">All alert types</option>
                {types.map((t) => <option key={t} value={t}>{alertTypeName(t)}</option>)}
              </Select>
              <Select name="ch" defaultValue={p.ch ?? ""} aria-label="Channel" className={styles.select}>
                <option value="">All channels</option>
                {channels.map((c) => <option key={c} value={c}>{CHANNEL_LABELS[c] ?? c}</option>)}
              </Select>
              {tab !== "closed" && (
                <Select name="route" defaultValue={p.route ?? ""} aria-label="How it was sent" className={styles.select}>
                  <option value="">Sent any way</option>
                  {(Object.keys(ROUTE_LABELS) as AlertRouteKey[]).map((r) => <option key={r} value={r}>{ROUTE_LABELS[r]}</option>)}
                </Select>
              )}
            </>
          }
          end={
            <>
              <Count>{list.length} alert{list.length === 1 ? "" : "s"}</Count>
              <SearchField name="q" defaultValue={p.q ?? ""} placeholder="Search client or ref" aria-label="Search client or reference" />
            </>
          }
        />
      </FilterForm>
      <Card padded={false}>
        {list.length === 0 ? (
          <EmptyState
            icon={<BellRing size={22} />}
            title={tab === "open" ? (who === "mine" && !(p.type || p.ch || p.route || q) ? "Nothing needs you right now" : "No open alerts match") : tab === "known" ? "Nothing marked as known" : "No closed alerts match"}
            action={who === "mine" ? <Link href={href({ who: defaultWho(user) === "all" ? undefined : "all" })} className={buttonClass("secondary", "sm")}>See all account managers</Link> : undefined}
          >
            {tab === "open"
              ? "Alerts open here after the morning load, one per problem, and close themselves when it's fixed."
              : tab === "known"
                ? "An alert marked known stays open with its note and goes quiet until the day you chose. Then, if it's still there, it comes back to Open and the AM is reminded."
                : "Alerts close here when a load finds the problem fixed, or when someone resolves them."}
          </EmptyState>
        ) : (
          <Table className={styles.table}>
            <thead>
              <tr>
                <th className={styles.dot}><span className="sr-only">Severity</span></th>
                <th>Client</th>
                <th>Alert</th>
                <th>{tab === "closed" ? "Opened" : "Sent"}</th>
                <th className={styles.actions}>{tab === "closed" ? "Closed" : <span className="sr-only">Actions</span>}</th>
              </tr>
            </thead>
            <tbody>
              {list.map((a) => {
                const name = a.clientId ? (clientName.get(a.clientId) ?? "Client") : "Unmapped account";
                const ch = a.channel as Channel | null;
                // One rule for colour (alert colours, 17 Dec): the dot, and one red word at most.
                const lv = alertLevel(a, now);
                return (
                  <ClickRow key={a.id} href={hrefFor(a)} label={a.clientId ? `Open ${name}` : "Open Clients & accounts"} className={styles.row}>
                    <td className={styles.dot}>
                      <span title={levelWord(lv, SEVERITY_LABELS[a.severity])}><StatusDot status={lv.tone} /></span>
                    </td>
                    <td className={styles.client}>
                      {a.clientId ? <Link href={hrefFor(a)}>{name}</Link> : <strong>{name}</strong>}
                      <SubText>{a.accountManager ?? "Unassigned"}</SubText>
                    </td>
                    <td>
                      <span className={styles.name}>
                        {ch && CHANNEL_ICON[ch] && <ChannelIcon channel={CHANNEL_ICON[ch]} size={18} label={CHANNEL_LABELS[ch]} />}
                        <strong>{alertTypeName(a.type)}</strong>
                        <Tag>{a.ref}</Tag>
                        {lv.level === "critical" && <Pill status={lv.tone} dot={false}>{levelWord(lv, SEVERITY_LABELS[a.severity])}</Pill>}
                      </span>
                      <SubText className={styles.detail}>{a.detail}</SubText>
                      {a.knownNote && (
                        <span className={`${styles.known} ${styles.detail}`}>
                          Known: <q>{a.knownNote}</q> · {a.knownBy}
                        </span>
                      )}
                    </td>
                    {tab === "closed" ? (
                      <>
                        <td className={styles.sent}>
                          Open {formatWhen(a.openedAt)}
                          <SubText>{ROUTE_LABELS[a.route]}</SubText>
                        </td>
                        <td className={styles.closed}>
                          {formatWhen(a.closedAt)}
                          <SubText>{a.closedReason ?? (a.closedBy ? `Resolved by ${a.closedBy}` : "Cleared on a load")}</SubText>
                        </td>
                      </>
                    ) : (
                      <>
                        <td className={styles.sent}>
                          {ROUTE_LABELS[a.route]}
                          <SubText>{sentLine(a, now)}</SubText>
                          {a.reminders > 0 && (
                            <Pill status="neutral" dot={false}>
                              {ordinal(a.reminders)} reminder
                            </Pill>
                          )}
                        </td>
                        <td className={styles.actions}>
                          {a.type === "unmapped" ? (
                            <Link href="/clients/accounts" className={buttonClass("secondary", "sm")}>Link account</Link>
                          ) : (
                            <AlertActions id={a.id} alertRef={a.ref} status={a.status as "open" | "known"} canEdit={canEdit} type={a.type} />
                          )}
                        </td>
                      </>
                    )}
                  </ClickRow>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
