import { CHANNEL_LABELS, CHANNELS, type Channel, type ChannelDeal, type Client } from "./clients";
import { lineState } from "./client-state";
import { WINDSOR_CONNECTORS } from "./windsor";

// Linking Windsor ad accounts to channel deals (ticket #8; F-01, F-02, F-03; AC-04).
// The one place HubSpot (clients and channel deals) and Windsor (ad accounts) are
// joined. The app only ever suggests; a person confirms every link.

/** Windsor's connector name back to the app's channel. */
export function channelOfConnector(connector: string): Channel | null {
  return CHANNELS.find((c) => WINDSOR_CONNECTORS[c] === connector) ?? null;
}

/** An ad account as Windsor lists it (ds-accounts), with what the app has decided about it. */
export type WindsorAccount = {
  connector: string;
  accountId: string;
  accountName: string;
  firstSeenAt: string;
  lastSeenAt: string;
  /** Set when an Editor last pressed Ignore. Ignore only hides it for IGNORE_DAYS (Austin, 16 Dec 2026), then it's back in Needs linking. */
  ignoredAt: string | null;
  ignoredBy: string | null;
  ignoreReason: string | null;
};

/** Below this, no suggestion is made: the account is shown with "No channel deal matches". */
export const SUGGEST_FROM = 0.6;

// Words that say which platform or what kind of account it is, not whose it is.
const NOISE = new Set([
  "google",
  "ads",
  "adwords",
  "meta",
  "facebook",
  "fb",
  "instagram",
  "microsoft",
  "bing",
  "linkedin",
  "tiktok",
  "pinterest",
  "reddit",
  "chatgpt",
  "openai",
  "account",
  "ad",
  "pty",
  "ltd",
  "inc",
  "the",
]);

/** Lower case, punctuation to spaces, platform words dropped: "Aussie Buckets - Google Ads" → "aussie buckets". */
export function normaliseName(name: string): string {
  return name
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((w) => w && !NOISE.has(w))
    .join(" ");
}

function bigrams(s: string): string[] {
  const t = s.replace(/ /g, "");
  const out: string[] = [];
  for (let i = 0; i < t.length - 1; i++) out.push(t.slice(i, i + 2));
  return out;
}

/**
 * How alike an account name and a client name are, 0 to 1. The base is the Dice score of
 * their letter pairs once platform words and punctuation are gone. When every word of the
 * client's name is in the account's name ("MUJI Online Store" for MUJI), it counts as a
 * strong match: at least 0.8, more the closer the names are. "Aussie Buckets AU" against
 * "Aussie Buckets" is 0.98; an unrelated name is near 0.
 */
export function matchScore(accountName: string, clientName: string): number {
  const an = normaliseName(accountName);
  const cn = normaliseName(clientName);
  const a = bigrams(an);
  const b = bigrams(cn);
  if (!a.length || !b.length) return 0;
  const pool = new Map<string, number>();
  for (const x of b) pool.set(x, (pool.get(x) ?? 0) + 1);
  let shared = 0;
  for (const x of a) {
    const n = pool.get(x) ?? 0;
    if (n > 0) {
      shared++;
      pool.set(x, n - 1);
    }
  }
  const dice = (2 * shared) / (a.length + b.length);
  const words = new Set(an.split(" "));
  const contains = cn.split(" ").every((w) => words.has(w));
  return Math.round((contains ? Math.max(dice, 0.8 + 0.2 * dice) : dice) * 100) / 100;
}

/** A channel deal an account could be linked to: same channel, not Ended or removed. */
export type DealChoice = { deal: ChannelDeal; client: Client; score: number };

/**
 * The channel deals an account can be linked to, best match first: deals on the
 * account's own channel whose client and deal are live (not Ended, not removed). A deal
 * can already have accounts; several accounts on one deal are added together.
 */
export function dealChoices(account: Pick<WindsorAccount, "connector" | "accountName">, clients: Client[], deals: ChannelDeal[], today: string): DealChoice[] {
  const channel = channelOfConnector(account.connector);
  if (!channel) return [];
  return deals
    .filter((d) => d.channel === channel)
    .flatMap((deal) => {
      const client = clients.find((c) => c.id === deal.clientId);
      if (!client) return [];
      if (lineState(client, deal, { today }).status === "ended") return [];
      return [{ deal, client, score: matchScore(account.accountName, client.name) }];
    })
    .sort((a, b) => b.score - a.score || a.client.name.localeCompare(b.client.name));
}

/** The suggested deal for an account, if any scores at least SUGGEST_FROM. */
export function suggestionFor(account: Pick<WindsorAccount, "connector" | "accountName">, clients: Client[], deals: ChannelDeal[], today: string): DealChoice | null {
  const best = dealChoices(account, clients, deals, today)[0];
  return best && best.score >= SUGGEST_FROM ? best : null;
}

type LinkKey = { connector: string; accountId: string };
const key = (l: LinkKey) => `${l.connector}|${l.accountId}`;

/** How long Ignore hides an account. After that it's back in Needs linking and the Slack summary (Austin, 16 Dec 2026: ignore never stops the reminder for good). */
export const IGNORE_DAYS = 7;

/** When an ignored account comes back, or null if it isn't ignored. */
export function ignoredUntil(a: Pick<WindsorAccount, "ignoredAt">): Date | null {
  return a.ignoredAt ? new Date(new Date(a.ignoredAt).getTime() + IGNORE_DAYS * 86_400_000) : null;
}

/** Ignored right now: pressed Ignore less than IGNORE_DAYS ago. */
export function isIgnored(a: Pick<WindsorAccount, "ignoredAt">, now: Date): boolean {
  const until = ignoredUntil(a);
  return !!until && until.getTime() > now.getTime();
}

/** Unmapped (F-02): accounts Windsor lists that no deal claims and aren't ignored right now. */
export function unmappedAccounts<A extends WindsorAccount>(accounts: A[], links: LinkKey[], now: Date): A[] {
  const linked = new Set(links.map(key));
  return accounts.filter((a) => !isIgnored(a, now) && !linked.has(key(a))).sort((a, b) => a.firstSeenAt.localeCompare(b.firstSeenAt) || a.accountName.localeCompare(b.accountName));
}

/** Accounts ignored right now, the soonest back first. */
export const ignoredAccounts = <A extends WindsorAccount>(accounts: A[], now: Date): A[] =>
  accounts.filter((a) => isIgnored(a, now)).sort((a, b) => (a.ignoredAt ?? "").localeCompare(b.ignoredAt ?? ""));

/** "Google Ads 412-873-1190" */
export function accountLabel(a: Pick<WindsorAccount, "connector" | "accountId">): string {
  const ch = channelOfConnector(a.connector);
  return `${ch ? CHANNEL_LABELS[ch] : a.connector} ${a.accountId}`;
}

/**
 * Budget but nothing to pace (F-03): a live, paced channel deal with a budget and no
 * linked account. Paused and Ended deals, and deals that need setup, aren't listed.
 */
export function nothingToPace(clients: Client[], deals: ChannelDeal[], linkedDealIds: ReadonlySet<string>, today: string): { client: Client; deal: ChannelDeal }[] {
  return deals.flatMap((deal) => {
    const client = clients.find((c) => c.id === deal.clientId);
    if (!client) return [];
    const s = lineState(client, deal, { today, hasLinkedAccount: linkedDealIds.has(deal.id) });
    return s.label === "Budget but nothing to pace" ? [{ client, deal }] : [];
  });
}
