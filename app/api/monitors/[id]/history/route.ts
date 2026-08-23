/**
 * GET /api/monitors/:id/history?limit=100
 *
 * Returns recent check results for a monitor, oldest first, for the
 * latency chart on the detail page.
 *
 * Author: Hanaan Mir
 */

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { toDomainCheckResult } from "@/lib/mappers";

interface RouteParams {
  params: Promise<{ id: string }>;
}

const DEFAULT_LIMIT = 200;
const MAX_LIMIT = 1000;

export async function GET(request: Request, { params }: RouteParams) {
  const { id } = await params;
  const url = new URL(request.url);
  const limitParam = Number(url.searchParams.get("limit"));
  const limit = Number.isFinite(limitParam) && limitParam > 0 ? Math.min(limitParam, MAX_LIMIT) : DEFAULT_LIMIT;

  const results = await prisma.checkResult.findMany({
    where: { monitorId: id },
    orderBy: { timestamp: "desc" },
    take: limit,
  });

  const chronological = results.reverse().map(toDomainCheckResult);
  return NextResponse.json({ history: chronological });
}
