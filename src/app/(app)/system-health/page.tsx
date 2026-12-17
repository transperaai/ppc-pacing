import { Activity, BellRing, FlaskConical, Link2, MessageSquare, Network, Play, RefreshCw, RotateCcw, Send, Upload } from "lucide-react";
import { SettingDialog } from "@/components/setting-dialog";
import Link from "next/link";
import { buttonClass, Card, DetailList, EmptyState, PageHeader, Pill, SubText, Table, tableStyles } from "@/components/ui";
import { env } from "@/lib/env";
import { formatWhen } from "@/lib/format";
import { settingDef, TEST_MODE_KEY } from "@/lib/settings/catalogue";
import { resolveSetting } from "@/lib/settings/resolve";
import { pageUserWith } from "@/server/page-access";
import { can } from "@/lib/auth/permissions";
import { SERVICE_LABELS, type OutboundCall } from "@/server/outbound/http";
import { supabaseDeps } from "@/server/supabase-deps";
import { seedCheck } from "@/server/test-mode/seed-check";
import { KPI_SCENARIOS, PACING_SCENARIOS, TEST_RESPONSES } from "@/server/windsor/handlers";
import { LATER_WINDSOR_ACCOUNTS } from "@/lib/test-mode/seed";
import styles from "./health.module.css";
import { CHANNEL_LABELS } from "@/lib/clients";
import { MONTH_END, TIME_TRAVEL } from "@/server/test-mode/flights";
import { loadToday } from "@/server/windsor/daily-load";
import { CalendarClock } from "lucide-react";
import { SlackText } from "./slack-text";
import { TestModeButtons } from "./test-mode-actions";

const RESULT = {
  succeeded: <Pill status="on-track">Succeeded</Pill>,
  failed: <Pill status="critical">Failed</Pill>,
  running: <Pill status="neutral">Running</Pill>,
};

const money = (n: number) => `$${n.toLocaleString("en-AU", { maximumFractionDigits: 0 })}`;

function callPath(c: OutboundCall) {
  const u = new URL(c.url);
  return `${c.method} ${u.host}${u.pathname}`;
}

function answer(c: OutboundCall) {
  if (c.error) return <span className={styles.error}>{c.error}</span>;
  const body = c.responseBody as { data?: unknown[]; ok?: boolean; id?: string } | null;
  const routed = c.service === "router" ? (c.responseBody as { status?: string; count?: number } | null) : null;
  const detail =
    routed?.status === "duplicate"
      ? `repeat, not posted (${routed.count} times)`
      : routed?.status
        ? routed.status
        : c.service === "windsor" && Array.isArray(body?.data)
      ? `${body!.data.length} rows`
      : c.service === "slack" && body?.ok
        ? "posted"
        : c.service === "hubspot" && body?.id
          ? `deal ${body.id} saved`
          : "";
  if (routed?.status) return <>{detail}</>;
  return (
    <>
      {c.status} {detail}
    </>
  );
}

