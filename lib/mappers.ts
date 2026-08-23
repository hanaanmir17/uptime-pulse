/**
 * lib/mappers.ts
 *
 * Converts between Prisma's generated model shapes (Date objects,
 * SCREAMING_SNAKE enums) and the plain JSON-friendly types in
 * lib/types.ts that the API routes send to the browser. Keeping this
 * translation in one place means the rest of the app never has to
 * think about Prisma's representation.
 *
 * Author: Hanaan Mir
 */

import type {
  Monitor as PrismaMonitor,
  CheckResult as PrismaCheckResult,
  Incident as PrismaIncident,
  CheckOutcome as PrismaCheckOutcome,
} from "@prisma/client";
import type { CheckOutcome, CheckPoint, CheckResult, Incident, Monitor } from "./types";

const OUTCOME_TO_DOMAIN: Record<PrismaCheckOutcome, CheckOutcome> = {
  SUCCESS: "success",
  TIMEOUT: "timeout",
  DNS_ERROR: "dns_error",
  CONNECTION_REFUSED: "connection_refused",
  TLS_ERROR: "tls_error",
  NON_2XX: "non_2xx",
  UNKNOWN_ERROR: "unknown_error",
};

const OUTCOME_TO_PRISMA: Record<CheckOutcome, PrismaCheckOutcome> = {
  success: "SUCCESS",
  timeout: "TIMEOUT",
  dns_error: "DNS_ERROR",
  connection_refused: "CONNECTION_REFUSED",
  tls_error: "TLS_ERROR",
  non_2xx: "NON_2XX",
  unknown_error: "UNKNOWN_ERROR",
};

export function toPrismaOutcome(outcome: CheckOutcome): PrismaCheckOutcome {
  return OUTCOME_TO_PRISMA[outcome];
}

export function toDomainMonitor(m: PrismaMonitor): Monitor {
  return {
    id: m.id,
    name: m.name,
    url: m.url,
    intervalSeconds: m.intervalSeconds,
    sslCheckEnabled: m.sslCheckEnabled,
    sslWarnDays: m.sslWarnDays,
    slaTargetPct: m.slaTargetPct,
    createdAt: m.createdAt.toISOString(),
    updatedAt: m.updatedAt.toISOString(),
  };
}

export function toDomainCheckResult(c: PrismaCheckResult): CheckResult {
  return {
    id: c.id,
    monitorId: c.monitorId,
    timestamp: c.timestamp.toISOString(),
    outcome: OUTCOME_TO_DOMAIN[c.outcome],
    isUp: c.isUp,
    httpStatus: c.httpStatus,
    latencyMs: c.latencyMs,
    errorMessage: c.errorMessage,
    sslValidUntil: c.sslValidUntil ? c.sslValidUntil.toISOString() : null,
    sslDaysLeft: c.sslDaysLeft,
    sslIssuer: c.sslIssuer,
  };
}

export function toDomainIncident(i: PrismaIncident): Incident {
  return {
    id: i.id,
    monitorId: i.monitorId,
    startedAt: i.startedAt.toISOString(),
    resolvedAt: i.resolvedAt ? i.resolvedAt.toISOString() : null,
    durationSec: i.durationSec,
    cause: i.cause,
  };
}

/** Reduces a full CheckResult down to the {timestamp, isUp} shape the pure lib functions need. */
export function toCheckPoint(c: Pick<PrismaCheckResult, "timestamp" | "isUp">): CheckPoint {
  return { timestamp: c.timestamp, isUp: c.isUp };
}
