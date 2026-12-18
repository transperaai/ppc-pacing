import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { PAUSED_MESSAGE, pausedDecision, sessionSignedInAt, type PausedState } from "@/lib/paused";

// The HubSpot webhook and the scheduled check are called by HubSpot and Vercel, not a
// person: they check HubSpot's signature or the schedule's secret themselves.
// /paused is the emergency cut-off's page: it tells anyone the app is paused (ticket #23).
// Slack commands (ticket #20) are signed by Slack and answer only people linked on Team.
// The watchdog's cut-off is called by the shared services and checks their signature (#25).
const PUBLIC_PATHS = ["/sign-in", "/auth/", "/api/hubspot/webhook", "/api/cron/", "/api/slack/commands", "/paused", "/api/system/watchdog-cut-off"];

/**
 * Runs before every page and API request: refreshes the Supabase session cookie,
 * checks the paused flag (emergency cut-off, ticket #23) and sends anyone without a
 * session to /sign-in. Role and active checks happen on the server in the app layout
 * and in every guarded API handler.
 */
export async function proxy(request: NextRequest) {
  const started = performance.now();
  const res = await decide(request);
  try {
    res.headers.append("server-timing", `proxy;dur=${Math.round(performance.now() - started)}`);
  } catch {
    // Immutable response: nothing to add.
  }
  return res;
}

async function decide(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet) => {
        toSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // Speed (17 Dec): the session token is checked locally against Supabase's published signing key
  // (no round trip to Supabase Auth), and the paused flag is read at the same time, not after it.
  const [claims, paused] = await Promise.all([supabase.auth.getClaims().then(({ data }) => data?.claims ?? null), readPausedState()]);
  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC_PATHS.some((p) => path === p || path.startsWith(p));
  const signedIn = !!claims?.sub;

  // The cut-off signs out anyone who signed in before it. This session's sign-in time is in the token;
  // only when that is before the cut-off is Supabase asked for the person's last sign-in (as before).
  let lastSignInAt: string | null = sessionSignedInAt(claims);
  if (signedIn && paused?.signedOutBefore && (!lastSignInAt || Date.parse(lastSignInAt) < Date.parse(paused.signedOutBefore))) {
    const { data } = await supabase.auth.getUser();
    lastSignInAt = data.user?.last_sign_in_at ?? null;
  }
  const decision = pausedDecision(path, paused, signedIn ? { lastSignInAt } : null);
  if (decision === "sign-out" || decision === "sign-out-to-paused") {
    // Signed in before the cut-off: that sign-in no longer counts. Clear the session cookie here.
    await supabase.auth.signOut({ scope: "local" });
    const to = path.startsWith("/api/")
      ? NextResponse.json({ error: "Sign in again." }, { status: 401 })
      : NextResponse.redirect(new URL(decision === "sign-out-to-paused" ? "/paused" : "/sign-in?error=cut_off", request.url));
    response.cookies.getAll().forEach((c) => to.cookies.set(c));
    return to;
  }
  if (decision === "paused-503") return NextResponse.json({ error: PAUSED_MESSAGE, paused: true }, { status: 503 });
  if (decision === "to-paused") return NextResponse.redirect(new URL("/paused", request.url));

  if (!signedIn && !isPublic) {
    if (path.startsWith("/api/")) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
    return NextResponse.redirect(new URL("/sign-in", request.url));
  }
  return response;
}

/**
 * The paused flag, read fresh on every request with the server's key. If it can't be read
 * (a database hiccup) the request goes on: an outage must not lock everyone out.
 */
async function readPausedState(): Promise<PausedState | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  try {
    const res = await fetch(`${url}/rest/v1/system_state?id=eq.1&select=paused,signed_out_before`, { headers: { apikey: key, authorization: `Bearer ${key}` }, cache: "no-store" });
    if (!res.ok) return null;
    const [row] = (await res.json()) as { paused: boolean; signed_out_before: string | null }[];
    return row ? { paused: row.paused, signedOutBefore: row.signed_out_before } : null;
  } catch {
    return null;
  }
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|ico)$).*)"],
};
