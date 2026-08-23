/**
 * Unit tests for the pure SSL expiry math in lib/ssl.ts. The actual
 * TLS handshake (getSSLCertInfo) is exercised separately in
 * tests/checker.network.test.ts since it requires a real connection.
 *
 * Author: Hanaan Mir
 */

import { describe, expect, it } from "vitest";
import { daysUntilExpiry, hostAndPortFromUrl, isExpiringSoon } from "../lib/ssl";

describe("daysUntilExpiry", () => {
  it("computes whole days remaining", () => {
    const now = new Date("2026-01-01T00:00:00Z");
    const validTo = new Date("2026-01-15T00:00:00Z");
    expect(daysUntilExpiry(validTo, now)).toBe(14);
  });

  it("rounds up a partial day so it doesn't read as already expired", () => {
    const now = new Date("2026-01-01T00:00:00Z");
    const validTo = new Date("2026-01-01T23:00:00Z"); // 23 hours away
    expect(daysUntilExpiry(validTo, now)).toBe(1);
  });

  it("returns a negative number for an already-expired cert", () => {
    const now = new Date("2026-01-15T00:00:00Z");
    const validTo = new Date("2026-01-01T00:00:00Z");
    expect(daysUntilExpiry(validTo, now)).toBeLessThan(0);
  });

  it("is 0 for a cert expiring at exactly this instant", () => {
    const now = new Date("2026-01-01T00:00:00Z");
    expect(daysUntilExpiry(now, now)).toBe(0);
  });
});

describe("isExpiringSoon", () => {
  it("warns when days left is at or below the threshold", () => {
    expect(isExpiringSoon(14, 14)).toBe(true);
    expect(isExpiringSoon(5, 14)).toBe(true);
  });

  it("does not warn when there's plenty of time left", () => {
    expect(isExpiringSoon(90, 14)).toBe(false);
  });

  it("warns on an already-expired cert (negative days left)", () => {
    expect(isExpiringSoon(-1, 14)).toBe(true);
  });
});

describe("hostAndPortFromUrl", () => {
  it("extracts host and default port 443 for https", () => {
    expect(hostAndPortFromUrl("https://example.com/path")).toEqual({ hostname: "example.com", port: 443 });
  });

  it("extracts an explicit port when present", () => {
    expect(hostAndPortFromUrl("https://example.com:8443/")).toEqual({ hostname: "example.com", port: 8443 });
  });

  it("returns null for plain http urls (no TLS to inspect)", () => {
    expect(hostAndPortFromUrl("http://example.com")).toBeNull();
  });

  it("returns null for an unparseable url", () => {
    expect(hostAndPortFromUrl("not a url")).toBeNull();
  });
});
