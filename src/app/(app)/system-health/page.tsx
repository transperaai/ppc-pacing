import { Activity, FlaskConical, Link2, MessageSquare, Network, Play, RotateCcw, Send, Upload } from "lucide-react";
import { SettingDialog } from "@/components/setting-dialog";
import Link from "next/link";
import { buttonClass, Card, ChannelIcon, DetailList, EmptyState, PageHeader, Pill, StatTile, SubText, Table, tableStyles } from "@/components/ui";
import { CHANNEL_ICON } from "@/components/channel-icon-map";
import { CHANNEL_LABELS, type Channel } from "@/lib/clients";
import { feedLabel } from "@/lib/windsor-load";
import { CHECK_JOB, WEBHOOK_JOB } from "@/server/hubspot/sync";
import { DAILY_LOAD_JOB } from "@/server/windsor/daily-load";
import { formatWhen } from "@/lib/format";
import { settingDef, TEST_MODE_KEY } from "@/lib/settings/catalogue";
import { resolveSetting } from "@/lib/settings/resolve";
import { pageUserWith } from "@/server/page-access";
import { SERVICE_LABELS, type OutboundCall } from "@/server/outbound/http";
import { supabaseDeps } from "@/server/supabase-deps";
import { seedCheck } from "@/server/test-mode/seed-check";
import { TEST_RESPONSES } from "@/server/windsor/handlers";
import styles from "./health.module.css";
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
  const detail =
    c.service === "windsor" && Array.isArray(body?.data)
      ? `${body!.data.length} rows`
      : c.service === "slack" && body?.ok
        ? "posted"
        : c.service === "hubspot" && body?.id
          ? `deal ${body.id} saved`
          : "";
  return (
    <>
      {c.status} {detail}
    </>
  );
}

