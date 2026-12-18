"use client";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { cx } from "./cx";
import type { Status } from "./display";
import styles from "./trend-chart.module.css";

export type TrendPoint = { date: string; plan: number; spent: number | null; forecast: number | null };

/** An Extra on the trend chart: its dates, its name, and a longer line for the tooltip and legend. */
export type TrendExtra = {
  start: string;
  end: string;
  name: string;
  detail: string;
  ended?: boolean;
  /** The Extra paced on its own (Austin, 17 Dec): one point per day of the Extra, drawn in gold on the same axis. */
  points?: TrendPoint[];
  /** "On track", "Under −12%": shown in the hover figures and the key. */
  pace?: string;
};

type Props = {
  /** One point a day across the period. */
  points: TrendPoint[];
  budget: number;
  /** Today: where the "Today" line sits (spend runs to the day before). */
  today: string;
  /** Pace colour for the spend and forecast lines. */
  status: Status;
  /** Labelled moments on the spend line ("Went over pace · 4 Dec") or plan line ("Budget changed · 15 Dec"). */
  markers?: { date: string; label: string; on: "spent" | "plan" }[];
  /** What the chart shows, for screen readers ("Meta: plan, spend and forecast for December"). */
  label: string;
  /** Extras on the chart (ticket #16): each a shaded band over its dates, named in the band and in TrendLegend; ended ones greyed. */
  extras?: TrendExtra[];
};

/**
 * The chart is drawn at the width it's given and a fixed height, so its text and lines stay
 * at their real size on any screen (a viewBox scaled to the width blew it up on wide screens).
 * Until the width is measured it draws at 760.
 */
const DEFAULT_W = 760;
const CHART_H = 240;
const PHONE_H = 200;
const PAD = { top: 28, right: 16, bottom: 28, left: 52 };

