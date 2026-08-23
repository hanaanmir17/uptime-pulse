/**
 * POST /api/monitors/:id/check
 *
 * Triggers one real check of the monitor's URL right now, persists the
 * result, and updates the incident log if the status changed. This is
 * the same function scripts/run-checks.ts calls, so a manual "check
 * now" click in the UI and the scheduled cron path behave identically.
 *
 * Author: Hanaan Mir
 */

import { NextResponse } from "next/server";
import { performCheck } from "@/lib/monitor-service";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function POST(_request: Request, { params }: RouteParams) {
  const { id } = await params;
  try {
    const result = await performCheck(id);
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    const status = message.includes("No Monitor found") ? 404 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
