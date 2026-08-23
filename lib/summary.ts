/**
 * lib/summary.ts
 *
 * Builds the MonitorSummary shown in the dashboard list: current
 * status badge, latest check, rolling 24h uptime, and any active
 * incident. Pulls from Prisma, but the actual status/uptime math is
 * delegated to the pure functions in lib/sla.ts so behavior stays
 * consistent with the detail page and the unit tests.
 *
 * Author: Hanaan Mir
 */

import { prisma } from "./db";
import { toDomainCheckResult, toDomainIncident, toDomainMonitor, toCheckPoint } from "./mappers";
import { uptimePctByCheckCount } from "./sla";
import type { MonitorStatus, MonitorSummary } from "./types";

/**
 * Derives the coarse up/down/degraded/unknown badge status from the
 * most recent check result. A monitor that's up but has an
 * expiring-soon SSL cert is surfaced as "degraded" (yellow) rather
 * than a clean "up" (green), since it needs attention even though the
 * endpoint itself is responding fine.
 */
export function deriveStatus(
  latestIsUp: boolean | null,
  sslExpiringSoon: boolean
): MonitorStatus {
  if (latestIsUp === null) return "unknown";
  if (!latestIsUp) return "down";
  if (sslExpiringSoon) return "degraded";
  return "up";
}

export async function getMonitorSummary(monitorId: string): Promise<MonitorSummary> {
  const monitor = await prisma.monitor.findUniqueOrThrow({ where: { id: monitorId } });

  const latest = await prisma.checkResult.findFirst({
    where: { monitorId },
    orderBy: { timestamp: "desc" },
  });

  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const recentChecks = await prisma.checkResult.findMany({
    where: { monitorId, timestamp: { gte: since24h } },
    orderBy: { timestamp: "asc" },
  });

  const activeIncident = await prisma.incident.findFirst({
    where: { monitorId, resolvedAt: null },
    orderBy: { startedAt: "desc" },
  });

  const sslExpiringSoon = Boolean(
    latest?.sslDaysLeft !== null &&
      latest?.sslDaysLeft !== undefined &&
      latest.sslDaysLeft <= monitor.sslWarnDays
  );

  return {
    monitor: toDomainMonitor(monitor),
    latestCheck: latest ? toDomainCheckResult(latest) : null,
    status: deriveStatus(latest ? latest.isUp : null, sslExpiringSoon),
    uptimePct24h: uptimePctByCheckCount(recentChecks.map(toCheckPoint)),
    activeIncident: activeIncident ? toDomainIncident(activeIncident) : null,
  };
}

export async function listMonitorSummaries(): Promise<MonitorSummary[]> {
  const monitors = await prisma.monitor.findMany({ orderBy: { createdAt: "asc" } });
  return Promise.all(monitors.map((m: { id: string }) => getMonitorSummary(m.id)));
}
