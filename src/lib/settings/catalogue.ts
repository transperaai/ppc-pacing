import { z } from "zod";

// The settings the app reads, with defaults from the settings inventory
// (docs/reference/prototype/docs/PPC-Pacing-Settings-and-Channels.md).
// Later tickets add their settings here. A setting's scopes say where it may be set:
// G global, B size band, C client, CC client + channel. The most specific value wins.
export const SCOPES = ["global", "size_band", "client", "client_channel"] as const;
export type Scope = (typeof SCOPES)[number];

type Kind = "percent" | "count" | "dollars" | "domains" | "words" | "onOff" | "time" | "usd" | "choice";

/**
 * The prototype's six Settings groups, in its order (inventory §18a). Each answers one question.
 * A group shows on Settings once a ticket adds a setting to it.
 */
export const SETTING_GROUPS = [
  { id: "pacing", name: "Pacing", about: "When a client counts as off pace, and what gets flagged." },
  { id: "kpi", name: "KPI alerts", about: "When a KPI is far enough off to flag, and what each client type tracks." },
  { id: "budgets", name: "Budgets", about: "What counts as a big change, and how HubSpot changes get confirmed." },
  { id: "winners", name: "Winners and suggestions", about: "What counts as a winner on Monday, and how daily budgets are suggested." },
  { id: "slack", name: "Slack and alerts", about: "Which channel hears what, and when." },
  { id: "connections", name: "Connections and safety", about: "Where the data comes from, who can sign in, and the off switches." },
] as const;
export type SettingGroupId = (typeof SETTING_GROUPS)[number]["id"];

export type SettingDef = {
  key: string;
  label: string;
  help: string;
  /** Which of the six Settings groups it sits in. */
  group: SettingGroupId;
  /** A sub-heading inside the group, as the prototype's (e.g. "HubSpot", "Safety"). Blank for none. */
  section: string;
  /** Folded under "More settings": not an everyday setting. */
  more?: boolean;
  kind: Kind;
  default: SettingValue;
  scopes: readonly Scope[];
  /** Dollars only: the most it may be (rounding stays small; spend minimums can be bigger). */
  max?: number;
  /** Choice only: the values it may take, with their names. */
  options?: readonly { value: string; label: string }[];
};

export type SettingValue = number | string[] | boolean | string;

const ALL: readonly Scope[] = SCOPES;

/** The models /pacing ask may use (OpenRouter ids). Anthropic only (maintenance config: approved providers). */
export const AI_MODELS = [
  { value: "anthropic/claude-haiku-5.5", label: "Claude Haiku 5.5 (low cost, default)" },
  { value: "anthropic/claude-sonnet-5.5", label: "Claude Sonnet 5.5 (stronger)" },
] as const;

