import { redirect } from "next/navigation";
import { TestModeBanner } from "@/components/test-mode-banner";
import { normaliseSlackId, SLACK_MEMBER_ID } from "@/lib/slack-link";
import { pageUser } from "@/server/page-access";
import { pageDeps } from "@/server/supabase-deps";
import card from "../../sign-in/sign-in.module.css";
import { LinkSlackForm } from "./link-slack-form";
import styles from "./welcome.module.css";

export const dynamic = "force-dynamic";

/**
 * Onboarding prompt (18 Dec, F-23): anyone signed in without a Slack member ID lands here
 * before the app, so /pacing can answer them and alerts can tag them. Skip asks again in a week.
 * A link from the "not linked" Slack reply carries their member ID, so the box is filled in.
 */
export default async function LinkSlackPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const [user, deps, { id }] = await Promise.all([pageUser(), pageDeps(), searchParams]);
  if (user.slackUserId) redirect("/");
  const fromSlack = id && SLACK_MEMBER_ID.test(normaliseSlackId(id)) ? normaliseSlackId(id) : "";
  const testMode = await deps.testMode();
  const first = (user.name ?? "").split(" ")[0];
  return (
    <>
      {testMode && <TestModeBanner />}
      <div className={card.page}>
        <main className={`${card.card} ${styles.card}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/aperitif-logo.svg" alt="Aperitif" className={card.logo} />
          <h1 className={card.title}>{first ? `${first}, link your Slack account` : "Link your Slack account"}</h1>
          <p className={card.text}>
            Add your Slack member ID so <code className={styles.code}>/pacing</code> and <code className={styles.code}>/performance</code> answer you in Slack, and alerts
            for your clients tag you.
          </p>
          {fromSlack ? (
            <p className={styles.found}>We picked up your member ID from Slack. Check it and press Link Slack.</p>
          ) : (
            <section className={styles.steps} aria-label="How to find your member ID">
              <h2 className={styles.stepsTitle}>Find your member ID in Slack</h2>
              <ol className={styles.list}>
                <li>Click your profile picture, then <strong>Profile</strong>.</li>
                <li>Click the <strong>⋮</strong> (more) button beside Edit profile.</li>
                <li>Choose <strong>Copy member ID</strong> and paste it below.</li>
              </ol>
            </section>
          )}
          <LinkSlackForm initial={fromSlack} />
        </main>
        <p className={card.foot}>Signed in as {user.email}</p>
      </div>
    </>
  );
}
