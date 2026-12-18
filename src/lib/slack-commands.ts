import { CHANNEL_LABELS, type Channel } from "./clients";
import type { KpiState } from "./kpis";
import type { PaceStatus } from "./pacing";
import { dayLabel, money, slackLink } from "./slack-summary";

// Ticket #20 (F-21, AC-11): the Slack commands, as plain functions. The server side
// (src/server/slack-commands.ts) checks who is asking, gathers the figures from the same
// calculations the board and the client page use, and sends back what these return.
//
//   /pacing                    all clients, attention first, with a link to the board
//   /pacing <client>           that client across its channels
//   /pacing <AM>               that AM's clients, attention first
//   /performance [same forms]  KPIs against their targets instead of pace
//   /pacing refresh <client>   today's spend so far from Windsor, shown apart from the morning figures
//   /pacing ask <question>     the AI answer (ticket #21)
//
// Names are matched with misspellings allowed; when two are as close, it asks "Did you mean…".
// No command changes anything: anything that looks like a budget change gets a pointer to the app.

export type CommandView = "pacing" | "performance";

export type ParsedCommand =
  | { kind: "overview"; view: CommandView }
  | { kind: "lookup"; view: CommandView; query: string }
  | { kind: "refresh"; query: string }
  | { kind: "ask"; question: string }
  | { kind: "change"; view: CommandView }
  | { kind: "help"; view: CommandView }
  | { kind: "unknown_command"; command: string };

/** Words that start a request to change something. There's no command for it, on purpose. */
const CHANGE_WORDS = new Set(["set", "change", "update", "edit", "budget", "increase", "decrease", "raise", "lower", "cut", "pause", "unpause", "resume", "stop", "move", "add", "remove", "delete", "shift"]);

/**
 * Does this look like an attempt to change a budget? "set MUJI to 6000", "MUJI budget 6000",
 * "raise leaselab $500". A change word alone isn't enough ("Move Fitness", "Stop & Shop" are
 * names): it also needs a money figure or the word "budget".
 */
export function looksLikeChange(text: string): boolean {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return false;
  const money = /(^|\s)[$+−-]?\$?\d[\d,]*(\.\d+)?k?%?(\s|$)/.test(text.toLowerCase());
  const budget = words.some((w) => w === "budget" || w === "budgets");
  if (!money && !budget) return false;
  return budget || CHANGE_WORDS.has(words[0]) || words.includes("to");
}