export const CATALOGUE: readonly SettingDef[] = [
  {
    key: "pacing.onTrackLower",
    label: "On track from",
    help: "Spend this far below expected is still on track.",
    group: "pacing",
    section: "",
    kind: "percent",
    default: -10,
    scopes: ALL,
  },
  {
    key: "pacing.onTrackUpper",
    label: "On track up to",
    help: "Spend this far above expected is still on track.",
    group: "pacing",
    section: "",
    kind: "percent",
    default: 5,
    scopes: ALL,
  },
  {
    key: "pacing.criticalUnderpacing",
    label: "Critical when under by",
    help: "Further under than this and the client is critical.",
    group: "pacing",
    section: "",
    kind: "percent",
    default: -25,
    scopes: ALL,
  },
  {
    key: "pacing.criticalOverspend",
    label: "Critical when over by",
    help: "Further over than this and the client is critical.",
    group: "pacing",
    section: "",
    kind: "percent",
    default: 15,
    scopes: ALL,
  },
  {
    key: "pacing.forecastOverspend",
    label: "Critical if the forecast goes over by",
    help: "How far over the month's budget the forecast can go before it's critical (+10% means 110% of budget).",
    group: "pacing",
    section: "",
    kind: "percent",
    default: 10,
    scopes: ALL,
  },
  // Ticket #17: the KPI alert rule (settings inventory §4). Global, or per client + channel.
  {
    key: "kpi.threshold",
    label: "Alert when worse by more than",
    help: "A KPI alerts when it is this much worse than its target, or than its previous weeks' average.",
    group: "kpi",
    section: "",
    kind: "percent",
    default: 20,
    scopes: ["global", "client_channel"],
  },
  {
    key: "kpi.daysInRow",
    label: "Days in a row",
    help: "How many mornings in a row a KPI must be past the threshold before it alerts.",
    group: "kpi",
    section: "",
    kind: "count",
    default: 2,
    scopes: ["global", "client_channel"],
  },
  {
    key: "kpi.windowDays",
    label: "Measured over (days)",
    help: "Each KPI is worked out over this many days, to the newest day with figures.",
    group: "kpi",
    section: "",
    kind: "count",
    default: 7,
    scopes: ["global", "client_channel"],
  },
  {
    key: "kpi.baselineWeeks",
    label: "Compared with the previous (weeks)",
    help: "The average a KPI is compared with when it has no target, and as well as its target when it has one.",
    group: "kpi",
    section: "",
    kind: "count",
    default: 4,
    scopes: ["global", "client_channel"],
  },
  {
    key: "kpi.minConversions",
    label: "Minimum conversions",
    help: "No KPI alert below this many conversions in the window (CPA, ROAS, conversions, conversion rate, conversion value).",
    group: "kpi",
    section: "",
    kind: "count",
    default: 10,
    scopes: ["global", "client_channel"],
  },
  {
    key: "kpi.minImpressions",
    label: "Minimum impressions",
    help: "No alert on CPM, CPC, CTR, IS lost or frequency below this many impressions in the window.",
    group: "kpi",
    section: "",
    kind: "count",
    default: 1000,
    scopes: ["global", "client_channel"],
  },
  {
    key: "winners.uplift",
    label: "Winner when better than its peers by",
    help: "On the client channel's main KPI, over the 14 days to the Sunday before the Monday scan. Lower is better for CPA, higher for ROAS.",
    group: "winners",
    section: "Winners",
    kind: "percent",
    default: 30,
    scopes: ["global", "client_channel"],
  },
  {
    key: "winners.minConversions",
    label: "Needs at least this many conversions",
    help: "Campaigns and ad sets / ad groups. Or the spend below. Better but short of both shows as an almost winner.",
    group: "winners",
    section: "Winners",
    kind: "count",
    default: 10,
    scopes: ["global", "client_channel"],
  },
  {
    key: "winners.minSpend",
    label: "Or at least this much spend",
    help: "Campaigns and ad sets / ad groups, over the 14 days.",
    group: "winners",
    section: "Winners",
    kind: "dollars",
    default: 500,
    max: 1_000_000,
    scopes: ["global", "client_channel"],
  },
  {
    key: "winners.brandKeywords",
    label: "Brand campaign names contain",
    help: "A campaign whose name contains any of these words (any case) is left out of the scan and of the channel average, with its ad sets and ads.",
    group: "winners",
    section: "Winners",
    kind: "words",
    default: ["Brand"],
    scopes: ["global", "client"],
  },
  {
    key: "winners.adMinConversions",
    label: "Ads need at least this many conversions",
    help: "Ads are compared with the other ads in their ad set. Or the spend below.",
    group: "winners",
    section: "Winners",
    more: true,
    kind: "count",
    default: 5,
    scopes: ["global", "client_channel"],
  },
  {
    key: "winners.adMinSpend",
    label: "Or ads need at least this much spend",
    help: "Over the 14 days.",
    group: "winners",
    section: "Winners",
    more: true,
    kind: "dollars",
    default: 250,
    max: 1_000_000,
    scopes: ["global", "client_channel"],
  },
  {
    key: "suggestions.roundTo",
    label: "Round suggestions to the nearest",
    help: "Suggested daily budgets on the Campaigns tab are rounded to this many dollars, so they're numbers you'd type into the platform.",
    group: "winners",
    section: "Budget suggestions",
    kind: "dollars",
    default: 5,
    scopes: ["global", "client_channel"],
  },
  {
    key: "signIn.allowedDomains",
    label: "Who can sign in without an invite",
    help: "Google Workspace domains whose staff get in as Viewers. Anyone else needs an invite on Team.",
    group: "connections",
    section: "Sign-in",
    kind: "domains",
    default: ["aperitif.agency"],
    scopes: ["global"],
  },
  {
    key: "slack.summaryTime",
    label: "Summary time",
    help: "When the daily summary and each AM's thread post, Melbourne time, on weekdays. Immediate alerts don't wait for it.",
    group: "slack",
    section: "Slack",
    kind: "time",
    default: 540,
    scopes: ["global"],
  },
  {
    key: "slack.mondayRecap",
    label: "Monday weekend recap",
    help: "On: Monday's summary covers Saturday and Sunday. Off: it covers Sunday only. There's no summary at the weekend either way; immediate alerts still post.",
    group: "slack",
    section: "Slack",
    kind: "onOff",
    default: true,
    scopes: ["global"],
  },
  {
    key: "slack.closedReplies",
    label: "Reply when an alert closes",
    help: "On: when an alert clears or someone resolves it, a short 🟢 Closed reply goes under it in Slack. Off: alerts close quietly in the app.",
    group: "slack",
    section: "Slack",
    kind: "onOff",
    default: true,
    scopes: ["global"],
  },
  {
    key: "slack.smallHubspotChanges",
    label: "Post small HubSpot changes",
    help: "On: a small budget change made in HubSpot (applied straight away) posts an FYI to Slack, tagging the AM. Off: it's only in Budget changes and the 9:00 summary. Big changes always post.",
    group: "slack",
    section: "Slack",
    kind: "onOff",
    default: true,
    scopes: ["global"],
  },
  {
    key: "hubspot.amFromCompanyOwner",
    label: "Account manager comes from",
    help: "Off: each channel deal's Account Manager field in HubSpot. On: the company owner in HubSpot. A change in HubSpot moves the client to the new AM from the next summary.",
    group: "connections",
    section: "HubSpot",
    more: true,
    kind: "onOff",
    default: false,
    scopes: ["global"],
  },
  {
    key: "hubspot.writeBackOff",
    label: "HubSpot write-back off",
    help: "On: budgets changed in the app are saved here only and not written to HubSpot (the pilot). Off: each save writes Client Channel Budget and Client Total Budget to HubSpot and reads them back.",
    group: "connections",
    section: "HubSpot",
    kind: "onOff",
    default: true,
    scopes: ["global"],
  },
  {
    key: "budget.splitLocked",
    label: "Lock the channel split",
    help: "Off (Flexible): money can move between this client's channels as long as the total stays the same. On (Locked): any change to a channel's budget needs the client's approval tick.",
    group: "budgets",
    section: "",
    kind: "onOff",
    default: false,
    scopes: ["client"],
  },
  {
    key: "system.testMode",
    label: "Test mode",
    help: "Runs the real app on the seeded pilot clients with saved fake HubSpot, Windsor and Slack responses. Nothing real is read or written while it is on.",
    group: "connections",
    section: "Safety",
    kind: "onOff",
    default: false,
    scopes: ["global"],
  },
  {
    key: "system.windsorWriteActions",
    label: "Windsor write actions",
    help: "Must stay off: this app only ever reads ad data. Switch it on only if Windsor's write actions have been turned on for the account, so the daily load refuses to run until they're off again.",
    group: "connections",
    section: "Safety",
    more: true,
    kind: "onOff",
    default: false,
    scopes: ["global"],
  },
  // Ticket #21: /pacing ask (settings inventory section 15). Global only, Admins.
  {
    key: "ai.askOn",
    label: "/pacing ask",
    help: "AI answers to plain-English questions in Slack, using the app's own figures only. Off: /pacing ask says it's switched off and makes no AI call.",
    group: "connections",
    section: "AI",
    kind: "onOff",
    default: true,
    scopes: ["global"],
  },
  {
    key: "ai.model",
    label: "AI model",
    help: "The model /pacing ask uses, through OpenRouter. Haiku is the low-cost default; Sonnet is stronger and costs about 20 times more a question.",
    group: "connections",
    section: "AI",
    kind: "choice",
    default: "anthropic/claude-haiku-5.5",
    options: AI_MODELS,
    scopes: ["global"],
  },
  {
    key: "ai.dailyCap",
    label: "Daily AI spend cap",
    help: "US dollars a day (Melbourne days). Checked before every AI call: a Slack warning at 80%, and at 100% /pacing ask stops with a plain message until tomorrow. The OpenRouter key has its own cap of US$1.50 on top.",
    group: "connections",
    section: "AI",
    kind: "usd",
    default: 0.5,
    max: 1.5,
    scopes: ["global"],
  },
];

