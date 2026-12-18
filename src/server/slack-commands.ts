import { paceRank } from "@/app/(app)/board-rank";
import type { Channel } from "@/lib/clients";
import { env } from "@/lib/env";
import { flightStatusSuffix, runningOn } from "@/lib/flights";
import { changeWords, formatKpi, KPIS, kpiOfAlertType } from "@/lib/kpis";
import {
  askEmptyReply,
  changeReply,
  changeSubject,
  didYouMeanReply,
  helpReply,
  matchName,
  melbourneClock,
  noMatchReply,
  notLinkedReply,
  parseCommand,
  pausedReply,
  pacingClientReply,
  pacingListReply,
  performanceClientReply,
  performanceListReply,
  refreshBusyReply,
  refreshReply,
  refreshWhichReply,
  unknownCommandReply,
  type CommandLinks,
  type KpiClientRow,
  type NameCandidate,
  type ParsedCommand,
  type PacingClientRow,
  type RefreshChannel,
} from "@/lib/slack-commands";
import { WINDSOR_CONNECTORS } from "@/lib/windsor";
import { handlePacingAsk } from "./ai/pacing-ask";
import { slack, windsor } from "./connectors";
import type { AppUser, Deps } from "./deps";
import { guarded, jsonResponse, signed } from "./guard";
import { kpiWorld } from "./kpis";
import { isSlackResponseUrl } from "./outbound/http";
import { pacingWorld } from "./pacing";
import { melbourneMinutes } from "./slack-summary";
import { recordRun } from "./runs/record-run";
import { SLACK_PROMPT_PATH } from "@/lib/slack-link";

// Ticket #20 (F-21, AC-11): /pacing and /performance in Slack.
//
// Slack sends each command to POST /api/slack/commands, signed with the Aperitif Slack app's
// signing secret. Only people linked on Team (their Slack user, any role, active) get an
// answer. Every figure comes from the same calculation as the pacing board and the client page
// (pacingWorld, kpiWorld). No command writes anything: a refresh only reads Windsor.
//
// Slack wants an answer within 3 seconds. Quick answers go straight back; anything slower (a
// refresh, an AI question, or a lookup that takes too long) is acknowledged at once and the
// answer follows through the command's response_url.

// ---------- Read-only lookups (shared with ticket #21's AI tools) ----------

export type CommandScope = { clientId?: string; am?: string };

const app = () => env.appUrl();
export const commandLinks: CommandLinks = {
  board: `${app()}/`,
  client: (id, o) => `${app()}/clients/${id}${o?.tab ? `?tab=${o.tab}` : o?.channel ? `?ch=${o.channel}` : ""}`,
  kpiTargets: `${app()}/kpi-targets`,
  budgets: (id) => (id ? `${app()}/clients/${id}` : `${app()}/`),
};

const sameAm = (a: string | null | undefined, b: string) => (a ?? "").trim().toLowerCase() === b.trim().toLowerCase();

/** Pacing for every live client (or one client, or one AM's), as the board shows it. */
export async function pacingRowsFor(deps: Deps, scope: CommandScope = {}): Promise<{ rows: PacingClientRow[]; dataTo: string | null; today: string }> {
  const world = await pacingWorld(deps, scope.clientId ? { clientId: scope.clientId } : undefined);
  const rows = world.clients
    .filter((c) => !scope.am || sameAm(c.client.accountManager, scope.am))
    .map(({ client, channels, overall }): PacingClientRow => ({
      id: client.id,
      name: client.name,
      am: client.accountManager ?? null,
      pill: overall.label,
      rank: overall.worst ? paceRank(overall.worst.pace) : -1,
      channels: channels.map(({ deal, pace }) => ({
        channel: deal.channel as Channel,
        label: pace.label,
        status: pace.status,
        spent: pace.pacing?.spent ?? null,
        expected: pace.pacing?.expected ?? null,
        budget: pace.pacing?.budget ?? null,
        forecast: pace.kind === "paced" ? (pace.pacing?.forecast ?? null) : null,
        flight: flightStatusSuffix(runningOn(world.extras.filter((x) => x.dealId === deal.id), world.today)),
        rank: paceRank(pace),
      })),
    }));
  return { rows, dataTo: world.dataTo, today: world.today };
}

