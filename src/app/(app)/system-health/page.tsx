import { LifeBuoy, BellRing, Send, ClipboardCheck } from "lucide-react";
import { Card, ChannelIcon, DetailList, EmptyState, Notice, Pill, StatTile, StatusDot, SubText, Table, tableStyles } from "@/components/ui";
import { CHANNEL_ICON } from "@/components/channel-icon-map";
import { LEVEL_LABEL, LEVEL_STATUS, type HealthLevel } from "@/lib/health";
import { pageLabel } from "@/lib/problem-report";
import { healthPanel } from "@/server/health";
import { CutOffDialog } from "./cut-off-dialog";
import { env } from "@/lib/env";
import { formatWhen } from "@/lib/format";
import { pageUserWith } from "@/server/page-access";
import { can } from "@/lib/auth/permissions";
import { pageDeps } from "@/server/supabase-deps";
import { aiSettings } from "@/server/ai/call";
import { TestModeButtons } from "./test-mode-actions";
import { DAILY_HEALTH_CHECK, DAILY_SCENARIOS, type DailyResult } from "@/server/maintenance/daily";
import { WEEKLY_HEALTH_CHECK } from "@/lib/maintenance/weekly";
import { answer, HealthHeader } from "./shared";
import styles from "./health.module.css";

/** System health, Overview: the production dashboard. The logs and test tools are on their own tabs. */
export default async function SystemHealthPage() {
  const user = await pageUserWith("systemHealth.view");
  const deps = await pageDeps();
  // Everything this tab shows, asked for at once.
  const [testMode, panel, reports, healthRows, ai, routerCalls] = await Promise.all([
    deps.testMode(),
    healthPanel(deps),
    deps.problemReports.list(10),
    deps.healthChecks.latest(),
    aiSettings(deps),
    deps.testMode().then((t) => deps.outboundLog.list({ service: "router", limit: 10, testMode: t })),
  ]);
  const isMessage = (url: string) => url.endsWith("/v1/messages");
  const lastRouterCall = routerCalls.find((c) => !c.url.endsWith("/close") && !isMessage(c.url));
  const routerReady = env.alertRouterConfigured();
  // Ticket #24: the last daily and weekly maintenance checks.
  const dailyRow = healthRows.find((r) => r.checkName === DAILY_HEALTH_CHECK);
  const daily = (dailyRow?.data ?? null) as DailyResult | null;
  const weeklyRow = healthRows.find((r) => r.checkName === WEEKLY_HEALTH_CHECK);
  const taskReady = env.claudeTaskConfigured();

  return (
    <div className={styles.stack}>
      <HealthHeader
        current="overview"
        actions={
          <span className={styles.headMeta}>
            <Pill status={LEVEL_STATUS[panel.overall]}>{LEVEL_LABEL[panel.overall]}</Pill>
            Checked {formatWhen(panel.checkedAt)}
          </span>
        }
      />

      <div className={styles.tiles}>
        {panel.tiles.map((t) => (
          <StatTile key={t.id} label={t.label} value={t.value} note={t.reason} status={LEVEL_STATUS[t.level]} />
        ))}
      </div>

      <div className={styles.pair}>
        <Card title="Data freshness per channel" description="Windsor.ai · read only. Out of date is amber on its first day and red after that." padded={false}>
          <Table>
            <thead>
              <tr>
                <th>Channel</th><th className={tableStyles.num}>Accounts</th><th>Last good load</th><th>Status</th>
              </tr>
            </thead>
            <tbody>
              {panel.channels.map((c) => (
                <tr key={c.channel}>
                  <td>
                    <span className={styles.channelCell}><ChannelIcon channel={CHANNEL_ICON[c.channel]} size={20} />{c.label}</span>
                  </td>
                  <td className={tableStyles.num}>{c.accounts}</td>
                  <td className={styles.nowrap}>{formatWhen(c.lastLoad)}</td>
                  <td>
                    {c.level ? <Pill status={LEVEL_STATUS[c.level]}>{c.status}</Pill> : <Pill status="neutral">{c.status}</Pill>}
                    {c.level && c.level !== "green" && <SubText>{c.reason}</SubText>}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>

        <Card title="HubSpot sync" description="HubSpot is the source of truth for clients, channels and budgets." actions={<Pill status={LEVEL_STATUS[panel.hubspot.level]}>{panel.hubspot.value}</Pill>}>
          <div className={styles.protections}>
            <DetailList
              items={[
                { label: "Mode", value: "Webhook within seconds, a check every 15 minutes, a reconcile at 2:00 am" },
                { label: "Last sync", value: panel.hubspot.lastSuccess ? `${formatWhen(panel.hubspot.lastSuccess.finishedAt)} · ${panel.hubspot.lastSuccess.job}` : "Not yet" },
                { label: "Last reconcile", value: panel.hubspot.lastReconcile ? `${formatWhen(panel.hubspot.lastReconcile.finishedAt)} · ${panel.hubspot.lastReconcile.result}` : "Not yet" },
                { label: "Echo protection", value: "The app's own budget writes are marked and never come back as HubSpot changes" },
              ]}
            />
            {panel.hubspot.level === "red" ? (
              <Notice tone="critical" role="alert">{panel.hubspot.reason}</Notice>
            ) : panel.hubspot.level === "amber" ? (
              <Notice tone="warn">{panel.hubspot.reason}</Notice>
            ) : null}
          </div>
        </Card>
      </div>

      <div className={styles.pair}>
        <Card title="Checks" description="Amber: look soon. Red: act today.">
          <ul className={styles.checks}>
            {panel.checks.map((c) => (
              <li key={c.id} className={styles.check}>
                <StatusDot status={LEVEL_STATUS[c.level as HealthLevel]} />
                <span className={styles.checkHead}><strong>{c.label}</strong>{c.value}</span>
                <span className={styles.checkReason}>{c.reason}</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Protections">
          <div className={styles.protections}>
            <DetailList
              items={[
                { label: "Test mode", value: testMode ? <Pill status="over">On</Pill> : <Pill status="neutral">Off</Pill> },
                { label: "Paused flag", value: panel.state.paused ? <Pill status="critical">Paused</Pill> : "Checked on every request" },
                { label: "AI daily cap", value: `US$${ai.dailyCap.toFixed(2)} in the app (Settings), US$1.50 on the OpenRouter key; /pacing ask stops when it's reached` },
                { label: "Backups", value: "Supabase daily, kept 7 days; a weekly copy outside Vercel and Supabase; restore script" },
                { label: "Switches back on", value: env.cutOffApprovers().join(", ") },
              ]}
            />
            {can(user.role, "system.cutOff") && (
              <div className={styles.cutOff}>
                <h3 className={styles.sectionTitle}>Emergency cut-off</h3>
                <p className={styles.muted}>Pauses the app, signs everyone out and disables the keys a program can. Only the approver can switch it back on.</p>
                <CutOffDialog approvers={env.cutOffApprovers()} testMode={testMode} />
              </div>
            )}
          </div>
        </Card>
      </div>

      <Card title="Capacity" description="Usage against the limits register. Amber from 70% of a limit, red from 90%." padded={false}>
        <Table>
          <thead>
            <tr><th>Vendor</th><th>Limit</th><th className={tableStyles.num}>Used</th><th className={tableStyles.num}>Limit</th><th>Status</th></tr>
          </thead>
          <tbody>
            {panel.capacity.map((l) => (
              <tr key={l.id}>
                <td>{l.vendor}</td>
                <td>{l.what}<SubText>{l.source}</SubText></td>
                <td className={tableStyles.num}>{l.used === null ? "—" : `${l.used.toLocaleString("en-AU")} ${l.unit}`}</td>
                <td className={tableStyles.num}>{l.limit === null ? "Not set" : `${l.limit.toLocaleString("en-AU")} ${l.unit}`}</td>
                <td>{l.level ? <Pill status={LEVEL_STATUS[l.level]}>{l.percent}%</Pill> : <Pill status="neutral">No limit yet</Pill>}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>


      <Card
        title="Problem reports"
        description={<>From Report a problem at the top of every page and the link in Slack. Each one goes to the alerts channel.{testMode ? " Showing test-mode reports." : ""}</>}
        padded={false}
      >
        {reports.length === 0 ? (
          <EmptyState icon={<LifeBuoy size={22} />} title="No reports yet">Press Report a problem at the top of any page to try it.</EmptyState>
        ) : (
          <Table>
            <thead>
              <tr><th>Ref</th><th>When</th><th>Who</th><th>Page</th><th>What they said</th><th>Recent errors</th><th>Alert</th></tr>
            </thead>
            <tbody>
              {reports.map((r) => (
                <tr key={r.id}>
                  <td className={styles.nowrap}>{r.ref}</td>
                  <td className={styles.nowrap}>{formatWhen(r.createdAt)}<SubText>Version {r.version}</SubText></td>
                  <td>{r.userName}</td>
                  <td>{pageLabel(r)}</td>
                  <td className={styles.quote}>&ldquo;{r.message}&rdquo;</td>
                  <td>{r.recentErrors.length ? r.recentErrors.map((e) => e.message).join("; ") : "None"}</td>
                  <td>{r.routerStatus === "posted" || r.routerStatus === "duplicate" ? <Pill status="on-track">Sent</Pill> : r.routerStatus === "held" ? <Pill status="over">Held by router</Pill> : <Pill status="over">Not sent</Pill>}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      <Card
        title="Alert router"
        description={
          <>
            Every alert and the 9:00 summary go out through Aperitif&apos;s shared alert router, so they still reach Slack if this app is down. Each alert is posted once.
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
                  <Pill status="critical">Not connected</Pill> <SubText>The router&apos;s address isn&apos;t set up yet, so alerts stay in the Alerts log only.</SubText>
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

      <Card
        title="Maintenance checks"
        description={
          <>
            Checked at 7:00 every morning: missed or failed jobs, data checks, new errors, backups and alerts nobody has picked up. A clean day sends nothing; a bad day sends one
            alert. Weekly checks run on Mondays.
          </>
        }
      >
        {can(user.role, "jobs.runTest") && (
          <div className={styles.section}>
            <TestModeButtons
              actions={(testMode ? (["clean", "missed_load"] as const) : (["now"] as const)).map((scenario) => ({
                label: DAILY_SCENARIOS[scenario],
                url: "/api/maintenance/daily",
                body: { scenario },
                icon: <ClipboardCheck size={14} />,
                variant: scenario === "missed_load" ? "secondary" : "primary",
                done: "Checks ran",
              }))}
            />
            {testMode && <p className={styles.muted}>Clean day runs the morning load, then the checks. Missed 6:00 load runs the checks as if the morning load hadn&apos;t happened since the last one.</p>}
          </div>
        )}
        <DetailList
          items={[
            {
              label: "Last daily check",
              value: dailyRow ? (
                <>
                  <Pill status={LEVEL_STATUS[dailyRow.status]}>{daily?.findings.length ? `${daily.findings.length} ${daily.findings.length === 1 ? "finding" : "findings"}` : "Clean"}</Pill>{" "}
                  {formatWhen(dailyRow.checkedAt)}
                  {daily?.ref ? ` · ${daily.ref}` : " · no message, no AI call"}
                </>
              ) : (
                "Not run yet"
              ),
            },
            ...(daily?.findings.length
              ? [
                  {
                    label: "Found",
                    value: (
                      <ul className={styles.checks}>
                        {daily.findings.map((f, i) => (
                          <li key={i} className={styles.check}>
                            <StatusDot status={f.severity === "critical" || f.severity === "high" ? "critical" : "over"} />
                            <span className={styles.checkHead}>
                              <strong>{f.summary}</strong>
                            </span>
                            <span className={styles.checkReason}>{f.detail}</span>
                          </li>
                        ))}
                      </ul>
                    ),
                  },
                  {
                    label: "Sent",
                    value: (
                      <>
                        Alert router: {daily.router?.status ?? "not sent"}
                        {daily.router?.error ? ` (${daily.router.error})` : ""} · Claude task:{" "}
                        {daily.task?.status === "fired" ? (
                          daily.task.sessionUrl && !testMode ? (
                            <a href={daily.task.sessionUrl} target="_blank" rel="noreferrer">
                              fired
                            </a>
                          ) : (
                            "fired"
                          )
                        ) : daily.task?.status === "not_connected" ? (
                          "not connected"
                        ) : (
                          `couldn't be fired${daily.task?.error ? ` (${daily.task.error})` : ""}`
                        )}
                      </>
                    ),
                  },
                ]
              : []),
            ...(daily?.notes.length ? [{ label: "Couldn't check", value: daily.notes.join(" ") }] : []),
            {
              label: "Claude maintenance task",
              value: testMode ? (
                <>
                  <Pill status="over">Test mode</Pill> <SubText>The app answers for the task; nothing is fired and no AI is used.</SubText>
                </>
              ) : taskReady ? (
                <Pill status="on-track">Connected</Pill>
              ) : (
                <>
                  <Pill status="critical">Not connected</Pill> <SubText>Not set up yet, so findings reach Slack but the maintenance task isn&apos;t woken.</SubText>
                </>
              ),
            },
            {
              label: "Last weekly check",
              value: weeklyRow ? (
                <>
                  <Pill status={LEVEL_STATUS[weeklyRow.status]}>{LEVEL_LABEL[weeklyRow.status]}</Pill> {formatWhen(weeklyRow.checkedAt)} · {weeklyRow.detail}
                </>
              ) : (
                "Not reported yet (Mondays 7:00)"
              ),
            },
          ]}
        />
      </Card>
    </div>
  );
}