export const AI_KEYS = { askOn: "ai.askOn", model: "ai.model", dailyCap: "ai.dailyCap" } as const;

export const ROUND_TO_KEY = "suggestions.roundTo";
export const WINNER_KEYS = {
  uplift: "winners.uplift",
  minConversions: "winners.minConversions",
  minSpend: "winners.minSpend",
  adMinConversions: "winners.adMinConversions",
  adMinSpend: "winners.adMinSpend",
  brandKeywords: "winners.brandKeywords",
} as const;
export const WINDSOR_WRITE_ACTIONS_KEY = "system.windsorWriteActions";

export const TEST_MODE_KEY = "system.testMode";
/** Ticket #12: the 9:00 summary. */
export const SLACK_KEYS = { summaryTime: "slack.summaryTime", mondayRecap: "slack.mondayRecap", closedReplies: "slack.closedReplies", smallHubspotChanges: "slack.smallHubspotChanges" } as const;
export const AM_FROM_OWNER_KEY = "hubspot.amFromCompanyOwner";
export const WRITE_BACK_OFF_KEY = "hubspot.writeBackOff";
export const SPLIT_LOCKED_KEY = "budget.splitLocked";

export const SETTING_KEYS = CATALOGUE.map((d) => d.key);

export function settingDef(key: string): SettingDef | undefined {
  return CATALOGUE.find((d) => d.key === key);
}

