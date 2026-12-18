import { CUT_OFF_KEYS, CUT_OFF_PHRASE, cutOffRef, isApprover, isCutOffPhrase, type KeyOutcome } from "@/lib/cut-off";
import { ROUTER_SEVERITY, routerTitle, type RouterAlert } from "@/lib/alert-router";
import { env } from "@/lib/env";
import { router } from "./connectors";
import { backOnMessage, cutOffMessage, type SlackAlert } from "@/lib/slack-messages";
import type { Deps } from "./deps";
import { guarded, jsonResponse } from "./guard";

// The emergency cut-off (F-28, A17, AC-13; ticket #23). An Admin types CUT OFF: the keys a
// program can disable are disabled, the alerts channel is told, the app is paused (the
// proxy checks the flag on every request) and everyone is signed out. Only the named
// approver switches it back on. In test mode it is a drill (17 Dec 2026): previews and
// production share one database, so a test-mode cut-off pauses nothing and signs nobody
// out. It runs the key step against fakes, posts a drill alert to the test channel,
// records a "cutoff_drill" health check, and the person who pressed it sees the paused page.

const OPENROUTER = "https://openrouter.ai/api/v1/keys";

/** Disable (or enable) the app's OpenRouter key through OpenRouter's management API. */
async function openRouterKey(deps: Deps, disabled: boolean, actorId: string | null): Promise<KeyOutcome> {
  const plan = CUT_OFF_KEYS[0];
  const testMode = await deps.testMode();
  const hash = testMode ? "test-key-hash" : env.openrouterKeyHash();
  if (!testMode && (!hash || !env.connectorCredentials().openrouter))
    return { key: plan.key, vendor: plan.vendor, result: "not_set_up", detail: "No AI key yet (it arrives with /pacing ask), so there is nothing to disable." };
  try {
    const res = await deps.outbound.call(
      { service: "openrouter", method: "PATCH", url: `${OPENROUTER}/${hash}`, body: { disabled }, purpose: disabled ? "Emergency cut-off: disable the AI key" : "Switch back on: enable the AI key" },
      { actorId },
    );
    if (res.status >= 400) return { key: plan.key, vendor: plan.vendor, result: "failed", detail: `OpenRouter answered ${res.status}. Do it by hand: ${plan.steps}` };
    return { key: plan.key, vendor: plan.vendor, result: disabled ? "disabled" : "enabled", detail: `${disabled ? "Disabled" : "Enabled again"} through OpenRouter's management API${testMode ? " (test: fake response)" : ""}.` };
  } catch (e) {
    return { key: plan.key, vendor: plan.vendor, result: "failed", detail: `${e instanceof Error ? e.message : String(e)} Do it by hand: ${plan.steps}` };
  }
}

const manualKeys = (): KeyOutcome[] => CUT_OFF_KEYS.filter((k) => k.how === "manual").map((k) => ({ key: k.key, vendor: k.vendor, result: "manual", detail: k.steps }));

/** Tell the alerts channel through the router. Never blocks the cut-off itself. */
const melbourneTime = (d: Date) =>
  new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Melbourne", hour: "numeric", minute: "2-digit", hour12: true }).format(d).replace(/\s/g, "").toLowerCase();

/** The approvers by name where Team knows them ("Joe"), else their email. */
async function approverNames(deps: Deps): Promise<string> {
  const users = await deps.users.list();
  return env
    .cutOffApprovers()
    .map((e) => users.find((u) => u.email.toLowerCase() === e.toLowerCase())?.name ?? e)
    .join(", ");
}

async function announce(deps: Deps, a: { ref: string; title: string; actorId: string | null; message?: SlackAlert; severity?: RouterAlert["severity"] }) {
  try {
    await router.send(
      deps.outbound,
      {
        source: "app",
        test: await deps.testMode(),
        ref: a.ref,
        title: a.message ? a.message.title : routerTitle(a.title),
        layout: a.message?.layout ?? null,
        severity: a.severity ?? ROUTER_SEVERITY.critical,
        link: `${env.appUrl()}/paused`,
        command: `/incident ${a.ref}`,
        mentions: [],
      },
      { purpose: a.title },
      { actorId: a.actorId },
    );
  } catch (e) {
    deps.errors.report(e, { step: "cut-off:announce", userId: a.actorId ?? undefined });
  }
}

/**
 * The cut-off itself, for a person (the CUT OFF dialog) or the watchdog (ticket #25):
 * disable the keys a program can, tell the alerts channel (unless the watchdog already
 * does), pause the app and sign everyone out. A failed sign-out doesn't stop the pause:
 * the paused flag and the sign-out time are written first, so the proxy still signs
 * everyone out at their next request.
 */
