import { describe, expect, it } from "vitest";
import { alertLevel, escalatedNote, noticeTone, worstTone } from "@/lib/alert-level";
import { feedLabel, STALE_AFTER_HOURS } from "@/lib/windsor-load";

// Alert colours (Austin, 17 Dec: "red alert fatigue"). Red only for act-today; warnings amber
// and escalating to red when left open; budget mismatch in the deeper, filled red.
const NOW = new Date("2026-12-17T09:00:00Z");
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString();

describe("alert levels", () => {
  it("Critical alerts are red straight away", () => {
    expect(alertLevel({ type: "critical_overspend", openedAt: hoursAgo(1) }, NOW)).toEqual({ level: "critical", escalated: false, tone: "critical" });
  });

  it("budget mismatch is the deeper, filled red", () => {
    expect(alertLevel({ type: "budget_mismatch", openedAt: hoursAgo(1) }, NOW).tone).toBe("critical-strong");
  });

  it("No data is amber on its first day and red after a day", () => {
    expect(alertLevel({ type: "no_data", openedAt: hoursAgo(23) }, NOW)).toMatchObject({ level: "warning", tone: "over", escalated: false });
    expect(alertLevel({ type: "no_data", openedAt: hoursAgo(24) }, NOW)).toMatchObject({ level: "critical", tone: "critical", escalated: true });
  });

  it("other High and Medium alerts are amber for two days, then escalate to red", () => {
    expect(alertLevel({ type: "critical_underpacing", openedAt: hoursAgo(47) }, NOW).tone).toBe("over");
    expect(alertLevel({ type: "overpacing", openedAt: hoursAgo(48) }, NOW)).toMatchObject({ tone: "critical", escalated: true });
  });

  it("Low alerts stay grey however old", () => {
    expect(alertLevel({ type: "unmapped", openedAt: hoursAgo(500) }, NOW)).toMatchObject({ level: "info", tone: "neutral" });
  });

  it("a stored severity wins over the type's default", () => {
    expect(alertLevel({ type: "kpi_breach", severity: "info", openedAt: hoursAgo(100) }, NOW).tone).toBe("neutral");
  });

  it("follows the alerts engine: escalated is red, known is grey, a reminded warning stays amber", () => {
    expect(alertLevel({ type: "overpacing", openedAt: hoursAgo(1), escalatedAt: hoursAgo(1) }, NOW)).toMatchObject({ tone: "critical", escalated: true });
    expect(alertLevel({ type: "critical_underpacing", openedAt: hoursAgo(200), status: "known" }, NOW).tone).toBe("neutral");
    expect(alertLevel({ type: "critical_underpacing", openedAt: hoursAgo(200), status: "open", reminders: 1, escalatedAt: null }, NOW).tone).toBe("over");
  });

  it("KPI alerts are amber warnings", () => {
    expect(alertLevel({ type: "kpi_cpa", severity: "warn", openedAt: hoursAgo(2) }, NOW).tone).toBe("over");
  });

  it("a count takes the colour of its loudest alert", () => {
    expect(worstTone([], NOW)).toBe("neutral");
    expect(worstTone([{ type: "unmapped", openedAt: hoursAgo(1) }, { type: "no_data", openedAt: hoursAgo(2) }], NOW)).toBe("over");
    expect(worstTone([{ type: "no_data", openedAt: hoursAgo(2) }, { type: "spend_stopped", openedAt: hoursAgo(1) }], NOW)).toBe("critical");
    expect(noticeTone("over")).toBe("warn");
  });

  it("an escalated row says how long it has been open", () => {
    expect(escalatedNote(hoursAgo(50), NOW)).toBe("Open 2 days, escalated");
  });
});

describe("Out of date figures (AC-03)", () => {
  it("are amber for their first day, then red", () => {
    const fresh = feedLabel({ state: "no_data", lastGoodAt: hoursAgo(STALE_AFTER_HOURS + 2) }, NOW);
    expect(fresh).toMatchObject({ label: "Out of date", outOfDate: true, tone: "over", escalated: false });
    const old = feedLabel({ state: "no_data", lastGoodAt: hoursAgo(STALE_AFTER_HOURS + 25) }, NOW);
    expect(old).toMatchObject({ label: "Out of date", outOfDate: true, tone: "critical", escalated: true });
  });
});
