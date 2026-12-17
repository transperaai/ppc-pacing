import type { CSSProperties, HTMLAttributes, ReactNode } from "react";
import { CircleAlert, CircleCheck, Info, ChevronRight, TriangleAlert } from "lucide-react";
import { cx } from "./cx";
import styles from "./display.module.css";
import { Tooltip } from "./overlay";

/**
 * Status colours. Red ("critical") means money is at risk and someone must act today; amber
 * ("over") is a warning to look at this week; blue or grey is information. "critical-strong"
 * is a filled, deeper red for the few things that are red by design (budget mismatch).
 * Alerts get theirs from alertTone in @/lib/alert-level, never picked by hand.
 */
export type Status = "critical-strong" | "critical" | "over" | "under" | "on-track" | "neutral" | "brand";

const STATUS_CLASS: Record<Status, string> = {
  "critical-strong": styles.criticalStrong,
  critical: styles.critical,
  over: styles.over,
  under: styles.under,
  "on-track": styles.onTrack,
  neutral: styles.neutral,
  brand: styles.brand,
};

/**
 * A short status word on a tint. The dot plus the word mean it never relies on colour alone.
 * "critical-strong" is filled with the deeper red, for the one alert that must stand out
 * among other critical pills (Budget mismatch).
 */
export function Pill({ status = "neutral", dot = true, children }: { status?: Status; dot?: boolean; children: ReactNode }) {
  return (
    <span className={cx(styles.pill, STATUS_CLASS[status])}>
      {dot && <span className={styles.dot} aria-hidden="true" />}
      {children}
    </span>
  );
}

/** A status colour dot on its own, beside a word that names the status (status tabs, the trend chart's channel tabs). Never the only cue. */
export function StatusDot({ status = "neutral" }: { status?: Status }) {
  return <span className={cx(styles.statusDot, STATUS_CLASS[status])} aria-hidden="true" />;
}

/** A neutral label with an optional icon, such as a channel and its budget. `warn` marks something that needs setting up. Not a status: use `Pill` for that. */
export function Tag({ icon, tone = "neutral", title, children }: { icon?: ReactNode; tone?: "neutral" | "warn" | "winner"; title?: string; children: ReactNode }) {
  return (
    <span className={cx(styles.tag, icon !== undefined && styles.tagIcon, tone === "warn" && styles.tagWarn, tone === "winner" && styles.tagWinner)} title={title}>
      {icon}
      {children}
    </span>
  );
}

/**
 * Stands in for a figure or control that a later ticket builds, so the screen keeps the
 * prototype's layout without faking the data. Dashed and muted so it never reads as real.
 * `title` says which ticket brings it.
 */
export function Pending({ children, title }: { children: ReactNode; title: string }) {
  return (
    <span className={styles.pending} title={title} aria-label={`${typeof children === "string" ? children : ""} (${title})`.trim()}>
      {children}
    </span>
  );
}

const SERIES = 8;

/**
 * How one total divides into parts (the client page's budget split): one bar with a series
 * colour per part, in the order given (never cycled past eight), and a legend that names each
 * part with its amount and share. Hovering a segment names it too. Parts are not statuses, so
 * the series colours, not the pacing colours. Pass the parts in a fixed order (the client
 * page uses the channel order), so neighbours keep their checked colour-blind separation.
 */
