"use client";
import { useEffect } from "react";
import { SESSION_CHECK_INTERVAL_MS } from "@/lib/auth/session-check";

/** Asks the server every 30 s whether this user is still active; signs out the moment they aren't. */
export function SessionCheck() {
  useEffect(() => {
    const check = async () => {
      try {
        const res = await fetch("/api/session", { cache: "no-store" });
        if (res.status === 401) window.location.href = "/auth/sign-out?reason=deactivated";
      } catch {
        // Offline for a moment: the next check or page load decides.
      }
    };
    const timer = setInterval(check, SESSION_CHECK_INTERVAL_MS);
    const onFocus = () => void check();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, []);
  return null;
}
