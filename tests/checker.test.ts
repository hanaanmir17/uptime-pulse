/**
 * Unit tests for lib/checker.ts's result classification. These stub
 * out global fetch so every failure mode (timeout, DNS failure,
 * connection refused, TLS error, non-2xx) can be exercised
 * deterministically and offline. The one test that hits a real
 * network endpoint lives in tests/checker.network.test.ts.
 *
 * Author: Hanaan Mir
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { runCheck } from "../lib/checker";

function mockFetchOnce(impl: () => Promise<Response>) {
  vi.stubGlobal("fetch", vi.fn(impl));
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("runCheck - classification", () => {
  it("classifies a 200 response as success/up", async () => {
    mockFetchOnce(async () => new Response("ok", { status: 200 }));
    const result = await runCheck("https://example.com");
    expect(result.outcome).toBe("success");
    expect(result.isUp).toBe(true);
    expect(result.httpStatus).toBe(200);
    expect(result.errorMessage).toBeNull();
    expect(result.latencyMs).toBeGreaterThanOrEqual(0);
  });

  it("classifies a 500 response as non_2xx/down", async () => {
    mockFetchOnce(async () => new Response("error", { status: 500 }));
    const result = await runCheck("https://example.com");
    expect(result.outcome).toBe("non_2xx");
    expect(result.isUp).toBe(false);
    expect(result.httpStatus).toBe(500);
  });

  it("classifies a 404 response as non_2xx/down", async () => {
    mockFetchOnce(async () => new Response("not found", { status: 404 }));
    const result = await runCheck("https://example.com");
    expect(result.outcome).toBe("non_2xx");
    expect(result.isUp).toBe(false);
    expect(result.httpStatus).toBe(404);
  });

  it("treats a redirect that resolves to 2xx as success", async () => {
    mockFetchOnce(async () => new Response(null, { status: 204 }));
    const result = await runCheck("https://example.com");
    expect(result.outcome).toBe("success");
    expect(result.isUp).toBe(true);
  });

  it("classifies an aborted request as a timeout", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            const err = new Error("This operation was aborted");
            err.name = "AbortError";
            reject(err);
          });
        });
      })
    );
    const result = await runCheck("https://example.com", { timeoutMs: 20 });
    expect(result.outcome).toBe("timeout");
    expect(result.isUp).toBe(false);
    expect(result.httpStatus).toBeNull();
  });

  it("classifies ENOTFOUND as a dns_error", async () => {
    mockFetchOnce(async () => {
      const err = new Error("fetch failed");
      (err as Error & { cause?: unknown }).cause = { code: "ENOTFOUND" };
      throw err;
    });
    const result = await runCheck("https://this-domain-does-not-exist.invalid");
    expect(result.outcome).toBe("dns_error");
    expect(result.isUp).toBe(false);
  });

  it("classifies ECONNREFUSED as connection_refused", async () => {
    mockFetchOnce(async () => {
      const err = new Error("fetch failed");
      (err as Error & { cause?: unknown }).cause = { code: "ECONNREFUSED" };
      throw err;
    });
    const result = await runCheck("http://localhost:1");
    expect(result.outcome).toBe("connection_refused");
    expect(result.isUp).toBe(false);
  });

  it("classifies a TLS handshake failure as tls_error", async () => {
    mockFetchOnce(async () => {
      const err = new Error("fetch failed");
      (err as Error & { cause?: unknown }).cause = { code: "DEPTH_ZERO_SELF_SIGNED_CERT" };
      throw err;
    });
    const result = await runCheck("https://self-signed.example");
    expect(result.outcome).toBe("tls_error");
    expect(result.isUp).toBe(false);
  });

  it.each([
    "SELF_SIGNED_CERT_IN_CHAIN",
    "UNABLE_TO_GET_ISSUER_CERT_LOCALLY",
    "UNABLE_TO_GET_ISSUER_CERT",
    "CERT_NOT_YET_VALID",
    "CERT_REVOKED",
  ])("classifies %s as tls_error", async (code) => {
    mockFetchOnce(async () => {
      throw Object.assign(new Error("fetch failed"), { cause: { code } });
    });
    const result = await runCheck("https://bad-cert.example");
    expect(result.outcome).toBe("tls_error");
    expect(result.errorMessage).toContain(code);
  });

  it("falls back to unknown_error for an unrecognized failure", async () => {
    mockFetchOnce(async () => {
      throw new Error("something unexpected happened");
    });
    const result = await runCheck("https://example.com");
    expect(result.outcome).toBe("unknown_error");
    expect(result.isUp).toBe(false);
    expect(result.errorMessage).toContain("something unexpected");
  });
});
