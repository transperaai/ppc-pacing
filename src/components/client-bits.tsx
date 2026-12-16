import { ChannelIcon, Pill, type Channel as IconChannel, type Status } from "@/components/ui";
import type { ClientView, LineLabel } from "@/lib/client-state";
import { CHANNEL_LABELS, type Channel } from "@/lib/clients";

// Small shared pieces for showing clients and channel lines the same way everywhere.

/** HubSpot's channel ids to the logo set's names. */
export const ICON: Record<Channel, IconChannel> = {
  google_ads: "google",
  meta: "meta",
  microsoft: "microsoft",
  linkedin: "linkedin",
  tiktok: "tiktok",
  pinterest: "pinterest",
  reddit: "reddit",
  chatgpt: "chatgpt",
};

export const money = (n: number | null | undefined) => (n === null || n === undefined ? "—" : `$${n.toLocaleString("en-AU", { maximumFractionDigits: 0 })}`);

export function ChannelMark({ channel, size = 20 }: { channel: Channel; size?: number }) {
  return <ChannelIcon channel={ICON[channel]} size={size} label={CHANNEL_LABELS[channel]} />;
}

const LINE_PILL: Record<LineLabel, Status> = {
  "Waiting for data": "neutral",
  "Budget but nothing to pace": "over",
  Active: "on-track",
  "Needs setup": "over",
  Paused: "under",
  Ended: "neutral",
  "Removed in HubSpot": "critical",
};

export function LinePill({ label }: { label: LineLabel }) {
  return <Pill status={LINE_PILL[label]}>{label}</Pill>;
}

export function ClientPill({ view }: { view: Pick<ClientView, "status" | "waitingForData"> }) {
  if (view.status === "not_active") return <Pill status="neutral">Not active</Pill>;
  if (view.status === "paused") return <Pill status="under">Paused</Pill>;
  return view.waitingForData ? <Pill status="neutral">Waiting for data</Pill> : <Pill status="on-track">Active</Pill>;
}

/** "18 Dec" from 2026-12-18. */
export const shortDate = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });

/** Whether a client's AM is this person (AMs are named in HubSpot; app users by their Google name). */
export function isMine(am: string | null | undefined, user: { name: string | null; email: string }) {
  if (!am) return false;
  const a = am.trim().toLowerCase();
  const full = (user.name ?? "").trim().toLowerCase();
  return !!full && (a === full || a === full.split(/\s+/)[0]);
}
