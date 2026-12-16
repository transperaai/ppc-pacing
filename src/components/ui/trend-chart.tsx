"use client";
import { useMemo, useState } from "react";
import { cx } from "./cx";
import type { Status } from "./display";
import styles from "./trend-chart.module.css";

export type TrendPoint = { date: string; plan: number; spent: number | null; forecast: number | null };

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
};

const W = 760;
const H = 280;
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
export function TrendChart({ points, budget, today, status, markers = [], label }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const top = useMemo(() => niceMax(Math.max(budget, ...points.map((p) => Math.max(p.plan, p.spent ?? 0, p.forecast ?? 0))) * 1.05), [points, budget]);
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

  return (
    <div className={styles.wrap}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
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
        </div>
      )}
      <table className="sr-only">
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
    </div>
  );
}

/** The chart's legend: Plan, Spend, Forecast, drawn as their lines. */
export function TrendLegend({ status }: { status: Status }) {
  return (
    <span className={styles.legend}>
      <span><i className={styles.keyPlan} aria-hidden="true" />Plan</span>
      <span><i className={cx(styles.keySpent, styles[status])} aria-hidden="true" />Spend</span>
      <span><i className={cx(styles.keyForecast, styles[status])} aria-hidden="true" />Forecast</span>
    </span>
  );
}
