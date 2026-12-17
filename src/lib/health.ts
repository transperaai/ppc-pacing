// System health (F-25, maintenance kit A10): every light is green, amber or red by code,
// never by someone's judgement. Green means relax; amber means look today or tomorrow;
// red means act today (the app's alert colours, 17 Dec).

export type HealthLevel = "green" | "amber" | "red";

/** One light on the health panel: a short value and the reason behind its colour. */
export type HealthLight = { id: string; label: string; level: HealthLevel; value: string; reason: string };

const RANK: Record<HealthLevel, number> = { green: 0, amber: 1, red: 2 };

export const worst = (levels: HealthLevel[]): HealthLevel => levels.reduce<HealthLevel>((w, l) => (RANK[l] > RANK[w] ? l : w), "green");

/** Warn at this share of any limit in the limits register (A24). */
export const CAPACITY_WARN_PERCENT = 70;
/** At this share it needs acting on today. */
export const CAPACITY_ACT_PERCENT = 90;

export type CapacityLine = {
  id: string;
  vendor: string;
  what: string;
  used: number | null;
  limit: number | null;
  unit: string;
  /** Where the usage comes from, or why it isn't known. */
  source: string;
  percent: number | null;
  level: HealthLevel | null;
};

/** Usage against a limit. No limit or no usage known: no colour (it says why instead). */
export function capacityLine(l: Omit<CapacityLine, "percent" | "level">): CapacityLine {
  if (l.used === null || l.limit === null || l.limit <= 0) return { ...l, percent: null, level: null };
  const percent = Math.round((l.used / l.limit) * 1000) / 10;
  const level: HealthLevel = percent >= CAPACITY_ACT_PERCENT ? "red" : percent >= CAPACITY_WARN_PERCENT ? "amber" : "green";
  return { ...l, percent, level };
}

/**
 * The limits register (maintenance/registers/limits.md) as numbers. Null: not chosen yet
 * (Windsor's plan is Aperitif's to choose), so the line shows usage without a colour.
 */
export const LIMITS = {
  windsorAccounts: null as number | null,
  windsorSources: null as number | null,
  /** HubSpot Professional, privately distributed app: 625,000 calls a day per account. */
  hubspotCallsPerDay: 625_000,
  /** Sentry Developer plan: 5,000 errors a month, shared across all of Aperitif's builds. */
  sentryErrorsPerMonth: 5_000,
  /** Supabase Pro includes an 8 GB database. */
  databaseBytes: 8 * 1024 ** 3,
};

/** The design system's status for a level: green on track, amber a warning, red critical. */
export const LEVEL_STATUS = { green: "on-track", amber: "over", red: "critical" } as const;
export const LEVEL_LABEL: Record<HealthLevel, string> = { green: "Healthy", amber: "Look soon", red: "Act today" };
