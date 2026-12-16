import type { Channel } from "./clients";

/**
 * Windsor.ai connector per channel (settings inventory §17). One call per connector,
 * never the `all` endpoint. ChatGPT's connector name is to be confirmed in the M2
 * feasibility check; record the confirmed one in the dependency register.
 */
export const WINDSOR_CONNECTORS: Record<Channel, string> = {
  google_ads: "google_ads",
  meta: "facebook",
  microsoft: "bing",
  linkedin: "linkedin",
  tiktok: "tiktok",
  pinterest: "pinterest",
  reddit: "reddit",
  chatgpt: "openai_ads",
};

/** The levels the daily load reads. Performance Max has campaign rows only. */
export const LOAD_LEVELS = ["campaign", "ad_group", "ad"] as const;
export type LoadLevel = (typeof LOAD_LEVELS)[number];

/**
 * Google Ads field IDs, per level, from Windsor's field list for the google_ads
 * connector (windsor.ai/documentation/fields/google-ads, read 16 Dec 2026). Recorded in
 * maintenance/registers/dependencies.md. Windsor groups rows by the text fields asked
 * for, so adding ad_group_id gives one row per ad group, and so on.
 */
const GOOGLE_ADS_COMMON = [
  "date",
  "account_id",
  "account_name",
  "account_currency_code",
  "campaign_id",
  "campaign",
  "campaign_type",
  "campaign_status",
  "budget_amount",
  "spend",
  "impressions",
  "clicks",
  "conversions",
  "conversion_value",
];

export const GOOGLE_ADS_FIELDS: Record<LoadLevel, string[]> = {
  // Google reports impression share lost to budget for campaigns only.
  campaign: [...GOOGLE_ADS_COMMON, "search_budget_lost_impression_share"],
  ad_group: [...GOOGLE_ADS_COMMON, "ad_group_id", "ad_group_name"],
  ad: [...GOOGLE_ADS_COMMON, "ad_group_id", "ad_group_name", "ad_id", "ad_name"],
};

/** Fields every row must carry before anything is calculated (the "expected fields present" check). */
export const REQUIRED_FIELDS: Record<LoadLevel, string[]> = {
  campaign: ["date", "account_id", "account_currency_code", "campaign_id", "campaign", "spend"],
  ad_group: ["date", "account_id", "account_currency_code", "campaign_id", "campaign", "ad_group_id", "spend"],
  ad: ["date", "account_id", "account_currency_code", "campaign_id", "campaign", "ad_group_id", "ad_id", "spend"],
};

/** Google's campaign type for Performance Max: it has no ad groups or ads, so it's kept at campaign level only. */
export const PERFORMANCE_MAX = "PERFORMANCE_MAX";
