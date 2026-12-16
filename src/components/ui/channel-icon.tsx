import { GOOGLE_ADS_PARTS, LOGO_PATHS, OPENAI_PATH } from "./channel-logo-paths";
import styles from "./display.module.css";

export const CHANNELS = ["google", "meta", "microsoft", "linkedin", "tiktok", "pinterest", "reddit", "chatgpt"] as const;
export type Channel = (typeof CHANNELS)[number];

export const CHANNEL_NAMES: Record<Channel, string> = {
  google: "Google Ads",
  meta: "Meta",
  microsoft: "Microsoft Ads",
  linkedin: "LinkedIn",
  tiktok: "TikTok",
  pinterest: "Pinterest",
  reddit: "Reddit",
  chatgpt: "ChatGPT ads",
};

const COLOR: Partial<Record<Channel, string>> = { meta: "#0467DF", pinterest: "#BD081C", reddit: "#FF4500" };

function Mark({ channel }: { channel: Channel }) {
  switch (channel) {
    case "microsoft":
      return (
        <>
          <rect x="2" y="2" width="9.5" height="9.5" fill="#F25022" />
          <rect x="12.5" y="2" width="9.5" height="9.5" fill="#7FBA00" />
          <rect x="2" y="12.5" width="9.5" height="9.5" fill="#00A4EF" />
          <rect x="12.5" y="12.5" width="9.5" height="9.5" fill="#FFB900" />
        </>
      );
    case "linkedin":
      return (
        <>
          <rect x="1" y="1" width="22" height="22" rx="4" fill="#0A66C2" />
          <path d="M6 9.5h2.8V18H6zM7.4 5.3a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 0 1 0-3.2zM10.6 9.5h2.7v1.2c.4-.7 1.3-1.4 2.7-1.4 2.9 0 3.4 1.9 3.4 4.3V18h-2.8v-4c0-1 0-2.2-1.4-2.2s-1.6 1-1.6 2.1V18h-2.8z" fill="#fff" />
        </>
      );
    case "google":
      // Google Ads: yellow and blue bars with the green dot, in the logo's own colours.
      return (
        <>
          <path d={GOOGLE_ADS_PARTS.yellow} fill="#FBBC04" />
          <path d={GOOGLE_ADS_PARTS.blue} fill="#4285F4" />
          <path d={GOOGLE_ADS_PARTS.green} fill="#34A853" />
        </>
      );
    case "tiktok":
      // TikTok's note with its cyan and red offsets; the note itself follows the ink colour (black in light, white in dark).
      return (
        <>
          <path d={LOGO_PATHS.tiktok} fill="#25F4EE" transform="translate(-0.7 -0.7)" />
          <path d={LOGO_PATHS.tiktok} fill="#FE2C55" transform="translate(0.7 0.7)" />
          <path d={LOGO_PATHS.tiktok} fill="currentColor" />
        </>
      );
    case "chatgpt":
      // The OpenAI knot, in ink (black in light, white in dark), as ChatGPT shows it.
      return <path d={OPENAI_PATH} fill="currentColor" />;
    default:
      return <path d={LOGO_PATHS[channel]} fill={COLOR[channel] ?? "currentColor"} />;
  }
}

/** The ad platform's own logo, for tables and headers. Always next to the channel name or with a label. */
export function ChannelIcon({ channel, size = 20, label }: { channel: Channel; size?: number; label?: string }) {
  const inner = Math.round(size * 0.7);
  return (
    <span className={`${styles.channel} ${styles.channelInk}`} style={{ width: size, height: size }} title={label ?? CHANNEL_NAMES[channel]}>
      <svg width={inner} height={inner} viewBox="0 0 24 24" role="img" aria-label={label ?? CHANNEL_NAMES[channel]}>
        <Mark channel={channel} />
      </svg>
    </span>
  );
}
