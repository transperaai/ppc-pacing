import type { ReactNode } from "react";
import { LinkTabs, PageHeader, Pill } from "@/components/ui";
import type { OutboundCall } from "@/server/outbound/http";
import styles from "./health.module.css";

/**
 * System health's three tabs (UI polish, 18 Dec 2026): Overview is the production dashboard
 * (is the app healthy, and the emergency stop), Logs holds the run, HTTP and AI records for
 * looking into a problem, and Test tools holds the test-mode switch and the practice buttons.
 */
export function HealthHeader({ current, actions }: { current: "overview" | "logs" | "test-tools"; actions?: ReactNode }) {
  return (
    <>
      <PageHeader eyebrow="Admin" title="System health" description="Is the app healthy, what it has run and sent, and the emergency stop. Admins only." actions={actions} />
      <LinkTabs
        label="System health sections"
        tabs={[
          { href: "/system-health", label: "Overview", current: current === "overview" },
          { href: "/system-health/logs", label: "Logs", current: current === "logs" },
          { href: "/system-health/test-tools", label: "Test tools", current: current === "test-tools" },
        ]}
      />
    </>
  );
}


export const RESULT = {
  succeeded: <Pill status="on-track">Succeeded</Pill>,
  failed: <Pill status="critical">Failed</Pill>,
  running: <Pill status="neutral">Running</Pill>,
};

export const money = (n: number) => `$${n.toLocaleString("en-AU", { maximumFractionDigits: 0 })}`;

export function callPath(c: OutboundCall) {
  const u = new URL(c.url);
  return `${c.method} ${u.host}${u.pathname}`;
}

export function answer(c: OutboundCall) {
  if (c.error) return <span className={styles.error}>{c.error}</span>;
  const body = c.responseBody as { data?: unknown[]; ok?: boolean; id?: string } | null;
  const routed = c.service === "router" ? (c.responseBody as { status?: string; count?: number } | null) : null;
  const detail =
    routed?.status === "duplicate"
      ? `repeat, not posted (${routed.count} times)`
      : routed?.status
        ? routed.status
        : c.service === "windsor" && Array.isArray(body?.data)
      ? `${body!.data.length} rows`
      : c.service === "slack" && body?.ok
        ? "posted"
        : c.service === "hubspot" && body?.id
          ? `deal ${body.id} saved`
          : "";
  if (routed?.status) return <>{detail}</>;
  return (
    <>
      {c.status} {detail}
    </>
  );
}
