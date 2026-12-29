/**
 * lib/checker.ts
 *
 * Pure(ish) network probing for a single monitor URL. This is the only
 * function in the core lib that touches the network - everything it
 * returns is a plain, serializable CheckOutcome + timing so the rest of
 * the app (incident detection, SLA math) can stay pure and unit-tested
 * without a live connection.
 *
 * Author: Hanaan Mir
 */

import type { CheckOutcome } from "./types";

/** Result of a single runCheck() call, before it is persisted. */
export interface RawCheckResult {
  outcome: CheckOutcome;
  isUp: boolean;
  httpStatus: number | null;
  latencyMs: number;
  errorMessage: string | null;
}

export interface RunCheckOptions {
  /** Abort the request after this many milliseconds. Default 10s. */
  timeoutMs?: number;
  /** HTTP method to use. Default GET. HEAD is cheaper if a server supports it. */
  method?: "GET" | "HEAD";
}

const DEFAULT_TIMEOUT_MS = 10_000;

/** OpenSSL/Node codes for a certificate that could not be trusted. */
const CERT_ERROR_CODES = new Set([
  "CERT_HAS_EXPIRED",
  "CERT_NOT_YET_VALID",
  "CERT_REVOKED",
  "DEPTH_ZERO_SELF_SIGNED_CERT",
  "SELF_SIGNED_CERT_IN_CHAIN",
  "UNABLE_TO_GET_ISSUER_CERT",
  "UNABLE_TO_GET_ISSUER_CERT_LOCALLY",
  "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
]);

/**
 * Classifies a caught fetch error into one of our CheckOutcome buckets.
 * Node's undici (which backs global fetch) surfaces DNS failures,
 * connection refusals, and aborts with distinguishable error codes on
 * `cause`, so we inspect that rather than guessing from message text
 * alone (message text is kept only as a human-readable fallback).
 */
function classifyError(err: unknown, timedOut: boolean): { outcome: CheckOutcome; message: string } {
  if (timedOut) {
    return { outcome: "timeout", message: "Request timed out" };
  }

  if (err instanceof Error) {
    const cause = (err as Error & { cause?: unknown }).cause;
    const code =
      cause && typeof cause === "object" && "code" in cause
        ? String((cause as { code?: unknown }).code)
        : undefined;

    if (code === "ENOTFOUND" || code === "EAI_AGAIN") {
      return { outcome: "dns_error", message: `DNS lookup failed (${code})` };
    }
    if (code === "ECONNREFUSED") {
      return { outcome: "connection_refused", message: "Connection refused" };
    }
    if (code && (CERT_ERROR_CODES.has(code) || code.startsWith("ERR_TLS"))) {
      return { outcome: "tls_error", message: `TLS handshake failed (${code})` };
    }
    return { outcome: "unknown_error", message: err.message };
  }

  return { outcome: "unknown_error", message: "Unknown error" };
}

/**
 * Performs a real HTTP(S) request against `url` and measures latency in
 * milliseconds using a monotonic clock. Never throws - all failure
 * modes are represented in the returned RawCheckResult so callers
 * (API routes, the scheduler script, incident detection) don't need
 * try/catch of their own.
 */
export async function runCheck(url: string, options: RunCheckOptions = {}): Promise<RawCheckResult> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const method = options.method ?? "GET";

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let timedOut = false;

  const start = performance.now();
  try {
    const response = await fetch(url, {
      method,
      signal: controller.signal,
      redirect: "follow",
      // Uptime checks should never be served from a cache.
      cache: "no-store",
    });
    const latencyMs = Math.round(performance.now() - start);

    if (response.ok) {
      return {
        outcome: "success",
        isUp: true,
        httpStatus: response.status,
        latencyMs,
        errorMessage: null,
      };
    }

    return {
      outcome: "non_2xx",
      isUp: false,
      httpStatus: response.status,
      latencyMs,
      errorMessage: `Received HTTP ${response.status}`,
    };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - start);
    if (controller.signal.aborted) {
      timedOut = true;
    }
    const { outcome, message } = classifyError(err, timedOut);
    return {
      outcome,
      isUp: false,
      httpStatus: null,
      latencyMs,
      errorMessage: message,
    };
  } finally {
    clearTimeout(timer);
  }
}
