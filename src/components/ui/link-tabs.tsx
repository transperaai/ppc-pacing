import Link from "next/link";
import type { ReactNode } from "react";
import styles from "./overlay.module.css";

/** Tabs that are links, for a filter kept in the address so it survives a reload and can be shared. Looks like Tabs. */
export function LinkTabs({ label, tabs }: { label: string; tabs: { href: string; label: ReactNode; current: boolean }[] }) {
  return (
    <nav className={styles.tabs} aria-label={label}>
      {tabs.map((t) => (
        <Link key={t.href} href={t.href} className={styles.tab} aria-current={t.current ? "page" : undefined} data-state={t.current ? "active" : "inactive"}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
