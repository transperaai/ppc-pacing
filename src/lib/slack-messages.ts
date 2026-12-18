import { CHANNEL_LABELS, type Channel } from "./clients";

// Every Slack alert's wording and layout, as agreed in Austin's Slack review (issue 61).
// Plain functions: the server side gathers the figures and the alert router lays the result
// out (its `layout`: icon, body lines, links and a command hint). One colour key everywhere:
//
//   🔴 critical (fix today) · 🟠 high · 🟡 worth a look · 🟢 back on track or closed
//   🔔 reminder · 🚨 escalated · 🧪 anything in the test channel (added by the router)

export type AlertLayout = { icon?: string; body?: string; links?: { text: string; url: string }[]; commandHint?: string };
export type SlackAlert = { title: string; layout: AlertLayout };

export const ICONS = { critical: "🔴", high: "🟠", medium: "🟡", good: "🟢", reminder: "🔔", escalated: "🚨", kpi: "📉", winner: "★", summary: "📊", changes: "🔄", fix: "⚠️", hello: "👋", tip: "💡" } as const;

/** The hint after `/pacing <client>` (Austin, 18 Dec). */
export const PACING_COMMAND_HINT = "enter to see client's pacing on every channel";

/** "$3,200", "$2,709.68". */
export function money(n: number): string {
  const whole = Math.abs(n - Math.round(n)) < 0.005;
  return `${n < 0 ? "−" : ""}$${Math.abs(n).toLocaleString("en-AU", whole ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const pct = (fraction: number) => `${Math.abs(fraction * 100).toFixed(1)}%`;
const shortDate = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });

// Slack reads < > & as formatting; names and notes are shown as typed.
export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * The linked ad account in its own platform, when the platform has a reliable address for it.
 * Google Ads, Reddit and ChatGPT have no address that opens one account directly, so their link
 * opens the platform and the link says which account to pick.
 */
export function adPlatformLink(channel: Channel, accountId: string | null): { text: string; url: string } | null {
  const id = accountId?.trim() ?? "";
  const digits = id.replace(/\D/g, "");
  const name = CHANNEL_LABELS[channel];
  switch (channel) {
    case "meta":
      return digits ? { text: "Open in Meta", url: `https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=${digits}` } : null;
    case "microsoft":
      return digits ? { text: "Open in Microsoft Ads", url: `https://ui.ads.microsoft.com/campaign/vnext/campaigns?aid=${digits}` } : null;
    case "linkedin":
      return digits ? { text: "Open in LinkedIn", url: `https://www.linkedin.com/campaignmanager/accounts/${digits}/campaigns` } : null;
    case "tiktok":
      return digits ? { text: "Open in TikTok", url: `https://ads.tiktok.com/i18n/manage/campaign?aadvid=${digits}` } : null;
    case "pinterest":
      return digits ? { text: "Open in Pinterest", url: `https://ads.pinterest.com/advertiser/${digits}/` } : null;
    case "google_ads":
      return { text: `Open in Google Ads${id ? ` (${id})` : ""}`, url: "https://ads.google.com/aw/overview" };
    case "reddit":
      return { text: `Open in Reddit Ads${id ? ` (${id})` : ""}`, url: "https://ads.reddit.com/" };
    default:
      return null;
  }
}

/** The figures behind a channel's alert, from the same pacing calculation the board uses. */
export type ChannelFacts = {
  spentYesterday: number | null;
  /** The day "yesterday" is (the newest day of figures). */
  dataTo: string | null;
  spent: number | null;
  expected: number | null;
  budget: number | null;
  forecast: number | null;
  /** (spent − expected) ÷ expected. */
  variance: number | null;
  criticalBecause: "spend" | "forecast" | null;
};

/** The three spend lines every pacing message shares (Austin, 18 Dec). */
export function spendLines(f: ChannelFacts): string[] {
  const out: string[] = [];
  if (f.spentYesterday !== null) out.push(`Spent yesterday: *${money(f.spentYesterday)}*`);
  if (f.spent !== null) out.push(`Spent this month: *${money(f.spent)}*${f.expected !== null ? ` · expected ${money(f.expected)} by now` : ""}`);
  if (f.forecast !== null && f.budget) out.push(`Month-end forecast: *${money(f.forecast)}* of the ${money(f.budget)} budget (${Math.round((f.forecast / f.budget) * 100)}%)`);
  return out;
}

