/**
 * GET    /api/monitors/:id - a single monitor's live summary
 * DELETE /api/monitors/:id - remove a monitor and its history
 *
 * Author: Hanaan Mir
 */

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getMonitorSummary } from "@/lib/summary";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, { params }: RouteParams) {
  const { id } = await params;
  try {
    const summary = await getMonitorSummary(id);
    return NextResponse.json({ summary });
  } catch {
    return NextResponse.json({ error: "Monitor not found" }, { status: 404 });
  }
}

export async function DELETE(_request: Request, { params }: RouteParams) {
  const { id } = await params;
  try {
    await prisma.monitor.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Monitor not found" }, { status: 404 });
  }
}
