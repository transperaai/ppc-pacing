import { env } from "@/lib/env";
import SAMPLES from "@/lib/slack-samples/samples.json";
import { router } from "./connectors";
import { guarded, jsonResponse } from "./guard";

// The Slack message review (the "review every Slack message" ticket). Posts one sample of every
// message the app sends to the test channel (#ppc-pacing-test), numbered, so Austin can see each
// one in Slack and comment on it by number. The samples are what the real code writes: they are
// captured from the test suite running the real code paths in memory on the seed
// (scripts/slack-samples/README.md), never from a real run. Nothing here opens an alert, runs a
// load or touches the cut-off: it only posts text, always marked as a test.

export type SlackSample = {
  n: number;
  group: string;
  name: string;
  trigger: string;
  where: string;
  who: string;
  text: string;
  kind: "alert" | "closed" | "message";
  status: string;
  /** The sample number this one is posted under, as a reply in its Slack thread. */
  thread: number | null;
  note: string | null;
  /** The private message the escalation contacts get with it (shown as a reply under the sample, as the router does in test). */
  dm?: { users: string[]; text: string } | null;
};

export const SLACK_SAMPLES = SAMPLES as SlackSample[];

/** The seed's made-up Slack user IDs, shown as plain names so no real person is tagged. */
const SEED_SLACK_IDS: Record<string, string> = { USHRISHTI: "Shrishti", UWENDLLEY: "Wendlley", USOPHIEXX: "Sophie", U0JOE: "Joe" };

/** A captured sample as it would read on this deployment: its links point here, and seed tags are plain names. */
export function sampleText(text: string, appUrl: string): string {
  return text
    .replace(/https?:\/\/(localhost:3000|app\.test)/g, appUrl.replace(/\/$/, ""))
    .replace(/<@([UW][A-Z0-9]+)>/g, (m, id: string) => (SEED_SLACK_IDS[id] ? `@${SEED_SLACK_IDS[id]}` : m));
}

/** A private message as the router shows it in test mode: in the test channel, saying who would get it. */
export const dmText = (dm: { users: string[]; text: string }) => `🧪 _Private message to ${dm.users.map((u) => `<@${u}>`).join(", ")}:_\n${dm.text}`;

export const sampleLabel = (s: SlackSample) => `*${s.n} · ${s.name}*  _(${s.where}; tags ${s.who.toLowerCase()})_`;

export const postSlackSamples = guarded("jobs.runTest", async (req, { user, deps }) => {
  const body = (await req.json().catch(() => ({}))) as { only?: unknown };
  const only = Array.isArray(body.only) ? new Set(body.only.filter((n): n is number => typeof n === "number")) : null;
  const live = !(await deps.testMode());
  if (live && !env.alertRouterConfigured()) return jsonResponse({ error: "The alert router isn't connected: ALERT_ROUTER_URL and ALERT_ROUTER_SECRET aren't set." }, 409);
  const app = env.appUrl();
  const ts = new Map<number, string>();
  const posted: number[] = [];
  const failed: { n: number; error: string }[] = [];
  const send = async (text: string, threadTs: string | undefined, purpose: string) => {
    const res = await router.message(deps.outbound, { text, test: true, threadTs, purpose }, { actorId: user.id });
    const b = res.body as { ok?: boolean; ts?: string; error?: string } | null;
    if (res.status >= 300 || !b?.ok) throw new Error(b?.error ?? `answered ${res.status}`);
    return b.ts ?? undefined;
  };
  const list = SLACK_SAMPLES.filter((s) => !only || only.has(s.n));
  try {
    await send(
      `*Slack message review* · ${list.length} sample${list.length === 1 ? "" : "s"} of what PPC Pacing sends, numbered. Each is captured from the real code on the seed (test figures, no real alert). Replies under an alert or a summary show as thread replies here too.`,
      undefined,
      "Slack message review: intro",
    );
  } catch (e) {
    return jsonResponse({ error: `Couldn't post to the test channel: ${e instanceof Error ? e.message : String(e)}` }, 502);
  }
  for (const s of list) {
    try {
      const parent = s.thread ? ts.get(s.thread) : undefined;
      if (parent) {
        await send(sampleLabel(s), parent, `Slack message review: label ${s.n}`);
        await send(sampleText(s.text, app), parent, `Slack message review: sample ${s.n}`);
      } else {
        await send(sampleLabel(s), undefined, `Slack message review: label ${s.n}`);
        const at = await send(sampleText(s.text, app), undefined, `Slack message review: sample ${s.n}`);
        if (at) ts.set(s.n, at);
        if (s.dm) await send(sampleText(dmText(s.dm), app), at, `Slack message review: private message ${s.n}`);
      }
      posted.push(s.n);
    } catch (e) {
      failed.push({ n: s.n, error: e instanceof Error ? e.message : String(e) });
    }
  }
  const where = live ? "#ppc-pacing-test" : "the Slack test log (test mode: nothing left the app)";
  return jsonResponse({ posted, failed, message: `Posted ${posted.length} of ${list.length} samples to ${where}.${failed.length ? ` ${failed.length} failed.` : ""}` }, failed.length ? 207 : 201);
});