/** "18.1% over pace", "forecast 116% of budget", "47.6% under pace". */
export function paceWords(f: Pick<ChannelFacts, "variance" | "criticalBecause" | "forecast" | "budget">): string {
  if (f.criticalBecause === "forecast" && f.forecast !== null && f.budget) return `forecast ${Math.round((f.forecast / f.budget) * 100)}% of budget`;
  if (f.variance === null) return "";
  return `${pct(f.variance)} ${f.variance >= 0 ? "over" : "under"} pace`;
}

export type AlertWhere = {
  clientName: string;
  channel: Channel;
  appLink: string;
  accountId: string | null;
};

const links = (w: AlertWhere) => [{ text: "Open in PPC Pacing", url: w.appLink }, ...(adPlatformLink(w.channel, w.accountId) ? [adPlatformLink(w.channel, w.accountId)!] : [])];
const title = (what: string, w: AlertWhere) => `${what} · ${w.clientName} · ${CHANNEL_LABELS[w.channel]}`;
const layout = (icon: string, body: string[], w: AlertWhere): AlertLayout => ({ icon, body: body.join("\n"), links: links(w), commandHint: PACING_COMMAND_HINT });

/** 1 · Critical overspend. */
export function criticalOverspend(w: AlertWhere, f: ChannelFacts): SlackAlert {
  return { title: title("Critical overspend", w), layout: layout(ICONS.critical, [`*${paceWords(f)}*`, ...spendLines(f)], w) };
}

/** Critical underpacing (in the AM's thread each morning; the same words if it's ever sent alone). */
export function criticalUnderpacing(w: AlertWhere, f: ChannelFacts): SlackAlert {
  return { title: title("Critical underpacing", w), layout: layout(ICONS.critical, [`*${paceWords(f)}*`, ...spendLines(f)], w) };
}

/** 2 · Spend stopped, with the forecast at this rate (Austin, 18 Dec). */
export function spendStopped(w: AlertWhere, f: ChannelFacts & { spentDayBefore: number | null }): SlackAlert {
  const left = f.budget !== null && f.spent !== null ? Math.max(0, f.budget - f.spent) : null;
  const body = [
    `*No spend yesterday*${left !== null ? `, with ${money(left)} of the budget left` : ""}`,
    ...(f.spentDayBefore !== null ? [`Spent the day before: ${money(f.spentDayBefore)}`] : []),
    ...(f.spent !== null ? [`Spent this month: *${money(f.spent)}*${f.budget ? ` of ${money(f.budget)}` : ""}`] : []),
    ...(f.spent !== null && f.budget ? [`Month-end forecast at this rate: *${money(f.spent)}* of ${money(f.budget)} (${Math.round((f.spent / f.budget) * 100)}%)`] : []),
  ];
  return { title: title("Spend stopped", w), layout: layout(ICONS.critical, body, w) };
}

/** 3 · No data. */
export function noData(w: AlertWhere, o: { lastGoodDate: string | null; reason: string }): SlackAlert {
  const label = CHANNEL_LABELS[w.channel];
  const body = o.lastGoodDate
    ? [`Windsor's newest ${label} figures are from *${shortDate(o.lastGoodDate)}*. ${esc(o.reason)}`, "The app shows the last good figures, marked out of date, and won't judge pacing until the data is back."]
    : [`There are no ${label} figures from Windsor yet. ${esc(o.reason)}`, "Nothing is paced on this channel until the data arrives."];
  return { title: title("No data", w), layout: layout(ICONS.high, body, w) };
}

/** 4 · Spend with no budget: spending while Paused in HubSpot, or Active with no budget (Austin, 18 Dec). */
export function spendWithNoBudget(w: AlertWhere, o: { paused: boolean; spentYesterday: number | null; spentMonth: number | null }): SlackAlert {
  const label = CHANNEL_LABELS[w.channel];
  if (o.paused)
    return {
      title: title("Spending while paused", w),
      layout: layout(
        ICONS.high,
        [
          `The account spent *${money(o.spentYesterday ?? 0)}* yesterday, but ${label} is Paused in HubSpot.`,
          "Check whether it should be active. If it should, set it to Active with a budget in HubSpot. If not, pause the ads.",
        ],
        w,
      ),
    };
  return {
    title: title("Spending with no budget", w),
    layout: layout(ICONS.high, [`*${money(o.spentMonth ?? 0)}* spent this month, but ${label} has no budget in HubSpot.`, "Add this month's budget in HubSpot."], w),
  };
}

