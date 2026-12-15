import { formatWhen } from "@/lib/format";
import { pageUserWith } from "@/server/page-access";
import { supabaseDeps } from "@/server/supabase-deps";
import { TestLoadButtons } from "./test-load-buttons";

const RESULT = {
  succeeded: <span className="badge ok">✓ Succeeded</span>,
  failed: <span className="badge bad">✕ Failed</span>,
  running: <span className="badge">Running</span>,
};

export default async function SystemHealthPage() {
  await pageUserWith("systemHealth.view");
  const runs = await (await supabaseDeps()).runs.list(50);
  return (
    <div className="stack">
      <div className="card">
        <h1 style={{ fontSize: 22, marginTop: 0 }}>System health</h1>
        <p className="muted">Health checks arrive in a later update. Below: every job run, newest first.</p>
      </div>
      <section className="card">
        <h2>Runs</h2>
        <p className="muted">
          A run that loads nothing where data was expected is marked failed, the same as a crash, and is sent to Sentry.
        </p>
        <TestLoadButtons />
        {runs.length === 0 ? (
          <p className="empty">No runs yet.</p>
        ) : (
          <table style={{ marginTop: 12 }}>
            <thead>
              <tr><th>Job</th><th>Started</th><th>Finished</th><th>Result</th><th>Records</th><th>Note</th></tr>
            </thead>
            <tbody>
              {runs.map((r) => (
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
