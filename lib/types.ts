/**
 * Shared type definitions for Uptime Pulse.
 *
 * Every layer of the app (core lib, API routes, React components,
 * scheduler script) imports its domain types from here so there is a
 * single source of truth. Nothing in this file talks to Prisma, the
 * network, or the filesystem - it is pure data shape.
 *
 * Author: Hanaan Mir
 */

/** Coarse status shown as a badge in the dashboard UI. */
export type MonitorStatus = "up" | "down" | "degraded" | "unknown";

/**
 * How a single check attempt turned out. This is intentionally more
 * granular than a boolean so the UI and incident log can explain *why*
 * a monitor is down (timeout vs. DNS failure vs. a 500 response, etc).
 */
export type CheckOutcome =
  | "success"
  | "timeout"
  | "dns_error"
  | "connection_refused"
  | "tls_error"
  | "non_2xx"
  | "unknown_error";

/** Configuration for a single monitored endpoint. */
export interface Monitor {
  id: string;
  name: string;
  url: string;
  intervalSeconds: number;
  sslCheckEnabled: boolean;
  /** Warn when the TLS certificate has fewer than this many days left. */
  sslWarnDays: number;
  /** SLA target as a percentage, e.g. 99.9 for "three nines". */
  slaTargetPct: number;
  createdAt: string;
  updatedAt: string;
}

/** Fields needed to register a new monitor. */
export interface CreateMonitorInput {
  name: string;
  url: string;
  intervalSeconds?: number;
  sslCheckEnabled?: boolean;
  sslWarnDays?: number;
  slaTargetPct?: number;
}

/** Result of a single probe of a Monitor's URL, plus optional SSL info. */
export interface CheckResult {
  id: string;
  monitorId: string;
  timestamp: string;
  outcome: CheckOutcome;
  isUp: boolean;
  httpStatus: number | null;
  latencyMs: number | null;
  errorMessage: string | null;
  sslValidUntil: string | null;
  sslDaysLeft: number | null;
  sslIssuer: string | null;
}

/**
 * A minimal view of a check result that the pure incident/uptime
 * calculators operate on. Keeping this narrow (rather than requiring
 * the full CheckResult) is what makes lib/incidents.ts and lib/sla.ts
 * testable without a database.
 */
export interface CheckPoint {
  timestamp: Date;
  isUp: boolean;
}

/** An open or closed up<->down incident window for a monitor. */
export interface Incident {
  id: string;
  monitorId: string;
  startedAt: string;
  resolvedAt: string | null;
  /** Populated once resolved. Null while the incident is ongoing. */
  durationSec: number | null;
  cause: string | null;
}

/** Incident shape used internally by the pure state machine (Date, not string). */
export interface IncidentRecord {
  startedAt: Date;
  resolvedAt: Date | null;
  durationSec: number | null;
  cause: string | null;
}

/** Supported rolling windows for uptime / SLA reporting. */
export type SLAPeriod = "24h" | "7d" | "30d";

/** Computed SLA compliance report for a monitor over a given period. */
export interface SLAReport {
  monitorId: string;
  period: SLAPeriod;
  windowStart: string;
  windowEnd: string;
  targetPct: number;
  actualPct: number;
  isCompliant: boolean;
  totalChecks: number;
  upChecks: number;
  downChecks: number;
  /** Total downtime within the window, in seconds. */
  downtimeSec: number;
  /** Budgeted downtime allowed by the target, in seconds, for context. */
  allowedDowntimeSec: number;
}

/** Aggregate stats shown on the monitor list / detail header. */
export interface MonitorSummary {
  monitor: Monitor;
  latestCheck: CheckResult | null;
  status: MonitorStatus;
  uptimePct24h: number | null;
  activeIncident: Incident | null;
}

/** Result of a real (or simulated in tests) TLS handshake cert inspection. */
export interface SSLCertInfo {
  validFrom: Date;
  validTo: Date;
  daysUntilExpiry: number;
  issuer: string;
  subject: string;
}
