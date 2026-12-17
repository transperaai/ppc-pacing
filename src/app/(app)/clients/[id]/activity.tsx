import { ArrowRight, Bell, Building2, History, Settings2, User } from "lucide-react";
import { Card, EmptyState, Pill, Tag, TabCount, type Status } from "@/components/ui";
import { SEVERITY_LABELS, ageOf, ordinal } from "@/lib/alerts";
import { describeChange } from "@/lib/settings/describe";
import type { Alert, ChangeEntry, ChangeSource } from "@/server/deps";
import { AlertActions } from "../../alerts/alert-actions";
import styles from "./client.module.css";

const TZ = "Australia/Melbourne";
const dayKey = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(iso));
const dayLong = (iso: string) => new Intl.DateTimeFormat("en-AU", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" }).format(new Date(iso));
const time = (iso: string) => new Intl.DateTimeFormat("en-AU", { timeZone: TZ, hour: "numeric", minute: "2-digit" }).format(new Date(iso));
const SOURCE: Record<ChangeSource, { label: string; icon: typeof User }> = {
  app: { label: "In the app", icon: User },
  hubspot: { label: "HubSpot", icon: Building2 },
  system: { label: "Automatic", icon: Settings2 },
};
const VERB: Record<ChangeEntry["action"], string> = { changed: "changed", removed: "set back to normal", restored: "restored" };
const SEVERITY_TONE: Record<Alert["severity"], Status> = { critical: "critical", high: "critical", warn: "over", info: "neutral" };
const SEVERITY_ORDER = { critical: 0, high: 1, warn: 2, info: 3 } as const;
const shortDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });

/**
 * The prototype's Activity tab: what is still open for the client (its open alerts), then
 * everything that has happened to it, grouped by day, newest first, with who did it, the
 * before and after, where it came from and why.
 */
export function Activity({ name, alerts: all, history, now, today, canEdit, focusRef }: { name: string; alerts: Alert[]; history: ChangeEntry[]; now: Date; today: string; canEdit: boolean; focusRef?: string }) {
  // Open first (worst first, then oldest), then Known.
  const alerts = [...all].sort((a, b) => (a.status === b.status ? 0 : a.status === "open" ? -1 : 1) || SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || a.openedAt.localeCompare(b.openedAt));
  const days: { key: string; first: string; items: ChangeEntry[] }[] = [];
  for (const e of history) {
    const k = dayKey(e.at);
    const g = days.find((x) => x.key === k);
    if (g) g.items.push(e);
    else days.push({ key: k, first: e.at, items: [e] });
  }
  const yesterday = new Date(Date.parse(`${today}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  const dayName = (k: string) => (k === today ? "Today" : k === yesterday ? "Yesterday" : null);

  return (
    <>
      <Card title={<>Needs attention <TabCount>{alerts.length}</TabCount></>} description={`What is still open for ${name} right now.`}>
        {alerts.length === 0 ? (
          <p className={styles.muted}>Nothing open. Alerts for this client show here until they&apos;re resolved.</p>
        ) : (
          <ul className={styles.attention}>
            {alerts.map((a) => (
              <li key={a.ref} id={`alert-${a.ref}`} className={styles.attentionItem} data-focus={a.ref === focusRef || undefined}>
                <div>
                  <strong>{a.title}</strong>
                  <p className={styles.attentionDetail}>{a.detail}</p>
                  {a.knownNote && (
                    <p className={styles.attentionDetail}>
                      Known: &ldquo;{a.knownNote}&rdquo; · {a.knownBy}.{" "}
                      {a.status === "known" ? `It stays open and quiet until ${a.remindOn ? shortDay(a.remindOn) : "the next load"}, then reminds the AM if it's still there.` : "It came back after its reminder day because it's still there."}
                    </p>
                  )}
                  <span className={styles.tags}>
                    {a.status === "known" ? <Pill status="neutral">Known</Pill> : <Pill status={SEVERITY_TONE[a.severity]}>{SEVERITY_LABELS[a.severity]}</Pill>}
                    {a.reminders > 0 && (
                      <Pill status={a.escalatedAt ? "critical" : "over"} dot={false}>
                        {ordinal(a.reminders)} reminder{a.escalatedAt ? " · escalated" : ""}
                      </Pill>
                    )}
                    <Tag>Open {ageOf(a.openedAt, now)}</Tag>
                    <Tag>{a.ref}</Tag>
                    {a.accountManager && <Tag icon={<Bell size={14} />}>{a.accountManager}</Tag>}
                  </span>
                </div>
                <AlertActions id={a.id} alertRef={a.ref} status={a.status as "open" | "known"} canEdit={canEdit} />
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card
        title={<>What has happened <TabCount>{history.length}</TabCount></>}
        description={`Every budget, flight, Extra and setting change for ${name}, newest first, with who made it and why. Nothing is overwritten.`}
      >
        {history.length === 0 ? (
          <EmptyState icon={<History size={22} />} title="No changes yet">Changes from HubSpot and the app show here as they happen.</EmptyState>
        ) : (
          <div className={styles.timeline}>
            {days.map((g) => (
              <section key={g.key}>
                <h3 className={styles.dayHead}>
                  {dayName(g.key) && <strong>{dayName(g.key)}</strong>} <span>{dayLong(g.first)}</span>
                </h3>
                <ul className={styles.events}>
                  {g.items.map((e) => {
                    const S = SOURCE[e.source];
                    return (
                      <li key={e.id} className={styles.event}>
                        <span className={styles.eventIcon} aria-hidden="true"><S.icon size={16} /></span>
                        <div className={styles.eventBody}>
                          <div className={styles.eventLine}>
                            <span><strong>{e.actorName}</strong> {VERB[e.action]} {e.subject}</span>
                            <span className={styles.muted}>{time(e.at)}</span>
                          </div>
                          <div className={styles.eventChange}>
                            <span className={styles.muted}>{describeChange(e, e.before)}</span>
                            <ArrowRight size={14} aria-hidden="true" />
                            <strong>{describeChange(e, e.after)}</strong>
                          </div>
                          <span className={styles.tags}>
                            <Tag icon={<S.icon size={14} />}>{S.label}</Tag>
                            {e.scopeLabel && <Tag>{e.scopeLabel}</Tag>}
                            {e.restoredById && <Pill status="neutral">Restored</Pill>}
                          </span>
                          {e.reason && <blockquote className={styles.reason}>&ldquo;{e.reason}&rdquo;</blockquote>}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
      </Card>
    </>
  );
}
