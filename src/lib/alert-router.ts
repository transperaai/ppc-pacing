// What PPC Pacing sends to Aperitif's shared alert router (ticket #11, maintenance kit
// A14). The router lives in transperaai/aperitif-shared-services, on Cloudflare, outside
// Vercel: it lays every alert out in the four lines, keeps the open-alerts list, counts
// repeats instead of posting them again, and posts to Slack.
//
// In test mode nothing leaves the app, so the app answers for the router itself
// (`fakeRouterAnswer`), the same way the router would: the same four lines, and a repeat
// inside the dedupe window is counted, not posted. `routerText` is a copy of the router's
// layout (aperitif-shared-services/src/layout.ts); tests in both repos pin the same text.

import type { AlertSeverity } from "@/lib/alert-level";
import type { AlertLayout } from "@/lib/slack-messages";

export const ROUTER_BUILD_ID = "ppc-pacing";
export const ROUTER_BUILD_NAME = "PPC Pacing";
/** The router's dedupe window for this build (its BUILDS entry). */
export const ROUTER_DEDUPE_MINUTES = 60;
export const ROUTER_TIME_ZONE = "Australia/Melbourne";

export type RouterSeverity = "critical" | "high" | "medium" | "low";

/** The app's alert severities in the router's words. */
export const ROUTER_SEVERITY: Record<AlertSeverity, RouterSeverity> = { critical: "critical", high: "high", warn: "medium", info: "low" };


export type RouterAlert = {
  source: "app" | "test" | "scheduled-check";
  test: boolean;
  ref: string;
  title: string;
  severity: RouterSeverity;
  link: string | null;
  command: string;
  mentions: string[];
  /** Add the router's "Open Claude Code" link under the command (maintenance alerts). */
  claudeCode?: boolean;
  /** Our own layout (issue 61): icon, body lines, links and the command hint. */
  layout?: AlertLayout | null;
};

export type RouterAnswer = { ref: string; status: "posted" | "duplicate" | "held" | "failed"; count: number; slackTs: string | null; error?: string };

/** The command at the end of every pacing alert: show this client's pacing in Slack (the /pacing command arrives in ticket #20). */
export const pacingCommand = (clientName: string) => `/pacing ${clientName}`;

/** The router keeps the first line short enough to read at a glance. */
export const routerTitle = (s: string) => {
  const one = s.replace(/\s+/g, " ").trim();
  return one.length > 300 ? `${one.slice(0, 299)}…` : one;
};

// ---- The router's layout, copied (see the note at the top). ----

const escape = (s: string) => s.replace(/\s+/g, " ").trim().replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const mention = (m: string) => (/^[UW][A-Z0-9]{2,20}$/.test(m) ? `<@${m}>` : `@${escape(m)}`);

function since(firstSeen: string, now: string): string {
  const at = new Date(firstSeen);
  const day = (d: Date) => new Intl.DateTimeFormat("en-AU", { timeZone: ROUTER_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  const time = new Intl.DateTimeFormat("en-AU", { timeZone: ROUTER_TIME_ZONE, hour: "numeric", minute: "2-digit", hour12: true }).format(at).replace(/\s/g, "").toLowerCase();
  if (day(at) === day(new Date(now))) return `Since ${time}`;
  return `Since ${new Intl.DateTimeFormat("en-AU", { timeZone: ROUTER_TIME_ZONE, day: "numeric", month: "short" }).format(at)}, ${time}`;
}

const ICONS: Record<RouterSeverity, string> = { critical: "🔴", high: "🟠", medium: "🟡", low: "🔵" };
const link = (url: string, text: string) => `<${url}|${escape(text).replace(/\|/g, "/")}>`;

export function routerText(a: RouterAlert, o: { firstSeen: string; count: number; now: string }): string {
  const l = a.layout ?? null;
  const title = l ? escape(a.title) : `${ROUTER_BUILD_NAME}: ${escape(a.title)}`;
  const links = l?.links?.length ? l.links.map((x) => link(x.url, x.text)) : a.link ? [link(a.link, "Open")] : [];
  const footer = [...links, a.ref, since(o.firstSeen, o.now).replace(/^Since/, "since"), ...(o.count > 1 ? [`${o.count} times`] : [])].join(" · ");
  const lines = [`${a.test ? "🧪 " : ""}${l?.icon ?? ICONS[a.severity]} *${title}*`];
  if (a.mentions.length) lines.push(a.mentions.map(mention).join(" "));
  if (l?.body?.trim()) lines.push("", l.body.trim());
  lines.push("", footer, `\`${a.command}\`${l?.commandHint ? ` · ${escape(l.commandHint)}` : ""}`);
  if (a.claudeCode) lines.push("<https://claude.ai/code|Open Claude Code>");
  return lines.join("\n");
}

/** One earlier call to the router about the same alert, as the HTTP log has it. */
export type EarlierRouterCall = { at: string; ref: string; posted: boolean; closed: boolean };

/**
 * Test mode: answer as the router would. `earlier` is this alert's earlier router calls
 * in test mode, newest first. A repeat of an open alert within the dedupe window since
 * its last post is counted, not posted.
 */
export function fakeRouterAnswer(a: RouterAlert, earlier: EarlierRouterCall[], now: string): RouterAnswer & { text: string } {
  // The open run of this alert: the calls since it last closed.
  const run: EarlierRouterCall[] = [];
  for (const c of earlier) {
    if (c.closed) break;
    run.push(c);
  }
  const firstSeen = run.length ? run[run.length - 1].at : now;
  const count = run.filter((c) => !c.closed).length + 1;
  const lastPost = run.find((c) => c.posted);
  const inWindow = lastPost && new Date(now).getTime() - new Date(lastPost.at).getTime() < ROUTER_DEDUPE_MINUTES * 60_000;
  const text = routerText(a, { firstSeen, count, now });
  if (inWindow) return { ref: a.ref, status: "duplicate", count, slackTs: null, text };
  const ts = `${Math.floor(new Date(now).getTime() / 1000)}.${String(count).padStart(6, "0")}`;
  return { ref: a.ref, status: "posted", count, slackTs: ts, text };
}
