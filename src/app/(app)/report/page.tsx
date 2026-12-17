import { Card, PageHeader } from "@/components/ui";
import { ReportForm } from "@/components/report/report-problem";
import { env } from "@/lib/env";
import { pageUserWith } from "@/server/page-access";
import styles from "../system-health/health.module.css";

/** The Slack link for Report a problem (F-26): the same form, for when you weren't on a page. */
export default async function ReportPage({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const user = await pageUserWith("problems.report");
  const { from } = await searchParams;
  return (
    <div className={styles.stack}>
      <PageHeader title="Report a problem" description="Tell us in one line what went wrong. It goes to the alerts channel with a reference you can quote." />
      <Card>
        <ReportForm name={user.name ?? user.email} version={env.version()} fromSlack={from === "slack"} />
      </Card>
    </div>
  );
}
