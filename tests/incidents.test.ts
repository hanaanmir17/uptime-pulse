/**
 * Unit tests for the pure incident detection state machine in
 * lib/incidents.ts. No database, no network - just arrays of
 * timestamps and booleans.
 *
 * Author: Hanaan Mir
 */

import { describe, expect, it } from "vitest";
import { detectIncidents, isCurrentlyDown, nextIncidentTransition } from "../lib/incidents";
import type { CheckPoint } from "../lib/types";

function point(minutesFromEpoch: number, isUp: boolean): CheckPoint {
  return { timestamp: new Date(minutesFromEpoch * 60_000), isUp };
}

describe("detectIncidents", () => {
  it("returns no incidents for an empty sequence", () => {
    expect(detectIncidents([])).toEqual([]);
  });

  it("returns no incidents when every check is up", () => {
    const points = [point(0, true), point(1, true), point(2, true)];
    expect(detectIncidents(points)).toEqual([]);
  });

  it("detects a single up -> down -> up transition with correct duration", () => {
    const points = [point(0, true), point(1, false), point(2, false), point(5, true)];
    const incidents = detectIncidents(points);
    expect(incidents).toHaveLength(1);
    expect(incidents[0].startedAt).toEqual(new Date(1 * 60_000));
    expect(incidents[0].resolvedAt).toEqual(new Date(5 * 60_000));
    expect(incidents[0].durationSec).toBe(4 * 60);
  });

  it("handles a sequence that starts already down", () => {
    const points = [point(0, false), point(1, false), point(3, true)];
    const incidents = detectIncidents(points);
    expect(incidents).toHaveLength(1);
    expect(incidents[0].startedAt).toEqual(new Date(0));
    expect(incidents[0].resolvedAt).toEqual(new Date(3 * 60_000));
  });

  it("leaves an incident open when the monitor never recovers", () => {
    const points = [point(0, true), point(1, false), point(2, false)];
    const incidents = detectIncidents(points);
    expect(incidents).toHaveLength(1);
    expect(incidents[0].resolvedAt).toBeNull();
    expect(incidents[0].durationSec).toBeNull();
  });

  it("handles rapid flapping as multiple distinct incidents", () => {
    const points = [
      point(0, true),
      point(1, false), // incident 1 opens
      point(2, true), // incident 1 closes
      point(3, false), // incident 2 opens
      point(4, true), // incident 2 closes
      point(5, false), // incident 3 opens (stays open)
    ];
    const incidents = detectIncidents(points);
    expect(incidents).toHaveLength(3);
    expect(incidents[0].durationSec).toBe(60);
    expect(incidents[1].durationSec).toBe(60);
    expect(incidents[2].resolvedAt).toBeNull();
  });

  it("does not open a new incident for consecutive down points", () => {
    const points = [point(0, false), point(1, false), point(2, false), point(3, true)];
    const incidents = detectIncidents(points);
    expect(incidents).toHaveLength(1);
    expect(incidents[0].startedAt).toEqual(new Date(0));
  });

  it("a lone down point followed by nothing stays open with no duration", () => {
    const incidents = detectIncidents([point(0, false)]);
    expect(incidents).toEqual([{ startedAt: new Date(0), resolvedAt: null, durationSec: null, cause: null }]);
  });
});

describe("isCurrentlyDown", () => {
  it("is false for an empty sequence", () => {
    expect(isCurrentlyDown([])).toBe(false);
  });

  it("reflects only the most recent point", () => {
    expect(isCurrentlyDown([point(0, false), point(1, true)])).toBe(false);
    expect(isCurrentlyDown([point(0, true), point(1, false)])).toBe(true);
  });
});

describe("nextIncidentTransition", () => {
  it("opens an incident on the very first check if it's already down", () => {
    expect(nextIncidentTransition(null, false)).toBe("open");
  });

  it("does nothing on the very first check if it's up", () => {
    expect(nextIncidentTransition(null, true)).toBe("none");
  });

  it("opens on up -> down", () => {
    expect(nextIncidentTransition(true, false)).toBe("open");
  });

  it("closes on down -> up", () => {
    expect(nextIncidentTransition(false, true)).toBe("close");
  });

  it("does nothing on up -> up or down -> down", () => {
    expect(nextIncidentTransition(true, true)).toBe("none");
    expect(nextIncidentTransition(false, false)).toBe("none");
  });
});
