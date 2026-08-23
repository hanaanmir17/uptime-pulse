/**
 * GET /api/monitors/:id/incidents
 *
 * Returns the incident timeline for a monitor, most recent first.
 *
 * Author: Hanaan Mir
 */

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { toDomainIncident } from "@/lib/mappers";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, { params }: RouteParams) {
  const { id } = await params;
  const incidents = await prisma.incident.findMany({
    where: { monitorId: id },
    orderBy: { startedAt: "desc" },
  });
  return NextResponse.json({ incidents: incidents.map(toDomainIncident) });
}
