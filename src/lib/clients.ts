// Channels and size bands (scope summary). Clients themselves come from HubSpot
// in ticket #4; until then the seeded test clients (supabase/seed) stand in.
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
};