/** KPIs against their targets for every live client (or one client, or one AM's), as the KPIs tab shows them. */
export async function kpiRowsFor(deps: Deps, scope: CommandScope = {}): Promise<{ rows: KpiClientRow[]; dataTo: string | null }> {
  const kw = await kpiWorld(deps, scope.clientId ? { clientId: scope.clientId } : {});
  const rows = kw.clients
    .filter((c) => !scope.am || sameAm(c.client.accountManager, scope.am))
    .map(
      (c): KpiClientRow => ({
        id: c.client.id,
        name: c.client.name,
        am: c.client.accountManager ?? null,
        channels: c.channels.map((ch) => ({
          channel: ch.channel,
          stale: ch.stale,
          kpis: ch.readings.map((r) => {
            const change = changeWords(r, "word");
            return {
              name: KPIS[r.kpi].name,
              value: formatKpi(r.kpi, r.value),
              against: r.target !== null ? `target ${formatKpi(r.kpi, r.target)}` : r.baseline !== null ? `4-wk avg ${formatKpi(r.kpi, r.baseline)}` : null,
              change: change ? change.text.replace(/^On target$/, "on target").replace(/^Level with/, "level with") : null,
              state: r.state,
              alert: c.alerts.some((a) => a.channel === ch.channel && kpiOfAlertType(a.type) === r.kpi),
              main: r.kpi === ch.main,
            };
          }),
        })),
      }),
    );
  return { rows, dataTo: kw.dataTo };
}

type Who = { kind: "client"; id: string; name: string } | { kind: "am"; name: string };

/** Who a typed name could be: the live clients and the AMs HubSpot gives them. */
async function nameCandidates(deps: Deps): Promise<NameCandidate<Who>[]> {
  const { rows } = await pacingRowsFor(deps);
  const ams = [...new Set(rows.map((r) => r.am).filter((a): a is string => !!a?.trim()))];
  return [
    ...rows.map((r) => ({ name: r.name, value: { kind: "client" as const, id: r.id, name: r.name } })),
    ...ams.map((a) => ({ name: a, value: { kind: "am" as const, name: a } })),
  ];
}

// ---------- Today so far (/pacing refresh) ----------

export const REFRESH_JOB = "Slack refresh";
/** A refresh still "running" after this long is taken to have died, so it doesn't block the next. */
const REFRESH_STALE_MS = 3 * 60_000;

/**
 * Read one client's spend today so far from Windsor with force_refresh (skipping Windsor's
 * cache; Standard plan or higher). Nothing is stored: the morning load stays the pacing figures.
 * One refresh runs at a time; another one waits for it.
 */
