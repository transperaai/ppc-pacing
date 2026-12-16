// Channels and size bands (scope summary). Clients themselves come from HubSpot
// in ticket #4; until then test mode's seeded clients (src/lib/test-mode/seed.ts) stand in.
export const CHANNELS = ["google_ads", "meta", "microsoft", "linkedin", "tiktok", "pinterest", "reddit", "chatgpt"] as const;
export type Channel = (typeof CHANNELS)[number];

export const CHANNEL_LABELS: Record<Channel, string> = {
  google_ads: "Google Ads",
  meta: "Meta",
  microsoft: "Microsoft",
  linkedin: "LinkedIn",
  tiktok: "TikTok",
  pinterest: "Pinterest",
  reddit: "Reddit",
  chatgpt: "ChatGPT",
};

export const SIZE_BANDS = ["small", "medium", "large"] as const;
export type SizeBand = (typeof SIZE_BANDS)[number];

export const SIZE_BAND_LABELS: Record<SizeBand, string> = { small: "Small", medium: "Medium", large: "Large" };

export type Client = {
  id: string;
  name: string;
  sizeBand: SizeBand | null;
  channels: Channel[];
  isTest: boolean;
  /** HubSpot's Account Manager on the client's channel deals. */
  accountManager?: string | null;
  /** HubSpot's Client Total Budget per month. */
  totalBudget?: number | null;
  currency?: string | null;
  /** HubSpot company id (client level). */
  hubspotCompanyId?: string | null;
  /** HubSpot's PPC Status on the company. A Paused or Ended client overrides its channel deals. */
  ppcStatus?: PpcStatus;
  /** App only: alerts stay quiet up to and including this date (YYYY-MM-DD). */
  muteUntil?: string | null;
  /** Set when the company was deleted in HubSpot or merged away. Treated as Ended; nothing is deleted here. */
  removedInHubspotAt?: string | null;
  removedReason?: RemovedReason | null;
  /** The client this one was merged into in HubSpot (it follows the surviving company). */
  mergedInto?: string | null;
  /** When the removal was listed in a summary ("Removed in HubSpot" is listed once). */
  removalReportedAt?: string | null;
};

/** Why a client or channel deal left HubSpot. */
export type RemovedReason = "deleted" | "left_pipeline" | "company_deleted" | "merged";

export const REMOVED_REASON_LABELS: Record<RemovedReason, string> = {
  deleted: "Deleted in HubSpot",
  left_pipeline: "No longer in the Performance Pipeline (deleted or moved)",
  company_deleted: "Company deleted in HubSpot",
  merged: "Merged into another company in HubSpot",
};

export type PpcStatus = "active" | "paused" | "ended";

export const PPC_STATUS_LABELS: Record<PpcStatus, string> = { active: "Active", paused: "Paused", ended: "Ended" };

/** One Performance Pipeline deal in HubSpot = one channel line for a client (channel deal level). */
export type ChannelDeal = {
  id: string;
  clientId: string;
  hubspotDealId: string | null;
  dealName: string;
  /** null: HubSpot's Performance Channel is empty or "Other", so it needs setup and isn't paced. */
  channel: Channel | null;
  monthlyBudget: number | null;
  ppcStatus: PpcStatus;
  isTest: boolean;
  /** HubSpot's Account Manager on the deal. */
  accountManager?: string | null;
  /** HubSpot's Performance Channel as typed there ("Other", "" or a channel name). */
  performanceChannel?: string | null;
  /** Set when the deal was deleted in HubSpot or left the Performance Pipeline. Treated as Ended; nothing is deleted here. */
  removedInHubspotAt?: string | null;
  removedReason?: RemovedReason | null;
  removalReportedAt?: string | null;
};
