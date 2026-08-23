/**
 * lib/monitor-service.ts
 *
 * The one place where the pure core lib (checker, ssl, incidents, sla)
 * meets Prisma. Both the "record a check" API route and the standalone
 * scheduler script (scripts/run-checks.ts) call performCheck() so the
 * exact same logic runs whether a check was triggered by a human
 * clicking a button or by cron.
 *
 * Author: Hanaan Mir
 */

import { prisma } from "./db";
import { runCheck } from "./checker";
import { getSSLCertInfo, hostAndPortFromUrl, isExpiringSoon } from "./ssl";
import { nextIncidentTransition } from "./incidents";
import { toPrismaOutcome, toDomainCheckResult, toDomainMonitor } from "./mappers";
import type { CheckResult, Monitor } from "./types";

export interface PerformCheckResult {
  monitor: Monitor;
  checkResult: CheckResult;
  incidentOpened: boolean;
  incidentClosed: boolean;
  sslWarning: boolean;
}

/**
 * Runs a real check against `monitorId`'s URL, persists the
 * CheckResult, and applies the incident state machine against the
 * monitor's most recent prior result. Returns everything the caller
 * (API route or CLI script) needs to report what happened.
 */
export async function performCheck(monitorId: string): Promise<PerformCheckResult> {
  const monitor = await prisma.monitor.findUniqueOrThrow({ where: { id: monitorId } });

  const previous = await prisma.checkResult.findFirst({
    where: { monitorId },
    orderBy: { timestamp: "desc" },
  });

  const raw = await runCheck(monitor.url);

  let sslValidUntil: Date | null = null;
  let sslDaysLeft: number | null = null;
  let sslIssuer: string | null = null;
  let sslWarning = false;

  if (monitor.sslCheckEnabled) {
    const hostPort = hostAndPortFromUrl(monitor.url);
    if (hostPort) {
      try {
        const cert = await getSSLCertInfo(hostPort.hostname, { port: hostPort.port });
        sslValidUntil = cert.validTo;
        sslDaysLeft = cert.daysUntilExpiry;
        sslIssuer = cert.issuer;
        sslWarning = isExpiringSoon(cert.daysUntilExpiry, monitor.sslWarnDays);
      } catch {
        // SSL inspection failures shouldn't fail the whole check - the
        // HTTP result above already captures reachability. We simply
        // leave the ssl* fields null for this check.
      }
    }
  }

  const created = await prisma.checkResult.create({
    data: {
      monitorId: monitor.id,
      outcome: toPrismaOutcome(raw.outcome),
      isUp: raw.isUp,
      httpStatus: raw.httpStatus,
      latencyMs: raw.latencyMs,
      errorMessage: raw.errorMessage,
      sslValidUntil,
      sslDaysLeft,
      sslIssuer,
    },
  });

  const transition = nextIncidentTransition(previous ? previous.isUp : null, raw.isUp);

  let incidentOpened = false;
  let incidentClosed = false;

  if (transition === "open") {
    await prisma.incident.create({
      data: {
        monitorId: monitor.id,
        startedAt: created.timestamp,
        cause: raw.errorMessage,
      },
    });
    incidentOpened = true;
  } else if (transition === "close") {
    const openIncident = await prisma.incident.findFirst({
      where: { monitorId: monitor.id, resolvedAt: null },
      orderBy: { startedAt: "desc" },
    });
    if (openIncident) {
      const durationSec = Math.round(
        (created.timestamp.getTime() - openIncident.startedAt.getTime()) / 1000
      );
      await prisma.incident.update({
        where: { id: openIncident.id },
        data: { resolvedAt: created.timestamp, durationSec },
      });
      incidentClosed = true;
    }
  }

  return {
    monitor: toDomainMonitor(monitor),
    checkResult: toDomainCheckResult(created),
    incidentOpened,
    incidentClosed,
    sslWarning,
  };
}
