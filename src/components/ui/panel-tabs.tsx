"use client";
import { useSearchParams } from "next/navigation";
import type { MouseEvent, ReactNode } from "react";
import styles from "./overlay.module.css";

/** Sent on window when a panel tab switches without a server request. */
export const PANEL_SWITCHED = "ap:panel-switched";

type Tab = { id: string; href: string; label: ReactNode };

/**
 * Tabs whose panels are all on the page already: a click switches at once in the browser and
 * puts the tab in the address (so a reload, a shared link and Back still land on it), with no
 * trip to the server. Looks like LinkTabs. Use it where every panel comes with the page (the
 * client page, 17 Dec); use LinkTabs when a tab needs its own server request.
 *
 * `param` is the address's tab key; `initial` is the tab the server picked for the address it
 * was asked for (`initialSearch` is that address's query), so an old link the server mapped to
 * another tab still opens it.
 */
export function PanelTabs({ label, tabs, panels, param = "tab", initial, initialSearch, panelClassName }: { label: string; panelClassName?: string; tabs: Tab[]; panels: Record<string, ReactNode>; param?: string; initial: string; initialSearch: string }) {
  const sp = useSearchParams();
  const raw = sp.get(param);
  const active = sp.toString() === initialSearch ? initial : tabs.find((t) => t.id === raw)?.id ?? tabs[0].id;
  const open = (e: MouseEvent<HTMLAnchorElement>, t: Tab) => {
    // A new tab or window (cmd/ctrl/shift/middle click) opens as a normal link.
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (t.id === active) return;
    window.history.pushState(null, "", t.href);
    // No server request was made, so say a page changed: the session check asks the server at once
    // whether this person is still active (deactivation and the cut-off apply on this click too).
    window.dispatchEvent(new Event(PANEL_SWITCHED));
  };
  return (
    <>
      <nav className={styles.tabs} aria-label={label}>
        {tabs.map((t) => (
          <a key={t.id} href={t.href} onClick={(e) => open(e, t)} className={styles.tab} aria-current={t.id === active ? "page" : undefined} data-state={t.id === active ? "active" : "inactive"}>
            {t.label}
          </a>
        ))}
      </nav>
      {tabs.map((t) => (
        <div key={t.id} className={panelClassName ? `${styles.panel} ${panelClassName}` : styles.panel} hidden={t.id !== active}>
          {panels[t.id]}
        </div>
      ))}
    </>
  );
}
