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
};
