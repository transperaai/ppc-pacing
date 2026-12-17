import { redirect } from "next/navigation";
import { buttonClass, Notice, Pill } from "@/components/ui";
import { KEY_RESULT_LABELS, isApprover, type KeyOutcome } from "@/lib/cut-off";
import { env } from "@/lib/env";
import { formatWhen } from "@/lib/format";
import { resolveActiveUser } from "@/server/guard";
import { supabaseDeps } from "@/server/supabase-deps";
import styles from "../sign-in/sign-in.module.css";
import paused from "./paused.module.css";
import { SwitchBackOn } from "./switch-back-on";

export const dynamic = "force-dynamic";

const KEY_STATUS = { disabled: "on-track", enabled: "on-track", manual: "over", not_set_up: "neutral", failed: "critical" } as const;

/** The emergency cut-off's page (F-28, ticket #23). Everything else sends here while the app is paused. */
export default async function PausedPage({ searchParams }: { searchParams: Promise<{ drill?: string }> }) {
  const deps = await supabaseDeps();
  const state = await deps.systemState.get();
  if (!state.paused) {
    // A test-mode cut-off is a drill: only the person who pressed it sees this page.
    if ((await searchParams).drill && (await deps.testMode())) {
      const user = await resolveActiveUser(deps);
      const drill = user ? (await deps.healthChecks.latest()).find((c) => c.checkName === "cutoff_drill") : undefined;
      if (drill) return <DrillPage data={drill.data as { by?: string; at?: string; keys?: KeyOutcome[] } | null} />;
    }
    redirect("/");
  }
  const user = await resolveActiveUser(deps);
  const approvers = env.cutOffApprovers();
  const canSwitchOn = !!user && user.role === "admin" && isApprover(user.email, approvers);
  return (
    <div className={styles.page}>
      <main className={`${styles.card} ${paused.card}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/aperitif-logo.svg" alt="Aperitif" className={styles.logo} />
        <div className={paused.head}>
          <h1 className={styles.title}>Pacing is paused</h1>
          <Pill status="critical">Cut off</Pill>
        </div>
        <p className={styles.text}>
          {state.pausedByName ?? "An Admin"} used the emergency cut-off{state.pausedAt ? ` at ${formatWhen(state.pausedAt)}` : ""}. Everyone has been signed out and nothing runs: no loads,
          no HubSpot sync, no alerts.{state.pausedInTestMode ? " It was cut off in test mode, so the keys below were handled by fake responses." : ""}
        </p>
        <section className={paused.keys} aria-label="Keys">
          <h2 className={paused.keysTitle}>Keys</h2>
          {state.keys.map((k) => (
            <div key={k.key} className={paused.key}>
              <div className={paused.keyHead}>
                <span>{k.key}</span>
                <Pill status={KEY_STATUS[k.result]}>{KEY_RESULT_LABELS[k.result]}</Pill>
              </div>
              <p className={paused.keyText}>{k.detail}</p>
            </div>
          ))}
        </section>
        {canSwitchOn ? (
          <SwitchBackOn />
        ) : (
          <Notice tone="neutral">
            Only {approvers.length === 1 ? "the approver" : "the approvers"} ({approvers.join(", ")}) can switch it back on.{" "}
            {user ? `You're signed in as ${user.email}.` : <a href="/sign-in">Sign in</a>}
          </Notice>
        )}
      </main>
      <p className={styles.foot}>PPC pacing for the Aperitif team</p>
    </div>
  );
}

/** What everyone would see after a cut-off, shown after a test-mode drill to the person who pressed it. */
function DrillPage({ data }: { data: { by?: string; at?: string; keys?: KeyOutcome[] } | null }) {
  return (
    <div className={styles.page}>
      <main className={`${styles.card} ${paused.card}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/aperitif-logo.svg" alt="Aperitif" className={styles.logo} />
        <div className={paused.head}>
          <h1 className={styles.title}>Pacing is paused</h1>
          <Pill status="over">Drill</Pill>
        </div>
        <Notice tone="info">
          This was a test-mode drill, so nothing was paused and nobody was signed out. Only you can see this page. A real cut-off in live mode would show it to everyone.
        </Notice>
        <p className={styles.text}>
          {data?.by ?? "An Admin"} used the emergency cut-off{data?.at ? ` at ${formatWhen(data.at)}` : ""}. Everyone has been signed out and nothing runs: no loads, no HubSpot sync, no
          alerts. The keys below were handled by fake responses.
        </p>
        <section className={paused.keys} aria-label="Keys">
          <h2 className={paused.keysTitle}>Keys</h2>
          {(data?.keys ?? []).map((k) => (
            <div key={k.key} className={paused.key}>
              <div className={paused.keyHead}>
                <span>{k.key}</span>
                <Pill status={KEY_STATUS[k.result]}>{KEY_RESULT_LABELS[k.result]}</Pill>
              </div>
              <p className={paused.keyText}>{k.detail}</p>
            </div>
          ))}
        </section>
        <a href="/system-health" className={buttonClass("primary", "md", true)}>Back to System health</a>
      </main>
      <p className={styles.foot}>PPC pacing for the Aperitif team</p>
    </div>
  );
}
