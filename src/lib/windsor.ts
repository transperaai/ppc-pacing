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

/**
 * The channels whose Windsor figures the daily load reads (ticket #5: Google; ticket #6: Meta,
 * Microsoft, LinkedIn; ticket #7: TikTok, Pinterest, Reddit, ChatGPT ads). That is all eight.
 */
export const PROFILED_CHANNELS = ["google_ads", "meta", "microsoft", "linkedin", "tiktok", "pinterest", "reddit", "chatgpt"] as const;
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

/**
 * TikTok field IDs for the tiktok connector (windsor.ai/documentation/fields/tiktok, read
 * 16 Dec 2026). Levels are campaign / ad group / ad. A budget sits on the campaign (campaign
 * budget optimisation, CBO) or on each ad group; campaign_budget_mode and
 * ad_group_budget_mode say daily (BUDGET_MODE_DAY, or DYNAMIC_DAILY_BUDGET, an average
 * day), lifetime (BUDGET_MODE_TOTAL) or none (BUDGET_MODE_INFINITE, which every ad group
 * under a CBO campaign reports). campaign_automation_type marks Smart+ campaigns
 * (UPGRADED_SMART_PLUS). An ad group's schedule gives a lifetime budget's flight.
 */
const TIKTOK_COMMON = [
  "date",
  "account_id",
  "account_name",
  "currency",
  "campaign_id",
  "campaign",
  "campaign_operation_status",
  "objective_type",
  "campaign_automation_type",
  "campaign_budget",
  "campaign_budget_mode",
  "spend",
  "impressions",
  "clicks",
  "conversions",
  "total_complete_payment_rate",
  "frequency",
];
const TIKTOK_AD_GROUP = ["ad_group_id", "ad_group_name", "adgroup_status", "budget", "ad_group_budget_mode", "schedule_start_time", "schedule_end_time"];

/**
 * Pinterest field IDs for the pinterest connector (windsor.ai/documentation/fields/pinterest,
 * read 16 Dec 2026). Levels are campaign / ad group / ad, and a Pinterest ad is a promoted
 * Pin, so the ad level is the pin promotion. An ad group's budget is daily or lifetime
 * (ad_group_budget_type); CBO_ADGROUP means the budget is the campaign's, which Windsor
 * sends as the campaign's daily or lifetime spend cap.
 */
const PINTEREST_COMMON = [
  "date",
  "account_id",
  "account_name",
  "currency",
  "campaign_id",
  "campaign_name",
  "campaign_status",
  "campaign_objective",
  "campaign_daily_spend_cap",
  "campaign_lifetime_spend_cap",
  "campaign_start_time",
  "campaign_end_time",
  "spend",
  "impressions",
  "clicks",
  "total_conversions",
  "total_conversions_value",
  "frequency",
];
const PINTEREST_AD_GROUP = ["ad_group_id", "ad_group_name", "ad_group_status", "ad_group_budget", "ad_group_budget_type"];

/**
 * Reddit field IDs for the reddit connector (windsor.ai/documentation/fields/reddit, read
 * 16 Dec 2026). Levels are campaign / ad group / ad. With campaign budget optimisation the
 * budget is the campaign's (campaign_goal_value, in micros, with campaign_goal_type);
 * otherwise each ad group's (ad_group_budget, already in currency, with ad_group_goal_type).
 * A goal type with DAILY is a daily budget, LIFETIME a lifetime one.
 */
const REDDIT_COMMON = [
  "date",
  "account_id",
  "account_name",
  "account_currency",
  "campaign_id",
  "campaign_name",
  "campaign_configured_status",
  "campaign_objective",
  "campaign_is_campaign_budget_optimization",
  "campaign_goal_type",
  "campaign_goal_value",
  "spend",
  "impressions",
  "clicks",
  "conversion_purchase_clicks",
  "conversion_purchase_views",
  "conversion_lead_clicks",
  "conversion_lead_views",
  "purchase_total_value",
  "frequency",
];
const REDDIT_AD_GROUP = ["ad_group_id", "ad_group_name", "ad_group_configured_status", "ad_group_budget", "ad_group_goal_type"];

/**
 * ChatGPT ads field IDs for the openai_ads connector (windsor.ai/documentation/fields/openai-ads,
 * read 16 Dec 2026). Levels are campaign / ad group / ad. ChatGPT ads has no budget as other
 * channels do: a campaign can carry an optional daily or lifetime spend limit, and ad groups
 * carry none. Windsor sends no account currency for this connector.
 */