export async function runCutOff(deps: Deps, o: { by: { id: string | null; name: string }; announce: boolean; reason: string }) {
  const now = deps.now();
  const at = now.toISOString();
  const keys = [await openRouterKey(deps, true, o.by.id), ...manualKeys()];
  if (o.announce)
    await announce(deps, {
      ref: cutOffRef("CUT", now),
      title: o.reason,
      actorId: o.by.id,
      message: cutOffMessage({ by: o.by.name, when: melbourneTime(now), approvers: await approverNames(deps), drill: false, why: null, healthLink: `${env.appUrl()}/system-health` }),
    });
  await deps.systemState.pause({ by: o.by, at, testMode: await deps.testMode(), keys });
  let sessions: number | null = null;
  try {
    sessions = await deps.systemState.signOutEveryone(at);
  } catch (e) {
    deps.errors.report(e, { step: "cut-off:sign-out", userId: o.by.id ?? undefined });
  }
  return { at, keys, sessions };
}

/**
 * A test-mode cut-off is a drill: nothing is paused and nobody is signed out, because the
 * preview shares production's database. The keys are handled by fakes, the test channel
 * gets a drill alert, and a "cutoff_drill" health check records what happened, which the
 * paused page shows to the person who pressed it.
 */
async function cutOffDrill(deps: Deps, o: { user: { id: string; name: string }; now: Date }) {
  const keys = [await openRouterKey(deps, true, o.user.id), ...manualKeys()];
  const ref = cutOffRef("CUT", o.now);
  await announce(deps, {
    ref,
    title: `Drill: emergency cut-off pressed by ${o.user.name} in test mode. Live, PPC Pacing would now be paused and everyone signed out; only ${env.cutOffApprovers().join(", ")} could switch it back on. Nothing was paused.`,
    actorId: o.user.id,
    message: cutOffMessage({ by: o.user.name, when: melbourneTime(o.now), approvers: await approverNames(deps), drill: true, why: null, healthLink: `${env.appUrl()}/system-health` }),
  });
  await deps.healthChecks.record({
    checkName: "cutoff_drill",
    status: "green",
    detail: `Cut-off drill by ${o.user.name}: nothing was paused and nobody was signed out.`,
    data: { ref, by: o.user.name, at: o.now.toISOString(), keys },
    checkedAt: o.now.toISOString(),
  });
  return jsonResponse({ paused: false, drill: true, ref, keys, message: "Drill done. Nothing was paused and nobody was signed out." }, 200);
}

export const cutOff = guarded("system.cutOff", async (req, { user, deps }) => {
  const body = (await req.json().catch(() => ({}))) as { phrase?: unknown };
  if (!isCutOffPhrase(body.phrase)) return jsonResponse({ error: `Type ${CUT_OFF_PHRASE} in capitals to cut off the app.` }, 400);
  const state = await deps.systemState.get();
  if (state.paused) return jsonResponse({ error: "The app is already cut off." }, 409);
  const name = user.name ?? user.email;
  if (await deps.testMode()) return cutOffDrill(deps, { user: { id: user.id, name }, now: deps.now() });
  const { keys, sessions } = await runCutOff(deps, {
    by: { id: user.id, name },
    announce: true,
    reason: `Emergency cut-off: PPC Pacing is paused by ${name}. Everyone is signed out; only ${env.cutOffApprovers().join(", ")} can switch it back on.`,
  });
  await deps.signInLog.write({ userId: user.id, email: user.email, event: "forced_sign_out", reason: "Emergency cut-off: everyone signed out", by: user.id });
  return jsonResponse({ paused: true, sessionsEnded: sessions ?? 0, keys, message: "Cut off. The app is paused and everyone is signed out." }, 201);
});

export const switchBackOn = guarded("system.resume", async (_req, { user, deps }) => {
  if (!isApprover(user.email, env.cutOffApprovers())) return jsonResponse({ error: "Only the named approver can switch the app back on." }, 403);
  const state = await deps.systemState.get();
  if (!state.paused) return jsonResponse({ error: "The app isn't cut off." }, 409);
  const now = deps.now();
  const name = user.name ?? user.email;
  // OpenRouter is enabled again by the program that disabled it; the rest stay as they were done by hand.
  const openrouter = state.keys.find((k) => k.vendor === "OpenRouter")?.result === "disabled" ? [await openRouterKey(deps, false, user.id)] : [];
  const keys = [...openrouter, ...state.keys.filter((k) => k.vendor !== "OpenRouter" || !openrouter.length)];
  await deps.systemState.resume({ by: { id: user.id, name }, at: now.toISOString(), keys });
  await announce(deps, {
    ref: cutOffRef("ON", now),
    title: `PPC Pacing is switched back on by ${name} after the emergency cut-off. Everyone signs in again.`,
    actorId: user.id,
    // Good news, so not "Critical" (Austin's Slack review, issue 61).
    severity: ROUTER_SEVERITY.info,
    message: backOnMessage({ by: name, when: melbourneTime(now), appLink: `${env.appUrl()}/` }),
  });
  return jsonResponse({ paused: false, keys, message: "Switched back on. Everyone signs in again." }, 200);
});