export default async function SystemHealthPage() {
  await pageUserWith("systemHealth.view");
  const deps = await supabaseDeps();
  const [stored, testMode] = await Promise.all([deps.settingsStore.list(), deps.testMode()]);
  const [runs, calls, slackMessages, clients, deals, feeds] = await Promise.all([
    deps.runs.list(50),
    deps.outboundLog.list({ limit: 25, testMode }),
    deps.outboundLog.list({ service: "slack", limit: 10, testMode: true }),
    deps.clients.list(),
    deps.deals.list(),
    deps.feeds.list(),
  ]);
  const check = testMode ? seedCheck(clients, deals, stored) : null;
  const switchNow = resolveSetting(TEST_MODE_KEY, stored);
  const def = settingDef(TEST_MODE_KEY)!;
  const visibleRuns = runs.filter((r) => r.isTest === testMode);
  const now = deps.now();
  const lastOf = (job: string) => visibleRuns.find((r) => r.job === job || r.job.startsWith(`${job}:`));
  const load = lastOf(DAILY_LOAD_JOB);
  const check15 = lastOf(CHECK_JOB);
  const webhook = lastOf(WEBHOOK_JOB);
  const live = new Set(clients.map((c) => c.id));
  const ownFeeds = feeds.filter((f) => live.has(f.clientId));
  const byChannel = [...new Set(ownFeeds.map((f) => f.channel))].map((ch) => {
    const fs = ownFeeds.filter((f) => f.channel === ch);
    const labels = fs.map((f) => feedLabel(f, now));
    return {
      ch: ch as Channel,
      clients: fs.length,
      ok: labels.filter((l) => l.label === "Up to date").length,
      stale: labels.filter((l) => l.outOfDate).length,
      setup: labels.filter((l) => l.label === "Needs setup: currency").length,
      last: fs.map((f) => f.lastGoodAt).filter(Boolean).sort().at(-1) ?? null,
      checked: fs.map((f) => f.checkedAt).sort().at(-1) ?? null,
    };
  });
  const staleTotal = byChannel.reduce((n, c) => n + c.stale, 0);

  return (
    <div className={styles.stack}>
      <PageHeader title="System health" description="Daily load, integrations and protections. Admins only." />

      <div className={styles.tiles}>
        <StatTile
          label="Windsor.ai daily load"
          status={load ? (load.result === "failed" || staleTotal > 0 ? "critical" : "on-track") : undefined}
          value={load ? formatWhen(load.finishedAt ?? load.startedAt) : "Not run yet"}
          note={load ? `${load.result === "failed" ? "Failed" : "Succeeded"} · ${ownFeeds.length} channel feed${ownFeeds.length === 1 ? "" : "s"}${staleTotal ? ` · ${staleTotal} out of date` : ""}` : "Runs at 6:00 am"}
        />
        <StatTile
          label="HubSpot sync"
          status={check15 || webhook ? ((check15 ?? webhook)!.result === "failed" ? "critical" : "on-track") : undefined}
          value={check15 || webhook ? ((check15 ?? webhook)!.result === "failed" ? "Last check failed" : "Connected") : "No sync yet"}
          note={`Last webhook ${webhook ? formatWhen(webhook.startedAt) : "none"} · last 15-minute check ${check15 ? formatWhen(check15.startedAt) : "none"}`}
        />
      </div>

      <div className={styles.grid}>
        <Card title="Per-channel load" description="Windsor.ai · read-only" padded={false}>
          {byChannel.length === 0 ? (
            <EmptyState icon={<Activity size={22} />} title="Nothing loaded yet">Each channel shows here after its first daily load.</EmptyState>
          ) : (
            <Table>
              <thead>
                <tr><th>Channel</th><th>Last good load</th><th className={tableStyles.num}>Clients</th><th>State</th></tr>
              </thead>
              <tbody>
                {byChannel.map((c) => (
                  <tr key={c.ch}>
                    <td>
                      <span className={styles.channel}>
                        <ChannelIcon channel={CHANNEL_ICON[c.ch]} size={20} label={CHANNEL_LABELS[c.ch]} />
                        {CHANNEL_LABELS[c.ch] ?? c.ch}
                      </span>
                    </td>
                    <td className={styles.nowrap}>{formatWhen(c.last)}<SubText>Checked {formatWhen(c.checked)}</SubText></td>
                    <td className={tableStyles.num}>{c.clients}</td>
                    <td>
                      {c.stale > 0 ? <Pill status="critical">{c.stale} out of date</Pill> : c.setup > 0 ? <Pill status="over">{c.setup} needs setup</Pill> : <Pill status="on-track">Up to date</Pill>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
        <Card title="HubSpot sync">
          <DetailList
            items={[
              { label: "Mode", value: "Read from HubSpot · webhook, plus a check every 15 minutes" },
              { label: "Last webhook", value: webhook ? <>{formatWhen(webhook.startedAt)} {RESULT[webhook.result]}</> : "None yet" },
              { label: "Last 15-minute check", value: check15 ? <>{formatWhen(check15.startedAt)} {RESULT[check15.result]}</> : "None yet" },
              { label: "Clients", value: `${clients.length} in the app` },
            ]}
          />
        </Card>
      </div>

      <div className={styles.grid}>
      <Card title="Test mode tools" description={testMode ? "Practise on the seeded pilot clients. None of this exists in live mode." : undefined}>
        {check ? (
          <>
            <div className={styles.section}>
              <h3 className={styles.sectionTitle}>Seeded pilot data</h3>
              <div className={styles.seedLine}>
                <span>
                  {check.clients} clients · {check.deals} channel deals · {money(check.monthlyTotal)} a month
                  {check.exceptions ? ` · ${check.exceptions} client exception${check.exceptions === 1 ? "" : "s"}` : ""}
                </span>
                {check.matches ? <Pill status="on-track">Matches the seed reference</Pill> : <Pill status="critical">Changed since the seed was loaded</Pill>}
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
              <h3 className={styles.sectionTitle}>Try what would leave the app</h3>
              <p className={styles.muted}>Each one runs the real code path. In test mode the answer comes from a saved fake response and shows in the log below.</p>
              <TestModeButtons
                actions={[
                  { label: "Save a budget to HubSpot", url: "/api/test-mode/try", body: { action: "budget_save" }, icon: <Upload size={14} />, done: "Budget save tried. See the HTTP log." },
                  { label: "Send the Slack summary", url: "/api/test-mode/try", body: { action: "slack_summary" }, icon: <Send size={14} />, done: "Slack summary sent to the test log" },
                ]}
              />
            </div>
            <div className={styles.section}>
              <h3 className={styles.sectionTitle}>Windsor daily load: choose what Windsor sends</h3>
              <p className={styles.muted}>
                Runs the real 6:00 load on the seeded Google Ads, Meta, Microsoft and LinkedIn accounts. Pick an answer to see each data check stop the load, raise a No data alert and mark the old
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
          </>
        ) : (
          <EmptyState icon={<FlaskConical size={22} />} title="Using the real tools">
            The app is reading and writing the real HubSpot, Windsor and Slack. Switch test mode on to practise on the seeded pilot clients.
          </EmptyState>
        )}
      </Card>

      <Card title="Protections">
        <div className={styles.protection}>
          <div>
            <div className={styles.protName}>Test mode {testMode ? <Pill status="over">On</Pill> : <Pill status="neutral">Off</Pill>}</div>
            <SubText>{def.help} Switching is logged on Change log.</SubText>
          </div>
          <SettingDialog
            trigger={testMode ? "Switch test mode off" : "Switch test mode on"}
            title={testMode ? "Switch test mode off" : "Switch test mode on"}
            settings={[{ key: def.key, label: def.label, kind: "onOff" }]}
            targets={[{ id: "global", label: "Everyone", target: { scope: "global" }, current: { [def.key]: switchNow.value ? "On" : "Off" } }]}
            initialValue={testMode ? "off" : "on"}
          />
        </div>
      </Card>
      </div>

      {testMode && (
        <Card title="Slack test log" description="In test mode, Slack messages land here instead of Slack.">
          {slackMessages.length === 0 ? (
            <EmptyState icon={<MessageSquare size={22} />} title="No test messages yet">Send the Slack summary above to see one here.</EmptyState>
          ) : (
            <div className={styles.slackList}>
              {slackMessages.map((m) => {
                const b = (m.requestBody ?? {}) as { channel?: string; text?: string; thread_ts?: string };
                return (
                  <div key={m.id}>
                    <div className={styles.slackMeta}>
                      {formatWhen(m.at)} · to {b.channel}{b.thread_ts ? " · in the summary's thread" : ""} · call #{m.id}
                    </div>
                    <pre className={styles.slack}>{b.text}</pre>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}

      <Card
        title="HTTP log"
        description={<>Every call to HubSpot, Windsor and Slack, newest first{testMode ? ", for test mode" : ""}. &quot;Fake response&quot; means nothing left the app.</>}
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
                  <td>{c.fake ? <Pill status="over">Fake response</Pill> : <Pill status="critical">Live</Pill>}</td>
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
            A run that loads nothing where data was expected is marked failed, the same as a crash, and is sent to Sentry.
            {testMode ? " Showing test-mode runs." : " Test-mode runs are hidden while test mode is off."}
          </>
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
