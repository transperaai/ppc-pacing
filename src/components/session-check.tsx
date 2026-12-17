"use client";
import { useEffect } from "react";
import { SESSION_CHECK_INTERVAL_MS } from "@/lib/auth/session-check";
import { PANEL_SWITCHED } from "@/components/ui/panel-tabs";

/** Asks the server every 30 s, on focus, and when a panel tab switches in the browser (client page, 17 Dec) whether this user is still active; signs out the moment they aren't, and shows "paused" after a cut-off. */
export function SessionCheck() {
  useEffect(() => {
    const check = async () => {
      try {
        const res = await fetch("/api/session", { cache: "no-store" });
        if (res.status === 401) window.location.href = "/auth/sign-out?reason=deactivated";
        // The emergency cut-off paused the app (ticket #23): show it straight away.
        if (res.status === 503) window.location.href = "/paused";
      } catch {
        // Offline for a moment: the next check or page load decides.
      }
    };
    const timer = setInterval(check, SESSION_CHECK_INTERVAL_MS);
    const onFocus = () => void check();
    window.addEventListener("focus", onFocus);
    window.addEventListener(PANEL_SWITCHED, onFocus);
    return () => {
      window.removeEventListener(PANEL_SWITCHED, onFocus);
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, []);
  return null;
}
