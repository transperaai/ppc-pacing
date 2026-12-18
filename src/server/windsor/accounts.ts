import { z } from "zod";
import { agencyToday } from "@/lib/client-state";
import { CHANNEL_LABELS, CHANNELS } from "@/lib/clients";
import { accountLabel, channelOfConnector, dealChoices, IGNORE_DAYS, isIgnored, matchScore } from "@/lib/linking";
import { formatDay } from "@/lib/format";
import { LATER_WINDSOR_ACCOUNTS, SEED_TODAY } from "@/lib/test-mode/seed";
import { WINDSOR_CONNECTORS } from "@/lib/windsor";
import { windsor } from "../connectors";
import type { AppUser, Deps, Run } from "../deps";
import { guarded, jsonResponse } from "../guard";
import { recordRun } from "../runs/record-run";

// Ticket #8 (F-01, F-02, F-03; AC-04): Windsor's account list, and linking its accounts
// to channel deals. The app reads the list at every daily load and on "Check Windsor
// now", suggests a deal for each new account, and links only when an Editor clicks
// Confirm. Links live in the app only; nothing is written to HubSpot or Windsor.

export const ACCOUNT_CHECK_JOB = "Windsor account check";

/** Windsor's ds-accounts answer: a list, or a list under `data`. Anything else is a failed read. */
function parseAccounts(body: unknown, connector: string): { connector: string; accountId: string; accountName: string }[] | null {
  const list = Array.isArray(body) ? body : body && typeof body === "object" && Array.isArray((body as { data?: unknown }).data) ? (body as { data: unknown[] }).data : null;
  if (!list) return null;
  return list.flatMap((r) => {
    if (!r || typeof r !== "object") return [];
    const x = r as Record<string, unknown>;
    const id = x.account_id ?? x.id;
    if (typeof id !== "string" && typeof id !== "number") return [];
    // With datasource=all Windsor prefixes the id ("bing__149332957"); one connector at a time it doesn't, but strip it to be safe.
    const accountId = String(id).replace(new RegExp(`^${connector}__`), "");
    return [{ connector, accountId, accountName: typeof x.account_name === "string" && x.account_name.trim() ? x.account_name.trim() : accountId }];
  });
}

export type AccountCheck = { run: Run; added: number; listed: number; failed: string[] };

/**
 * Read Windsor's account list, one call per connector (never `datasource=all`), and
 * record what it lists. A connector that fails is named in the run; the others still count.
 */
export async function checkWindsorAccounts(deps: Deps, o: { userId: string | null; fakeVariant?: string }): Promise<AccountCheck> {
  const testMode = await deps.testMode();
  let added = 0;
  let listed = 0;
  const failed: string[] = [];
  const run = await recordRun(deps, { name: ACCOUNT_CHECK_JOB, expectsRecords: false, isTest: testMode, userId: o.userId }, async () => {
    // Speed (18 Dec): the eight connectors are read at the same time, not one after another.
    // Each is still its own call (never datasource=all); results are counted in channel order.
    const results = await Promise.all(
      CHANNELS.map(async (channel) => {
        const connector = WINDSOR_CONNECTORS[channel];
        try {
          const res = await windsor.accounts(deps.outbound, { connector, fakeVariant: o.fakeVariant }, { actorId: o.userId });
          return { channel, accounts: res.status === 200 ? parseAccounts(res.body, connector) : null };
        } catch {
          return { channel, accounts: null };
        }
      }),
    );
    for (const { channel, accounts } of results) {
      if (!accounts) {
        failed.push(CHANNEL_LABELS[channel]);
        continue;
      }
      listed += accounts.length;
    }
    // All the accounts listed are recorded in one go.
    const all = results.flatMap((r) => r.accounts ?? []);
    if (all.length) added = (await deps.windsorAccounts.seen(all, deps.now().toISOString())).added;
    return { recordCount: listed, problem: failed.length ? `Windsor's account list couldn't be read for ${failed.join(", ")}.` : null };
  });
  return { run, added, listed, failed };
}

const today = async (deps: Deps) => ((await deps.testMode()) ? SEED_TODAY : agencyToday(deps.now()));
const actorOf = (u: AppUser) => ({ id: u.id, name: u.name ?? u.email });

export const checkNow = guarded("links.write", async (_req, { user, deps }) => {
  const out = await checkWindsorAccounts(deps, { userId: user.id });
  return jsonResponse(out, 201);
});

const accountRef = z.object({ connector: z.string().min(1).max(40), accountId: z.string().min(1).max(80) });
const confirmBody = accountRef.extend({ dealId: z.string().uuid() }).strict();

