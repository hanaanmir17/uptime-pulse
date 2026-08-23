/**
 * lib/ssl.ts
 *
 * Real TLS certificate inspection via Node's `tls` module. This opens
 * an actual TLS handshake against the target host (it does not parse a
 * cert from a file, and it does not reuse Node's HTTP client) so the
 * expiry date reflects exactly what a browser would see connecting to
 * that host right now.
 *
 * Author: Hanaan Mir
 */

import { connect, type PeerCertificate } from "node:tls";
import type { SSLCertInfo } from "./types";

export interface CheckSSLOptions {
  timeoutMs?: number;
  port?: number;
}

const DEFAULT_TIMEOUT_MS = 10_000;

/**
 * Pure calculation: given "now" and a certificate's notAfter date, how
 * many whole days remain until expiry. Split out from getSSLCertInfo()
 * so it can be unit tested with fixed dates instead of a live socket.
 * Uses ceil so "23 hours from now" reports as 1 day left, not 0 - a
 * cert isn't expired until it's actually past validTo.
 */
export function daysUntilExpiry(validTo: Date, now: Date = new Date()): number {
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.ceil((validTo.getTime() - now.getTime()) / msPerDay);
}

/** True when a cert with `daysLeft` remaining should trigger a warning. */
export function isExpiringSoon(daysLeft: number, warnThresholdDays: number): boolean {
  return daysLeft <= warnThresholdDays;
}

/** Collapses a possibly multi-valued RDN field (string | string[]) down to one display string. */
function firstValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

function formatSubjectOrIssuer(entry: PeerCertificate["issuer"] | PeerCertificate["subject"]): string {
  if (!entry) return "unknown";
  // PeerCertificate issuer/subject are objects like { C, O, CN, ... }.
  return firstValue(entry.CN) ?? firstValue(entry.O) ?? JSON.stringify(entry);
}

/**
 * Opens a real TLS connection to `hostname:port` and reads the peer's
 * leaf certificate. Resolves with parsed validity info, or rejects if
 * the handshake fails, times out, or the host has no cert (plain HTTP).
 */
export function getSSLCertInfo(hostname: string, options: CheckSSLOptions = {}): Promise<SSLCertInfo> {
  const port = options.port ?? 443;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  return new Promise((resolve, reject) => {
    const socket = connect(
      {
        host: hostname,
        port,
        servername: hostname, // SNI - required by most hosts to return the right cert
        timeout: timeoutMs,
        rejectUnauthorized: false, // we want to *inspect* the cert, even if untrusted/self-signed
      },
      () => {
        try {
          const cert = socket.getPeerCertificate();
          socket.end();

          if (!cert || Object.keys(cert).length === 0) {
            reject(new Error(`No certificate presented by ${hostname}:${port}`));
            return;
          }

          const validTo = new Date(cert.valid_to);
          const validFrom = new Date(cert.valid_from);
          resolve({
            validFrom,
            validTo,
            daysUntilExpiry: daysUntilExpiry(validTo),
            issuer: formatSubjectOrIssuer(cert.issuer),
            subject: formatSubjectOrIssuer(cert.subject),
          });
        } catch (err) {
          reject(err instanceof Error ? err : new Error("Failed to read peer certificate"));
        }
      }
    );

    socket.on("timeout", () => {
      socket.destroy();
      reject(new Error(`TLS handshake to ${hostname}:${port} timed out after ${timeoutMs}ms`));
    });

    socket.on("error", (err) => {
      reject(err);
    });
  });
}

/** Extracts hostname and port from a URL string for use with getSSLCertInfo. */
export function hostAndPortFromUrl(rawUrl: string): { hostname: string; port: number } | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return null;
    return {
      hostname: parsed.hostname,
      port: parsed.port ? Number(parsed.port) : 443,
    };
  } catch {
    return null;
  }
}