export async function refreshClient(deps: Deps, o: { clientId: string; userId: string | null }): Promise<string> {
  const test = await deps.testMode();
  const now = deps.now();
  const busy = (await deps.runs.list(30)).find((r) => r.job === REFRESH_JOB && r.result === "running" && r.isTest === test && now.getTime() - Date.parse(r.startedAt) < REFRESH_STALE_MS);
  if (busy) return refreshBusyReply(null);

  const { rows, dataTo, today } = await pacingRowsFor(deps, { clientId: o.clientId });
  const client = rows[0];
  if (!client) return noMatchReply("pacing", o.clientId);
  const [deals, links] = await Promise.all([deps.deals.list(), deps.linkedAccounts.list()]);
  const mine = deals.filter((d) => d.clientId === o.clientId && d.channel && client.channels.some((c) => c.channel === d.channel));
  // Test mode: the fake Windsor reports the share of today that has gone by (Melbourne time).
  const soFar = `so_far:${Math.max(0.05, Math.round((melbourneMinutes(now) / 1440) * 100) / 100)}`;
  let cached = false;
  const channels: RefreshChannel[] = [];

  await recordRun(deps, { name: REFRESH_JOB, expectsRecords: false, isTest: test, userId: o.userId }, async () => {
    for (const d of mine) {
      const channel = d.channel as Channel;
      const accounts = links.filter((l) => l.dealId === d.id).map((l) => l.accountId);
      const monthToDate = client.channels.find((c) => c.channel === channel)?.spent ?? null;
      if (!accounts.length) {
        channels.push({ channel, today: null, problem: "no Windsor account linked", monthToDate });
        continue;
      }
      const ask = (force: boolean) =>
        windsor.fetch(
          deps.outbound,
          {
            connector: WINDSOR_CONNECTORS[channel],
            accounts,
            dateFrom: today,
            dateTo: today,
            fields: ["date", "account_id", "spend"],
            forceRefresh: force,
            fakeVariant: test ? (cached ? "normal" : soFar) : undefined,
            purpose: `/pacing refresh: ${client.name} ${channel}, today so far${force ? " (force_refresh)" : " (cached)"}`,
          },
          { actorId: o.userId },
        );
      try {
        let res = await ask(!cached);
        // Below the Standard plan Windsor refuses force_refresh (403 plan_not_allowed, sometimes an HTML page): read its cache instead.
        if (res.status === 403 && !cached) {
          cached = true;
          res = await ask(false);
        }
        const data = (res.body as { data?: { date?: string; account_id?: string; spend?: number | string }[] } | null)?.data;
        if (res.status < 200 || res.status >= 300 || !Array.isArray(data)) {
          channels.push({ channel, today: null, problem: `Windsor answered with an error (HTTP ${res.status})`, monthToDate });
          continue;
        }
        const spend = data.filter((r) => r.date === today && accounts.includes(String(r.account_id))).reduce((s, r) => s + (Number(r.spend) || 0), 0);
        channels.push({ channel, today: Math.round(spend * 100) / 100, problem: null, monthToDate });
      } catch (e) {
        channels.push({ channel, today: null, problem: e instanceof Error ? e.message : String(e), monthToDate });
      }
    }
    return { recordCount: channels.filter((c) => c.today !== null).length };
  });

  return refreshReply({ client, day: today, at: melbourneClock(deps.now()), dataTo, channels, cached, links: commandLinks, test });
}

// ---------- Running a command ----------

export type CommandInput = { command: string; text: string; user: AppUser };

/** Answers that can take more than Slack's 3 seconds: acknowledged at once, answered through the response_url. */
export const isSlow = (p: ParsedCommand) => (p.kind === "refresh" && p.query.trim() !== "") || (p.kind === "ask" && p.question !== "");

/** What Slack shows straight away while a slow answer is worked out. */
export function ackText(p: ParsedCommand): string {
  if (p.kind === "refresh") return `Reading today's spend for “${p.query}” from Windsor…`;
  if (p.kind === "ask") return "Looking into that…";
  return "Looking that up…";
}

