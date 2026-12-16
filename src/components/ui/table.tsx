import type { HTMLAttributes, TableHTMLAttributes } from "react";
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