const CHATGPT_COMMON = [
  "date",
  "account_id",
  "account_name",
  "campaign_id",
  "campaign",
  "campaign_status",
  "campaign_budget_daily",
  "campaign_budget_lifetime",
  "campaign_start_time",
  "campaign_end_time",
  "spend",
  "impressions",
  "clicks",
  "conversions",
  "order_created_attributed_sales",
];
const CHATGPT_AD_GROUP = ["ad_group_id", "ad_group", "ad_group_status"];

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
  tiktok: {
    campaign: TIKTOK_COMMON,
    ad_group: [...TIKTOK_COMMON, ...TIKTOK_AD_GROUP],
    ad: [...TIKTOK_COMMON, ...TIKTOK_AD_GROUP, "ad_id", "ad_name"],
  },
  pinterest: {
    campaign: PINTEREST_COMMON,
    ad_group: [...PINTEREST_COMMON, ...PINTEREST_AD_GROUP],
    ad: [...PINTEREST_COMMON, ...PINTEREST_AD_GROUP, "pin_promotion_id", "pin_promotion_name"],
  },
  reddit: {
    campaign: REDDIT_COMMON,
    ad_group: [...REDDIT_COMMON, ...REDDIT_AD_GROUP],
    ad: [...REDDIT_COMMON, ...REDDIT_AD_GROUP, "ad_id", "ad_name"],
  },
  chatgpt: {
    campaign: CHATGPT_COMMON,
    ad_group: [...CHATGPT_COMMON, ...CHATGPT_AD_GROUP],
    ad: [...CHATGPT_COMMON, ...CHATGPT_AD_GROUP, "ad_id", "ad"],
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
  tiktok: {
    campaign: ["date", "account_id", "currency", "campaign_id", "campaign", "spend"],
    ad_group: ["date", "account_id", "currency", "campaign_id", "campaign", "ad_group_id", "spend"],
    ad: ["date", "account_id", "currency", "campaign_id", "campaign", "ad_group_id", "ad_id", "spend"],
  },
  pinterest: {
    campaign: ["date", "account_id", "currency", "campaign_id", "campaign_name", "spend"],
    ad_group: ["date", "account_id", "currency", "campaign_id", "campaign_name", "ad_group_id", "spend"],
    ad: ["date", "account_id", "currency", "campaign_id", "campaign_name", "ad_group_id", "pin_promotion_id", "spend"],
  },
  reddit: {
    campaign: ["date", "account_id", "account_currency", "campaign_id", "campaign_name", "spend"],
    ad_group: ["date", "account_id", "account_currency", "campaign_id", "campaign_name", "ad_group_id", "spend"],
    ad: ["date", "account_id", "account_currency", "campaign_id", "campaign_name", "ad_group_id", "ad_id", "spend"],
  },
  // Windsor sends no currency for ChatGPT ads, so it can't be required (see CURRENCY_NOT_REPORTED).
  chatgpt: {
    campaign: ["date", "account_id", "campaign_id", "campaign", "spend"],
    ad_group: ["date", "account_id", "campaign_id", "campaign", "ad_group_id", "spend"],
    ad: ["date", "account_id", "campaign_id", "campaign", "ad_group_id", "ad_id", "spend"],
  },
};

/** What each channel calls its levels, as its own platform does. LinkedIn's Campaign is Windsor's campaign group. */
export const LEVEL_NAMES: Record<ProfiledChannel, { campaign: string; ad_group: string; ad: string }> = {
  google_ads: { campaign: "Campaign", ad_group: "Ad group", ad: "Ad" },
  meta: { campaign: "Campaign", ad_group: "Ad set", ad: "Ad" },
  microsoft: { campaign: "Campaign", ad_group: "Ad group", ad: "Ad" },
  linkedin: { campaign: "Campaign", ad_group: "Ad set", ad: "Ad" },
  tiktok: { campaign: "Campaign", ad_group: "Ad group", ad: "Ad" },
  // Pinterest's ads are promoted Pins (Windsor's pin promotions).
  pinterest: { campaign: "Campaign", ad_group: "Ad group", ad: "Promoted Pin" },
  reddit: { campaign: "Campaign", ad_group: "Ad group", ad: "Ad" },
  chatgpt: { campaign: "Campaign", ad_group: "Ad group", ad: "Ad" },
};

/** Channels whose Windsor connector sends no account currency: the currency check can't run, and the screen says so. */
export const CURRENCY_NOT_REPORTED: readonly ProfiledChannel[] = ["chatgpt"];

/**
 * Campaign types that are read at campaign level only, with no ad groups or ads: Google's
 * Performance Max and TikTok's Smart+ (TikTok automates its ad groups and ads).
 */
export const CAMPAIGN_ONLY_TYPES = ["PERFORMANCE_MAX", "UPGRADED_SMART_PLUS"] as const;

export const isProfiled = (c: string): c is ProfiledChannel => (PROFILED_CHANNELS as readonly string[]).includes(c);
