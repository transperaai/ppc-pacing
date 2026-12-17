"use client";
import { useLinkStatus } from "next/link";

/** Inside a Link: marks it while its page loads, so the clicked tab lights up at once (speed, 17 Dec). */
export function LinkPending() {
  const { pending } = useLinkStatus();
  return pending ? <span data-pending hidden /> : null;
}
