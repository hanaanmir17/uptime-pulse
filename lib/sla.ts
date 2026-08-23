/**
 * lib/sla.ts
 *
 * Pure uptime percentage and SLA compliance math. Operates over plain
 * CheckPoint arrays (or pre-computed downtime) so it never touches
 * Prisma or the network and is trivial to unit test with synthetic
 * data.
 *
 * Author: Hanaan Mir
 */

import type { CheckPoint, SLAPeriod, SLAReport } from "./types";

/** Milliseconds in each supported reporting window. */
const PERIOD_MS: Record<SLAPeriod, number> = {
  "24h": 24 * 60 * 60 * 1000,
  "7d": 7 * 24 * 60 * 60 * 1000,
  "30d": 30 * 24 * 60 * 60 * 1000,
};

/** Returns the [start, end] window for `period`, ending at `now`. */
export function windowForPeriod(period: SLAPeriod, now: Date = new Date()): { start: Date; end: Date } {
  return { start: new Date(now.getTime() - PERIOD_MS[period]), end: now };
}

/**
 * Simple check-count uptime percentage: what fraction of recorded
 * checks were "up". This is the most common definition for a polling
 * based monitor (as opposed to time-weighted uptime, see
 * timeWeightedUptimePct below) and is easy to reason about: 9 up
 * checks out of 10 total is 90%, regardless of how far apart they
 * were spaced.
 *
 * Returns null when there is no data at all, so callers can render
 * "no data" instead of a misleading 0% or 100%.
 */
export function uptimePctByCheckCount(points: readonly CheckPoint[]): number | null {
  if (points.length === 0) return null;
  const upCount = points.filter((p) => p.isUp).length;
  return (upCount / points.length) * 100;
}

/**
 * Time-weighted uptime: the fraction of wall-clock time within
 * [windowStart, windowEnd] during which the monitor was up, computed
 * by treating each check's status as holding until the next check (or
 * until windowEnd for the last one). This is closer to how real SLA
 * agreements are usually phrased ("99.9% of the month") than a raw
 * check-count average, especially when check intervals are irregular.
 *
 * `points` must be sorted ascending by timestamp and should already be
 * filtered to the window of interest; points exactly at or after
 * windowEnd are ignored.
 */
export function timeWeightedUptimePct(
  points: readonly CheckPoint[],
  windowStart: Date,
  windowEnd: Date
): number | null {
  const relevant = points.filter((p) => p.timestamp < windowEnd);
  if (relevant.length === 0) return null;

  const totalMs = windowEnd.getTime() - windowStart.getTime();
  if (totalMs <= 0) return null;

  let upMs = 0;
  for (let i = 0; i < relevant.length; i++) {
    const current = relevant[i];
    const segmentStart = current.timestamp < windowStart ? windowStart : current.timestamp;
    const segmentEndRaw = i + 1 < relevant.length ? relevant[i + 1].timestamp : windowEnd;
    const segmentEnd = segmentEndRaw > windowEnd ? windowEnd : segmentEndRaw;
    const segmentMs = Math.max(0, segmentEnd.getTime() - segmentStart.getTime());
    if (current.isUp) upMs += segmentMs;
  }

  return (upMs / totalMs) * 100;
}

/**
 * Total downtime, in seconds, implied by a time-weighted pass over
 * `points` within the window. Shares the same segment logic as
 * timeWeightedUptimePct so the two numbers are always consistent
 * (downtimeSec + uptime-implied-seconds == totalMs / 1000).
 */
export function downtimeSecondsInWindow(
  points: readonly CheckPoint[],
  windowStart: Date,
  windowEnd: Date
): number {
  const relevant = points.filter((p) => p.timestamp < windowEnd);
  const totalMs = Math.max(0, windowEnd.getTime() - windowStart.getTime());
  if (relevant.length === 0 || totalMs === 0) return 0;

  let downMs = 0;
  for (let i = 0; i < relevant.length; i++) {
    const current = relevant[i];
    const segmentStart = current.timestamp < windowStart ? windowStart : current.timestamp;
    const segmentEndRaw = i + 1 < relevant.length ? relevant[i + 1].timestamp : windowEnd;
    const segmentEnd = segmentEndRaw > windowEnd ? windowEnd : segmentEndRaw;
    const segmentMs = Math.max(0, segmentEnd.getTime() - segmentStart.getTime());
    if (!current.isUp) downMs += segmentMs;
  }
  return Math.round(downMs / 1000);
}

/**
 * How many seconds of downtime a `targetPct` SLA allows over a window
 * of `windowMs` milliseconds. E.g. 99.9% over 30 days allows roughly
 * 43m 12s.
 */
export function allowedDowntimeSeconds(targetPct: number, windowMs: number): number {
  const allowedFraction = (100 - targetPct) / 100;
  return Math.round((windowMs * allowedFraction) / 1000);
}

/**
 * A monitor that was only just created has no data for most of a 24h
 * (or 7d/30d) window. Treating that pre-monitoring gap as "down" would
 * make every brand new monitor report a near-0% uptime, which is
 * misleading rather than informative. Instead, uptime is measured only
 * across the span that was actually monitored: from the later of
 * (window start, first recorded check) through window end. Returns
 * `start` unchanged when there's no data before it worth trimming.
 */
export function effectiveWindowStart(points: readonly CheckPoint[], start: Date, end: Date): Date {
  const relevant = points.filter((p) => p.timestamp < end);
  if (relevant.length === 0) return start;
  const earliest = relevant.reduce((min, p) => (p.timestamp < min ? p.timestamp : min), relevant[0].timestamp);
  return earliest > start ? earliest : start;
}

/**
 * Computes a full SLAReport for a monitor over `period`, given its raw
 * check points and its configured target percentage. `points` should
 * be all known checks for the monitor (any outside the window are
 * ignored); order does not matter, this function filters and does not
 * rely on time-weighting sort order beyond what timeWeightedUptimePct
 * itself requires (so we sort defensively here).
 */
export function computeSLAReport(
  monitorId: string,
  points: readonly CheckPoint[],
  period: SLAPeriod,
  targetPct: number,
  now: Date = new Date()
): SLAReport {
  const { start, end } = windowForPeriod(period, now);
  const sorted = [...points].sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
  const inWindow = sorted.filter((p) => p.timestamp >= start && p.timestamp <= end);

  // Measure uptime only across the span this monitor actually has data
  // for within the window - see effectiveWindowStart() above.
  const monitoredStart = effectiveWindowStart(sorted, start, end);
  const actualPct = timeWeightedUptimePct(sorted, monitoredStart, end);
  const totalMs = end.getTime() - start.getTime();

  return {
    monitorId,
    period,
    windowStart: start.toISOString(),
    windowEnd: end.toISOString(),
    targetPct,
    actualPct: actualPct ?? 100,
    isCompliant: (actualPct ?? 100) >= targetPct,
    totalChecks: inWindow.length,
    upChecks: inWindow.filter((p) => p.isUp).length,
    downChecks: inWindow.filter((p) => !p.isUp).length,
    downtimeSec: downtimeSecondsInWindow(sorted, monitoredStart, end),
    allowedDowntimeSec: allowedDowntimeSeconds(targetPct, totalMs),
  };
}
