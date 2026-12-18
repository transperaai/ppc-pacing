import { Activity, MessageSquare, Network, RefreshCw } from "lucide-react";
import { Card, EmptyState, Pill, SubText, Table, tableStyles } from "@/components/ui";
import { formatWhen } from "@/lib/format";
import { pageUserWith } from "@/server/page-access";
import { can } from "@/lib/auth/permissions";
import { SERVICE_LABELS } from "@/server/outbound/http";
import { pageDeps } from "@/server/supabase-deps";
import { aiSettings, capState } from "@/server/ai/call";
import { AiQuestions } from "../ai-questions";
import { SlackText } from "../slack-text";
import { TestModeButtons } from "../test-mode-actions";
import { answer, callPath, HealthHeader, RESULT } from "../shared";
import styles from "../health.module.css";

/** System health, Logs: what the app has run, sent and asked the AI, for looking into a problem. */
export default async function SystemHealthLogsPage() {
  const user = await pageUserWith("systemHealth.view");
  const deps = await pageDeps();
  const testMode = await deps.testMode();
  const [ai, aiCap, aiRuns, runs, calls, slackCalls, routerCalls] = await Promise.all([
    aiSettings(deps),
    capState(deps),
    deps.ai.runs(15),
    deps.runs.list(50),
    deps.outboundLog.list({ limit: 25, testMode }),
    testMode ? deps.outboundLog.list({ service: "slack", limit: 20, testMode: true }) : Promise.resolve([]),
    testMode ? deps.outboundLog.list({ service: "router", limit: 40, testMode }) : Promise.resolve([]),
  ]);
  const visibleRuns = runs.filter((r) => r.isTest === testMode);
  // What reached "Slack" in test mode: direct posts, and the alert router's posts with the four lines it posted.
  // A summary's thread replies sit straight under it, in the order they were posted, as in Slack.
  // The 9:00 summary and its AM threads go through the router's /v1/messages; the router picks the channel.
  const isMessage = (url: string) => url.endsWith("/v1/messages");
  const direct = [
    ...slackCalls.map((m) => {
      const b = (m.requestBody ?? {}) as { channel?: string; text?: string; thread_ts?: string };
      // Ticket #20: a slash command's answer goes back to the person who typed it (only they see it).
      const command = m.url.startsWith("https://hooks.slack.com/") ? m.purpose.replace(/^Slack command reply: /, "") : null;
      const channel = command ? `the person who typed ${command} (only they see it)` : b.channel;
      return { id: m.id, at: m.at, channel, text: b.text, threadTs: b.thread_ts ?? null, ts: (m.responseBody as { ts?: string } | null)?.ts ?? null };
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

  return (
    <div className={styles.stack}>
      <HealthHeader current="logs" />

      <AiQuestions runs={aiRuns} spent={aiCap.spent} cap={aiCap.cap} askOn={ai.askOn} model={ai.model} testMode={testMode} />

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
