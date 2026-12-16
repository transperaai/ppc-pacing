import type { Channel, PpcStatus } from "@/lib/clients";

// HubSpot property names and how their values are read (F-01). The internal names are
// the ones in Aperitif's HubSpot change request; confirm them when portal access
// arrives (docs/RUNBOOK.md, "Connect HubSpot") and change them here only.

export const DEAL_PROPS = {
  name: "dealname",
  pipeline: "pipeline",
  channel: "performance_channel",
  budget: "client_channel_budget",
  stage: "dealstage",
  accountManager: "account_manager",
} as const;

export const COMPANY_PROPS = {
  name: "name",
  totalBudget: "client_total_budget",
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

/** A Performance Pipeline stage as HubSpot's pipelines API gives it. */
export type PipelineStage = { id: string; label: string; metadata?: { isClosed?: string | boolean; probability?: string | number } };

/**
 * What each Performance Pipeline stage means for pacing (F-04). Agreed with Joe on
 * 15 Dec 2026: a Closed won deal in the Performance Pipeline is an active channel.
 * - Closed won (closed, 100%) → active.
 * - A stage called Paused → paused (shown, not alerted).
 * - Any other closed stage (Closed lost, Cancelled, Project Complete) → ended.
 * - Open sales stages (Discovery to Contract sent) → null: not a client channel yet.
 * Aperitif's HubSpot has no PPC Status field; the deal stage is the status.
 */
export function stageStatuses(stages: PipelineStage[]): Record<string, PpcStatus | null> {
  const out: Record<string, PpcStatus | null> = {};
  for (const s of stages) {
    const closed = String(s.metadata?.isClosed ?? "").toLowerCase() === "true";
    const p = Number(s.metadata?.probability ?? NaN);
    if (/^\s*paused\s*$/i.test(s.label)) out[s.id] = "paused";
    else if (closed && p >= 1) out[s.id] = "active";
    else if (closed) out[s.id] = "ended";
    else out[s.id] = null;
  }
  return out;
}

/** Test mode's fake Performance Pipeline: Aperitif's stages, with readable ids. */
export const TEST_PIPELINE_STAGES: PipelineStage[] = [
  { id: "discovery", label: "Discovery call scheduled", metadata: { isClosed: "false", probability: "0.2" } },
  { id: "qualified", label: "Qualified to buy", metadata: { isClosed: "false", probability: "0.4" } },
  { id: "proposal_meeting", label: "Proposal Meeting Scheduled", metadata: { isClosed: "false", probability: "0.6" } },
  { id: "proposal_delivered", label: "Proposal Delivered", metadata: { isClosed: "false", probability: "0.7" } },
  { id: "contract_sent", label: "Contract sent", metadata: { isClosed: "false", probability: "0.9" } },
  { id: "closedwon", label: "Closed won", metadata: { isClosed: "true", probability: "1.0" } },
  { id: "closedlost", label: "Closed lost", metadata: { isClosed: "true", probability: "0.0" } },
  { id: "cancelled", label: "Cancelled", metadata: { isClosed: "true", probability: "0.0" } },
  { id: "paused", label: "Paused", metadata: { isClosed: "false", probability: "0.5" } },
  { id: "project_complete", label: "Project Complete", metadata: { isClosed: "true", probability: "0.0" } },
];

/** The fake portal's stage for a seeded status. */
export const TEST_STAGE_FOR: Record<PpcStatus, string> = { active: "closedwon", paused: "paused", ended: "cancelled" };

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