/** Confirm a link (F-01 step 4). The account must be one Windsor listed; the deal must be live and on the account's channel. */
export const confirmLink = guarded("links.write", async (req, { user, deps }) => {
  const parsed = confirmBody.safeParse(await req.json().catch(() => undefined));
  if (!parsed.success) return jsonResponse({ error: "Choose an account and a channel deal." }, 400);
  const { connector, accountId, dealId } = parsed.data;
  const [accounts, links, clients, deals] = await Promise.all([deps.windsorAccounts.list(), deps.linkedAccounts.list(), deps.clients.list(), deps.deals.list()]);
  const account = accounts.find((a) => a.connector === connector && a.accountId === accountId);
  if (!account) return jsonResponse({ error: "Windsor doesn't list that account. Check Windsor now and try again." }, 404);
  const already = links.find((l) => l.connector === connector && l.accountId === accountId);
  if (already) {
    const d = deals.find((x) => x.id === already.dealId);
    const c = clients.find((x) => x.id === d?.clientId);
    return jsonResponse({ error: `Already linked to ${c?.name ?? "a client"}${d?.channel ? ` · ${CHANNEL_LABELS[d.channel]}` : ""}. Unlink it first.` }, 409);
  }
  const choice = dealChoices(account, clients, deals, await today(deps)).find((x) => x.deal.id === dealId);
  if (!choice) {
    const ch = channelOfConnector(connector);
    return jsonResponse({ error: `That isn't a live ${ch ? CHANNEL_LABELS[ch] : connector} channel deal. An account links only to a deal on its own channel.` }, 409);
  }
  const ch = CHANNEL_LABELS[choice.deal.channel!];
  const { link, entry } = await deps.linkedAccounts.confirm({
    dealId,
    connector,
    accountId,
    accountName: account.accountName,
    actor: actorOf(user),
    log: {
      subject: `${account.accountName} (${accountLabel(account)})`,
      scopeLabel: `Linked account · ${ch}`,
      clientId: choice.client.id,
      before: isIgnored(account, deps.now()) ? "Ignored" : "Unmapped",
      after: `${choice.client.name} · ${ch}`,
      reason: `Confirmed in the app (name match ${Math.round(matchScore(account.accountName, choice.client.name) * 100)}%). Spend joins pacing from the next load.`,
    },
  });
  return jsonResponse({ link, entry }, 201);
});

const unlinkBody = accountRef.extend({ reason: z.string().trim().min(1, "Say why").max(500) }).strict();

/** Unlink an account. Its figures already loaded stay with the deal; it goes back to Needs linking. */
export const unlinkAccount = guarded("links.write", async (req, { user, deps }) => {
  const parsed = unlinkBody.safeParse(await req.json().catch(() => undefined));
  if (!parsed.success) return jsonResponse({ error: "Say why you're unlinking it." }, 400);
  const { connector, accountId, reason } = parsed.data;
  const [links, clients, deals, accounts] = await Promise.all([deps.linkedAccounts.list(), deps.clients.list(), deps.deals.list(), deps.windsorAccounts.list()]);
  const link = links.find((l) => l.connector === connector && l.accountId === accountId);
  if (!link) return jsonResponse({ error: "That account isn't linked." }, 404);
  const deal = deals.find((d) => d.id === link.dealId);
  const client = clients.find((c) => c.id === deal?.clientId);
  const name = accounts.find((a) => a.connector === connector && a.accountId === accountId)?.accountName ?? link.accountName ?? accountId;
  const ch = deal?.channel ? CHANNEL_LABELS[deal.channel] : "";
  const entry = await deps.linkedAccounts.unlink({
    connector,
    accountId,
    actor: actorOf(user),
    log: { subject: `${name} (${accountLabel({ connector, accountId })})`, scopeLabel: `Linked account · ${ch}`, clientId: client?.id ?? null, before: `${client?.name ?? "?"} · ${ch}`, after: "Unmapped", reason },
  });
  return jsonResponse({ entry }, 201);
});

const ignoreBody = accountRef.extend({ ignored: z.boolean(), reason: z.string().trim().max(500).optional() }).strict();

/** Ignore an account for IGNORE_DAYS (it then comes back to Needs linking), or stop ignoring it now. Logged. */
export const ignoreAccount = guarded("links.write", async (req, { user, deps }) => {
  const parsed = ignoreBody.safeParse(await req.json().catch(() => undefined));
  if (!parsed.success) return jsonResponse({ error: "Choose an account." }, 400);
  const { connector, accountId, ignored } = parsed.data;
  const [accounts, links] = await Promise.all([deps.windsorAccounts.list(), deps.linkedAccounts.list()]);
  const account = accounts.find((a) => a.connector === connector && a.accountId === accountId);
  if (!account) return jsonResponse({ error: "Windsor doesn't list that account." }, 404);
  if (ignored && links.some((l) => l.connector === connector && l.accountId === accountId)) return jsonResponse({ error: "It's linked to a client. Unlink it first." }, 409);
  // Ignore only hides an account for IGNORE_DAYS; after that it can be ignored again (Austin, 16 Dec 2026).
  if (isIgnored(account, deps.now()) === ignored) return jsonResponse({ error: ignored ? "Already ignored." : "It isn't ignored." }, 409);
  const until = formatDay(new Date(deps.now().getTime() + IGNORE_DAYS * 86_400_000));
  const reason = parsed.data.reason?.trim() || (ignored ? `Hidden for ${IGNORE_DAYS} days` : "Back on the Needs linking list");
  const entry = await deps.windsorAccounts.setIgnored({
    connector,
    accountId,
    ignored,
    actor: actorOf(user),
    log: { subject: `${account.accountName} (${accountLabel(account)})`, scopeLabel: "Ignored account", clientId: null, before: ignored ? "Unmapped" : "Ignored", after: ignored ? `Ignored until ${until}` : "Unmapped", reason },
  });
  return jsonResponse({ entry }, 201);
});

const connectBody = z.object({ accountId: z.string().min(1) }).strict();

/** Test mode (ticket #8 scenario 5): "connect" an account in the fake Windsor, as an AM would at 11:00. */
export const connectTestAccount = guarded("jobs.runTest", async (req, { deps }) => {
  if (!(await deps.testMode())) return jsonResponse({ error: "Switch test mode on first." }, 409);
  const parsed = connectBody.safeParse(await req.json().catch(() => undefined));
  const a = parsed.success ? LATER_WINDSOR_ACCOUNTS.find((x) => x.accountId === parsed.data.accountId) : undefined;
  if (!a) return jsonResponse({ error: "Choose one of the listed test accounts." }, 400);
  await deps.testWindsor.connect({ connector: a.connector, accountId: a.accountId, accountName: a.accountName });
  return jsonResponse({ connected: a.accountName }, 201);
});
