"use client";
import { useEffect } from "react";
import { RECENT_ERROR_LIMIT, type RecentError } from "@/lib/problem-report";

// The page's recent errors, for Report a problem (A13): script errors, and calls to the
// app's own API that failed (a 5xx answer or no answer). Kept in this tab only.

const errors: RecentError[] = [];
let installed = false;

function remember(message: string) {
  errors.unshift({ at: new Date().toISOString(), message: message.slice(0, 200) });
  errors.splice(RECENT_ERROR_LIMIT * 2);
}

/** The errors this tab has seen, newest first. The server keeps only the last 30 minutes. */
export const readRecentErrors = (): RecentError[] => errors.map((e) => ({ ...e }));

/** Starts listening once per tab. Sits in the app shell. */
export function RecentErrorsWatcher() {
  useEffect(() => {
    if (installed) return;
    installed = true;
    window.addEventListener("error", (e) => remember(e.message || "Script error"));
    window.addEventListener("unhandledrejection", (e) => remember(e.reason instanceof Error ? e.reason.message : String(e.reason)));
    const original = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      const own = url.startsWith("/") || url.startsWith(window.location.origin);
      const path = own ? new URL(url, window.location.origin).pathname : "";
      // Report a problem's own call is left out, so a failed report doesn't report itself.
      const watch = own && path.startsWith("/api/") && path !== "/api/problems";
      try {
        const res = await original(input, init);
        if (watch && res.status >= 500) remember(`${init?.method ?? "GET"} ${path} answered ${res.status}`);
        return res;
      } catch (e) {
        if (watch) remember(`${init?.method ?? "GET"} ${path} got no answer`);
        throw e;
      }
    };
  }, []);
  return null;
}
