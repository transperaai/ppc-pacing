"use client";
import { Fragment, useEffect, useState, type ReactNode } from "react";
import { cx } from "./cx";
import { Twisty } from "./table";
import tableCss from "./table.module.css";
import styles from "./tree-table.module.css";

export type TreeColumn = { key: string; label: ReactNode; num?: boolean; title?: string };
export type TreeRow = {
  key: string;
  /** The rows nested under this one (an ad set's ads). Shown when the row is open. */
  children?: TreeRow[];
  /** One cell per column. The first is the name: it gets the indent and the twisty. */
  cells: ReactNode[];
  /** Plain-text name, for the twisty's label. */
  name: string;
  /** Starts open (a row holding a linked-to child). */
  open?: boolean;
  /** The row a link points at: outlined and scrolled to. */
  focused?: boolean;
  /** The row's id, so a link can jump to it. */
  id?: string;
};

/** Event the Campaigns tab's "Expand all" sends: detail true opens every row, false closes them. */
export const EXPAND_ALL_EVENT = "ap-expand-all";

/**
 * A table whose rows open to show the rows under them (a campaign's ad sets and their ads):
 * the names are indented one step per level with a twisty, and every other column stays
 * aligned all the way down, so figures read straight down the page. Numbers right-aligned.
 */
export function TreeTable({ label, columns, rows }: { label: string; columns: TreeColumn[]; rows: TreeRow[] }) {
  const [open, setOpen] = useState<Set<string>>(() => {
    const s = new Set<string>();
    const walk = (rs: TreeRow[]) => rs.forEach((r) => { if (r.open) s.add(r.key); if (r.children) walk(r.children); });
    walk(rows);
    return s;
  });
  useEffect(() => {
    const all = (e: Event) => {
      const next = (e as CustomEvent<boolean>).detail;
      const s = new Set<string>();
      if (next) {
        const walk = (rs: TreeRow[]) => rs.forEach((r) => { if (r.children?.length) { s.add(r.key); walk(r.children); } });
        walk(rows);
      }
      setOpen(s);
    };
    document.addEventListener(EXPAND_ALL_EVENT, all);
    return () => document.removeEventListener(EXPAND_ALL_EVENT, all);
  }, [rows]);
  const toggle = (k: string) => setOpen((o) => { const s = new Set(o); if (s.has(k)) s.delete(k); else s.add(k); return s; });

  const row = (r: TreeRow, depth: number): ReactNode => {
    const kids = r.children ?? [];
    const isOpen = open.has(r.key);
    return (
      <Fragment key={r.key}>
        <tr id={r.id} className={cx(styles.row, r.focused && styles.focused)} data-depth={depth}>
          {r.cells.map((c, i) =>
            i === 0 ? (
              <th key={i} scope="row" className={styles.name}>
                <span className={styles.nameIn} style={{ paddingInlineStart: `calc(${depth} * var(--space-6))` }}>
                  {kids.length > 0 ? <Twisty open={isOpen} label={r.name} onToggle={() => toggle(r.key)} /> : <span className={styles.spacer} aria-hidden="true" />}
                  <span className={styles.nameText}>{c}</span>
                </span>
              </th>
            ) : (
              <td key={i} className={cx(columns[i]?.num && tableCss.num)}>{c}</td>
            ),
          )}
        </tr>
        {isOpen && kids.map((k) => row(k, depth + 1))}
      </Fragment>
    );
  };

  return (
    <div className={tableCss.wrap}>
      <table className={cx(tableCss.table, styles.tree)} aria-label={label}>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} className={cx(c.num && tableCss.num)} title={c.title}>{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>{rows.map((r) => row(r, 0))}</tbody>
      </table>
    </div>
  );
}