const money = (n: number) => (Math.abs(n) >= 1000 ? `$${(n / 1000).toLocaleString("en-AU", { maximumFractionDigits: 1 })}k` : `$${Math.round(n).toLocaleString("en-AU")}`);
const cents = (n: number) => `$${n.toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
/** "−2.2% vs plan". */
const vsPlan = (spent: number, plan: number) => {
  const p = Math.round(((spent - plan) / plan) * 1000) / 10;
  return `${p > 0 ? "+" : p < 0 ? "−" : ""}${Math.abs(p)}% vs plan`;
};
const dayLabel = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });

/** A "nice" top for the y axis: 1, 2, 2.5 or 5 × a power of ten, at or above the highest value. */
function niceMax(v: number) {
  if (v <= 0) return 100;
  const p = 10 ** Math.floor(Math.log10(v));
  return ([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((m) => m * p >= v) ?? 10) * p;
}

/**
 * The client page's spend trend for one channel: the plan line, cumulative spend to date,
 * the forecast to the end of the period, the budget line and Today, with a crosshair and the
 * day's figures on hover. One y axis (dollars). The spend and forecast take the channel's
 * pace colour; plan and budget stay in ink, so status is never the only cue (the legend
 * and the finding above the chart say it in words). A table of the same figures sits behind
 * it for screen readers.
 */

export function TrendChart({ points, budget, today, status, markers = [], label, extras = [] }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(DEFAULT_W);
  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => setW(Math.max(280, Math.round(el.clientWidth)));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = W < 560 ? PHONE_H : CHART_H;
  const top = useMemo(() => niceMax(Math.max(budget, ...points.map((p) => Math.max(p.plan, p.spent ?? 0, p.forecast ?? 0))) * 1.05), [points, budget]);
  // Each Extra's own plan, spend and forecast, placed on the channel's days.
  const own = (l: TrendExtra) => {
    const at = new Map((l.points ?? []).map((p) => [p.date, p]));
    return points.map((p) => at.get(p.date) ?? null);
  };
  const n = points.length;
  const x = (i: number) => PAD.left + (n <= 1 ? 0 : (i / (n - 1)) * (W - PAD.left - PAD.right));
  const y = (v: number) => PAD.top + (1 - v / top) * (H - PAD.top - PAD.bottom);
  const path = (vals: (number | null)[]) =>
    vals.reduce<string>((d, v, i) => (v === null ? d : `${d}${d && vals[i - 1] !== null && vals[i - 1] !== undefined ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`), "");
  const ti = points.findIndex((p) => p.date === today);
  const ticks = [0, top / 2, top];
  const nearEnd = (i: number) => i !== n - 1 && n - 1 - i < 4;
  const xTicks = points.map((p, i) => ({ p, i })).filter(({ p, i }) => i === 0 || i === n - 1 || Number(p.date.slice(8)) % 7 === 1).filter(({ i }) => !nearEnd(i));
  const hp = hover === null ? null : points[hover];
  const last = points.at(-1);
  // Extras: a band over each one's dates, behind the lines; overlapping names stack upwards.
  const rows: string[] = [];
  const bands = extras
    .map((l) => ({ ...l, a: points.findIndex((p) => p.date === (l.start < points[0]?.date ? points[0].date : l.start)), b: points.findIndex((p) => p.date === (l.end > (last?.date ?? "") ? last?.date : l.end)) }))
    .filter((l) => l.a >= 0 && l.b >= 0)
    .map((l) => {
      let r = rows.findIndex((endDate) => endDate < l.start);
      if (r < 0) r = rows.length;
      rows[r] = l.end;
      return { ...l, row: r };
    });
  const fullH = H;
  const half = n > 1 ? (W - PAD.left - PAD.right) / (n - 1) / 2 : 0;

  return (
    <div className={styles.wrap} ref={wrapRef}>
      <svg
        viewBox={`0 0 ${W} ${fullH}`}
        width={W}
        height={fullH}
        className={styles.svg}
        role="img"
        aria-label={label}
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const px = ((e.clientX - r.left) / r.width) * W;
          const i = Math.round(((px - PAD.left) / (W - PAD.left - PAD.right)) * (n - 1));
          setHover(Math.max(0, Math.min(n - 1, i)));
        }}
      >
        {bands.map((l) => {
          const x0 = x(l.a) - half;
          const w = Math.max(x(l.b) + half - x0, 4);
          const top0 = PAD.top;
          const h = H - PAD.bottom - top0;
          const id = `band-${l.a}-${l.row}`;
          return (
            <g key={`${l.start}${l.name}`}>
              <title>{l.detail}</title>
              <rect x={x0} y={top0} width={w} height={h} className={cx(styles.band, l.ended && styles.bandEnded)} />
              <clipPath id={id}><rect x={x0} y={top0} width={w} height={h} /></clipPath>
              {/* With its own lines the Extra is named where its line ends, so the foot label would only repeat it. */}
              {!l.points?.length && <text x={x0 + 6} y={H - PAD.bottom - 8 - l.row * 16} className={cx(styles.bandText, l.ended && styles.bandTextEnded)} clipPath={`url(#${id})`}>{l.ended ? `${l.name} (ended)` : l.name}</text>}
            </g>
          );
        })}
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} className={styles.grid} />
            <text x={PAD.left - 8} y={y(t) + 4} className={styles.axis} textAnchor="end">{money(t)}</text>
          </g>
        ))}
        {xTicks.map(({ p, i }) => (
          <text key={p.date} x={x(i)} y={H - 8} className={styles.axis} textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"}>{dayLabel(p.date)}</text>
        ))}
        <line x1={PAD.left} x2={W - PAD.right} y1={y(budget)} y2={y(budget)} className={styles.budget} />
        <text x={PAD.left + 6} y={y(budget) - 6} className={styles.axis} textAnchor="start">Budget {money(budget)}</text>
        {ti >= 0 && (
          <g>
            <line x1={x(ti)} x2={x(ti)} y1={PAD.top - 8} y2={H - PAD.bottom} className={styles.today} />
            <text x={x(ti)} y={PAD.top - 12} className={styles.axis} textAnchor="middle">Today</text>
          </g>
        )}
        {bands.filter((l) => l.points?.length).map((l) => {
          const o = own(l);
          const lastOwn = [...o].reverse().find((p) => p !== null) ?? null;
          const li = lastOwn ? points.findIndex((p) => p.date === lastOwn.date) : -1;
          const end = lastOwn ? (lastOwn.forecast ?? lastOwn.spent ?? lastOwn.plan) : null;
          return (
            <g key={`own${l.start}${l.name}`} className={l.ended ? styles.ownEnded : undefined}>
              <path d={path(o.map((p) => (p ? p.plan : null)))} className={styles.ownPlan} />
              <path d={path(o.map((p) => (p ? p.forecast : null)))} className={styles.ownForecast} />
              <path d={path(o.map((p) => (p ? p.spent : null)))} className={styles.ownSpent} />
              {li >= 0 && end !== null && <text x={x(li) + 6} y={y(end) + 4} className={styles.ownLabel}>{l.ended ? `${l.name} (ended)` : l.name}</text>}
            </g>
          );
        })}
        <path d={path(points.map((p) => p.plan))} className={styles.plan} />
        <path d={path(points.map((p) => p.forecast))} className={cx(styles.forecast, styles[status])} />
        <path d={path(points.map((p) => p.spent))} className={cx(styles.spent, styles[status])} />
        {last && last.forecast !== null && (
          <g>
            <circle cx={x(n - 1)} cy={y(last.forecast)} r={4} className={cx(styles.dot, styles[status])} />
            <text x={x(n - 1) - 6} y={y(last.forecast) - 10} className={styles.label} textAnchor="end">Forecast {money(last.forecast)}</text>
          </g>
        )}
        {markers.map((m) => {
          const i = points.findIndex((p) => p.date === m.date);
          const v = i < 0 ? null : m.on === "plan" ? points[i].plan : points[i].spent;
          if (v === null) return null;
          return (
            <g key={`${m.on}${m.date}`}>
              <line x1={x(i)} x2={x(i)} y1={y(v) - 6} y2={y(v) - 26} className={styles.leader} />
              <circle cx={x(i)} cy={y(v)} r={4} className={cx(styles.ring, m.on === "spent" && styles[status])} />
              <text x={x(i)} y={y(v) - 30} className={styles.label} textAnchor={i < n / 4 ? "start" : "middle"}>{m.label}</text>
            </g>
          );
        })}
        {hp && hover !== null && (
          <g pointerEvents="none">
            <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={H - PAD.bottom} className={styles.cross} />
            {hp.spent !== null && <circle cx={x(hover)} cy={y(hp.spent)} r={4} className={cx(styles.dot, styles[status])} />}
            <circle cx={x(hover)} cy={y(hp.plan)} r={3.5} className={styles.planDot} />
          </g>
        )}
        <rect x={0} y={0} width={W} height={H} fill="transparent" />
      </svg>
      {hp && hover !== null && (
        <div className={styles.tip} style={{ left: `${(x(hover) / W) * 100}%` }} role="status">
          <strong>{dayLabel(hp.date)}</strong>
          <span>Plan {cents(hp.plan)}</span>
          {hp.spent !== null && <span>Spent {cents(hp.spent)}</span>}
          {hp.spent !== null && hp.plan > 0 && <span>{vsPlan(hp.spent, hp.plan)}</span>}
          {hp.spent === null && hp.forecast !== null && <span>Forecast {cents(hp.forecast)}</span>}
          {bands.filter((l) => hp.date >= l.start && hp.date <= l.end).map((l) => {
            const p = own(l)[hover];
            return (
              <span key={l.name} className={styles.tipOwn}>
                <span className={styles.tipExtra}>Extra: {l.name}{l.ended ? " (ended)" : l.pace ? ` · ${l.pace}` : ""}</span>
                {p && <span>Extra plan {cents(p.plan)}</span>}
                {p && p.spent !== null && <span>Extra spent {cents(p.spent)}</span>}
                {p && p.spent === null && p.forecast !== null && <span>Extra forecast {cents(p.forecast)}</span>}
              </span>
            );
          })}
        </div>
      )}
      {/* A table ignores the 1px box, so the screen-reader tables sit inside a hidden div; otherwise their rows stretch the page below the app. */}
      <div className="sr-only">
      <table>
        <caption>{label}</caption>
        <thead>
          <tr><th>Day</th><th>Plan to date</th><th>Spent to date</th><th>Forecast</th></tr>
        </thead>
        <tbody>
          {points.map((p) => (
            <tr key={p.date}><td>{dayLabel(p.date)}</td><td>{cents(p.plan)}</td><td>{p.spent === null ? "" : cents(p.spent)}</td><td>{p.forecast === null ? "" : cents(p.forecast)}</td></tr>
          ))}
        </tbody>
      </table>
      {extras.filter((l) => l.points?.length).map((l) => (
        <table key={`t${l.start}${l.name}`}>
          <caption>Extra {l.name}: its own plan, spend and forecast</caption>
          <thead>
            <tr><th>Day</th><th>Extra plan to date</th><th>Extra spent to date</th><th>Extra forecast</th></tr>
          </thead>
          <tbody>
            {l.points!.map((p) => (
              <tr key={p.date}><td>{dayLabel(p.date)}</td><td>{cents(p.plan)}</td><td>{p.spent === null ? "" : cents(p.spent)}</td><td>{p.forecast === null ? "" : cents(p.forecast)}</td></tr>
            ))}
          </tbody>
        </table>
      ))}
      </div>
    </div>
  );
}

