import type { ReactNode } from "react";
import { CircleAlert } from "lucide-react";
import { cx } from "./cx";
import styles from "./kpi.module.css";

/**
 * One KPI on the client page's KPIs tab (ticket #17): its name (with "Main" on the main KPI),
 * the value, a line or two on what it's compared with, then its status pills. A KPI on alert
 * gets the critical border and tint, one being watched the over border. Lay several out in
 * a `KpiCardGrid`.
 */
export function KpiCard({ name, main, value, lines = [], muted = [], pills, state, action }: { name: ReactNode; main?: boolean; value: ReactNode; lines?: ReactNode[]; muted?: ReactNode[]; pills?: ReactNode; state?: "breach" | "watch" | null; action?: ReactNode }) {
  return (
    <div className={cx(styles.card, state === "breach" && styles.breach, state === "watch" && styles.watch)}>
      <span className={styles.label}>
        {state === "breach" && <CircleAlert size={16} aria-label="On alert" />}
        {main && <span className={styles.main}>Main</span>}
        {name}
      </span>
      <span className={styles.value}>{value}</span>
      {lines.map((l, i) => <span key={i} className={styles.line}>{l}</span>)}
      {muted.map((l, i) => <span key={i} className={styles.muted}>{l}</span>)}
      {pills && <span className={styles.pills}>{pills}</span>}
      {action && <span className={styles.action}>{action}</span>}
    </div>
  );
}

export function KpiCardGrid({ children }: { children: ReactNode }) {
  return <div className={styles.grid}>{children}</div>;
}
