import { env } from "@/lib/env";
import type { Deps } from "./deps";
import { runCutOff } from "./cut-off";
import { guarded, jsonResponse } from "./guard";
import { ROUTER_BUILD_HEADER, routerSignature } from "./outbound/http";

// The watchdog's way in (ticket #25, F-28, maintenance kit A17). A test-mode drill only
// records that it arrived (System health checks, "watchdog_drill"): it never pauses. Aperitif's watchdog runs
// on Cloudflare, outside Vercel. When AI spend or calls run many times normal it disables
// the OpenRouter key itself, then calls this to pause the app and sign everyone out. The
// call is signed like the app's own calls to the alert router (same secret, same
// signature), so nobody else can trigger it. It only ever pauses: switching back on stays
// with the named approver, in the app.

const MAX_SKEW_SECONDS = 300;

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Checks the router-style signature on a request from the shared services. */
export async function verifyFromSharedServices(req: Request, body: string, secret: string | undefined, nowMs: number): Promise<string | null> {
  if (!secret) return "This app has no router secret set (ALERT_ROUTER_SECRET).";
  if (req.headers.get("x-aperitif-build") !== ROUTER_BUILD_HEADER) return "Wrong build.";
  const ts = req.headers.get("x-aperitif-timestamp") ?? "";
  if (!/^\d+$/.test(ts) || Math.abs(nowMs / 1000 - Number(ts)) > MAX_SKEW_SECONDS) return "Timestamp is missing, too old or in the future.";
  const expected = await routerSignature(secret, ts, req.method, req.url, body);
  return safeEqual(expected, req.headers.get("x-aperitif-signature") ?? "") ? null : "Signature does not match.";
}

export async function watchdogCutOff(req: Request, deps: Deps, secret = env.connectorCredentials().router): Promise<Response> {
  const body = await req.text();
  const refused = await verifyFromSharedServices(req, body, secret, deps.now().getTime());
  if (refused) return jsonResponse({ error: refused }, 401);
  const payload = (() => {
    try {
      return JSON.parse(body) as { reason?: unknown; test?: unknown };
    } catch {
      return {};
    }
  })();
  const testMode = await deps.testMode();
  const reason = typeof payload.reason === "string" && payload.reason.trim() ? payload.reason.trim().slice(0, 300) : "Watchdog rule broken.";
  // A drill never pauses anything. The paused flag and the sessions are shared by every
  // preview and production (one database), so a test-mode cut-off is recorded, not done.
  if (payload.test === true) {
    if (!testMode) return jsonResponse({ error: "This was a test-mode cut-off, but the app is live. Nothing was done." }, 409);
    await deps.healthChecks.record({ checkName: "watchdog_drill", status: "green", detail: `Watchdog drill reached the app: ${reason} Live, the app would be paused and everyone signed out; nothing was paused.`, data: { reason } });
    return jsonResponse({ paused: false, drill: true, message: "Drill: live, the app would now be paused and everyone signed out. Nothing was paused (production shares the database)." }, 200);
  }
  if ((await deps.systemState.get()).paused) return jsonResponse({ error: "The app is already cut off.", paused: true }, 409);
  const { keys, sessions } = await runCutOff(deps, { by: { id: null, name: "Watchdog" }, announce: false, reason });
  await deps.signInLog.write({ userId: null, email: "watchdog", event: "forced_sign_out", reason: `Watchdog cut-off: everyone signed out. ${reason}`, by: null });
  return jsonResponse(
    {
      paused: true,
      sessionsEnded: sessions,
      keys,
      message: sessions === null ? "Paused. Sign-out by the proxy (ending sessions directly failed; see Sentry)." : "Paused; everyone is signed out.",
    },
    201,
  );
}

/**
 * Test mode only: start a simulated AI spike on the watchdog (System health → Test mode).
 * This one call goes to the real watchdog even in test mode, because the watchdog lives
 * outside the app; it only ever affects the watchdog's test side (test channel, test cut-off).
 */
export const WATCHDOG_SPIKE = { callsPerHour: 3000, minutes: 5 } as const;

export async function startWatchdogSpike(deps: Deps, by: string, f: typeof fetch = fetch): Promise<Response> {
  if (!(await deps.testMode())) return jsonResponse({ error: "The AI spike drill only works in test mode." }, 409);
  const secret = env.connectorCredentials().router;
  if (!env.alertRouterConfigured() || !secret) return jsonResponse({ error: "The alert router isn't set up (ALERT_ROUTER_URL, ALERT_ROUTER_SECRET)." }, 409);
  const url = `${env.alertRouterUrl()}/v1/watchdog/simulate`;
  const body = JSON.stringify({ test: true, ...WATCHDOG_SPIKE, by });
  const ts = String(Math.floor(deps.now().getTime() / 1000));
  try {
    const res = await f(url, {
      method: "POST",
      headers: { "content-type": "application/json", "x-aperitif-build": ROUTER_BUILD_HEADER, "x-aperitif-timestamp": ts, "x-aperitif-signature": await routerSignature(secret, ts, "POST", url, body) },
      body,
    });
    const answer = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) return jsonResponse({ error: `The watchdog refused: ${answer.error ?? res.status}` }, 502);
    return jsonResponse(
      { ...answer, message: `AI spike started (${WATCHDOG_SPIKE.callsPerHour.toLocaleString("en-US")} calls an hour). Within a minute the watchdog runs its cut-off as a drill and posts to the Slack test channel. Nothing is paused.` },
      201,
    );
  } catch (e) {
    return jsonResponse({ error: `The watchdog couldn't be reached: ${e instanceof Error ? e.message : String(e)}` }, 502);
  }
}

export const watchdogSpike = guarded("jobs.runTest", async (_req, { user, deps }) => startWatchdogSpike(deps, user.name ?? user.email));