/** The chart's legend: Plan, Spend, Forecast, drawn as their lines. */
export function TrendLegend({ status, extras = false, extraLines = false }: { status: Status; extras?: boolean; /** The Extra's own plan and spend lines are on the chart. */ extraLines?: boolean }) {
  return (
    <span className={styles.legend}>
      <span><i className={styles.keyPlan} aria-hidden="true" />Plan</span>
      <span><i className={cx(styles.keySpent, styles[status])} aria-hidden="true" />Spend</span>
      <span><i className={cx(styles.keyForecast, styles[status])} aria-hidden="true" />Forecast</span>
      {extras && <span><i className={styles.keyExtra} aria-hidden="true" />Extra dates</span>}
      {extraLines && <span><i className={styles.keyOwnPlan} aria-hidden="true" />Extra plan</span>}
      {extraLines && <span><i className={styles.keyOwnSpent} aria-hidden="true" />Extra spend</span>}
    </span>
  );
}

/** The key for the chart's Extras (ticket #16): each band's swatch with what it is (name, amount, dates, why). Sits under the chart. */
export function TrendExtrasKey({ extras }: { extras: TrendExtra[] }) {
  if (extras.length === 0) return null;
  return (
    <ul className={styles.extrasKey} aria-label="Extras on this chart">
      {extras.map((x) => (
        <li key={`${x.start}${x.name}`}>
          <i className={cx(styles.keyExtra, x.ended && styles.keyExtraEnded)} aria-hidden="true" />
          <span>{x.detail}</span>
        </li>
      ))}
    </ul>
  );
}