/** The answer to one command, as Slack text. Read-only. */
export async function runSlackCommand(deps: Deps, i: CommandInput): Promise<string> {
  const p = parseCommand(i.command, i.text);
  const test = await deps.testMode();
  switch (p.kind) {
    case "unknown_command":
      return unknownCommandReply(p.command);
    case "help":
      return helpReply(p.view);
    case "change": {
      const m = matchName(changeSubject(i.text), (await nameCandidates(deps)).filter((c) => c.value.kind === "client"));
      return changeReply(commandLinks, m.kind === "match" && m.value.kind === "client" ? m.value : null);
    }
    case "ask":
      if (!p.question) return askEmptyReply();
      return (await handlePacingAsk(deps, { question: p.question, user: { id: i.user.id, name: i.user.name ?? i.user.email, role: i.user.role }, test })).text;
    case "refresh": {
      if (!p.query.trim()) return refreshWhichReply();
      const m = matchName(
        p.query,
        (await nameCandidates(deps)).filter((c) => c.value.kind === "client"),
      );
      if (m.kind === "none") return noMatchReply("pacing", p.query);
      if (m.kind === "ambiguous") return didYouMeanReply("pacing", m.names, "refresh ");
      return m.value.kind === "client" ? refreshClient(deps, { clientId: m.value.id, userId: i.user.id }) : refreshWhichReply();
    }
    case "overview": {
      if (p.view === "pacing") {
        const { rows, dataTo } = await pacingRowsFor(deps);
        return pacingListReply({ title: "all clients, attention first", rows, dataTo, links: commandLinks, showAm: true, test });
      }
      const { rows, dataTo } = await kpiRowsFor(deps);
      return performanceListReply({ title: "all clients", rows, dataTo, links: commandLinks, showAm: true, test });
    }
    case "lookup": {
      const m = matchName(p.query, await nameCandidates(deps));
      if (m.kind === "none") return noMatchReply(p.view, p.query);
      if (m.kind === "ambiguous") return didYouMeanReply(p.view, m.names);
      const who = m.value;
      if (who.kind === "am") {
        const title = `${who.name}'s clients`;
        if (p.view === "pacing") {
          const { rows, dataTo } = await pacingRowsFor(deps, { am: who.name });
          return pacingListReply({ title: `${title}, attention first`, rows, dataTo, links: commandLinks, showAm: false, test });
        }
        const { rows, dataTo } = await kpiRowsFor(deps, { am: who.name });
        return performanceListReply({ title, rows, dataTo, links: commandLinks, showAm: false, test });
      }
      if (p.view === "pacing") {
        const { rows, dataTo } = await pacingRowsFor(deps, { clientId: who.id });
        return rows[0] ? pacingClientReply({ client: rows[0], dataTo, links: commandLinks, test }) : noMatchReply("pacing", p.query);
      }
      const { rows, dataTo } = await kpiRowsFor(deps, { clientId: who.id });
      return rows[0] ? performanceClientReply({ client: rows[0], dataTo, links: commandLinks, test }) : noMatchReply("performance", p.query);
    }
  }
}

/** Send a later answer through the command's response_url (in test mode, to the Slack test log). */
/** realSlack: the command came from real, signed Slack, so the answer goes back to it even in test mode. */
export async function replyLater(deps: Deps, o: { responseUrl: string; command: string; actorId: string | null; realSlack?: boolean }, text: string): Promise<void> {
  if (!isSlackResponseUrl(o.responseUrl)) throw new Error("Not a Slack response_url.");
  await slack.commandReply(deps.outbound, { responseUrl: o.responseUrl, text, purpose: `Slack command reply: ${o.command}`, realSlack: o.realSlack }, { actorId: o.actorId });
}

// ---------- Slack's request ----------

const enc = new TextEncoder();
/** Slack refuses to sign anything older than this, and so do we (replays). */
const MAX_SKEW_SECONDS = 300;

async function hmacHex(secret: string, message: string) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Slack's v0 signature: HMAC-SHA256 of "v0:<timestamp>:<raw body>" with the app's signing secret. */
export const slackSignature = async (secret: string, timestamp: string, body: string) => `v0=${await hmacHex(secret, `v0:${timestamp}:${body}`)}`;

export async function verifySlack(o: { secret: string | undefined; timestamp: string | null; signature: string | null; body: string; nowSeconds: number }): Promise<boolean> {
  if (!o.secret || !o.timestamp || !o.signature || !/^\d+$/.test(o.timestamp)) return false;
  if (Math.abs(o.nowSeconds - Number(o.timestamp)) > MAX_SKEW_SECONDS) return false;
  const expected = await slackSignature(o.secret, o.timestamp, o.body);
  if (expected.length !== o.signature.length) return false;
  let diff = 0;
  for (let k = 0; k < expected.length; k++) diff |= expected.charCodeAt(k) ^ o.signature.charCodeAt(k);
  return diff === 0;
}

const ephemeral = (text: string) => jsonResponse({ response_type: "ephemeral", text });

/**
 * How long, from the request arriving, a quick answer may take before it's sent later instead.
 * Slack gives up at 3 seconds, and that includes the trip to and from the app's region, the
 * signature check and the paused and Team look-ups, so the wait for the answer is what's left.
 */
export const QUICK_MS = 1_600;

/** Runs work after the answer has gone back to Slack (Next's after() on Vercel; tests collect it). */
export type Defer = (work: () => Promise<void>) => void;

