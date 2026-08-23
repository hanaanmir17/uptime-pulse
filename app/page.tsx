/**
 * Dashboard home page: lists every monitor with a live status badge,
 * latest latency/HTTP status, and rolling 24h uptime. Server-rendered
 * on every request (no caching) so it always reflects the latest
 * check results.
 *
 * Author: Hanaan Mir
 */

import { listMonitorSummaries } from "@/lib/summary";
import { MonitorRow } from "./components/MonitorRow";
import { AddMonitorForm } from "./components/AddMonitorForm";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const summaries = await listMonitorSummaries();

  return (
    <main style={{ maxWidth: 980, margin: "0 auto", padding: "40px 24px 80px" }}>
      <header style={{ marginBottom: 28 }}>
        <h1 style={{ fontSize: 26, fontWeight: 700 }}>Uptime Pulse</h1>
        <p style={{ color: "#a1a1aa", marginTop: 4 }}>
          Status monitoring, incident tracking, and SLA compliance for your endpoints.
        </p>
      </header>

      <div style={{ marginBottom: 20 }}>
        <AddMonitorForm />
      </div>

      {summaries.length === 0 ? (
        <div
          style={{
            padding: 40,
            textAlign: "center",
            color: "#71717a",
            border: "1px dashed #3f3f46",
            borderRadius: 10,
          }}
        >
          No monitors yet. Add one above to start tracking uptime.
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1.6fr 0.9fr 0.7fr 0.7fr 0.9fr auto",
              gap: 12,
              padding: "0 16px",
              fontSize: 11,
              color: "#71717a",
              textTransform: "uppercase",
              letterSpacing: 0.4,
            }}
          >
            <span>Monitor</span>
            <span>Status</span>
            <span>Latency</span>
            <span>Response</span>
            <span>Uptime</span>
            <span />
          </div>
          {summaries.map((summary) => (
            <MonitorRow key={summary.monitor.id} summary={summary} />
          ))}
        </div>
      )}
    </main>
  );
}
