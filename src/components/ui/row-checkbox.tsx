"use client";
import { useEffect, useRef } from "react";
import styles from "./kpi.module.css";

/**
 * Picks a row of a table for a bulk action (the KPI targets list, ticket #17). No visible
 * label, so `label` names the row ("Select Leaselab"). In the heading, `indeterminate` shows
 * that some rows, not all, are picked.
 */
export function RowCheckbox({ checked, indeterminate, onCheckedChange, label, disabled }: { checked: boolean; indeterminate?: boolean; onCheckedChange: (checked: boolean) => void; label: string; disabled?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = !!indeterminate && !checked;
  }, [indeterminate, checked]);
  return <input ref={ref} type="checkbox" className={styles.check} checked={checked} disabled={disabled} aria-label={label} onChange={(e) => onCheckedChange(e.target.checked)} onClick={(e) => e.stopPropagation()} />;
}
