/**
 * scripts/run-checks.ts
 *
 * Standalone scheduler entry point: iterates every monitor in the
 * database and runs a real check against each one, recording results
 * and updating incidents exactly like the /api/monitors/:id/check
 * route does (both call lib/monitor-service.ts#performCheck).
 *
 * Run it manually:
 *   npm run check
 *
 * Or on a schedule with cron, e.g. every minute:
 *   * * * * * cd /path/to/uptime-pulse && npm run check >> check.log 2>&1
 *
 * Author: Hanaan Mir
 */

import { prisma } from "../lib/db";
import { performCheck } from "../lib/monitor-service";

async function main(): Promise<void> {
  const monitors = await prisma.monitor.findMany();

  if (monitors.length === 0) {
    console.log("No monitors configured yet. Add one via POST /api/monitors first.");
    return;
  }

  console.log(`Running checks for ${monitors.length} monitor(s)...\n`);

  let failures = 0;

  for (const monitor of monitors) {
    try {
      const result = await performCheck(monitor.id);
      const { checkResult, incidentOpened, incidentClosed } = result;
      const statusLabel = checkResult.isUp ? "UP  " : "DOWN";
      const httpLabel = checkResult.httpStatus ? `HTTP ${checkResult.httpStatus}` : checkResult.outcome;
      const latencyLabel = checkResult.latencyMs !== null ? `${checkResult.latencyMs}ms` : "n/a";

      console.log(`[${statusLabel}] ${monitor.name.padEnd(24)} ${httpLabel.padEnd(12)} ${latencyLabel}`);

      if (incidentOpened) console.log(`         -> incident opened`);
      if (incidentClosed) console.log(`         -> incident resolved`);
      if (result.sslWarning) console.log(`         -> WARNING: SSL certificate expiring soon`);
    } catch (err) {
      failures += 1;
      const message = err instanceof Error ? err.message : String(err);
      console.error(`[ERR ] ${monitor.name.padEnd(24)} check failed: ${message}`);
    }
  }

  console.log(`\nDone. ${monitors.length - failures}/${monitors.length} checks completed successfully.`);
}

main()
  .catch((err) => {
    console.error("Fatal error running checks:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