/**
 * POST /api/slack/commands. Called by Slack, not a person: every request must carry the Slack
 * app's signature. Answers only people linked on Team, and only while the app isn't paused.
 */
export async function handleSlackCommand(req: Request, deps: Deps, defer: Defer, started = performance.now()): Promise<Response> {
  const body = await req.text();
  const ok = await verifySlack({
    secret: env.slackSigningSecret(),
    timestamp: req.headers.get("x-slack-request-timestamp"),
    signature: req.headers.get("x-slack-signature"),
    body,
    nowSeconds: Math.floor(deps.now().getTime() / 1000),
  });
  if (!ok) return jsonResponse({ error: "Not signed by Slack." }, 401);

  const form = new URLSearchParams(body);
  const command = form.get("command") ?? "";
  const text = form.get("text") ?? "";
  const slackUserId = form.get("user_id") ?? "";
  const responseUrl = form.get("response_url") ?? "";
  const typed = `${command} ${text}`.trim();

  if ((await deps.systemState.get()).paused) return ephemeral(pausedReply());
  const user = (await deps.users.list()).find((u) => u.active && u.slackUserId === slackUserId);
  if (!user) return ephemeral(notLinkedReply(`${app()}${SLACK_PROMPT_PATH}?id=${encodeURIComponent(slackUserId)}`, slackUserId));

  const parsed = parseCommand(command, text);
  const later = (work: Promise<string>) =>
    defer(async () => {
      const answer = await work.catch((e) => {
        deps.errors.report(e, { step: "Slack command", userId: user.id, input: { command: typed } });
        return "Something went wrong answering that, and it has been reported. The pacing board has the same figures.";
      });
      await replyLater(deps, { responseUrl, command: typed, actorId: user.id, realSlack: true }, answer).catch((e) => deps.errors.report(e, { step: "Slack command reply", userId: user.id }));
    });

  if (isSlow(parsed) && isSlackResponseUrl(responseUrl)) {
    later(runSlackCommand(deps, { command, text, user }));
    return ephemeral(ackText(parsed));
  }
  const work = runSlackCommand(deps, { command, text, user });
  const quick = await Promise.race([work.then((t) => ({ t })).catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), Math.max(0, QUICK_MS - (performance.now() - started))))]);
  if (quick) return ephemeral(quick.t);
  if (!isSlackResponseUrl(responseUrl)) return ephemeral("That took too long. Try again in a moment.");
  later(work);
  return ephemeral(ackText(parsed));
}

/** The route's handler, marked as checking Slack's signature instead of a role (AC-12). */
export const slackCommandRoute = (deps: () => Promise<Deps>, defer: Defer) => signed("Slack signing secret", async (req: Request) => {
    const started = performance.now();
    return handleSlackCommand(req, await deps(), defer, started);
  });

// ---------- Test mode: try a command from System health ----------

const tryBody = (v: unknown) => (v && typeof v === "object" && typeof (v as { text?: unknown }).text === "string" ? (v as { text: string }).text.trim() : "");

/**
 * Test mode only (System health → Try a Slack command): run a command as the signed-in person,
 * exactly as Slack's would run, and put the answer in the Slack test log. Nothing reaches Slack.
 */
export const trySlackCommand = guarded("jobs.runTest", async (req, { user, deps }) => {
  if (!(await deps.testMode())) return jsonResponse({ error: "Switch test mode on first." }, 409);
  const typed = tryBody(await req.json().catch(() => null)).replace(/\s+/g, " ");
  if (!typed.startsWith("/")) return jsonResponse({ error: "Type a command, such as /pacing aussie bukets." }, 400);
  if (typed.length > 300) return jsonResponse({ error: "That's too long for a command." }, 400);
  const [command, ...rest] = typed.split(" ");
  const reply = await runSlackCommand(deps, { command, text: rest.join(" "), user });
  // As Slack's own: the answer goes back through a (test) response_url, so it's in the test log and the HTTP log.
  await replyLater(deps, { responseUrl: `https://hooks.slack.com/commands/TEST/${deps.now().getTime()}/system-health`, command: typed, actorId: user.id }, reply);
  return jsonResponse({ command: typed, reply }, 201);
});
