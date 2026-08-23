/**
 * GET  /api/monitors        - list all monitors with live status summaries
 * POST /api/monitors        - register a new monitor
 *
 * Author: Hanaan Mir
 */

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { listMonitorSummaries } from "@/lib/summary";
import { toDomainMonitor } from "@/lib/mappers";
import type { CreateMonitorInput } from "@/lib/types";

export async function GET() {
  const summaries = await listMonitorSummaries();
  return NextResponse.json({ monitors: summaries });
}

function isValidUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  let body: Partial<CreateMonitorInput>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON" }, { status: 400 });
  }

  if (typeof body.name !== "string" || body.name.trim().length === 0) {
    return NextResponse.json({ error: "A monitor name is required" }, { status: 400 });
  }
  if (!isValidUrl(body.url)) {
    return NextResponse.json({ error: "A valid http(s) url is required" }, { status: 400 });
  }
  if (body.intervalSeconds !== undefined && (typeof body.intervalSeconds !== "number" || body.intervalSeconds < 10)) {
    return NextResponse.json({ error: "intervalSeconds must be a number >= 10" }, { status: 400 });
  }
  if (
    body.slaTargetPct !== undefined &&
    (typeof body.slaTargetPct !== "number" || body.slaTargetPct <= 0 || body.slaTargetPct > 100)
  ) {
    return NextResponse.json({ error: "slaTargetPct must be a number between 0 and 100" }, { status: 400 });
  }

  const monitor = await prisma.monitor.create({
    data: {
      name: body.name.trim(),
      url: body.url,
      intervalSeconds: body.intervalSeconds ?? 60,
      sslCheckEnabled: body.sslCheckEnabled ?? true,
      sslWarnDays: body.sslWarnDays ?? 14,
      slaTargetPct: body.slaTargetPct ?? 99.9,
    },
  });

  return NextResponse.json({ monitor: toDomainMonitor(monitor) }, { status: 201 });
}
