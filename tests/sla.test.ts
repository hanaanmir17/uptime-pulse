/**
 * Unit tests for uptime % and SLA compliance math in lib/sla.ts.
 *
 * Author: Hanaan Mir
 */

import { describe, expect, it } from "vitest";
import {
  allowedDowntimeSeconds,
  computeSLAReport,
  downtimeSecondsInWindow,
  effectiveWindowStart,
  timeWeightedUptimePct,
  uptimePctByCheckCount,
  windowForPeriod,
} from "../lib/sla";
import type { CheckPoint } from "../lib/types";

function point(minutesFromEpoch: number, isUp: boolean): CheckPoint {
  return { timestamp: new Date(minutesFromEpoch * 60_000), isUp };
}

describe("uptimePctByCheckCount", () => {
  it("returns null for no data", () => {
    expect(uptimePctByCheckCount([])).toBeNull();
  });

  it("computes a simple percentage", () => {
    const points = [point(0, true), point(1, true), point(2, false), point(3, true)];
    expect(uptimePctByCheckCount(points)).toBe(75);
  });

  it("is 0% when every check is down", () => {
    expect(uptimePctByCheckCount([point(0, false), point(1, false)])).toBe(0);
  });

  it("is 100% when every check is up", () => {
    expect(uptimePctByCheckCount([point(0, true), point(1, true)])).toBe(100);
  });
});

describe("timeWeightedUptimePct", () => {
  it("returns null when there are no points before the window ends", () => {
    const start = new Date(0);
    const end = new Date(10 * 60_000);
    expect(timeWeightedUptimePct([], start, end)).toBeNull();
  });

  it("weights by how long each state held, not just check count", () => {
    // Up for the first 9 of 10 minutes, then down for the last minute.
    const points = [point(0, true), point(9, false)];
    const pct = timeWeightedUptimePct(points, new Date(0), new Date(10 * 60_000));
    expect(pct).toBeCloseTo(90, 5);
  });

  it("is 100 when the whole window is up", () => {
    const points = [point(0, true)];
    const pct = timeWeightedUptimePct(points, new Date(0), new Date(60 * 60_000));
    expect(pct).toBe(100);
  });

  it("clamps a point that starts before the window to the window start", () => {
    const points = [point(-100, true), point(5, false)];
    const pct = timeWeightedUptimePct(points, new Date(0), new Date(10 * 60_000));
    expect(pct).toBeCloseTo(50, 5);
  });
});

describe("downtimeSecondsInWindow", () => {
  it("is 0 for an all-up window", () => {
    const points = [point(0, true)];
    expect(downtimeSecondsInWindow(points, new Date(0), new Date(60 * 60_000))).toBe(0);
  });

  it("sums downtime segments correctly", () => {
    const points = [point(0, true), point(5, false), point(8, true)];
    const downtime = downtimeSecondsInWindow(points, new Date(0), new Date(10 * 60_000));
    expect(downtime).toBe(3 * 60); // down from minute 5 to minute 8
  });
});

describe("allowedDowntimeSeconds", () => {
  it("computes the classic 99.9% / 30 days budget (~43m 12s)", () => {
    const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
    const allowed = allowedDowntimeSeconds(99.9, thirtyDaysMs);
    expect(allowed).toBe(2592); // 43m 12s
  });

  it("is 0 for a 100% target", () => {
    expect(allowedDowntimeSeconds(100, 1_000_000)).toBe(0);
  });
});

describe("windowForPeriod", () => {
  it("computes a 24h window ending at now", () => {
    const now = new Date("2026-01-15T12:00:00Z");
    const { start, end } = windowForPeriod("24h", now);
    expect(end).toEqual(now);
    expect(start).toEqual(new Date("2026-01-14T12:00:00Z"));
  });
});

describe("effectiveWindowStart", () => {
  it("keeps the nominal window start when data covers the whole window", () => {
    const start = new Date(0);
    const end = new Date(10 * 60_000);
    const points = [point(-5, true), point(2, true)];
    expect(effectiveWindowStart(points, start, end)).toEqual(start);
  });

  it("trims to the first check when a monitor is newer than the window", () => {
    // Window is 0..10 minutes, but the monitor's first check was at minute 7.
    const start = new Date(0);
    const end = new Date(10 * 60_000);
    const points = [point(7, true)];
    expect(effectiveWindowStart(points, start, end)).toEqual(new Date(7 * 60_000));
  });

  it("falls back to the nominal start when there is no data", () => {
    const start = new Date(0);
    const end = new Date(10 * 60_000);
    expect(effectiveWindowStart([], start, end)).toEqual(start);
  });
});

describe("computeSLAReport - a brand new monitor should not look non-compliant", () => {
  it("reports 100% uptime for a newly created monitor with one successful check, even in a wide window", () => {
    // Regression test: a monitor created seconds ago and checked once
    // (successfully) should not be penalized for the hours of the 24h
    // window that predate its existence.
    const now = new Date("2026-01-15T12:00:00Z");
    const points: CheckPoint[] = [{ timestamp: new Date(now.getTime() - 5000), isUp: true }];
    const report = computeSLAReport("m1", points, "24h", 99.9, now);
    expect(report.actualPct).toBe(100);
    expect(report.isCompliant).toBe(true);
    expect(report.downtimeSec).toBe(0);
  });
});

describe("computeSLAReport - pass/fail boundary conditions", () => {
  const now = new Date("2026-01-31T00:00:00Z");

  it("reports compliant when actual uptime exactly meets the target", () => {
    // A check right at the start of the window, up the whole time -> 100% >= any target.
    const points: CheckPoint[] = [{ timestamp: new Date(now.getTime() - 24 * 60 * 60 * 1000), isUp: true }];
    const report = computeSLAReport("m1", points, "24h", 99.9, now);
    expect(report.actualPct).toBe(100);
    expect(report.isCompliant).toBe(true);
  });

  it("reports non-compliant when downtime pushes actual below target", () => {
    const dayMs = 24 * 60 * 60 * 1000;
    const start = new Date(now.getTime() - dayMs);
    // Down for 2 hours out of 24 -> ~91.6% actual, well under 99.9%.
    const points: CheckPoint[] = [
      { timestamp: start, isUp: true },
      { timestamp: new Date(start.getTime() + 1 * 60 * 60 * 1000), isUp: false },
      { timestamp: new Date(start.getTime() + 3 * 60 * 60 * 1000), isUp: true },
    ];
    const report = computeSLAReport("m1", points, "24h", 99.9, now);
    expect(report.isCompliant).toBe(false);
    expect(report.actualPct).toBeLessThan(99.9);
    expect(report.downtimeSec).toBe(2 * 60 * 60);
  });

  it("treats no data in the window as fully compliant (nothing to report)", () => {
    const report = computeSLAReport("m1", [], "24h", 99.9, now);
    expect(report.actualPct).toBe(100);
    expect(report.isCompliant).toBe(true);
    expect(report.totalChecks).toBe(0);
  });

  it("is compliant exactly at the boundary (actual == target)", () => {
    // 30 day window, exactly the allowed downtime budget for 99.9%.
    const period = "30d" as const;
    const { start } = windowForPeriod(period, now);
    const windowMs = now.getTime() - start.getTime();
    const allowedMs = windowMs * ((100 - 99.9) / 100);
    const points: CheckPoint[] = [
      { timestamp: start, isUp: false },
      { timestamp: new Date(start.getTime() + allowedMs), isUp: true },
    ];
    const report = computeSLAReport("m1", points, period, 99.9, now);
    expect(report.actualPct).toBeCloseTo(99.9, 5);
    expect(report.isCompliant).toBe(true);
  });
});
