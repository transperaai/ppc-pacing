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

/** The channels whose Windsor figures the daily load reads (ticket #5: Google; ticket #6: Meta, Microsoft, LinkedIn). */
export const PROFILED_CHANNELS = ["google_ads", "meta", "microsoft", "linkedin"] as const;
export type ProfiledChannel = (typeof PROFILED_CHANNELS)[number];

/**
 * Meta field IDs for the facebook connector (windsor.ai/documentation/fields/facebook,
 * read 16 Dec 2026). Meta's levels are campaign / ad set / ad. A budget sits on the
 * campaign (Advantage campaign budget) or on each ad set, daily or lifetime, and most
 * arrive in cents (see toCommonRow).
 */
const META_COMMON = [
  "date",
  "account_id",
  "account_name",
  "account_currency",
  "campaign_id",
  "campaign",
  "campaign_status",
  "campaign_objective",
  "campaign_daily_budget",
  "campaign_lifetime_budget",
  "spend",
  "impressions",
  "clicks",
  "frequency",
  "actions_omni_purchase",
  "actions_lead",
  "action_values_omni_purchase",
];
const META_ADSET = ["adset_id", "adset_name", "adset_status", "adset_daily_budget", "adset_lifetime_budget"];

/**
 * Microsoft Advertising field IDs for the bing connector (windsor.ai/documentation/fields/bing,
 * read 16 Dec 2026). Levels are campaign / ad group / ad. budget_amount is the campaign's
 * daily cap (not a date-range total, unlike Google), and budget_id names a shared budget.
 */
const BING_COMMON = [
  "date",
  "account_id",
  "account_name",
  "currency_code",
  "campaign_id",
  "campaign",
  "campaign_status",
  "campaign_type",
  "budget_amount",
  "budget_id",
  "spend",
  "impressions",
  "clicks",
  "conversions_qualified",
  "revenue",
];

/**
 * LinkedIn field IDs for the linkedin connector (windsor.ai/documentation/fields/linkedin,
 * read 16 Dec 2026). LinkedIn's API names are a level off its Campaign Manager: the API's
 * "campaign group" is what LinkedIn now calls a Campaign, and the API's "campaign" is an
 * Ad set. So the app's campaign level is Windsor's campaign group, its ad-set level is
 * Windsor's campaign, and its ad level is the creative.
 */
const LINKEDIN_COMMON = [
  "date",
  "account_id",
  "account_name",
  "currency",
  "campaign_group_id",
  "campaign_group_name",
  "campaign_group_status",
  "campaign_group_total_budget",
  "spend",
  "impressions",
  "clicks",
  "conversions",
  "average_frequency",
];
const LINKEDIN_AD_SET = ["campaign_id", "campaign", "campaign_status", "campaign_daily_budget_amount", "campaign_total_budget_amount"];

export const CHANNEL_FIELDS: Record<ProfiledChannel, Record<LoadLevel, string[]>> = {
  google_ads: GOOGLE_ADS_FIELDS,
  meta: {
    campaign: META_COMMON,
    ad_group: [...META_COMMON, ...META_ADSET],
    ad: [...META_COMMON, ...META_ADSET, "ad_id", "ad_name"],
  },
  microsoft: {
    // Impression share lost to budget is a campaign figure, as on Google.
    campaign: [...BING_COMMON, "impression_lost_to_budget_percent"],
    ad_group: [...BING_COMMON, "ad_group_id", "ad_group_name", "ad_group_status"],
    ad: [...BING_COMMON, "ad_group_id", "ad_group_name", "ad_group_status", "ad_id", "ad_title"],
  },
  linkedin: {
    campaign: LINKEDIN_COMMON,
    ad_group: [...LINKEDIN_COMMON, ...LINKEDIN_AD_SET],
    ad: [...LINKEDIN_COMMON, ...LINKEDIN_AD_SET, "creative_id", "creative_name"],
  },
};

/** Fields every Windsor row must carry, in each connector's own names (the "expected fields present" check). */
export const CHANNEL_REQUIRED: Record<ProfiledChannel, Record<LoadLevel, string[]>> = {
  google_ads: REQUIRED_FIELDS,
  meta: {
    campaign: ["date", "account_id", "account_currency", "campaign_id", "campaign", "spend"],
    ad_group: ["date", "account_id", "account_currency", "campaign_id", "campaign", "adset_id", "spend"],
    ad: ["date", "account_id", "account_currency", "campaign_id", "campaign", "adset_id", "ad_id", "spend"],
  },
  microsoft: {
    campaign: ["date", "account_id", "currency_code", "campaign_id", "campaign", "spend"],
    ad_group: ["date", "account_id", "currency_code", "campaign_id", "campaign", "ad_group_id", "spend"],
    ad: ["date", "account_id", "currency_code", "campaign_id", "campaign", "ad_group_id", "ad_id", "spend"],
  },
  linkedin: {
    campaign: ["date", "account_id", "currency", "campaign_group_id", "campaign_group_name", "spend"],
    ad_group: ["date", "account_id", "currency", "campaign_group_id", "campaign_group_name", "campaign_id", "spend"],
    ad: ["date", "account_id", "currency", "campaign_group_id", "campaign_group_name", "campaign_id", "creative_id", "spend"],
  },
};

/** What each channel calls its levels, as its own platform does. LinkedIn's Campaign is Windsor's campaign group. */
export const LEVEL_NAMES: Record<ProfiledChannel, { campaign: string; ad_group: string; ad: string }> = {
  google_ads: { campaign: "Campaign", ad_group: "Ad group", ad: "Ad" },
  meta: { campaign: "Campaign", ad_group: "Ad set", ad: "Ad" },
  microsoft: { campaign: "Campaign", ad_group: "Ad group", ad: "Ad" },
  linkedin: { campaign: "Campaign", ad_group: "Ad set", ad: "Ad" },
};

export const isProfiled = (c: string): c is ProfiledChannel => (PROFILED_CHANNELS as readonly string[]).includes(c);