export default async function SystemHealthPage() {
  const user = await pageUserWith("systemHealth.view");
  const deps = await supabaseDeps();
  const [stored, testMode] = await Promise.all([deps.settingsStore.list(), deps.testMode()]);
  const [runs, calls, slackCalls, routerCalls, clients, deals] = await Promise.all([
    deps.runs.list(50),
    deps.outboundLog.list({ limit: 25, testMode }),
    deps.outboundLog.list({ service: "slack", limit: 20, testMode: true }),
    deps.outboundLog.list({ service: "router", limit: 40, testMode }),
    deps.clients.list(),
    deps.deals.list(),
  ]);
  const check = testMode ? seedCheck(clients, deals, stored) : null;
  const testToday = testMode ? await loadToday(deps) : null;
  const longDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-AU", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const switchNow = resolveSetting(TEST_MODE_KEY, stored);
  const def = settingDef(TEST_MODE_KEY)!;
  const visibleRuns = runs.filter((r) => r.isTest === testMode);
  // What reached "Slack" in test mode: direct posts, and the alert router's posts with the four lines it posted.
  // A summary's thread replies sit straight under it, in the order they were posted, as in Slack.
  // The 9:00 summary and its AM threads go through the router's /v1/messages; the router picks the channel.
  const isMessage = (url: string) => url.endsWith("/v1/messages");
  const direct = [
    ...slackCalls.map((m) => {
      const b = (m.requestBody ?? {}) as { channel?: string; text?: string; thread_ts?: string };
      return { id: m.id, at: m.at, channel: b.channel, text: b.text, threadTs: b.thread_ts ?? null, ts: (m.responseBody as { ts?: string } | null)?.ts ?? null };
    }),
    ...routerCalls
      .filter((m) => m.testMode && isMessage(m.url))
      .map((m) => {
        const b = (m.requestBody ?? {}) as { text?: string; threadTs?: string };
        const r = (m.responseBody ?? {}) as { ts?: string; channel?: string };
        return { id: m.id, at: m.at, channel: r.channel ? `${r.channel} through the alert router` : "the alert router", text: b.text, threadTs: b.threadTs ?? null, ts: r.ts ?? null };
      }),
  ].map((m) => ({ ...m, to: `to ${m.channel}${m.threadTs ? " · reply in the summary's thread" : ""}`, reply: Boolean(m.threadTs) }));
  const tops = [
    ...direct.filter((m) => !m.threadTs || !direct.some((p) => p.ts === m.threadTs)),
    ...routerCalls
      .filter((m) => m.testMode && (m.responseBody as { status?: string } | null)?.status === "posted")
      .map((m) => ({ id: m.id, at: m.at, to: "through the alert router", text: (m.responseBody as { text?: string }).text, ts: null, threadTs: null, reply: false })),
  ]
    .sort((a, b) => b.id - a.id)
    .slice(0, 12);
  const slackMessages = tops.flatMap((t) => [t, ...(t.ts ? direct.filter((r) => r.threadTs === t.ts).sort((a, b) => a.id - b.id) : [])]);
  const lastRouterCall = routerCalls.find((c) => !c.url.endsWith("/close") && !isMessage(c.url));
  const routerReady = env.alertRouterConfigured();

  return (
    <div className={styles.stack}>
      <PageHeader
        eyebrow="Admin"
        title="System health"
        description="Health checks arrive in a later update. Below: test mode, the alert router, every call to HubSpot, Windsor, Slack and the router, and every job run."
      />

      <Card
        title={testMode ? "Test mode is on" : "Test mode is off"}
        description={<>{def.help} Switching is logged on Change log.</>}
        actions={
          <>
          {testMode ? <Pill status="over">On</Pill> : <Pill status="neutral">Off</Pill>}
          <SettingDialog
            trigger={testMode ? "Switch test mode off" : "Switch test mode on"}
            title={testMode ? "Switch test mode off" : "Switch test mode on"}
            settings={[{ key: def.key, label: def.label, kind: "onOff" }]}
            targets={[{ id: "global", label: "Everyone", target: { scope: "global" }, current: { [def.key]: switchNow.value ? "On" : "Off" } }]}
            initialValue={testMode ? "off" : "on"}
            primary
          />
          </>
        }
      >
        {check ? (
          <>
            <div className={styles.section}>
              <h3 className={styles.sectionTitle}>Seeded pilot data</h3>
              <div className={styles.seedLine}>
                <span>
                  {check.clients} clients · {check.deals} channel deals · {money(check.monthlyTotal)} a month
                  {check.exceptions ? ` · ${check.exceptions} client exception${check.exceptions === 1 ? "" : "s"}` : ""}
                </span>
                {check.matches ? <Pill status="on-track">Matches the seed reference</Pill> : <Pill status="over">Changed since the seed was loaded</Pill>}
                <span className={styles.fingerprint}>
                  Fingerprint {check.fingerprint} (seed {check.expected})
                </span>
              </div>
              <div>
                <TestModeButtons actions={[{ label: "Reset the seed", url: "/api/test-mode/seed", icon: <RotateCcw size={14} />, done: "Seed reset" }]} />
              </div>
            </div>
            <div className={styles.section}>
              <h3 className={styles.sectionTitle}>Test HubSpot</h3>
              <p className={styles.muted}>Change the fake HubSpot portal (add a client, pause or end a deal, change the AM, delete something, drop a webhook) and watch the app follow.</p>
              <div>
                <Link href="/system-health/test-hubspot" className={buttonClass("secondary", "sm")}>Open Test HubSpot</Link>
              </div>
            </div>
            <div className={styles.section}>
              <h3 className={styles.sectionTitle}>Test Windsor: connect an ad account</h3>
              <p className={styles.muted}>
                As if an AM connected a new ad account in Windsor&apos;s own screen. It shows in Needs linking at the next load, or straight away with Check Windsor now on Clients &amp; accounts → Ad
                accounts. Resetting the seed disconnects it.
              </p>
              <TestModeButtons
                actions={LATER_WINDSOR_ACCOUNTS.map((a) => ({
                  label: `Connect "${a.accountName}" in Windsor`,
                  url: "/api/test-mode/windsor-connect",
                  body: { accountId: a.accountId },
                  icon: <Link2 size={14} />,
                  done: `${a.accountName} connected in the test Windsor`,
                }))}
              />
            </div>
            <div className={styles.section}>
              <h3 className={styles.sectionTitle}>Try what would leave the app</h3>
              <p className={styles.muted}>
                Each one runs the real code path. In test mode the answer comes from a saved fake response and shows in the log below. The 9:00 summary is sent for test
                mode&apos;s today, exactly as 9:00 would send it: once a day, weekdays only. On a Monday (time travel below) it ends each AM&apos;s thread with their winners
                and, with the weekend recap on (Settings → Slack and alerts), covers Saturday and Sunday. Resetting the seed lets a day be sent again.
              </p>
              <TestModeButtons
                actions={[
                  { label: "Save a budget to HubSpot", url: "/api/test-mode/try", body: { action: "budget_save" }, icon: <Upload size={14} />, done: "Budget save tried. See the HTTP log." },
                  { label: "Send the 9:00 summary", url: "/api/test-mode/try", body: { action: "slack_summary" }, icon: <Send size={14} />, done: "Summary sent to the Slack test log" },
                ]}
              />
            </div>
            <div className={styles.section}>
              <h3 className={styles.sectionTitle}>Windsor daily load: choose what Windsor sends</h3>
              <p className={styles.muted}>
                Runs the real 6:00 load on the seeded accounts on all eight channels. Pick an answer to see each data check stop the load, raise a No data alert and mark the old
                figures &quot;out of date&quot;. Load the normal figures first, so there are old figures to mark. Today is 15 Dec 2026 here, so the load reads to 14 Dec.
              </p>
              <TestModeButtons
                actions={Object.entries(TEST_RESPONSES).map(([response, label]) => ({
                  label,
                  url: "/api/runs/windsor-load",
                  body: { response },
                  icon: <Play size={14} />,
                  variant: response === "normal" ? "primary" : "secondary",
                  done: `Windsor load finished (${label.toLowerCase()}). See Runs below.`,
                }))}
              />
              <p className={styles.muted}>Currency check: link easyaml.com&apos;s US Google account, which reports in USD, to the AUD client. Then run the load. Resetting the seed unlinks it.</p>
              <TestModeButtons
                actions={[{ label: "Link easyaml.com's USD account", url: "/api/test-mode/link-usd-account", icon: <Link2 size={14} />, done: "USD account linked to easyaml.com Google Ads" }]}
              />
            </div>
            <div className={styles.section}>
              <h3 className={styles.sectionTitle}>Pacing: Aussie Buckets&apos; Google spend to 14 Dec</h3>
              <p className={styles.muted}>
                Runs the morning load again for the whole month with Aussie Buckets&apos; Google account spending this much from 1 to 14 Dec (budget $6,000, so $2,709.68 is
                expected by 14 Dec). Every other account gets the normal figures. For a mid-month change, pick $2,700, then set the Google deal&apos;s Client Channel Budget to
                7500 in <Link href="/system-health/test-hubspot">Test HubSpot</Link>: it applies from today, 15 Dec.
              </p>
              <TestModeButtons
                actions={Object.entries(PACING_SCENARIOS).map(([spend, label]) => ({
                  label,
                  url: "/api/test-mode/pacing-scenario",
                  body: { spend },
                  icon: <Play size={14} />,
                  variant: spend === "2650" ? "primary" : "secondary",
                  done: `Load finished with Aussie Buckets' Google at ${label.split(" ")[0]}. See the board.`,
                }))}
              />
            </div>
            <div className={styles.section}>
              <h3 className={styles.sectionTitle}>KPI alerts: drifts to 14 Dec</h3>
              <p className={styles.muted}>
                Runs the morning load again with six weeks of campaign figures, so each KPI has its 4-week average. A scenario changes one account&apos;s last 8 days (to 14 Dec)
                and keeps its month-to-date spend; every other account gets the normal figures. Leaselab&apos;s Google CPA target is $80. Run a scenario twice to see the
                alert counted on both loads; run Normal figures to clear it. KPI alerts show on the board, the client&apos;s KPIs tab and the Alerts log.
              </p>
              <TestModeButtons
                actions={Object.entries(KPI_SCENARIOS).map(([scenario, label]) => ({
                  label,
                  url: "/api/test-mode/kpi-scenario",
                  body: { scenario },
                  icon: <Play size={14} />,
                  variant: scenario === "normal" ? "primary" : "secondary",
                  done: `Load finished: ${label}. See the board's KPI alerts.`,
                }))}
              />
            </div>
            <div className={styles.section}>
              <h3 className={styles.sectionTitle}>Flights: time travel</h3>
              <p className={styles.muted}>
                Test mode&apos;s today is <strong>{testToday ? longDay(testToday) : ""}</strong>. Move it on to watch Extras end and the month roll over: each step runs the morning load
                with normal figures to the day before. Going to 1 Jan also applies the {MONTH_END.scheduled.client} {CHANNEL_LABELS[MONTH_END.scheduled.channel]} change to{" "}
                {money(MONTH_END.scheduled.budget)} scheduled for 1 Jan, and leaves {MONTH_END.blank.client}&apos;s January {CHANNEL_LABELS[MONTH_END.blank.channel]} budget blank, as if
                done in HubSpot. Reset the seed (above) to come back to 15 Dec, then run Normal figures.
              </p>
              <TestModeButtons
                actions={Object.entries(TIME_TRAVEL).map(([to, label]) => ({
                  label,
                  url: "/api/test-mode/time-travel",
                  body: { to },
                  icon: <CalendarClock size={14} />,
                  done: `Today is now ${longDay(to)} in test mode. See the board.`,
                }))}
              />
              <p className={styles.muted}>
                Scenario 2: add an Extra on White &amp; Co. Meta that started before today (for example 10 to 19 Dec), then press this. Today moves to the day after it ends, with the
                Extra $300.00 underspent (combined).
              </p>
              <TestModeButtons actions={[{ label: "End White & Co.'s Meta Extra $300 underspent", url: "/api/test-mode/extra-underspend", icon: <CalendarClock size={14} />, done: "The Extra has ended. See White & Co. and the Slack summary." }]} />
            </div>
          </>
        ) : (
          <EmptyState icon={<FlaskConical size={22} />} title="Using the real tools">
            The app is reading and writing the real HubSpot, Windsor and Slack. Switch test mode on to practise on the seeded pilot clients.
          </EmptyState>
        )}
      </Card>

      <Card
        title="Alert router"
        description={
          <>
            Every alert goes out through Aperitif&apos;s shared alert router on Cloudflare, so alerts still get out if this app is down. It posts each one to Slack once, in the
            same four lines. Send the test alert twice: Slack shows one message. The 9:00 summary and its AM threads go through it too; outside test mode, Post today&apos;s summary now posts it straight away if today&apos;s hasn&apos;t gone out yet.
          </>
        }
        actions={
          can(user.role, "jobs.runTest") ? (
            <TestModeButtons
              actions={[
                { label: "Send a test alert", url: "/api/alert-router/test", icon: <BellRing size={14} />, variant: "primary", done: "Test alert sent" },
                // Live only: test mode has its own "Send the 9:00 summary" above. Posts once a day at most.
                ...(testMode ? [] : [{ label: "Post today's summary now", url: "/api/slack/summary", icon: <Send size={14} />, done: "Summary posted" }]),
              ]}
            />
          ) : undefined
        }
      >
        <DetailList
          items={[
            {
              label: "Connection",
              value: testMode ? (
                <>
                  <Pill status="over">Test mode</Pill> <SubText>The app answers for the router; nothing leaves the app.</SubText>
                </>
              ) : routerReady ? (
                <Pill status="on-track">Connected</Pill>
              ) : (
                <>
                  <Pill status="critical">Not connected</Pill> <SubText>ALERT_ROUTER_URL and ALERT_ROUTER_SECRET aren&apos;t set, so alerts stay in the Alerts log only.</SubText>
                </>
              ),
            },
            { label: "Test alerts go to", value: "The test Slack channel, marked “(test)”" },
            {
              label: "Last sent",
              value: lastRouterCall ? (
                <>
                  {formatWhen(lastRouterCall.at)} · {(lastRouterCall.requestBody as { ref?: string }).ref} · {answer(lastRouterCall)}
                </>
              ) : (
                "Nothing yet"
              ),
            },
          ]}
        />
      </Card>

      {testMode && (
        <Card title="Slack test log" description="In test mode, Slack messages land here instead of Slack.">
          {slackMessages.length === 0 ? (
            <EmptyState icon={<MessageSquare size={22} />} title="No test messages yet">Send the Slack summary or a test alert above to see one here.</EmptyState>
          ) : (
            <div className={styles.slackList}>
              {slackMessages.map((m) => (
                <div key={m.id} className={m.reply ? styles.slackReply : undefined}>
                  <div className={styles.slackMeta}>
                    {formatWhen(m.at)} · {m.to} · call #{m.id}
                  </div>
                  <pre className={styles.slack}><SlackText text={m.text ?? ""} /></pre>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      <Card
        title="HTTP log"
        description={<>Every call to HubSpot, Windsor, Slack and the alert router, newest first{testMode ? ", for test mode" : ""}. &quot;Fake response&quot; means nothing left the app.</>}
        padded={false}
      >
        {calls.length === 0 ? (
          <EmptyState icon={<Network size={22} />} title="No calls yet">Calls to HubSpot, Windsor and Slack show up here.</EmptyState>
        ) : (
          <Table>
            <thead>
              <tr>
                <th className={tableStyles.num}>#</th><th>When</th><th>Tool</th><th>What</th><th>Answer</th><th>Source</th>{testMode && <th />}
              </tr>
            </thead>
            <tbody>
              {calls.map((c) => (
                <tr key={c.id}>
                  <td className={tableStyles.num}>{c.id}</td>
                  <td className={styles.nowrap}>{formatWhen(c.at)}</td>
                  <td>{SERVICE_LABELS[c.service]}</td>
                  <td>
                    {c.purpose}
                    <SubText>{callPath(c)}</SubText>
                  </td>
                  <td>{answer(c)}</td>
                  <td>{c.fake ? <Pill status="over">Fake response</Pill> : <Pill status="over">Live</Pill>}</td>
                  {testMode && (
                    <td className={tableStyles.actions}>
                      {c.status !== null && (
                        <TestModeButtons actions={[{ label: "Replay", url: `/api/test-mode/replay/${c.id}`, variant: "ghost", done: `Call #${c.id} replayed` }]} />
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      <Card
        title="Runs"
        description={
          <>
            A run that loads nothing where data was expected is marked failed, the same as a crash, and is sent to Sentry. The HubSpot reconcile runs every night at 2:00 am
            and after every budget save; Force reconcile runs it now.
            {testMode ? " Showing test-mode runs." : " Test-mode runs are hidden while test mode is off."}
          </>
        }
        actions={
          can(user.role, "hubspot.reconcile") ? (
            <TestModeButtons actions={[{ label: "Force reconcile", url: "/api/hubspot/reconcile", icon: <RefreshCw size={14} />, done: "Reconcile finished. See Runs and any out-of-sync alerts." }]} />
          ) : undefined
        }
        padded={false}
      >
        {visibleRuns.length === 0 ? (
          <EmptyState icon={<Activity size={22} />} title="No runs yet">The daily load and any test loads show up here.</EmptyState>
        ) : (
          <Table>
            <thead>
              <tr><th>Job</th><th>Started</th><th>Finished</th><th>Result</th><th className={tableStyles.num}>Records</th><th>Note</th></tr>
            </thead>
            <tbody>
              {visibleRuns.map((r) => (
                <tr key={r.id}>
                  <td>{r.job}{r.isTest && <SubText>Fake data</SubText>}</td>
                  <td className={styles.nowrap}>{formatWhen(r.startedAt)}</td>
                  <td className={styles.nowrap}>{formatWhen(r.finishedAt)}</td>
                  <td>{RESULT[r.result]}</td>
                  <td className={tableStyles.num}>{r.recordCount ?? "—"}</td>
                  <td>{r.message ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}
