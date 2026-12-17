import { redirect } from "next/navigation";
import { Notice, Pill } from "@/components/ui";
import { KEY_RESULT_LABELS, isApprover } from "@/lib/cut-off";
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
export default async function PausedPage() {
  const deps = await supabaseDeps();
  const state = await deps.systemState.get();
  if (!state.paused) redirect("/");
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
