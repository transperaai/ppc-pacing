// Report a problem (F-26, maintenance kit A13). One line from the person; the app adds
// who, when, which page, the version and the page's recent errors, saves it with a REQ
// reference and sends it to the alerts channel through the shared alert router.

import { routerTitle } from "./alert-router";

export const REPORT_MAX_LENGTH = 500;
/** Errors older than this are not "recent". */
export const RECENT_ERROR_MINUTES = 30;
/** At most this many recent errors are kept and sent. */
export const RECENT_ERROR_LIMIT = 5;

/** An error the page saw: a script error, or an app request that failed. */
export type RecentError = { at: string; message: string };

export const reportRef = (id: number) => `REQ-${String(id).padStart(4, "0")}`;

/** The one line typed: trimmed, spaces collapsed. Null when empty or too long. */
export function cleanMessage(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const one = input.replace(/\s+/g, " ").trim();
  return one && one.length <= REPORT_MAX_LENGTH ? one : null;
}

/** Keep only recent, well-formed errors, newest first, at most RECENT_ERROR_LIMIT. */
export function recentErrors(input: unknown, now: Date): RecentError[] {
  if (!Array.isArray(input)) return [];
  const since = now.getTime() - RECENT_ERROR_MINUTES * 60_000;
  return input
    .filter((e): e is RecentError => !!e && typeof e.at === "string" && typeof e.message === "string" && !Number.isNaN(Date.parse(e.at)))
    .filter((e) => Date.parse(e.at) >= since && Date.parse(e.at) <= now.getTime() + 60_000)
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, RECENT_ERROR_LIMIT)
    .map((e) => ({ at: e.at, message: e.message.replace(/\s+/g, " ").trim().slice(0, 200) }));
}

/** Where the person was, in words: the page's heading and its path, e.g. "Aussie Buckets (/clients/…)". */
export function pageLabel(r: { pageTitle: string | null; pageUrl: string; fromSlack?: boolean }): string {
  if (r.fromSlack) return "the Slack link";
  let path = r.pageUrl;
  try {
    const u = new URL(r.pageUrl);
    path = `${u.pathname}${u.search}`;
  } catch {
    // Not a full URL: keep it as given.
  }
  return r.pageTitle ? `${r.pageTitle} (${path})` : path;
}

const MELBOURNE_TIME = new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Melbourne", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });

/** "15 Dec, 7:00am", Melbourne time. */
export const reportWhen = (createdAt: string) => MELBOURNE_TIME.format(new Date(createdAt)).replace(/\s?(am|pm)/i, (m) => m.trim().toLowerCase());

/**
 * The alert's first line: what they said, who, where, when, which version and the recent errors.
 * Everything the alerts channel needs to see, in one line the router keeps under 300 characters.
 */
export function reportTitle(r: { userName: string; message: string; pageTitle: string | null; pageUrl: string; fromSlack?: boolean; version: string; recentErrors: RecentError[]; createdAt: string }): string {
  const when = MELBOURNE_TIME.format(new Date(r.createdAt)).replace(/\s?(am|pm)/i, (m) => m.trim().toLowerCase());
  const errors = r.recentErrors.length
    ? `${r.recentErrors.length} recent error${r.recentErrors.length === 1 ? "" : "s"}: ${r.recentErrors.map((e) => e.message).join("; ")}`
    : "no recent errors";
  return routerTitle(`Problem reported by ${r.userName} on ${pageLabel(r)}: “${r.message}” · ${when} · version ${r.version} · ${errors}`);
}

/** The line to paste at the end of the alert: start a diagnosis of this report (F-25). */
export const reportCommand = (ref: string) => `/diagnose ${ref}`;