/** 5 · An alert closed: the reply under it. */
export const closedReason = (reason: string | null) => reason;

/** 6 and 7 · A reminder for an alert marked known; from the 2nd, escalated (the contacts are told privately). */
export function reminder(w: AlertWhere, o: { typeName: string; n: number; escalated: boolean; knownBy: string | null; knownNote: string | null; knownOn: string | null; facts: ChannelFacts | null }): SlackAlert {
  const known = o.knownBy
    ? `Marked known by ${esc(o.knownBy)}${o.knownOn ? ` on ${shortDate(o.knownOn)}` : ""}${o.knownNote ? `: "${esc(o.knownNote)}"` : ""}. It's still there.`
    : "It was marked known and it's still there.";
  const head = o.escalated ? `Escalated: still ${o.typeName.toLowerCase()} after ${o.n} reminders` : `Reminder: still ${o.typeName.toLowerCase()}`;
  return {
    title: title(head, w),
    layout: layout(o.escalated ? ICONS.escalated : ICONS.reminder, [known, "Resolve it, or mark it known again with a new check-back date.", ...(o.facts ? ["", ...spendLines(o.facts)] : [])], w),
  };
}

/** 7 · The private message to each escalation contact. */
export function escalationDm(w: AlertWhere, o: { typeName: string; n: number }): string {
  return `${ICONS.escalated} *Escalated to you:* ${esc(w.clientName)} ${CHANNEL_LABELS[w.channel]} is still ${o.typeName.toLowerCase()} after ${o.n} reminders.\n<${w.appLink}|Open in PPC Pacing>`;
}

// ---------- Budget changes from HubSpot (14 to 18) ----------

/** A HubSpot record: the company, or a channel deal. Needs the portal ID (HUBSPOT_PORTAL_ID); without it there's no link. */
export function hubspotLink(portalId: string | null, o: { companyId?: string | null; dealId?: string | null }): { text: string; url: string } | null {
  if (!portalId) return null;
  if (o.dealId) return { text: "Open in HubSpot", url: `https://app.hubspot.com/contacts/${portalId}/record/0-3/${o.dealId}` };
  if (o.companyId) return { text: "Open in HubSpot", url: `https://app.hubspot.com/contacts/${portalId}/record/0-2/${o.companyId}` };
  return null;
}

export type BudgetWhere = { subject: string; budgetChangesLink: string; clientLink: string; hubspot: { text: string; url: string } | null };

/** The tip at the end of a held change (Austin, 18 Dec). */
export const EDIT_IN_APP_TIP = `${ICONS.tip} Next time, change budgets in PPC Pacing (Edit budget). It updates HubSpot for you and nothing waits.`;

const budgetLinks = (w: BudgetWhere, first: string) => [{ text: first, url: w.budgetChangesLink }, ...(w.hubspot ? [w.hubspot] : [])];

/** 14 and 15 · A HubSpot change that's held (big, or clashing with a change scheduled in the app). */
export function heldChange(w: BudgetWhere, o: { change: string; by: string | null; why: string; oldAmount: string }): SlackAlert {
  return {
    title: `${o.why.startsWith("It clashes") ? "HubSpot change clashes with a scheduled change" : "Big HubSpot budget change waiting"} · ${w.subject}`,
    layout: {
      icon: ICONS.high,
      body: [`HubSpot changed the budget *${esc(o.change)}*${o.by ? `, by ${esc(o.by)}` : ""}.`, `${esc(o.why)} Pacing stays on ${o.oldAmount} until someone confirms it or keeps the old amount.`, "", EDIT_IN_APP_TIP].join("\n"),
      links: budgetLinks(w, "Confirm or keep in PPC Pacing"),
      commandHint: PACING_COMMAND_HINT,
    },
  };
}

/** 17 and 18 · A held change still waiting: a reminder, or escalated at 24 hours (the contacts are told privately). */
export function heldChangeReminder(w: BudgetWhere, o: { escalated: boolean; waitedHours: number; change: string; by: string | null; oldAmount: string }): SlackAlert {
  const days = Math.floor(o.waitedHours / 24);
  const head = o.escalated ? `Escalated: HubSpot change waiting ${o.waitedHours} h` : `Still waiting ${days} day${days === 1 ? "" : "s"}: HubSpot budget change`;
  return {
    title: `${head} · ${w.subject}`,
    layout: {
      icon: o.escalated ? ICONS.escalated : ICONS.reminder,
      body: [`HubSpot changed the budget *${esc(o.change)}*${o.by ? `, by ${esc(o.by)}` : ""}, and nobody has confirmed it or kept the old amount.`, `Pacing is still on ${o.oldAmount}.`].join("\n"),
      links: budgetLinks(w, "Confirm or keep in PPC Pacing"),
      commandHint: PACING_COMMAND_HINT,
    },
  };
}

