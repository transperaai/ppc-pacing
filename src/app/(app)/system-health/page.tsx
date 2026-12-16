import { Activity } from "lucide-react";
import { Card, EmptyState, PageHeader, Pill, SubText, Table, tableStyles } from "@/components/ui";
import { formatWhen } from "@/lib/format";
import { pageUserWith } from "@/server/page-access";
import { supabaseDeps } from "@/server/supabase-deps";
import { TestLoadButtons } from "./test-load-buttons";

const RESULT = {
  succeeded: <Pill status="on-track">Succeeded</Pill>,
  failed: <Pill status="critical">Failed</Pill>,
  running: <Pill status="neutral">Running</Pill>,
};

export default async function SystemHealthPage() {
  await pageUserWith("systemHealth.view");
  const runs = await (await supabaseDeps()).runs.list(50);
  return (
    <>
      <PageHeader eyebrow="Admin" title="System health" description="Health checks arrive in a later update. Below is every job run, newest first." />
      <Card
        title="Runs"
        description="A run that loads nothing where data was expected is marked failed, the same as a crash, and is sent to Sentry."
        actions={<TestLoadButtons />}
        padded={false}
      >
        {runs.length === 0 ? (
          <EmptyState icon={<Activity size={22} />} title="No runs yet">The daily load and any test loads show up here.</EmptyState>
        ) : (
          <Table>
            <thead>
              <tr><th>Job</th><th>Started</th><th>Finished</th><th>Result</th><th className={tableStyles.num}>Records</th><th>Note</th></tr>
            </thead>
            <tbody>
              {runs.map((r) => (
                <tr key={r.id}>
                  <td>{r.job}{r.isTest && <SubText>Fake data</SubText>}</td>
                  <td style={{ whiteSpace: "nowrap" }}>{formatWhen(r.startedAt)}</td>
                  <td style={{ whiteSpace: "nowrap" }}>{formatWhen(r.finishedAt)}</td>
                  <td>{RESULT[r.result]}</td>
                  <td className={tableStyles.num}>{r.recordCount ?? "—"}</td>
                  <td>{r.message ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
