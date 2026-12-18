"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { targetKey, type StoredSetting, type Target } from "@/lib/settings/resolve";
import type { SettingValue } from "@/lib/settings/catalogue";

type Saved = { key: string; target: Target; value: SettingValue | null };
type Live = { stored: StoredSetting[]; saved: (s: Saved) => void };

const LiveContext = createContext<Live | null>(null);

/** The stored settings with the saves the server has confirmed but the page hasn't re-read yet. */
export function applySaved(stored: StoredSetting[], saves: Saved[]): StoredSetting[] {
  let out = stored;
  for (const s of saves) {
    const at = targetKey(s.target);
    out = out.filter((x) => !(x.key === s.key && targetKey(x.target) === at));
    if (s.value !== null) out = [...out, { key: s.key, target: s.target, value: s.value }];
  }
  return out;
}

/**
 * Speed (17 Dec): a saved setting shows on the page the moment the server confirms it. Before, the
 * row kept its old value until the whole page had been read again (0.5 to 2 s, longer on a client
 * page). The page is still read again in the background; when it arrives it replaces these.
 */
export function LiveSettings({ stored, children }: { stored: StoredSetting[]; children: ReactNode }) {
  const [saves, setSaves] = useState<Saved[]>([]);
  // The page's fresh read already includes every confirmed save, so the overlay is dropped.
  useEffect(() => setSaves([]), [stored]);
  const saved = useCallback((s: Saved) => setSaves((list) => [...list, s]), []);
  const value = useMemo(() => ({ stored: applySaved(stored, saves), saved }), [stored, saves, saved]);
  return <LiveContext.Provider value={value}>{children}</LiveContext.Provider>;
}

/** The live settings list, or null outside LiveSettings. */
export const useLiveSettings = () => useContext(LiveContext);
