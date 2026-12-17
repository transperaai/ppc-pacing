"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import styles from "./overlay.module.css";
import { LinkPending } from "./link-pending";

/** Tabs that are links, for a filter kept in the address so it survives a reload and can be shared. Looks like Tabs. A `disabled` tab is shown but not a link yet (its title says which ticket brings it). */
export function LinkTabs({ label, tabs }: { label: string; tabs: { href: string; label: ReactNode; current: boolean; disabled?: boolean; title?: string }[] }) {
  const router = useRouter();
  return (
    <nav className={styles.tabs} aria-label={label}>
      {tabs.map((t) =>
        t.disabled ? (
          <span key={t.href} className={styles.tab} aria-disabled="true" title={t.title} data-disabled data-state="inactive">
            {t.label}
          </span>
        ) : (
        <Link key={t.href} href={t.href} onMouseEnter={() => prefetchFull(router, t.href)} onFocus={() => prefetchFull(router, t.href)} className={styles.tab} aria-current={t.current ? "page" : undefined} data-state={t.current ? "active" : "inactive"}>
          {t.label}
          <LinkPending />
        </Link>
        ),
      )}
    </nav>
  );
}

/** Fetch a page with its figures (not just its outline) when the pointer is on its link, so the click shows it at once (speed, 17 Dec). */
export function prefetchFull(router: ReturnType<typeof useRouter>, href: string) {
  router.prefetch(href, { kind: "full" as never });
}
