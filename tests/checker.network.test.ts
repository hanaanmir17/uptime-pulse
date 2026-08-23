/**
 * Real, network-dependent end-to-end test for runCheck() and
 * getSSLCertInfo(). Everything else in this test suite is offline and
 * deterministic; this file is the deliberate exception, proving the
 * core lib actually talks to the real internet and not just to mocks.
 *
 * Skips itself (rather than failing the whole suite) if outbound
 * network access is unavailable in the environment running the tests,
 * e.g. an offline CI runner.
 *
 * Author: Hanaan Mir
 */

import { describe, expect, it } from "vitest";
import { runCheck } from "../lib/checker";
import { getSSLCertInfo } from "../lib/ssl";

const REAL_URL = "https://example.com";

let online = true;
try {
  const probe = await fetch(REAL_URL, { method: "HEAD", signal: AbortSignal.timeout(5000) });
  online = probe.ok || probe.status > 0;
} catch {
  online = false;
}

describe.skipIf(!online)("runCheck against a real endpoint (network required)", () => {
  it("successfully checks https://example.com and reports realistic latency", async () => {
    const result = await runCheck(REAL_URL);
    console.log("[network test] runCheck(https://example.com) ->", result);

    expect(result.outcome).toBe("success");
    expect(result.isUp).toBe(true);
    expect(result.httpStatus).toBeGreaterThanOrEqual(200);
    expect(result.httpStatus).toBeLessThan(300);
    expect(result.latencyMs).toBeGreaterThan(0);
    expect(result.latencyMs).toBeLessThan(10_000);
  });

  it("reports a real, currently-valid TLS certificate for example.com", async () => {
    const cert = await getSSLCertInfo("example.com");
    console.log("[network test] getSSLCertInfo(example.com) ->", cert);

    expect(cert.daysUntilExpiry).toBeGreaterThan(0);
    expect(cert.validTo.getTime()).toBeGreaterThan(Date.now());
    expect(cert.issuer.length).toBeGreaterThan(0);
  });

  it("classifies an unreachable host as down (dns_error or timeout)", async () => {
    const result = await runCheck("https://this-domain-should-not-resolve-uptime-pulse.invalid", {
      timeoutMs: 5000,
    });
    console.log("[network test] runCheck(unreachable) ->", result);

    expect(result.isUp).toBe(false);
    expect(["dns_error", "timeout", "unknown_error"]).toContain(result.outcome);
  });
});
