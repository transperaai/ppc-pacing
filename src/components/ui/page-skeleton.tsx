import styles from "./page-skeleton.module.css";
import { Skeleton } from "./display";

/**
 * A page's outline while its figures load: the header, then (for a client) four tiles and the
 * tab bar, then a table's rows. Shown the instant a link is clicked, so a click always changes
 * the screen at once (speed, 17 Dec). Screen readers hear "Loading".
 */
export function PageSkeleton({ variant = "list", rows = 6 }: { variant?: "list" | "client"; rows?: number }) {
  return (
    <div className={styles.page} role="status" aria-live="polite" aria-label="Loading">
      <div className={styles.head}>
        <Skeleton width={120} height={12} />
        <Skeleton width="min(420px, 70%)" height={30} />
        <Skeleton width={200} height={14} />
      </div>
      {variant === "client" && (
        <>
          <div className={styles.tiles}>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className={styles.tile}>
                <Skeleton width={90} height={12} />
                <Skeleton width={130} height={26} />
                <Skeleton width={150} height={12} />
              </div>
            ))}
          </div>
          <div className={styles.tabs}>
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} width={84} height={16} />
            ))}
          </div>
        </>
      )}
      <div className={styles.card}>
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className={styles.row}>
            <Skeleton width={i % 2 ? "60%" : "75%"} height={14} />
            <Skeleton width="70%" height={14} />
            <Skeleton width={80} height={22} radius="var(--radius-pill)" />
            <Skeleton width="50%" height={14} />
          </div>
        ))}
      </div>
    </div>
  );
}