export function SplitBar({ label, parts, total }: { label: string; parts: { key: string; label: ReactNode; amount: number; note: ReactNode; tip?: ReactNode }[]; total: number }) {
  const colour = (i: number) => `var(--series-${Math.min(i, SERIES - 1) + 1})`;
  return (
    <div className={styles.split}>
      <div className={styles.splitBar} role="img" aria-label={label}>
        {parts.map((p, i) => (
          <Tooltip key={p.key} content={p.tip ?? <>{p.label} · {p.note}</>}>
            <span className={styles.splitSeg} style={{ flex: Math.max(p.amount, 0) / (total || 1), background: colour(i) }} />
          </Tooltip>
        ))}
      </div>
      <div className={styles.splitLegend}>
        {parts.map((p, i) => (
          <span key={p.key} className={styles.splitItem}>
            <i style={{ background: colour(i) }} aria-hidden="true" />
            <span className={styles.splitLabel}>{p.label}</span>
            <span className={styles.splitNote}>{p.note}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/** A count on coral, for things waiting on someone (nav items, tabs). */
export function Badge({ children, label }: { children: ReactNode; label?: string }) {
  return <span className={styles.badge} aria-label={label}>{children}</span>;
}

/**
 * One KPI against its target. `change` is the percentage vs target; `good` says which way is
 * better; `against` says what it's compared with ("vs target", "vs 4-wk avg"). `title` explains it on hover.
 */
export function KpiChip({ name, value, change, good, alert, against, title }: { name: string; value: string; change?: string; good?: boolean; alert?: boolean; against?: string; title?: string }) {
  return (
    <span className={cx(styles.kpi, alert && styles.kpiAlert)} title={title}>
      {name} <strong>{value}</strong>
      {change && <span className={good ? styles.good : styles.bad}>{change}</span>}
      {against && <span className={styles.kpiAgainst}>{against}</span>}
    </span>
  );
}

type CardProps = Omit<HTMLAttributes<HTMLElement>, "title"> & { title?: ReactNode; description?: ReactNode; actions?: ReactNode; padded?: boolean; as?: "section" | "div" };

/** White surface on the ivory canvas. Most content sits in one. */
export function Card({ title, description, actions, padded = true, as: Tag = "section", className, children, ...rest }: CardProps) {
  return (
    <Tag className={cx(styles.card, padded && styles.cardPad, className)} {...rest}>
      {(title || actions) && (
        <div className={cx(styles.cardHead, !padded && styles.cardHeadPad)}>
          <div>
            {title && <h2 className={styles.cardTitle}>{title}</h2>}
            {description && <p className={styles.cardSub}>{description}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </Tag>
  );
}

/**
 * A card that starts closed and opens on click, for things kept for the record but out of
 * the way, such as the "Not active" list. Built on <details>, so it works without script.
 * With `flush` it sits at the foot of another card instead.
 */
export function Collapsible({ title, count, description, flush, children }: { title: ReactNode; count?: number; description?: ReactNode; flush?: boolean; children: ReactNode }) {
  // flush: the last part of a card (such as Team's "Deactivated" list), not a card of its own.
  return (
    <details className={cx(flush ? styles.collapsibleFlush : styles.card, styles.collapsible)}>
      <summary className={styles.collapsibleHead}>
        <ChevronRight size={16} className={styles.collapsibleChevron} aria-hidden />
        <span className={styles.cardTitle}>{title}</span>
        {count !== undefined && <span className={styles.collapsibleCount}>{count}</span>}
      </summary>
      {description && <p className={cx(styles.cardSub, styles.collapsibleSub)}>{description}</p>}
      {children}
    </details>
  );
}

const DOT: Partial<Record<Status, string>> = { "critical-strong": "var(--critical-strong)", critical: "var(--critical)", over: "var(--over)", under: "var(--under)", "on-track": "var(--on-track)" };

type TileProps = { label: string; value: ReactNode; note?: ReactNode; status?: Status; selected?: boolean; onSelect?: () => void; style?: CSSProperties };

/** A headline number. With onSelect it becomes a filter button (pacing board status tiles). */
export function StatTile({ label, value, note, status, selected, onSelect, style }: TileProps) {
  const body = (
    <>
      <span className={styles.tileLabel}>
        {status && DOT[status] && <span className={styles.tileDot} style={{ background: DOT[status] }} aria-hidden="true" />}
        {label}
      </span>
      <span className={styles.tileValue}>{value}</span>
      {note && <span className={styles.tileNote}>{note}</span>}
    </>
  );
  if (!onSelect) return <div className={cx(styles.tile, "ap-enter")} style={style}>{body}</div>;
  return (
    <button type="button" className={cx(styles.tile, selected && styles.tileOn, "ap-enter")} aria-pressed={selected} onClick={onSelect} style={style}>
      {body}
    </button>
  );
}

/** Placeholder while data loads. Match the size of what will replace it. */
export function Skeleton({ width = "100%", height = 12, radius }: { width?: number | string; height?: number | string; radius?: string }) {
  return <span className={styles.skeleton} style={{ width, height, borderRadius: radius }} aria-hidden="true" />;
}

/** What a screen shows with nothing in it: what will appear and how it gets there. */
export function EmptyState({ icon, title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className={cx(styles.empty, "ap-enter")}>
      {icon && <div className={styles.emptyIcon} aria-hidden="true">{icon}</div>}
      <h2 className={styles.emptyTitle}>{title}</h2>
      {children && <p className={styles.emptyText}>{children}</p>}
      {action && <div className={styles.emptyAction}>{action}</div>}
    </div>
  );
}

const NOTICE = {
  info: [styles.noticeInfo, Info],
  warn: [styles.noticeWarn, TriangleAlert],
  critical: [styles.noticeCritical, CircleAlert],
  "critical-strong": [styles.noticeCriticalStrong, CircleAlert],
  success: [styles.noticeSuccess, CircleCheck],
  neutral: [styles.noticeNeutral, Info],
} as const;

/** An inline message in the flow of the page (not a toast). warn is amber (look this week); critical is red (act today); critical-strong only for budget mismatch. */
export function Notice({ tone = "info", children, role }: { tone?: keyof typeof NOTICE; children: ReactNode; role?: "alert" | "status" }) {
  const [cls, Icon] = NOTICE[tone];
  return (
    <div className={cx(styles.notice, cls)} role={role}>
      <Icon size={16} aria-hidden="true" />
      <div>{children}</div>
    </div>
  );
}

export function initials(name: string) {
  const parts = name.replace(/@.*/, "").split(/[\s._()-]+/).filter((w) => /^\p{L}/u.test(w));
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}

export function Avatar({ name, size = 32 }: { name: string; size?: number }) {
  return (
    <span className={styles.avatar} style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }} aria-hidden="true">
      {initials(name)}
    </span>
  );
}

const FILL: Record<Status, string> = {
  "critical-strong": styles.fillCriticalStrong,
  critical: styles.fillCritical,
  over: styles.fillOver,
  under: styles.fillUnder,
  "on-track": styles.fillOnTrack,
  neutral: styles.fillNeutral,
  brand: styles.fillNeutral,
};

type ProgressProps = { value: number; max: number; plan?: number; planLabel?: string; status?: Status; label: string };

/**
 * The big pacing bar: spend against budget, with a marker for where spend should be today.
 * Used on the client page, one per channel. Never squeeze it into a table cell.
 */
export function ProgressBar({ value, max, plan, planLabel, status = "on-track", label }: ProgressProps) {
  const pct = (n: number) => Math.max(0, Math.min(100, max > 0 ? (n / max) * 100 : 0));
  return (
    <div className={styles.progress}>
      {plan !== undefined && planLabel && (
        <div className={styles.progressMarkerLabel} aria-hidden="true">
          <span style={{ left: `${pct(plan)}%` }}>{planLabel}</span>
        </div>
      )}
      <div className={styles.track} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}>
        <div className={cx(styles.fill, FILL[status])} style={{ width: `${Math.max(pct(value), 1)}%` }} />
        {plan !== undefined && <div className={styles.marker} style={{ left: `${pct(plan)}%` }} />}
      </div>
    </div>
  );
}

/** Label and value pairs, such as the details of one change. Labels muted on the left, values on the right. */
export function DetailList({ items }: { items: { label: ReactNode; value: ReactNode }[] }) {
  return (
    <dl className={styles.details}>
      {items.map((it, i) => (
        <div key={i} className={styles.detailRow}>
          <dt>{it.label}</dt>
          <dd>{it.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * One item on a short to-do list that sits in the page, such as an ad account waiting to
 * be linked (the prototype's Needs mapping rows). `warn`: something to do with a
 * suggestion ready; `info`: something to decide. Title and meta on the left, a hint
 * under them, and the actions on the right (they wrap under on phones).
 */
export function TaskRow({ tone = "warn", icon, title, meta, hint, actions }: { tone?: "warn" | "info"; icon?: ReactNode; title: ReactNode; meta?: ReactNode; hint?: ReactNode; actions?: ReactNode }) {
  return (
    <div className={cx(styles.taskRow, tone === "info" ? styles.taskRowInfo : styles.taskRowWarn)}>
      {icon && <span className={styles.taskIcon}>{icon}</span>}
      <div className={styles.taskText}>
        <span className={styles.taskTitle}>{title}</span>
        {meta && <span className={styles.taskMeta}>{meta}</span>}
        {hint && <span className={styles.taskHint}>{hint}</span>}
      </div>
      {actions && <div className={styles.taskActions}>{actions}</div>}
    </div>
  );
}
