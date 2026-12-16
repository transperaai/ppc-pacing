import { SettingDialog } from "@/components/setting-dialog";
import { formatWhen } from "@/lib/format";
import { settingDef, TEST_MODE_KEY } from "@/lib/settings/catalogue";
import { resolveSetting } from "@/lib/settings/resolve";
import { pageUserWith } from "@/server/page-access";
import { SERVICE_LABELS, type OutboundCall } from "@/server/outbound/http";
import { supabaseDeps } from "@/server/supabase-deps";
import { seedCheck } from "@/server/test-mode/seed-check";
import { TestModeButtons } from "./test-mode-actions";

const RESULT = {
  succeeded: <span className="badge ok">✓ Succeeded</span>,
  failed: <span className="badge bad">✕ Failed</span>,
  running: <span className="badge">Running</span>,
};

const money = (n: number) => `$${n.toLocaleString("en-AU", { maximumFractionDigits: 0 })}`;

function callPath(c: OutboundCall) {
  const u = new URL(c.url);
  return `${c.method} ${u.host}${u.pathname}`;
}

function answer(c: OutboundCall) {
  if (c.error) return <span className="error">{c.error}</span>;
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
  const [runs, calls, slackMessages, clients, deals] = await Promise.all([
    deps.runs.list(50),
    deps.outboundLog.list({ limit: 25, testMode }),
    deps.outboundLog.list({ service: "slack", limit: 5, testMode: true }),
    deps.clients.list(),
    deps.deals.list(),
  ]);
  const check = testMode ? seedCheck(clients, deals, stored) : null;
  const switchNow = resolveSetting(TEST_MODE_KEY, stored);
  const def = settingDef(TEST_MODE_KEY)!;
  const visibleRuns = runs.filter((r) => r.isTest === testMode);

  return (
    <div className="stack">
      <div className="card">
        <h1 style={{ fontSize: 22, marginTop: 0 }}>System health</h1>
        <p className="muted">Health checks arrive in a later update. Below: test mode, every call to HubSpot, Windsor and Slack, and every job run.</p>
      </div>

      <section className="card">
        <h2>Test mode: {testMode ? "On" : "Off"}</h2>
        <p className="muted" style={{ marginTop: 0 }}>{def.help} Switching is logged on Change log.</p>
        <SettingDialog
          trigger={testMode ? "Switch test mode off" : "Switch test mode on"}
          title={testMode ? "Switch test mode off" : "Switch test mode on"}
          settings={[{ key: def.key, label: def.label, kind: "onOff" }]}
          targets={[{ id: "global", label: "Everyone", target: { scope: "global" }, current: { [def.key]: switchNow.value ? "On" : "Off" } }]}
          initialValue={testMode ? "off" : "on"}
          primary
        />

        {check && (
          <>
            <h3 style={{ fontSize: 15, marginBottom: 4 }}>Seeded pilot data</h3>
            <p style={{ margin: "0 0 8px" }}>
              {check.clients} clients · {check.deals} channel deals · {money(check.monthlyTotal)} a month
              {check.exceptions ? ` · ${check.exceptions} client exception${check.exceptions === 1 ? "" : "s"}` : ""}.{" "}
              {check.matches ? (
                <span className="badge ok">✓ Matches the seed reference</span>
              ) : (
                <span className="badge bad">Changed since the seed was loaded</span>
              )}
              <span className="muted"> Fingerprint {check.fingerprint} (seed {check.expected})</span>
            </p>
            <TestModeButtons actions={[{ label: "Reset the seed", url: "/api/test-mode/seed" }]} />

            <h3 style={{ fontSize: 15, marginBottom: 4 }}>Try what would leave the app</h3>
            <p className="muted" style={{ marginTop: 0 }}>Each one runs the real code path. In test mode the answer comes from a saved fake response and shows in the log below.</p>
            <TestModeButtons
              actions={[
                { label: "Save a budget to HubSpot", url: "/api/test-mode/try", body: { action: "budget_save" } },
                { label: "Send the Slack summary", url: "/api/test-mode/try", body: { action: "slack_summary" } },
                { label: "Run a Windsor load", url: "/api/runs/test-load", body: { response: "normal" } },
                { label: "Run a Windsor load (empty response)", url: "/api/runs/test-load", body: { response: "empty" } },
              ]}
            />
          </>
        )}
      </section>

      {testMode && (
        <section className="card">
          <h2>Slack test log</h2>
          <p className="muted" style={{ marginTop: 0 }}>In test mode, Slack messages land here instead of Slack.</p>
          {slackMessages.length === 0 ? (
            <p className="empty">No test messages yet.</p>
          ) : (
            <div className="stack" style={{ gap: 12 }}>
              {slackMessages.map((m) => {
                const b = (m.requestBody ?? {}) as { channel?: string; text?: string };
                return (
                  <div key={m.id}>
                    <div className="muted">
                      {formatWhen(m.at)} · to {b.channel} · call #{m.id}
                    </div>
                    <pre className="slack">{b.text}</pre>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      <section className="card">
        <h2>HTTP log</h2>
        <p className="muted" style={{ marginTop: 0 }}>
          Every call to HubSpot, Windsor and Slack, newest first{testMode ? ", for test mode" : ""}. &quot;Fake response&quot; means nothing left the app.
        </p>
        {calls.length === 0 ? (
          <p className="empty">No calls yet.</p>
        ) : (
          <table>
            <thead>
              <tr><th>#</th><th>When</th><th>Tool</th><th>What</th><th>Answer</th><th>Source</th>{testMode && <th />}</tr>
            </thead>
            <tbody>
              {calls.map((c) => (
                <tr key={c.id}>
                  <td>{c.id}</td>
                  <td style={{ whiteSpace: "nowrap" }}>{formatWhen(c.at)}</td>
                  <td>{SERVICE_LABELS[c.service]}</td>
                  <td>
                    {c.purpose}
                    <div className="muted">{callPath(c)}</div>
                  </td>
                  <td>{answer(c)}</td>
                  <td>{c.fake ? <span className="badge test">Fake response</span> : <span className="badge live">Live</span>}</td>
                  {testMode && (
                    <td>
                      {c.status !== null && <TestModeButtons actions={[{ label: "Replay", url: `/api/test-mode/replay/${c.id}` }]} />}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="card">
        <h2>Runs</h2>
        <p className="muted">
          A run that loads nothing where data was expected is marked failed, the same as a crash, and is sent to Sentry.
          {testMode ? " Showing test-mode runs." : " Test-mode runs are hidden while test mode is off."}
        </p>
        {visibleRuns.length === 0 ? (
          <p className="empty">No runs yet.</p>
        ) : (
          <table style={{ marginTop: 12 }}>
            <thead>
              <tr><th>Job</th><th>Started</th><th>Finished</th><th>Result</th><th>Records</th><th>Note</th></tr>
            </thead>
            <tbody>
              {visibleRuns.map((r) => (
                <tr key={r.id}>
                  <td>{r.job}{r.isTest && <div className="muted">fake data</div>}</td>
                  <td style={{ whiteSpace: "nowrap" }}>{formatWhen(r.startedAt)}</td>
                  <td style={{ whiteSpace: "nowrap" }}>{formatWhen(r.finishedAt)}</td>
                  <td>{RESULT[r.result]}</td>
                  <td>{r.recordCount ?? "—"}</td>
                  <td>{r.message ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
