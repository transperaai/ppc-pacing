import type { Channel, PpcStatus } from "@/lib/clients";

// HubSpot property names and how their values are read (F-01). The internal names are
// the ones in Aperitif's HubSpot change request; confirm them when portal access
// arrives (docs/RUNBOOK.md, "Connect HubSpot") and change them here only.

export const DEAL_PROPS = {
  name: "dealname",
  pipeline: "pipeline",
  channel: "performance_channel",
  budget: "client_channel_budget",
  status: "ppc_status",
  accountManager: "account_manager",
} as const;

export const COMPANY_PROPS = {
  name: "name",
  totalBudget: "client_total_budget",
  status: "ppc_status",
  owner: "hubspot_owner_id",
  mergedIds: "hs_merged_object_ids",
} as const;

export const DEAL_PROPERTY_LIST = Object.values(DEAL_PROPS);
export const COMPANY_PROPERTY_LIST = Object.values(COMPANY_PROPS);

/** The Performance Pipeline's id. Test mode's fake portal uses "performance". */
export const TEST_PIPELINE_ID = "performance";

const CHANNEL_WORDS: [RegExp, Channel][] = [
  [/^google( ads)?$|^adwords$/, "google_ads"],
  [/^(meta|facebook|instagram|facebook & instagram)( ads)?$/, "meta"],
  [/^(microsoft|bing|microsoft advertising)( ads)?$/, "microsoft"],
  [/^linkedin( ads)?$/, "linkedin"],
  [/^tiktok( ads)?$/, "tiktok"],
  [/^pinterest( ads)?$/, "pinterest"],
  [/^reddit( ads)?$/, "reddit"],
  [/^(chatgpt|openai)( ads)?$/, "chatgpt"],
];

/**
 * HubSpot's Performance Channel to one of the 8 channels. Empty, "Other" or anything
 * unrecognised gives null: the deal needs setup and isn't paced.
 */
export function parseChannel(raw: unknown): Channel | null {
  if (typeof raw !== "string") return null;
  const v = raw.trim().toLowerCase().replace(/_/g, " ").replace(/\s+/g, " ");
  for (const [re, ch] of CHANNEL_WORDS) if (re.test(v)) return ch;
  return null;
}

/**
 * PPC Status: Active, Paused, Ended. Offboarding still spends, so it is paced as Active
 * until it is set to Ended. Empty counts as Active (the field is required in HubSpot).
 */
export function parseStatus(raw: unknown): PpcStatus {
  const v = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (v === "paused") return "paused";
  if (v === "ended" || v === "churned") return "ended";
  return "active";
}

export function parseMoney(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).replace(/[$,\s]/g, "");
  if (s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

export const text = (raw: unknown): string | null => (typeof raw === "string" && raw.trim() ? raw.trim() : null);

/** hs_merged_object_ids is a ";"-separated list of the companies merged into this one. */
export const mergedIds = (raw: unknown): string[] => (typeof raw === "string" ? raw.split(";").map((s) => s.trim()).filter(Boolean) : []);