const valueSchemas: Record<Kind, z.ZodType<SettingValue>> = {
  percent: z.number().finite().min(-100).max(1000),
  count: z.number({ error: "Enter a whole number, like 2." }).int("Enter a whole number, like 2.").min(1, "Use 1 or more.").max(1_000_000),
  dollars: z.number({ error: "Enter a dollar amount, like 5." }).finite().min(1, "Use at least $1."),
  domains: z
    .array(
      z
        .string()
        .trim()
        .toLowerCase()
        .regex(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/, "Enter domains like aperitif.agency"),
    )
    .min(1, "Keep at least one domain"),
  words: z
    .array(z.string().trim().min(1).max(60, "Keep each word under 60 characters."))
    .min(1, "Keep at least one word")
    .max(30, "Use 30 words or fewer."),
  onOff: z.boolean({ error: "Choose On or Off." }),
  // Minutes after midnight, Melbourne, on the quarter hour (the summary job runs every 15 minutes).
  // US dollars to the cent, for the AI cap (1c in test mode, up to the OpenRouter key's own cap).
  usd: z
    .number({ error: "Enter a US dollar amount, like 0.50." })
    .finite()
    .min(0.01, "Use at least US$0.01.")
    .refine((n) => Math.abs(Math.round(n * 100) - n * 100) < 1e-6, "Use whole cents, like 0.50."),
  choice: z.string({ error: "Choose one of the options." }).min(1, "Choose one of the options."),
  time: z
    .number({ error: "Enter a time, like 9:00." })
    .int("Enter a time, like 9:00.")
    .min(0, "Enter a time, like 9:00.")
    .max(23 * 60 + 45, "Enter a time, like 9:00.")
    .refine((m) => m % 15 === 0, "Use a quarter hour, like 9:00 or 9:15."),
};

/** 540 → "9:00 am". */
export function formatTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

/** "9:00", "9.15am", "14:30", "2:30 pm" → minutes after midnight; NaN when it isn't a time. */
export function parseTime(raw: string): number {
  const t = raw.trim().toLowerCase().replace(/\s+/g, "");
  const m = /^(\d{1,2})(?:[:.](\d{2}))?(am|pm)?$/.exec(t);
  if (!m) return NaN;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (min > 59 || h > 23 || (m[3] && (h < 1 || h > 12))) return NaN;
  if (m[3] === "pm" && h < 12) h += 12;
  if (m[3] === "am" && h === 12) h = 0;
  return h * 60 + min;
}

/** Check a value for a setting. Returns the cleaned value or a plain error. */
export function parseValue(def: SettingDef, raw: unknown): { ok: true; value: SettingValue } | { ok: false; error: string } {
  const res = valueSchemas[def.kind].safeParse(raw);
  if (res.success) {
    const max = def.kind === "dollars" ? (def.max ?? 1000) : null;
    if (max !== null && typeof res.data === "number" && res.data > max) return { ok: false, error: `Use $${max.toLocaleString("en-AU")} or less.` };
    if (def.kind === "usd" && typeof res.data === "number" && def.max !== undefined && res.data > def.max)
      return { ok: false, error: `Use US$${def.max.toFixed(2)} or less (the OpenRouter key's own cap).` };
    if (def.kind === "choice" && !def.options?.some((o) => o.value === res.data)) return { ok: false, error: "Choose one of the options." };
    return { ok: true, value: res.data };
  }
  return { ok: false, error: res.error.issues[0]?.message ?? "Check the value." };
}

/** "+15%", "−10%", "aperitif.agency, example.com". */
export function formatValue(def: SettingDef | undefined, value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (!def) return JSON.stringify(value);
  if (def.kind === "percent" && typeof value === "number") {
    if (value === 0) return "0%";
    return `${value > 0 ? "+" : "−"}${Math.abs(value)}%`;
  }
  if (def.kind === "count" && typeof value === "number") return value.toLocaleString("en-AU");
  if (def.kind === "dollars" && typeof value === "number") return `$${value.toLocaleString("en-AU")}`;
  if ((def.kind === "domains" || def.kind === "words") && Array.isArray(value)) return value.join(", ");
  if (def.kind === "onOff" && typeof value === "boolean") return value ? "On" : "Off";
  if (def.kind === "time" && typeof value === "number") return formatTime(value);
  if (def.kind === "usd" && typeof value === "number") return `US$${value.toFixed(2)}`;
  if (def.kind === "choice" && typeof value === "string") return def.options?.find((o) => o.value === value)?.label ?? value;
  return String(value);
}
