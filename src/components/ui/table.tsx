import type { HTMLAttributes, MouseEvent, ReactNode, TableHTMLAttributes } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronRight } from "lucide-react";
import { cx } from "./cx";
import styles from "./table.module.css";

/** A styled table in a scroll box. Put it in a Card with padded={false}. */
export function Table({ className, ...rest }: TableHTMLAttributes<HTMLTableElement>) {
  return (
    <div className={styles.wrap}>
      <table className={cx(styles.table, className)} {...rest} />
    </div>
  );
}

/** Cell helpers: tableStyles.num for numbers, .sub for a second line, .actions for a row's buttons. */
export const tableStyles = { num: styles.num, sub: styles.sub, actions: styles.actions };

export function SubText(props: HTMLAttributes<HTMLSpanElement>) {
  return <span className={styles.sub} {...props} />;
}

/** The chevron at the start of a row that opens and closes the rows under it (the board's client rows). */
export function Twisty({ open, label, onToggle }: { open: boolean; label: string; onToggle: (e: MouseEvent<HTMLButtonElement>) => void }) {
  return (
    <button type="button" className={styles.twisty} aria-expanded={open} aria-label={`${open ? "Collapse" : "Expand"} ${label}`} data-open={open || undefined} onClick={onToggle}>
      <ChevronRight size={16} aria-hidden="true" />
    </button>
  );
}

/**
 * A column heading that sorts the table. `dir` is the current direction when this column is
 * the sort, otherwise undefined. A `disabled` heading shows the arrows but can't sort yet.
 */
export function SortHeader({ children, dir, onSort, disabled, title }: { children: ReactNode; dir?: "asc" | "desc"; onSort?: () => void; disabled?: boolean; title?: string }) {
  const Icon = dir === "asc" ? ArrowUp : dir === "desc" ? ArrowDown : ArrowUpDown;
  return (
    <button type="button" className={styles.sort} onClick={onSort} disabled={disabled} title={title} data-on={dir ? true : undefined}>
      {children}
      <Icon size={12} aria-hidden="true" />
    </button>
  );
}
