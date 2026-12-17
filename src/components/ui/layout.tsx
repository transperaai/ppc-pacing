import Link from "next/link";
import type { InputHTMLAttributes, ReactNode } from "react";
import { Search } from "lucide-react";
import { cx } from "./cx";
import styles from "./layout.module.css";
import tabStyles from "./overlay.module.css";

/**
 * A row of controls above a list: filters on the left, then the count, search and the
 * main action on the right (the prototype's list toolbar). `inset` puts it inside a card,
 * above its table, with a hairline under it.
 */
export function Toolbar({ start, end, inset, className }: { start?: ReactNode; end?: ReactNode; inset?: boolean; className?: string }) {
  return (
    <div className={cx(styles.toolbar, inset && styles.toolbarInset, className)}>
      <div className={styles.toolbarStart}>{start}</div>
      {end && <div className={styles.toolbarEnd}>{end}</div>}
    </div>
  );
}

/** The quiet count beside a toolbar's search, such as "8 clients". */
export function Count({ children }: { children: ReactNode }) {
  return <span className={styles.count}>{children}</span>;
}

type SegItem = { label: ReactNode; current: boolean; href?: string; onSelect?: () => void; disabled?: boolean; title?: string };

/**
 * A small switch between two to five views of the same list, such as Mine / All AMs or
 * Pacing / Budgets. Links when each option has an href (kept in the address), buttons otherwise.
 */
export function Segmented({ label, items }: { label: string; items: SegItem[] }) {
  return (
    <div className={styles.seg} role="group" aria-label={label}>
      {items.map((it, i) =>
        it.disabled ? (
          <span key={i} className={styles.segItem} aria-disabled="true" title={it.title} data-disabled>
            {it.label}
          </span>
        ) : it.href !== undefined ? (
          <Link key={i} href={it.href} className={styles.segItem} aria-current={it.current ? "true" : undefined} data-on={it.current || undefined}>
            {it.label}
          </Link>
        ) : (
          <button key={i} type="button" className={styles.segItem} aria-pressed={it.current} data-on={it.current || undefined} onClick={it.onSelect} title={it.title}>
            {it.label}
          </button>
        ),
      )}
    </div>
  );
}

/** A search box with its magnifier. Give it a name to submit with a GET form, or value/onChange to filter as you type. */
export function SearchField({ className, size = "md", ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, "size" | "type"> & { size?: "sm" | "md" }) {
  return (
    <span className={cx(styles.search, size === "sm" && styles.searchSm, className)}>
      <Search size={16} aria-hidden="true" className={styles.searchIcon} />
      <input type="search" className={styles.searchInput} {...rest} />
    </span>
  );
}

type NavItem = { href: string; label: ReactNode; icon?: ReactNode; count?: number; current: boolean };

/**
 * A settings-style page split: a list of sections on the left and the chosen section on the
 * right. Each section is a link, so the choice survives a reload. `groups` are separated by a rule.
 * `top` sits above the list (Settings' "Find a setting"); `foot` below it (Settings' "Only changed").
 */
export function SectionNav({ label, groups, top, foot, children }: { label: string; groups: NavItem[][]; top?: ReactNode; foot?: ReactNode; children: ReactNode }) {
  return (
    <div className={styles.split}>
      <nav className={styles.nav} aria-label={label}>
        {top}
        {groups.map((items, gi) => (
          <div key={gi} className={cx(styles.navGroup, gi > 0 && styles.navGroupRule)}>
            {items.map((it) => (
              <Link key={it.href} href={it.href} className={styles.navItem} aria-current={it.current ? "page" : undefined}>
                {it.icon && <span className={styles.navIcon} aria-hidden="true">{it.icon}</span>}
                <span className={styles.navLabel}>{it.label}</span>
                {it.count ? <span className={styles.navCount}>{it.count}</span> : null}
              </Link>
            ))}
          </div>
        ))}
        {foot && <div className={styles.navFoot}>{foot}</div>}
      </nav>
      <div className={styles.splitMain}>{children}</div>
    </div>
  );
}

/** A count beside a tab or heading label, such as "All 20" on the Change log tabs. */
export function TabCount({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "warn" }) {
  return <span className={cx(styles.tabCount, tone === "warn" && styles.tabCountWarn)}>{children}</span>;
}

type TabItem = { label: ReactNode; current: boolean; onSelect?: () => void; disabled?: boolean; title?: string };

/**
 * Tabs that filter the list under them without leaving the page, such as the board's
 * All / Critical / Over / Under / On track. Looks like Tabs. A `disabled` tab is shown but
 * can't be picked yet (its title says why).
 */
export function ButtonTabs({ label, items, end }: { label: string; items: TabItem[]; end?: ReactNode }) {
  return (
    <div className={tabStyles.tabs} role="tablist" aria-label={label}>
      {items.map((it, i) => (
        <button
          key={i}
          type="button"
          role="tab"
          aria-selected={it.current}
          disabled={it.disabled}
          title={it.title}
          className={cx(tabStyles.tab, styles.buttonTab)}
          data-state={it.current ? "active" : "inactive"}
          onClick={it.onSelect}
        >
          {it.label}
        </button>
      ))}
      {end && <div className={styles.tabsEnd}>{end}</div>}
    </div>
  );
}

type Choice = { key: string; title: ReactNode; sub?: ReactNode; icon?: ReactNode; current: boolean; onSelect: () => void; disabled?: boolean; note?: ReactNode };

/** Two or three big choices that start a task, side by side (the Flight planner's "What do you want to do?"). Icon, title and a short line each. */
export function ChoiceCards({ label, items }: { label: string; items: Choice[] }) {
  return (
    <div className={styles.choices} role="group" aria-label={label}>
      {items.map((it) => (
        <button key={it.key} type="button" className={styles.choice} aria-pressed={it.current} data-on={it.current || undefined} disabled={it.disabled} onClick={it.onSelect}>
          {it.icon && <span className={styles.choiceIcon}>{it.icon}</span>}
          <span className={styles.choiceTitle}>{it.title}</span>
          {it.sub && <span className={styles.choiceSub}>{it.sub}</span>}
          {it.note && <span className={styles.choiceSub}>{it.note}</span>}
        </button>
      ))}
    </div>
  );
}