/** 18 · The private message to each escalation contact about a held change. */
export function heldChangeDm(w: BudgetWhere, o: { waitedHours: number; change: string }): string {
  return `${ICONS.escalated} *Escalated to you:* a HubSpot budget change for ${esc(w.subject)} (${esc(o.change)}) has waited ${o.waitedHours} h with nobody confirming it.\n<${w.budgetChangesLink}|Confirm or keep in PPC Pacing>`;
}

/** 16 · A small HubSpot change, applied straight away (an FYI; Settings → Slack can switch these off). */
export function smallChangeApplied(o: { test: boolean; clientName: string; mention: string; changes: string; follow: string | null; note: string; links: { text: string; url: string }[] }): string {
  return [
    `${o.test ? "🧪 " : ""}${ICONS.good} *HubSpot budget change applied* · ${esc(o.clientName)}`,
    o.mention,
    "",
    `${esc(o.changes)}. A small change, so it's applied and pacing uses it from today.`,
    ...(o.follow ? [esc(o.follow)] : []),
    ...(o.note ? [esc(o.note)] : []),
    "",
    o.links.map((l) => `<${l.url}|${l.text}>`).join(" · "),
  ].join("\n");
}

// ---------- System messages (19 to 22) ----------

/** 19 · Report a problem. */
export function problemReport(o: { userName: string; page: string; message: string; when: string; errors: string[]; pageLink: string | null; healthLink: string }): SlackAlert {
  return {
    title: "Problem reported",
    layout: {
      icon: ICONS.medium,
      body: [`${esc(o.userName)} on *${esc(o.page)}*: "${esc(o.message)}"`, `${o.when} · ${o.errors.length ? `${o.errors.length} recent error${o.errors.length === 1 ? "" : "s"}: ${esc(o.errors.join("; "))}` : "no recent errors"}`].join("\n"),
      links: [...(o.pageLink ? [{ text: "Open the page they were on", url: o.pageLink }] : []), { text: "Open in System health", url: o.healthLink }],
      commandHint: "paste into Claude Code to look into it",
    },
  };
}

/** 20 · The emergency cut-off (or its test-mode drill). */
export function cutOffMessage(o: { by: string; when: string; approvers: string; drill: boolean; why: string | null; healthLink: string }): SlackAlert {
  return o.drill
    ? {
        title: "Drill: emergency cut-off pressed",
        layout: {
          icon: ICONS.escalated,
          body: `Pressed by ${esc(o.by)} at ${o.when} in test mode. Live, PPC Pacing would now be paused, everyone signed out, and only ${esc(o.approvers)} could switch it back on. *Nothing was paused.*`,
          links: [{ text: "Open System health", url: o.healthLink }],
          commandHint: "paste into Claude Code to start the incident steps",
        },
      }
    : {
        title: "Emergency cut-off: PPC Pacing is paused",
        layout: {
          icon: ICONS.escalated,
          body: [`Cut off by ${esc(o.by)} at ${o.when}${o.why ? `: ${esc(o.why)}` : ""}.`, `Everyone is signed out, and only ${esc(o.approvers)} can switch it back on.`].join("\n"),
          links: [{ text: "Open System health", url: o.healthLink }],
          commandHint: "paste into Claude Code to start the incident steps",
        },
      };
}

/** 21 · Switched back on. */
export function backOnMessage(o: { by: string; when: string; appLink: string }): SlackAlert {
  return {
    title: "PPC Pacing is back on",
    layout: { icon: ICONS.good, body: `Switched on by ${esc(o.by)} at ${o.when} after the cut-off. Everyone needs to sign in again.`, links: [{ text: "Open PPC Pacing", url: o.appLink }] },
  };
}

/** 22 · The test alert on System health: message 1, marked as a test. */
export function testAlertMessage(w: AlertWhere, f: ChannelFacts): SlackAlert {
  const m = criticalOverspend(w, f);
  return { title: `Test alert · ${m.title}`, layout: { ...m.layout, body: `_This is what a critical overspend looks like._\n${m.layout.body}` } };
}
