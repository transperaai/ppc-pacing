// The paused flag on every request (A17; ticket #23). src/proxy.ts reads it and asks this
// what to do, so the rule is one pure function the tests can pin.

/**
 * Pages and calls that still work while the app is paused: the paused page, signing in and out, and switching back on.
 * Slack commands (ticket #20) get through only to answer "PPC Pacing is paused"; they run nothing.
 */
const OPEN_WHILE_PAUSED = ["/paused", "/sign-in", "/auth/", "/api/system/resume", "/api/slack/commands"];

export type PausedState = { paused: boolean; signedOutBefore: string | null };

export type ProxyDecision = "continue" | "to-paused" | "paused-503" | "sign-out" | "sign-out-to-paused";

/**
 * What the proxy does with a request.
 * - A sign-in from before the cut-off no longer counts: that person is signed out (everyone signs in again),
 *   and lands on /paused while the app is paused.
 * - While paused, pages go to /paused and API calls (schedules and webhooks included) get 503, except the open paths.
 */
export function pausedDecision(path: string, state: PausedState | null, user: { lastSignInAt: string | null } | null): ProxyDecision {
  if (!state) return "continue";
  if (user && state.signedOutBefore && (!user.lastSignInAt || Date.parse(user.lastSignInAt) < Date.parse(state.signedOutBefore)))
    return state.paused && !path.startsWith("/api/") ? "sign-out-to-paused" : "sign-out";
  if (!state.paused) return "continue";
  if (OPEN_WHILE_PAUSED.some((p) => path === p || path.startsWith(p))) return "continue";
  return path.startsWith("/api/") ? "paused-503" : "to-paused";
}

export const PAUSED_MESSAGE = "PPC Pacing is paused (emergency cut-off). Only the approver can switch it back on.";

/** When this session signed in: the newest sign-in method time in the token (seconds), as an ISO time. */
export function sessionSignedInAt(claims: { amr?: unknown } | null): string | null {
  const times = Array.isArray(claims?.amr) ? claims.amr.map((a) => (a && typeof a === "object" ? Number((a as { timestamp?: unknown }).timestamp) : NaN)).filter((t) => Number.isFinite(t)) : [];
  return times.length ? new Date(Math.max(...times) * 1000).toISOString() : null;
}
