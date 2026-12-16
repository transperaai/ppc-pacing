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
