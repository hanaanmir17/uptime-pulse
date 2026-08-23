/**
 * Displays SLA compliance for a monitor over the current period, with
 * links to switch between 24h / 7d / 30d windows. Plain <Link>s with a
 * query string keep this a server component - no client JS needed for
 * the period switch, Next just re-renders the page on navigation.
 *
 * Author: Hanaan Mir
 */

import Link from "next/link";
import type { SLAPeriod, SLAReport } from "@/lib/types";

const PERIOD_LABELS: Record<SLAPeriod, string> = {
  "24h": "24 hours",
  "7d": "7 days",
  "30d": "30 days",
};

export function SLAPanel({
  monitorId,
  report,
  currentPeriod,
}: {
  monitorId: string;
  report: SLAReport;
  currentPeriod: SLAPeriod;
}) {
  return (
    <div>
      <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
        {(Object.keys(PERIOD_LABELS) as SLAPeriod[]).map((period) => (
          <Link
            key={period}
            href={`/monitors/${monitorId}?period=${period}`}
            style={{
              padding: "5px 12px",
              borderRadius: 6,
              fontSize: 13,
              textDecoration: "none",
              background: period === currentPeriod ? "#2563eb" : "#27272a",
              color: period === currentPeriod ? "#fff" : "#d4d4d8",
            }}
          >
            {PERIOD_LABELS[period]}
          </Link>
        ))}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 12 }}>
        <Stat
          label="Actual uptime"
          value={`${report.actualPct.toFixed(3)}%`}
          accent={report.isCompliant ? "#4ade80" : "#f87171"}
        />
        <Stat label="SLA target" value={`${report.targetPct}%`} />
        <Stat
          label="Compliance"
          value={report.isCompliant ? "Meeting SLA" : "Breaching SLA"}
          accent={report.isCompliant ? "#4ade80" : "#f87171"}
        />
        <Stat label="Downtime" value={formatSeconds(report.downtimeSec)} />
        <Stat label="Allowed downtime" value={formatSeconds(report.allowedDowntimeSec)} />
        <Stat label="Checks recorded" value={String(report.totalChecks)} />
      </div>
    </div>
  );
}

function formatSeconds(totalSeconds: number): string {
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const minutes = Math.floor(totalSeconds / 60);
  if (minutes < 60) return `${minutes}m ${totalSeconds % 60}s`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h ${minutes % 60}m`;
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: string }) {
  return (
    <div style={{ padding: "12px 14px", borderRadius: 8, background: "#18181b", border: "1px solid #27272a" }}>
      <div style={{ fontSize: 11, color: "#71717a", textTransform: "uppercase", letterSpacing: 0.4 }}>{label}</div>
      <div style={{ fontSize: 18, fontWeight: 700, color: accent ?? "#e4e4e7", marginTop: 2 }}>{value}</div>
    </div>
  );
}
