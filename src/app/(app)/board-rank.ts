import type { ChannelPace } from "@/lib/pacing-view";

/**
 * One number to sort a channel by on the board, worst highest: critical (incl. no data and
 * spend with no budget) above over or under above on track, then by the size of the
 * variance. Channels with nothing to pace yet sort last (−1).
 */
export function paceRank(p: ChannelPace): number {
  if (!p.status) return -1;
  const sev = p.status === "critical_over" || p.status === "critical_under" ? 2 : p.status === "on_track" ? 0 : 1;
  const v = p.kind === "paced" ? Math.min(Math.abs(p.pacing?.variance ?? 0), 9.99) : 0;
  return sev * 10 + v;
}
