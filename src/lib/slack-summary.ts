import { CHANNEL_LABELS, type Channel } from "./clients";
import { PACE_LABELS, type PaceStatus } from "./pacing";
import { addDays } from "./windsor-load";
import { adPlatformLink, ICONS } from "./slack-messages";

// Ticket #12 (F-15, F-16, AC-10): the 9:00 summary and each AM's thread, as Slack text.
// Plain functions: the server side (src/server/slack-summary.ts) gathers the figures from
// the same pacing calculation the board and client page use, and posts what this returns.
//
// - Weekdays only. Monday covers Saturday and Sunday when the weekend recap is on, and
//   Sunday only when it's off; Tuesday to Friday cover the day before.
// - The main message: clients needing attention, counts by status, budget changes since the
//   last summary, Extras ended, unmapped accounts and budget mismatches.
// - One thread reply per AM, tagging them, with only their clients: the channels that need
//   attention (with the Extra running and its reason), the critical alerts that repeat each
//   morning until resolved or marked known, KPI alerts, and on Mondays their winners.
// - Every line links to the matching dashboard view.

export const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

const dow = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();

/** "Tue 15 Dec". */
export const dayLabel = (day: string) =>
  `${DAY_NAMES[dow(day)]} ${new Date(`${day}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "UTC" })}`;

/** The summary posts Monday to Friday only. */
export const isSummaryDay = (day: string) => dow(day) >= 1 && dow(day) <= 5;

/**
 * The days of spend a summary covers (Settings → Slack → Monday weekend recap): Monday covers
 * Saturday and Sunday with the recap on and Sunday only with it off; other weekdays the day before.
 */
export function coveredDays(day: string, mondayRecap: boolean): string[] {
  if (dow(day) === 1) return mondayRecap ? [addDays(day, -2), addDays(day, -1)] : [addDays(day, -1)];
  return [addDays(day, -1)];
}

/** "$3,199.97", "$6,000". */
export function money(n: number): string {
  const whole = Math.abs(n - Math.round(n)) < 0.005;
  return `${n < 0 ? "−" : ""}$${Math.abs(n).toLocaleString("en-AU", whole ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

// Slack reads < and > as the start and end of a link or tag, so names can't carry them raw.
// A plain & ("White & Co.") shows as typed.
const esc = (s: string) => s.replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** A Slack link: <url|text>. */
export const slackLink = (url: string, text: string) => `<${url}|${esc(text)}>`;

/** How Slack tags a person: their Slack user (<@U…>) when Team has it, otherwise their name. */
export const slackMention = (m: string) => (/^[UW][A-Z0-9]{2,20}$/.test(m) ? `<@${m}>` : `@${esc(m)}`);

export type SummaryChannel = {
  channel: Channel;
  dealId: string;
  /** The board's words for it: "Critical +18.1%", "Under −12.4%", "No data", "On track". */
  label: string;
  /** Null when the channel isn't paced (waiting for data, budget missing). */
  status: PaceStatus | null;
  /** From the pacing engine, as the client page shows them. Null when it has no figures. */
  spent: number | null;
  expected: number | null;
  budget: number | null;
  /** Spend on the days the summary covers. */
  covered: number;
  /** From the pacing engine, for the AM thread's lines (issue 61). Null when it has no figures. */
  forecast?: number | null;
  variance?: number | null;
  criticalBecause?: "spend" | "forecast" | null;
  /** The linked ad account, for the "Open in <platform>" link. */
  accountId?: string | null;
  /** " · Extra: Boxing Day push $2,000 (10–19 Dec), launch" while an Extra runs. */
  flight: string;
  /** The open (or known) pacing alert for this channel, if any. */
  alert: { ref: string; known: boolean } | null;
};

export type SummaryClient = {
  id: string;
  name: string;
  /** HubSpot's Account Manager, as text. */
  am: string | null;
  /** The board's pill for the client: "Critical · G +18.1%", "On track". */
  pill: string;
  channels: SummaryChannel[];
};

export type SummaryAlert = { ref: string; type: string; typeName: string; clientId: string | null; channel: string | null; title: string; detail: string; openedAt: string; known: boolean };

export type SummaryInput = {
  /** The agency day the summary is for. */
  day: string;
  mondayRecap: boolean;
  /** The newest day of figures (the morning load's "yesterday"). */
  dataTo: string | null;
  clients: SummaryClient[];
  /** Open (not Known) alerts that repeat each morning: the immediate types and critical underpacing. */
  repeating: SummaryAlert[];
  /** Open or Known KPI alerts (ticket #17). */
  kpi: SummaryAlert[];
  /** Open budget mismatch and out-of-sync alerts (ticket #15). */
  mismatches: SummaryAlert[];
  /** How many immediate alerts are open (not Known). */
  immediateOpen: number;
  /** Spend on each day the summary covers, all clients (Monday's weekend recap shows Sat and Sun). */
  daySpend?: { day: string; spend: number }[];
  /** Budget changes recorded since the last summary. */
  budgetChanges: { clientId: string; clientName: string; channel: Channel | null; from: number | null; to: number | null; source: "hubspot" | "app"; effectiveFrom: string }[];
  /** Ended Extras not listed yet (ticket #16). */
  extrasEnded: { clientId: string; text: string }[];
  unmapped: string[];
  removed: string[];
  needsSetup: string[];
  nothingToPace: { clientId: string; text: string }[];
  budgetMissing: string[];
  /** The AMs to give a thread, in order, with who to tag. Clients with no AM go under "No AM". */
  ams: { name: string; mention: string }[];
  /** Monday's winners lines for an AM (ticket #18), or none. */
  winners: (am: string) => string[];
  links: {
    board: string;
    client: (clientId: string, channel?: Channel | null) => string;
    alert: (clientId: string | null, ref: string) => string;
    accounts: string;
    budgetChanges: string;
    /** Ticket #23: the one-line report form, tagged as from Slack. */
    report: string;
  };
};

export type SummaryMessages = { main: string; threads: { am: string; text: string }[] };

const STATUS_ORDER: PaceStatus[] = ["critical_over", "critical_under", "over", "under", "on_track"];
const needsAttention = (c: SummaryChannel) => c.status !== null && c.status !== "on_track";
const rank = (c: SummaryChannel) => (c.status ? STATUS_ORDER.indexOf(c.status) : 9);
const isCritical = (s: PaceStatus | null) => s === "critical_over" || s === "critical_under";

/** Between sections and between clients (Austin, 18 Dec). */
export const DIVIDER = "───────────────";

/** "+18.1%", "forecast 116%". */
function paceShort(ch: SummaryChannel): string {
  if (ch.criticalBecause === "forecast" && ch.forecast != null && ch.budget) return `forecast ${Math.round((ch.forecast / ch.budget) * 100)}%`;
  if (ch.variance == null) return esc(ch.label);
  const v = ch.variance * 100;
  return `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(1)}%`;
}

/** "18.1% over pace", "forecast 116% of budget". */
function paceLong(ch: SummaryChannel): string {
  if (ch.criticalBecause === "forecast" && ch.forecast != null && ch.budget) return `forecast ${Math.round((ch.forecast / ch.budget) * 100)}% of budget`;
  if (ch.variance == null) return esc(ch.label);
  return `${Math.abs(ch.variance * 100).toFixed(1)}% ${ch.variance >= 0 ? "over" : "under"} pace`;
}

const icon = (s: PaceStatus | null) => (isCritical(s) ? ICONS.critical : s === "on_track" ? ICONS.good : ICONS.medium);
const groupName = (s: PaceStatus) => (isCritical(s) ? "Critical" : s === "over" ? "Over" : "Under");
const kpiName = (a: SummaryAlert) => a.title.match(/KPI alert: (.+?) on /)?.[1] ?? a.typeName;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function summaryMessages(i: SummaryInput): SummaryMessages {
  const days = coveredDays(i.day, i.mondayRecap);
  const recap = days.length === 2;
  const spentWord = recap ? "Sat–Sun" : "yesterday";
  const channels = i.clients.flatMap((c) => c.channels);
  const count = (pred: (s: PaceStatus) => boolean) => channels.filter((c) => c.status && pred(c.status)).length;
  const covered = channels.reduce((s, c) => s + c.covered, 0);
  const links = `${slackLink(i.links.board, "Open the pacing board")} · ${slackLink(i.links.report, "Report a problem")}`;
  const amOf = (clientId: string) => i.clients.find((c) => c.id === clientId)?.am ?? null;

  // ---- The main message: channel first, then Critical, Over and Under (the team's current layout).
  const head = [
    `${ICONS.summary} *Pacing check · ${dayLabel(i.day)}*${recap ? " · weekend recap" : ""}${i.dataTo ? `, figures to ${dayLabel(i.dataTo)}` : ""}`,
    links,
    "",
    recap
      ? `Spent over the weekend: *${money(covered)}*${i.daySpend?.length ? ` (${i.daySpend.map((d) => `${DAY_NAMES[dow(d.day)]} ${money(d.spend)}`).join(" · ")})` : ""}`
      : `Spent yesterday: *${money(covered)}*`,
    `${ICONS.critical} ${count(isCritical)} critical · ${ICONS.medium} ${count((s) => s === "over" || s === "under")} over or under · ${ICONS.good} ${count((s) => s === "on_track")} on track`,
    ...(i.kpi.length || (recap && i.ams.some((am) => i.winners(am.name).length))
      ? [
          [
            ...(i.kpi.length ? [`${ICONS.kpi} ${plural(i.kpi.length, "KPI alert")} (${[...new Set(i.kpi.map(kpiName))].join(", ")})`] : []),
            ...(recap && i.ams.some((am) => i.winners(am.name).length) ? [`${ICONS.winner} winners this week`] : []),
          ].join(" · ") + " · in the AM threads",
        ]
      : []),
  ];

  const byChannel = (Object.keys(CHANNEL_LABELS) as Channel[]).flatMap((channel) => {
    const rows = i.clients.flatMap((c) => c.channels.filter((ch) => ch.channel === channel && needsAttention(ch)).map((ch) => ({ c, ch })));
    if (!rows.length) return [];
    const block = [`*${CHANNEL_LABELS[channel]}*`];
    for (const status of ["critical", "over", "under"] as const) {
      const inGroup = rows
        .filter(({ ch }) => (status === "critical" ? isCritical(ch.status) : ch.status === status))
        .sort((a, b) => rank(a.ch) - rank(b.ch) || a.c.name.localeCompare(b.c.name));
      if (!inGroup.length) continue;
      block.push(`${icon(inGroup[0].ch.status)} ${groupName(inGroup[0].ch.status!)}`);
      for (const { c, ch } of inGroup)
        block.push(
          `• ${slackLink(i.links.client(c.id, ch.channel), c.name)} — ${ch.spent !== null ? money(ch.spent) : "—"} / ${ch.budget !== null ? money(ch.budget) : "no budget"}, ${paceShort(ch)}${c.am ? ` · ${esc(c.am)}` : ""}`,
        );
    }
    return [block.join("\n")];
  });

  const changeLine = (b: SummaryInput["budgetChanges"][number]) =>
    `• ${esc(b.clientName)} ${b.channel ? CHANNEL_LABELS[b.channel] : "monthly"} budget ${b.from === null ? "none" : money(b.from)} → ${b.to === null ? "none" : money(b.to)} from ${dayLabel(b.effectiveFrom).slice(4)} (${b.source === "hubspot" ? "from HubSpot" : "in the app"})`;
  const changes = [...i.budgetChanges.map(changeLine), ...i.extrasEnded.map((e) => `• ${esc(e.text)} · ${slackLink(i.links.client(e.clientId), "Open")}`)];

  const noData = i.repeating.filter((a) => a.type === "no_data");
  const noBudget = i.repeating.filter((a) => a.type === "no_budget");
  const where = (a: SummaryAlert) => `${esc(i.clients.find((c) => c.id === a.clientId)?.name ?? "")}${a.channel && a.channel in CHANNEL_LABELS ? ` ${CHANNEL_LABELS[a.channel as Channel]}` : ""}`;
  const fixes = [
    ...noData.map((a) => `• No data: ${slackLink(i.links.alert(a.clientId, a.ref), where(a))}`),
    ...noBudget.map((a) => `• ${a.detail.includes("Paused") ? "Spending while paused" : "Spending with no budget"}: ${slackLink(i.links.alert(a.clientId, a.ref), where(a))}`),
    ...i.mismatches.map((a) => `• Budget doesn't match HubSpot: ${slackLink(i.links.alert(a.clientId, a.ref), esc(a.title))}`),
    ...(i.unmapped.length ? [`• ${plural(i.unmapped.length, "Windsor account")} ${i.unmapped.length === 1 ? "isn't" : "aren't"} linked, so the spend isn't paced: ${esc(i.unmapped.join(", "))} · ${slackLink(i.links.accounts, "Link or ignore")}`] : []),
    ...(i.needsSetup.length ? [`• Needs setting up in HubSpot (not paced): ${esc(i.needsSetup.join(", "))}`] : []),
    ...(i.nothingToPace.length ? [`• Budget but no Windsor account linked: ${esc(i.nothingToPace.map((x) => x.text).join(", "))}`] : []),
    ...(i.budgetMissing.length ? [`• Spent last month, no budget this month: ${esc(i.budgetMissing.join(", "))}`] : []),
    ...(i.removed.length ? [`• Removed in HubSpot: ${esc(i.removed.join(", "))}`] : []),
  ];

  const sections = [
    head.join("\n"),
    ...byChannel,
    ...(changes.length ? [[`${ICONS.changes} *Changes since ${recap ? "Friday" : "yesterday"}*`, ...changes].join("\n")] : []),
    ...(fixes.length ? [[`${ICONS.fix} *Needs fixing*`, ...fixes].join("\n")] : []),
    [links, `👇 Each AM's own clients${recap ? " and winners" : ""} are in the thread`].join("\n"),
  ];
  const main = sections.join(`\n${DIVIDER}\n`);

  // ---- Each AM's thread: grouped by client, with a divider between clients (Austin, 18 Dec).
  const threads = i.ams.map((am) => {
    const mine = i.clients.filter((c) => (c.am ?? "No AM") === am.name);
    const ids = new Set(mine.map((c) => c.id));
    const flagged = mine.flatMap((c) => c.channels.filter(needsAttention));
    const myCovered = mine.flatMap((c) => c.channels).reduce((s, c) => s + c.covered, 0);
    const kpi = i.kpi.filter((a) => a.clientId && ids.has(a.clientId));
    const repeating = i.repeating.filter((a) => a.clientId && ids.has(a.clientId));
    const winners = i.winners(am.name);
    const who = am.mention ? slackMention(am.mention) : "*No AM*";
    const crit = flagged.filter((c) => isCritical(c.status)).length;
    const onTrackClients = mine.filter((c) => c.channels.length && !c.channels.some(needsAttention) && !kpi.some((a) => a.clientId === c.id));

    const unpaced = i.nothingToPace.filter((x) => ids.has(x.clientId));
    const endedMine = i.extrasEnded.filter((e) => ids.has(e.clientId));
    const unpacedLine = unpaced.length ? [`${ICONS.fix} Budget but no Windsor account linked: ${esc(unpaced.map((x) => x.text).join(", "))} · ${slackLink(i.links.accounts, "Link it")}`] : [];
    if (!flagged.length && !kpi.length && !repeating.length && !winners.length && !endedMine.length)
      return {
        am: am.name,
        text: [
          `${ICONS.hello} ${who} · nothing needs attention ${recap ? "this weekend" : "today"} ${ICONS.good} · spent ${spentWord} ${money(myCovered)}${mine.length ? ` · ${esc(mine.map((c) => c.name).join(", "))}` : ""}`,
          ...unpacedLine,
        ].join("\n"),
      };

    const top = [
      `${ICONS.hello} ${who} · *your clients ${recap ? "this weekend" : "today"}*`,
      [
        ...(crit ? [`${ICONS.critical} ${crit} critical`] : []),
        ...(flagged.length - crit ? [`${ICONS.medium} ${flagged.length - crit} over or under`] : []),
        `${ICONS.good} ${plural(mine.reduce((n, c) => n + c.channels.filter((ch) => ch.status === "on_track").length, 0), "on track", "on track")}`,
        ...(kpi.length ? [`${ICONS.kpi} ${plural(kpi.length, "KPI alert")}`] : []),
        ...(winners.length ? [`${ICONS.winner} winners`] : []),
      ].join(" · "),
      recap ? `Spent over the weekend: *${money(myCovered)}*` : `Spent yesterday: *${money(myCovered)}*`,
    ].join("\n");

    const order = (c: SummaryClient) => Math.min(...c.channels.filter(needsAttention).map(rank), kpi.some((a) => a.clientId === c.id) ? 8 : 9);
    const clientBlocks = mine
      .filter((c) => c.channels.some(needsAttention) || kpi.some((a) => a.clientId === c.id) || repeating.some((a) => a.clientId === c.id))
      .sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name))
      .map((c) => {
        const lines = [`*${esc(c.name)}* · ${slackLink(i.links.client(c.id), "Open client")}`];
        for (const ch of c.channels.filter(needsAttention).sort((a, b) => rank(a) - rank(b))) {
          const open = repeating.find((a) => a.channel === ch.channel);
          const platform = adPlatformLink(ch.channel, ch.accountId ?? null);
          lines.push(
            "",
            `${icon(ch.status)} *${CHANNEL_LABELS[ch.channel]}* · ${paceLong(ch)}${esc(ch.flight)}`,
            [
              `Spent ${spentWord} ${money(ch.covered)}`,
              ...(ch.spent !== null ? [`month ${money(ch.spent)}${ch.budget !== null ? ` of ${money(ch.budget)}` : ""}`] : []),
              ...(ch.forecast != null ? [`forecast ${money(Math.round(ch.forecast))}`] : []),
            ].join(" · "),
            [
              ...(open ? [`${esc(open.typeName)} alert open since ${dayLabel(open.openedAt.slice(0, 10)).slice(4)}, ${open.known ? "marked known" : "repeats each morning"}`] : ch.alert?.known ? ["Marked known"] : []),
              ...(platform ? [slackLink(platform.url, platform.text)] : []),
            ].join(" · "),
          );
        }
        // Still-open alerts on a channel that's no longer flagged (spend stopped, no data).
        for (const a of repeating.filter((x) => x.clientId === c.id && !c.channels.some((ch) => ch.channel === x.channel && needsAttention(ch))))
          lines.push("", `${ICONS.critical} *${a.channel && a.channel in CHANNEL_LABELS ? CHANNEL_LABELS[a.channel as Channel] : ""}* · ${esc(a.typeName)}: ${esc(a.detail)}`, `Open since ${dayLabel(a.openedAt.slice(0, 10)).slice(4)}, repeats each morning · ${slackLink(i.links.alert(a.clientId, a.ref), "Open alert")}`);
        for (const a of kpi.filter((x) => x.clientId === c.id))
          lines.push("", `${ICONS.kpi} *${a.channel && a.channel in CHANNEL_LABELS ? `${CHANNEL_LABELS[a.channel as Channel]} ` : ""}KPI* · ${esc(a.detail)}${a.known ? " (marked known)" : ""} · ${slackLink(i.links.alert(a.clientId, a.ref), "Open")}`);
        const ok = c.channels.filter((ch) => ch.status === "on_track");
        if (ok.length) lines.push("", `${ICONS.good} ${ok.map((ch) => CHANNEL_LABELS[ch.channel]).join(", ")} on track`);
        return lines.join("\n");
      });

    const blocks = [
      top,
      ...clientBlocks,
      ...(onTrackClients.length ? [`${ICONS.good} ${esc(onTrackClients.map((c) => c.name).join(", "))} on track`] : []),
      ...(unpacedLine.length ? [unpacedLine[0]] : []),
      ...(endedMine.length ? [[`${ICONS.changes} *Extras ended*`, ...endedMine.map((e) => `• ${esc(e.text)} · ${slackLink(i.links.client(e.clientId), "Open")}`)].join("\n")] : []),
      ...(winners.length ? [winners.join("\n")] : []),
    ];
    return { am: am.name, text: blocks.join(`\n${DIVIDER}\n`) };
  });

  return { main, threads };
}

/** For tests and the test log: the status names in Slack. */
export const statusName = (s: PaceStatus) => PACE_LABELS[s];
