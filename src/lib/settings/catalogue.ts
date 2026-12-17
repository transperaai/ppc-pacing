import { z } from "zod";

// The settings the app reads, with defaults from the settings inventory
// (docs/reference/prototype/docs/PPC-Pacing-Settings-and-Channels.md).
// Later tickets add their settings here. A setting's scopes say where it may be set:
// G global, B size band, C client, CC client + channel. The most specific value wins.
export const SCOPES = ["global", "size_band", "client", "client_channel"] as const;
export type Scope = (typeof SCOPES)[number];

type Kind = "percent" | "count" | "dollars" | "domains" | "onOff";

export type SettingDef = {
  key: string;
  label: string;
  help: string;
  section: "Pacing thresholds" | "Budget suggestions" | "KPI alerts" | "Sign-in" | "HubSpot" | "Budget changes" | "Protections and system";
  kind: Kind;
  default: SettingValue;
  scopes: readonly Scope[];
};

export type SettingValue = number | string[] | boolean;

const ALL: readonly Scope[] = SCOPES;

export const CATALOGUE: readonly SettingDef[] = [
  {
    key: "pacing.onTrackLower",
    label: "On track from",
    help: "Below this vs expected spend is underpacing.",
    section: "Pacing thresholds",
    kind: "percent",
    default: -10,
    scopes: ALL,
  },
  {
    key: "pacing.onTrackUpper",
    label: "On track up to",
    help: "Above this vs expected spend is overpacing.",
    section: "Pacing thresholds",
    kind: "percent",
    default: 5,
    scopes: ALL,
  },
  {
    key: "pacing.criticalUnderpacing",
    label: "Critical underpacing below",
    help: "Below this vs expected spend is critical underpacing.",
    section: "Pacing thresholds",
    kind: "percent",
    default: -25,
    scopes: ALL,
  },
  {
    key: "pacing.criticalOverspend",
    label: "Critical overspend above",
    help: "Above this vs expected spend is critical overspend.",
    section: "Pacing thresholds",
    kind: "percent",
    default: 15,
    scopes: ALL,
  },
  {
    key: "pacing.forecastOverspend",
    label: "Critical overspend on forecast above",
    help: "A month-end forecast above this share of budget is critical overspend (+10% = forecast over 110%).",
    section: "Pacing thresholds",
    kind: "percent",
    default: 10,
    scopes: ALL,
  },
  // Ticket #17: the KPI alert rule (settings inventory §4). Global, or per client + channel.
  {
    key: "kpi.threshold",
    label: "Alert when worse by more than",
    help: "A KPI alerts when it is this much worse than its target, or than its previous weeks' average.",
    section: "KPI alerts",
    kind: "percent",
    default: 20,
    scopes: ["global", "client_channel"],
  },
  {
    key: "kpi.daysInRow",
    label: "Days in a row",
    help: "How many mornings in a row a KPI must be past the threshold before it alerts.",
    section: "KPI alerts",
    kind: "count",
    default: 2,
    scopes: ["global", "client_channel"],
  },
  {
    key: "kpi.windowDays",
    label: "Measured over (days)",
    help: "Each KPI is worked out over this many days, to the newest day with figures.",
    section: "KPI alerts",
    kind: "count",
    default: 7,
    scopes: ["global", "client_channel"],
  },
  {
    key: "kpi.baselineWeeks",
    label: "Compared with the previous (weeks)",
    help: "The average a KPI is compared with when it has no target, and as well as its target when it has one.",
    section: "KPI alerts",
    kind: "count",
    default: 4,
    scopes: ["global", "client_channel"],
  },
  {
    key: "kpi.minConversions",
    label: "Minimum conversions",
    help: "No KPI alert below this many conversions in the window (CPA, ROAS, conversions, conversion rate, conversion value).",
    section: "KPI alerts",
    kind: "count",
    default: 10,
    scopes: ["global", "client_channel"],
  },
  {
    key: "kpi.minImpressions",
    label: "Minimum impressions",
    help: "No alert on CPM, CPC, CTR, IS lost or frequency below this many impressions in the window.",
    section: "KPI alerts",
    kind: "count",
    default: 1000,
    scopes: ["global", "client_channel"],
  },
  {
    key: "suggestions.roundTo",
    label: "Round suggestions to the nearest",
    help: "Suggested daily budgets on the Campaigns tab are rounded to this many dollars, so they're numbers you'd type into the platform.",
    section: "Budget suggestions",
    kind: "dollars",
    default: 5,
    scopes: ["global", "client_channel"],
  },
  {
    key: "signIn.allowedDomains",
    label: "Who can sign in without an invite",
    help: "Google Workspace domains whose staff get in as Viewers. Anyone else needs an invite on Team.",
    section: "Sign-in",
    kind: "domains",
    default: ["aperitif.agency"],
    scopes: ["global"],
  },
  {
    key: "hubspot.amFromCompanyOwner",
    label: "Account manager comes from",
    help: "Off: each channel deal's Account Manager field in HubSpot. On: the company owner in HubSpot. A change in HubSpot moves the client to the new AM from the next summary.",
    section: "HubSpot",
    kind: "onOff",
    default: false,
    scopes: ["global"],
  },
  {
    key: "hubspot.writeBackOff",
    label: "HubSpot write-back off",
    help: "On: budgets changed in the app are saved here only and not written to HubSpot (the pilot). Off: each save writes Client Channel Budget and Client Total Budget to HubSpot and reads them back.",
    section: "HubSpot",
    kind: "onOff",
    default: true,
    scopes: ["global"],
  },
  {
    key: "budget.splitLocked",
    label: "Lock the channel split",
    help: "Off (Flexible): money can move between this client's channels as long as the total stays the same. On (Locked): any change to a channel's budget needs the client's approval tick.",
    section: "Budget changes",
    kind: "onOff",
    default: false,
    scopes: ["client"],
  },
  {
    key: "system.testMode",
    label: "Test mode",
    help: "Runs the real app on the seeded pilot clients with saved fake HubSpot, Windsor and Slack responses. Nothing real is read or written while it is on.",
    section: "Protections and system",
    kind: "onOff",
    default: false,
    scopes: ["global"],
  },
  {
    key: "system.windsorWriteActions",
    label: "Windsor write actions",
    help: "Must stay off: this app only ever reads ad data. Switch it on only if Windsor's write actions have been turned on for the account, so the daily load refuses to run until they're off again.",
    section: "Protections and system",
    kind: "onOff",
    default: false,
    scopes: ["global"],
  },
];

export const ROUND_TO_KEY = "suggestions.roundTo";
export const WINDSOR_WRITE_ACTIONS_KEY = "system.windsorWriteActions";

export const TEST_MODE_KEY = "system.testMode";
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
  dollars: z.number({ error: "Enter a dollar amount, like 5." }).finite().min(1, "Use at least $1.").max(1000, "Use $1,000 or less."),
  domains: z
    .array(
      z
        .string()
        .trim()
        .toLowerCase()
        .regex(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/, "Enter domains like aperitif.agency"),
    )
    .min(1, "Keep at least one domain"),
  onOff: z.boolean({ error: "Choose On or Off." }),
};

/** Check a value for a setting. Returns the cleaned value or a plain error. */
export function parseValue(def: SettingDef, raw: unknown): { ok: true; value: SettingValue } | { ok: false; error: string } {
  const res = valueSchemas[def.kind].safeParse(raw);
  if (res.success) return { ok: true, value: res.data };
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
  if (def.kind === "domains" && Array.isArray(value)) return value.join(", ");
  if (def.kind === "onOff" && typeof value === "boolean") return value ? "On" : "Off";
  return String(value);
}
