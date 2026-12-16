import type { Channel as IconChannel } from "@/components/ui";
import type { Channel } from "@/lib/clients";

/** HubSpot's channel ids to the logo set's names. */
export const CHANNEL_ICON: Record<Channel, IconChannel> = {
  google_ads: "google",
  meta: "meta",
  microsoft: "microsoft",
  linkedin: "linkedin",
  tiktok: "tiktok",
  pinterest: "pinterest",
  reddit: "reddit",
  chatgpt: "chatgpt",
};
