/**
 * lib/incidents.ts
 *
 * Pure incident detection. Given a chronological sequence of check
 * points (just a timestamp + up/down flag), derive the set of
 * up -> down -> up windows ("incidents"). No I/O, no Date.now() calls
 * unless a check is still ongoing (in which case the caller supplies
 * `now` explicitly so tests stay deterministic).
 *
 * Author: Hanaan Mir
 */

import type { CheckPoint, IncidentRecord } from "./types";

/**
 * Walks `points` in order and returns every incident found. `points`
 * must already be sorted ascending by timestamp - this function does
 * not sort, so callers own that invariant (the Prisma queries that
 * feed it always order by timestamp asc).
 *
 * Rules:
 *  - A run of one or more consecutive `isUp === false` points opens an
 *    incident at the timestamp of the first down point in the run.
 *  - The incident closes at the timestamp of the first `isUp === true`
 *    point that follows the run (that's the moment we *observed*
 *    recovery, which is what duration should be measured against).
 *  - If the sequence ends while still down, the incident is returned
 *    open (resolvedAt: null, durationSec: null).
 *  - An empty input, or an input that never goes down, produces no
 *    incidents.
 */
export function detectIncidents(points: readonly CheckPoint[]): IncidentRecord[] {
  const incidents: IncidentRecord[] = [];
  let openIncidentStart: Date | null = null;

  for (const point of points) {
    if (!point.isUp && openIncidentStart === null) {
      // Transition up -> down (or the very first point is already down).
      openIncidentStart = point.timestamp;
    } else if (point.isUp && openIncidentStart !== null) {
      // Transition down -> up: close the incident.
      const durationSec = Math.round((point.timestamp.getTime() - openIncidentStart.getTime()) / 1000);
      incidents.push({
        startedAt: openIncidentStart,
        resolvedAt: point.timestamp,
        durationSec,
        cause: null,
      });
      openIncidentStart = null;
    }
    // isUp === true with no open incident, or isUp === false with one
    // already open: no state transition, nothing to do.
  }

  if (openIncidentStart !== null) {
    incidents.push({
      startedAt: openIncidentStart,
      resolvedAt: null,
      durationSec: null,
      cause: null,
    });
  }

  return incidents;
}

/**
 * True if `points` (in chronological order) currently ends in a down
 * state, i.e. there is an unresolved incident right now.
 */
export function isCurrentlyDown(points: readonly CheckPoint[]): boolean {
  if (points.length === 0) return false;
  return !points[points.length - 1].isUp;
}

/**
 * Convenience used by the "record a check" API route: given the
 * previous check's up/down state and the new one, decide what to do:
 *   - "open": a new incident should be created starting at newPoint
 *   - "close": the currently-open incident should be resolved at newPoint
 *   - "none": no state transition occurred
 *
 * This mirrors detectIncidents()'s transition logic but is expressed
 * as a single-step decision so the API layer doesn't have to replay
 * full history on every write.
 */
export type IncidentTransition = "open" | "close" | "none";

export function nextIncidentTransition(previousIsUp: boolean | null, currentIsUp: boolean): IncidentTransition {
  if (previousIsUp === null) {
    // First check ever recorded for this monitor.
    return currentIsUp ? "none" : "open";
  }
  if (previousIsUp && !currentIsUp) return "open";
  if (!previousIsUp && currentIsUp) return "close";
  return "none";
}
