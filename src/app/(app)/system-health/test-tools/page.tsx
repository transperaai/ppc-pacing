import Link from "next/link";
import { CalendarClock, FlaskConical, HeartPulse, Link2, Play, RotateCcw, Send, ShieldAlert, Upload } from "lucide-react";
import { SettingDialog } from "@/components/setting-dialog";
import { buttonClass, Card, EmptyState, Pill } from "@/components/ui";
import { HEALTH_SCENARIOS } from "@/server/test-mode/health-scenarios";
import { WATCHDOG_SPIKE } from "@/server/watchdog-cut-off";
import { settingDef, TEST_MODE_KEY } from "@/lib/settings/catalogue";
import { resolveSetting } from "@/lib/settings/resolve";
import { pageUserWith } from "@/server/page-access";
import { pageDeps } from "@/server/supabase-deps";
import { seedCheck } from "@/server/test-mode/seed-check";
import { KPI_SCENARIOS, PACING_SCENARIOS, TEST_RESPONSES } from "@/server/windsor/handlers";
import { LATER_WINDSOR_ACCOUNTS } from "@/lib/test-mode/seed";
import { CHANNEL_LABELS } from "@/lib/clients";
import { MONTH_END, TIME_TRAVEL } from "@/server/test-mode/flights";
import { loadToday } from "@/server/windsor/daily-load";
import { SlackCommandBox } from "../slack-command-box";
import { TestModeButtons } from "../test-mode-actions";
import { HealthHeader, money } from "../shared";
import styles from "../health.module.css";

/** System health, Test tools: the test-mode switch, and with test mode on, the buttons that practise each part on the seeded pilot clients. */
export default async function SystemHealthTestToolsPage() {
  await pageUserWith("systemHealth.view");
  const deps = await pageDeps();
  const [stored, testMode, clients, deals] = await Promise.all([deps.settingsStore.list(), deps.testMode(), deps.clients.list(), deps.deals.list()]);
  const check = testMode ? seedCheck(clients, deals, stored) : null;
  const testToday = testMode ? await loadToday(deps) : null;
  const longDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-AU", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const switchNow = resolveSetting(TEST_MODE_KEY, stored);
  const def = settingDef(TEST_MODE_KEY)!;

  return (
    <div className={styles.stack}>
      <HealthHeader current="test-tools" />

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
              <h3 className={styles.sectionTitle}>Health checks: make something go wrong</h3>
              <p className={styles.muted}>
                Each runs the real code path on the test world and the lights on Overview follow. Meta load goes stale runs the morning load with Meta unreachable. HubSpot sync fails makes the
                fake HubSpot refuse the app&apos;s token and runs the check; it keeps failing until Back to normal,
                as does AI answers carry a wrong figure, which makes the test AI put a wrong dollar figure in every /pacing ask answer so the figure check stops it, which also reports green test results for backups, the test suite and
                Sentry usage (live, GitHub Actions reports those).
              </p>
              <TestModeButtons
                actions={Object.entries(HEALTH_SCENARIOS).map(([scenario, label]) => ({
                  label,
                  url: "/api/test-mode/health",
                  body: { scenario },
                  icon: <HeartPulse size={14} />,
                  variant: scenario === "normal" ? "primary" : "secondary",
                  done: `${label}. See Overview.`,
                }))}
              />
            </div>
            <div className={styles.section}>
              <h3 className={styles.sectionTitle}>Watchdog: AI spike drill</h3>
              <p className={styles.muted}>
                Tells Aperitif&apos;s watchdog (outside Vercel) that AI calls are running at {WATCHDOG_SPIKE.callsPerHour.toLocaleString("en-US")} an hour for {WATCHDOG_SPIKE.minutes} minutes, many
                times normal. Within a minute the watchdog fires its cut-off as a drill: the alert goes to the Slack test channel with what it would do, and the app records that the drill
                reached it. Nothing is paused and nobody is signed out (production shares this database), and the real AI key isn&apos;t touched.
              </p>
              <TestModeButtons actions={[{ label: "Start an AI spike", url: "/api/test-mode/watchdog-spike", icon: <ShieldAlert size={14} />, done: "AI spike started" }]} />
            </div>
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
                Each one runs the real code path. In test mode the answer comes from a saved fake response and shows in the HTTP log on Logs. The 9:00 summary is sent for test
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
                  done: `Windsor load finished (${label.toLowerCase()}). See Runs on Logs.`,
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

      {testMode && (
        <Card title="Try a Slack command" description="Type /pacing or /performance as you would in Slack and see the answer Slack would show you. It runs as you, on the test data, and the answer also lands in the Slack test log. Nothing reaches Slack.">
          <SlackCommandBox />
        </Card>
      )}
    </div>
  );
}
