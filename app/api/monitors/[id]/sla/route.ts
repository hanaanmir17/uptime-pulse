/**
 * GET /api/monitors/:id/sla?period=24h|7d|30d
 *
 * Computes an SLA compliance report for a monitor over the requested
 * rolling window using the pure functions in lib/sla.ts.
 *
 * Author: Hanaan Mir
 */

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { toCheckPoint } from "@/lib/mappers";
import { computeSLAReport } from "@/lib/sla";
import type { SLAPeriod } from "@/lib/types";

interface RouteParams {
  params: Promise<{ id: string }>;
}

const VALID_PERIODS: SLAPeriod[] = ["24h", "7d", "30d"];

export async function GET(request: Request, { params }: RouteParams) {
  const { id } = await params;
  const url = new URL(request.url);
  const periodParam = url.searchParams.get("period") ?? "30d";

  if (!VALID_PERIODS.includes(periodParam as SLAPeriod)) {
    return NextResponse.json(
      { error: `period must be one of: ${VALID_PERIODS.join(", ")}` },
      { status: 400 }
    );
  }
  const period = periodParam as SLAPeriod;

  const monitor = await prisma.monitor.findUnique({ where: { id } });
  if (!monitor) {
    return NextResponse.json({ error: "Monitor not found" }, { status: 404 });
  }

  // 30d is the widest window we report on, so pulling that much history
  // covers every period without a second query.
  const since = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000);
  const checks = await prisma.checkResult.findMany({
    where: { monitorId: id, timestamp: { gte: since } },
    orderBy: { timestamp: "asc" },
  });

  const report = computeSLAReport(id, checks.map(toCheckPoint), period, monitor.slaTargetPct);
  return NextResponse.json({ report });
}