export function parseCommand(command: string, text: string): ParsedCommand {
  const cmd = command.trim().toLowerCase();
  const rest = text.trim().replace(/\s+/g, " ");
  if (cmd !== "/pacing" && cmd !== "/performance") return { kind: "unknown_command", command: cmd };
  const view: CommandView = cmd === "/performance" ? "performance" : "pacing";
  if (!rest) return { kind: "overview", view };
  const [first, ...others] = rest.split(" ");
  const head = first.toLowerCase();
  const tail = others.join(" ");
  if (head === "help" || head === "?") return { kind: "help", view };
  if (view === "pacing" && head === "ask") return { kind: "ask", question: tail.replace(/^["“”']+|["“”']+$/g, "").trim() };
  if (view === "pacing" && head === "refresh") return { kind: "refresh", query: tail };
  if (looksLikeChange(rest)) return { kind: "change", view };
  return { kind: "lookup", view, query: rest };
}

// ---------- Name matching ----------

/** Lower case, "&" as "and", no punctuation, one space between words: "White & Co." → "white and co". */
export const normaliseName = (s: string) =>
  s
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

/** Typos allowed in a word of this length: none up to 3 letters, 1 up to 5, 2 up to 8, then 3. */
const allowed = (len: number) => (len <= 3 ? 0 : len <= 5 ? 1 : len <= 8 ? 2 : 3);

/** "dotcom" and "com" don't make a name: these words alone never match. */
const FILLER = new Set(["and", "the", "co", "com", "au", "pty", "ltd", "inc"]);

/**
 * How far a typed name is from a candidate, as a share of what was typed (0 = exact; lower is
 * closer), or null when it isn't close enough. The typed words are matched in order against the
 * name's words, each allowed a few typos (more for longer words) or to be the start of a word
 * ("bargain car" matches "Bargain Car Rentals", "easyaml" matches "easyaml.com").
 */
export function nameDistance(query: string, name: string): number | null {
  const q = normaliseName(query);
  const n = normaliseName(name);
  if (!q) return null;
  if (q === n) return 0;
  if (q.replace(/ /g, "") === n.replace(/ /g, "")) return 0.01;
  const qw = q.split(" ");
  const nw = n.split(" ");
  if (qw.every((w) => FILLER.has(w))) return null;
  // The whole typed name against the start of the name, spaces ignored ("aussiebuckets", "bargaincar").
  const qs = q.replace(/ /g, "");
  const ns = n.replace(/ /g, "");
  const whole = levenshtein(qs, ns.slice(0, qs.length));
  const wholeOk = qs.length >= 4 && whole <= allowed(qs.length) ? whole / qs.length + (ns.length > qs.length ? 0.02 : 0) : null;
  // Word by word, in order.
  let total = 0;
  let at = 0;
  for (const w of qw) {
    let best: { d: number; i: number } | null = null;
    for (let i = at; i < nw.length; i++) {
      const full = levenshtein(w, nw[i]);
      const prefix = w.length >= 3 && nw[i].length > w.length ? levenshtein(w, nw[i].slice(0, w.length)) + 0.5 : Infinity;
      const d = Math.min(full, prefix);
      if (d <= allowed(Math.max(w.length, Math.min(nw[i].length, w.length + 2))) + 0.5 && (!best || d < best.d)) best = { d, i };
    }
    if (!best) {
      total = Infinity;
      break;
    }
    total += best.d;
    at = best.i + 1;
  }
  const wordsOk = Number.isFinite(total) ? total / Math.max(qs.length, 1) + (nw.length > qw.length ? 0.02 : 0) : null;
  const scores = [wholeOk, wordsOk].filter((s): s is number => s !== null);
  return scores.length ? Math.min(...scores) : null;
}

export type NameCandidate<T> = { name: string; value: T };

export type NameMatch<T> =
  | { kind: "match"; value: T; name: string }
  | { kind: "ambiguous"; names: string[] }
  | { kind: "none" };

/** Two candidates this close to each other (as a share of what was typed) are as likely as each other. */
const TIE = 0.05;

/**
 * The candidate a typed name means. Exact names win outright. Otherwise the closest within the
 * typos allowed; when the next one is about as close, it's "Did you mean A or B?".
 */
export function matchName<T>(query: string, candidates: readonly NameCandidate<T>[]): NameMatch<T> {
  const scored = candidates
    .map((c) => ({ c, d: nameDistance(query, c.name) }))
    .filter((x): x is { c: NameCandidate<T>; d: number } => x.d !== null)
    .sort((a, b) => a.d - b.d || a.c.name.localeCompare(b.c.name));
  if (!scored.length) return { kind: "none" };
  const [best, next] = scored;
  if (best.d === 0 || !next || next.d - best.d > TIE) return { kind: "match", value: best.c.value, name: best.c.name };
  const names = [...new Set(scored.filter((x) => x.d - best.d <= TIE).map((x) => x.c.name))];
  return names.length === 1 ? { kind: "match", value: best.c.value, name: best.c.name } : { kind: "ambiguous", names: names.slice(0, 4) };
}

// ---------- Replies ----------

export type CommandLinks = {
  board: string;
  client: (clientId: string, o?: { channel?: Channel | null; tab?: "kpis" }) => string;
  kpiTargets: string;
  /** Where budgets are edited: the client's page, or the board's Budgets view. */
  budgets: (clientId?: string) => string;
};

export type PacingChannelRow = {
  channel: Channel;
  /** The board's words for it: "Critical +18.1%", "Under −12.4%", "No data", "On track", "Waiting for data". */
  label: string;
  /** Null when the channel isn't paced (waiting for data, no budget, nothing to pace). */
  status: PaceStatus | null;
  spent: number | null;
  expected: number | null;
  budget: number | null;
  forecast: number | null;
  /** " · Extra: Boxing Day push $2,000 (10–19 Dec), launch" while an Extra runs. */
  flight: string;
  /** Sort key, worst highest (the board's paceRank). */
  rank: number;
};

export type PacingClientRow = {
  id: string;
  name: string;
  am: string | null;
  /** The board's pill: "Critical · G +18.1%", "On track". */
  pill: string;
  /** Sort key, worst highest (the board's paceRank of its worst channel). */
  rank: number;
  channels: PacingChannelRow[];
};

const needsAttention = (c: Pick<PacingChannelRow, "status">) => c.status !== null && c.status !== "on_track";
export const clientNeedsAttention = (c: PacingClientRow) => c.channels.some(needsAttention);

/** Attention first (worst first), then by name. */
export const attentionFirst = (a: PacingClientRow, b: PacingClientRow) => Number(clientNeedsAttention(b)) - Number(clientNeedsAttention(a)) || b.rank - a.rank || a.name.localeCompare(b.name);

// Slack reads < and > as a link or a tag; a plain & shows as typed.
const esc = (s: string) => s.replace(/</g, "&lt;").replace(/>/g, "&gt;");

const figuresTo = (dataTo: string | null) => (dataTo ? ` · figures to ${dayLabel(dataTo)}` : "");

function counts(rows: readonly PacingClientRow[]): string {
  const chs = rows.flatMap((c) => c.channels);
  const n = (p: (s: PaceStatus) => boolean) => chs.filter((c) => c.status && p(c.status)).length;
  const attention = rows.filter(clientNeedsAttention).length;
  return `*${attention} client${attention === 1 ? "" : "s"} need${attention === 1 ? "s" : ""} attention* · Critical ${n((s) => s === "critical_over" || s === "critical_under")} · Over ${n((s) => s === "over")} · Under ${n((s) => s === "under")} · On track ${n((s) => s === "on_track")} (channels)`;
}

/** `/pacing` and `/pacing <AM>`: every client, attention first, each with its pill and a link. */
export function pacingListReply(i: { title: string; rows: readonly PacingClientRow[]; dataTo: string | null; links: CommandLinks; showAm: boolean; test: boolean }): string {
  const rows = [...i.rows].sort(attentionFirst);
  const attention = rows.filter(clientNeedsAttention);
  const ok = rows.filter((c) => !clientNeedsAttention(c));
  return [
    `*Pacing · ${esc(i.title)}*${figuresTo(i.dataTo)}${i.test ? " · test mode" : ""}`,
    rows.length ? counts(rows) : "No live clients.",
    ...attention.map((c) => `• *${esc(c.name)}*${i.showAm && c.am ? ` (${esc(c.am)})` : ""} · ${esc(c.pill)} · ${slackLink(i.links.client(c.id), "Open")}`),
    ...(ok.length ? [`On track: ${ok.map((c) => slackLink(i.links.client(c.id), c.name)).join(", ")}`] : []),
    slackLink(i.links.board, "Open the pacing board"),
  ].join("\n");
}

/** `/pacing <client>`: the client across its channels, worst first, with the client page's figures. */
export function pacingClientReply(i: { client: PacingClientRow; dataTo: string | null; links: CommandLinks; test: boolean }): string {
  const c = i.client;
  const chs = [...c.channels].sort((a, b) => Number(needsAttention(b)) - Number(needsAttention(a)) || b.rank - a.rank || (b.budget ?? 0) - (a.budget ?? 0));
  const by = i.dataTo ? ` by ${dayLabel(i.dataTo).slice(4)}` : "";
  const line = (ch: PacingChannelRow) => {
    const figures =
      ch.spent !== null && ch.budget !== null && ch.expected !== null
        ? ` · spent ${money(ch.spent)} of ${money(ch.budget)}, expected ${money(ch.expected)}${by}${ch.forecast !== null ? ` · forecast ${money(ch.forecast)}` : ""}`
        : "";
    return `• ${CHANNEL_LABELS[ch.channel]} · ${esc(ch.label)}${figures}${esc(ch.flight)} · ${slackLink(i.links.client(c.id, { channel: ch.channel }), "Open")}`;
  };
  return [
    `*Pacing · ${esc(c.name)}*${c.am ? ` (${esc(c.am)})` : ""} · ${esc(c.pill)}${figuresTo(i.dataTo)}${i.test ? " · test mode" : ""}`,
    ...(chs.length ? chs.map(line) : ["No channels to pace yet."]),
    slackLink(i.links.client(c.id), `Open ${c.name}`),
  ].join("\n");
}

export type KpiLine = {
  /** "CPA", "ROAS". */
  name: string;
  /** "$78.20", "2.58×". */
  value: string;
  /** "target $80.00", "4-wk avg 2.40×", or null with nothing to compare with. */
  against: string | null;
  /** "▲25% worse", "▼3% better", "on target", or null. */
  change: string | null;
  state: KpiState;
  /** An open or known KPI alert on it. */
  alert: boolean;
  main: boolean;
};

export type KpiChannelRow = { channel: Channel; kpis: KpiLine[]; /** Figures out of date: KPIs aren't judged. */ stale: boolean };

export type KpiClientRow = { id: string; name: string; am: string | null; channels: KpiChannelRow[] };

const STATE: Record<KpiState, string> = { breach: "on alert", watch: "past the threshold on the latest day", ok: "ok", low: "not enough volume to judge", nodata: "no figures yet" };

const kpiWords = (k: KpiLine) => `${k.name} ${k.value}${k.against ? ` vs ${k.against}` : ""}${k.change ? ` (${k.change})` : ""} · ${k.alert ? "on alert" : STATE[k.state]}`;

const kpiAlerting = (k: KpiLine) => k.alert || k.state === "breach" || k.state === "watch";

/** `/performance` and `/performance <AM>`: the KPIs on alert or past their threshold, alerts first, then who's fine. */
export function performanceListReply(i: { title: string; rows: readonly KpiClientRow[]; dataTo: string | null; links: CommandLinks; showAm: boolean; test: boolean }): string {
  const lines = i.rows.flatMap((c) => c.channels.flatMap((ch) => ch.kpis.filter(kpiAlerting).map((k) => ({ c, ch, k }))));
  lines.sort((a, b) => Number(b.k.alert) - Number(a.k.alert) || a.c.name.localeCompare(b.c.name) || a.ch.channel.localeCompare(b.ch.channel));
  const set = i.rows.filter((c) => c.channels.some((ch) => ch.kpis.length));
  const fine = set.filter((c) => !lines.some((l) => l.c.id === c.id));
  const none = i.rows.filter((c) => !c.channels.some((ch) => ch.kpis.length));
  const alerts = lines.filter((l) => l.k.alert).length;
  return [
    `*Performance · ${esc(i.title)}* · KPIs against their targets${figuresTo(i.dataTo)}${i.test ? " · test mode" : ""}`,
    `*${alerts} KPI alert${alerts === 1 ? "" : "s"} open*${lines.length > alerts ? ` · ${lines.length - alerts} more past the threshold on the latest day` : ""}`,
    ...lines.map(({ c, ch, k }) => `• *${esc(c.name)}*${i.showAm && c.am ? ` (${esc(c.am)})` : ""} · ${CHANNEL_LABELS[ch.channel]} · ${esc(kpiWords(k))} · ${slackLink(i.links.client(c.id, { tab: "kpis" }), "Open")}`),
    ...(fine.length ? [`Within threshold: ${fine.map((c) => slackLink(i.links.client(c.id, { tab: "kpis" }), c.name)).join(", ")}`] : []),
    ...(none.length ? [`No KPIs set up: ${esc(none.map((c) => c.name).join(", "))}`] : []),
    slackLink(i.links.kpiTargets, "Open KPI targets"),
  ].join("\n");
}

/** `/performance <client>`: each channel's KPIs against their targets (or 4-week average), main KPI first. */
export function performanceClientReply(i: { client: KpiClientRow; dataTo: string | null; links: CommandLinks; test: boolean }): string {
  const c = i.client;
  const alerts = c.channels.flatMap((ch) => ch.kpis).filter((k) => k.alert).length;
  const line = (ch: KpiChannelRow) => {
    if (!ch.kpis.length) return `• ${CHANNEL_LABELS[ch.channel]} · no KPIs set up (pacing only)`;
    const ks = [...ch.kpis].sort((a, b) => Number(b.main) - Number(a.main));
    return `• ${CHANNEL_LABELS[ch.channel]} · ${ks.map((k) => esc(kpiWords(k))).join(" · ")}${ch.stale ? " · figures out of date, not judged" : ""}`;
  };
  return [
    `*Performance · ${esc(c.name)}*${c.am ? ` (${esc(c.am)})` : ""} · ${alerts ? `${alerts} KPI alert${alerts === 1 ? "" : "s"}` : "no KPI alerts"}${figuresTo(i.dataTo)}${i.test ? " · test mode" : ""}`,
    ...(c.channels.length ? c.channels.map(line) : ["No channels yet."]),
    slackLink(i.links.client(c.id, { tab: "kpis" }), `Open ${c.name}'s KPIs`),
  ].join("\n");
}

export type RefreshChannel = {
  channel: Channel;
  /** Today's spend so far from Windsor, or null when it couldn't be read. */
  today: number | null;
  /** Why it couldn't be read. */
  problem: string | null;
  /** Month to date from the morning load (complete days). */
  monthToDate: number | null;
};

/** `/pacing refresh <client>`: today so far, kept apart from the morning load's figures. */
export function refreshReply(i: {
  client: { id: string; name: string };
  day: string;
  /** "10:42 am", Melbourne time. */
  at: string;
  dataTo: string | null;
  channels: readonly RefreshChannel[];
  /** Windsor's plan didn't allow a forced refresh: its cached figures were read instead. */
  cached: boolean;
  links: CommandLinks;
  test: boolean;
}): string {
  const total = i.channels.reduce((s, c) => s + (c.today ?? 0), 0);
  const mtd = i.dataTo ? `month to ${dayLabel(i.dataTo)}` : "month to date";
  return [
    `*Today so far · ${esc(i.client.name)}* · ${dayLabel(i.day)}, read from Windsor at ${i.at}${i.test ? " · test mode" : ""}`,
    `${money(total)} spent today so far, shown apart from the morning figures.`,
    ...(i.channels.length
      ? i.channels.map(
          (c) =>
            `• ${CHANNEL_LABELS[c.channel]} · ${c.today === null ? `today not available: ${esc(c.problem ?? "Windsor didn't answer")}` : `${money(c.today)} today`}${c.monthToDate !== null ? ` · ${mtd} ${money(c.monthToDate)} (morning load)` : ""}`,
        )
      : ["No linked Windsor accounts to read."]),
    i.cached
      ? "Windsor's plan doesn't allow a forced refresh, so these are its cached figures and may be up to its refresh interval old (6 hours by default)."
      : "Windsor may still be up to its plan's refresh interval behind (an hour on the Standard plan).",
    `Pacing status still uses complete days only. ${slackLink(i.links.client(i.client.id), `Open ${i.client.name}`)}`,
  ].join("\n");
}

const EXAMPLES = "`/pacing`, `/pacing [client]`, `/pacing [AM]`, `/performance` (same forms), `/pacing refresh [client]` or `/pacing ask [question]`";

export const helpReply = (view: CommandView) =>
  [
    `*${view === "pacing" ? "/pacing" : "/performance"}* answers from the same figures as the pacing board. Nothing in Slack changes anything.`,
    "• `/pacing`: every client, attention first",
    "• `/pacing aussie buckets`: one client across its channels (misspellings are fine)",
    "• `/pacing wendlley`: an account manager's clients",
    "• `/performance` with any of those: KPIs against their targets",
    "• `/pacing refresh muji`: today's spend so far, one client at a time",
    "• `/pacing ask which of Shrishti's clients are overspending?`: a plain-English question",
  ].join("\n");

export const noMatchReply = (view: CommandView, query: string) =>
  `No client or account manager matches “${esc(query)}”. Try a client (\`/${view} aussie buckets\`) or an account manager (\`/${view} wendlley\`), or \`/${view}\` for everyone.`;

export const didYouMeanReply = (view: CommandView, names: readonly string[], prefix = "") =>
  `Did you mean ${names.map((n) => `*${esc(n)}*`).join(names.length === 2 ? " or " : ", ")}? Try \`/${view} ${prefix}${normaliseName(names[0])}\`.`;

const CHANNEL_WORDS = new Set(["google", "ads", "meta", "facebook", "fb", "microsoft", "bing", "linkedin", "tiktok", "pinterest", "reddit", "chatgpt", "openai", "channel", "total", "budget", "budgets", "to", "by", "for", "of", "the", "its", "monthly", "month"]);

/** The client a change request names, if any: "set muji budget 6000" → "muji". */
export const changeSubject = (text: string) =>
  text
    .split(/\s+/)
    .filter((w) => !CHANGE_WORDS.has(w.toLowerCase()) && !CHANNEL_WORDS.has(w.toLowerCase()) && !/^[$+−-]?\d[\d,.]*k?%?$/i.test(w))
    .join(" ");

export const changeReply = (links: CommandLinks, client?: { id: string; name: string } | null) =>
  `Budgets can't be changed from Slack, on purpose: there's no command for it. A change needs the app's checks (the channels still adding up, the date it starts, a retype for big changes, and the change log). ${slackLink(links.budgets(client?.id), client ? `Edit ${client.name}'s budget in the app` : "Edit budgets in the app")}`;

export const unknownCommandReply = (command: string) => `PPC Pacing doesn't know \`${esc(command)}\`. Try ${EXAMPLES}.`;

export const refreshWhichReply = () => "Which client? Try `/pacing refresh muji`. One client at a time.";

export const refreshBusyReply = (name: string | null) =>
  `A refresh${name ? ` of ${esc(name)}` : ""} is running now. Refreshes run one client at a time, so try again in a minute.`;

/** The link opens the "Link your Slack account" screen with their member ID already filled in. */
export const notLinkedReply = (linkUrl: string, memberId: string) =>
  `Your Slack account isn't linked to a PPC Pacing user yet, so the commands can't answer you. Your member ID is \`${memberId}\`. ${slackLink(linkUrl, "Link your Slack account")} (one click), then try again.`;

export const pausedReply = () => "PPC Pacing is paused (emergency cut-off), so it isn't answering commands. An Admin can switch it back on from System health.";

export const askEmptyReply = () => "What would you like to know? Try `/pacing ask which of Shrishti's clients are overspending?`";

/** "10:42 am", Melbourne time. */
export const melbourneClock = (d: Date) =>
  d
    .toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Australia/Melbourne" })
    .replace(/\s?([ap])\.?m\.?$/i, " $1m")
    .toLowerCase();
