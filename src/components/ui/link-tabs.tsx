import Link from "next/link";
import type { ReactNode } from "react";
import styles from "./overlay.module.css";
import { LinkPending } from "./link-pending";

/** Tabs that are links, for a filter kept in the address so it survives a reload and can be shared. Looks like Tabs. A `disabled` tab is shown but not a link yet (its title says which ticket brings it). */
export function LinkTabs({ label, tabs }: { label: string; tabs: { href: string; label: ReactNode; current: boolean; disabled?: boolean; title?: string }[] }) {
  return (
    <nav className={styles.tabs} aria-label={label}>
      {tabs.map((t) =>
        t.disabled ? (
          <span key={t.href} className={styles.tab} aria-disabled="true" title={t.title} data-disabled data-state="inactive">
            {t.label}
          </span>
        ) : (
        <Link key={t.href} href={t.href} className={styles.tab} aria-current={t.current ? "page" : undefined} data-state={t.current ? "active" : "inactive"}>
          {t.label}
          <LinkPending />
        </Link>
        ),
      )}
    </nav>
  );
}
