import { ArrowRight, Bell, Building2, History, Settings2, User } from "lucide-react";
import { Button, Card, EmptyState, Pill, Tag, TabCount } from "@/components/ui";
import { describeChange } from "@/lib/settings/describe";
import { alertLevel, escalatedNote } from "@/lib/alert-level";
import type { Alert, ChangeEntry, ChangeSource } from "@/server/deps";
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
const SOON_ALERT_ACTIONS = "Mark known and Resolve come with ticket #10 (alerts engine and Alerts log)";

function openFor(iso: string, now: Date) {
  const mins = Math.max(0, Math.round((now.getTime() - Date.parse(iso)) / 60_000));
  const d = Math.floor(mins / 1440), h = Math.floor((mins % 1440) / 60);
  return d ? `Open ${d}d ${h}h` : h ? `Open ${h}h` : `Open ${mins}m`;
}

/**
 * The prototype's Activity tab: what is still open for the client (its open alerts), then
 * everything that has happened to it, grouped by day, newest first, with who did it, the
 * before and after, where it came from and why.
 */
export function Activity({ name, alerts, history, now, today }: { name: string; alerts: Alert[]; history: ChangeEntry[]; now: Date; today: string }) {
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
              <li key={a.ref} className={styles.attentionItem}>
                <div>
                  <strong>{a.title}</strong>
                  <p className={styles.attentionDetail}>{a.detail}</p>
                  <span className={styles.tags}>
                    <Pill status={alertLevel(a, now).tone}>{a.type === "no_data" ? "No data" : a.type}</Pill>
                    <Tag>{alertLevel(a, now).escalated ? escalatedNote(a.openedAt, now) : openFor(a.openedAt, now)}</Tag>
                    <Tag>{a.ref}</Tag>
                    {a.accountManager && <Tag icon={<Bell size={14} />}>{a.accountManager}</Tag>}
                  </span>
                </div>
                <span className={styles.attentionActions}>
                  <Button variant="ghost" size="sm" disabled title={SOON_ALERT_ACTIONS}>Mark known</Button>
                  <Button size="sm" disabled title={SOON_ALERT_ACTIONS}>Resolve</Button>
                </span>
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
