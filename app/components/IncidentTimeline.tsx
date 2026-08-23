/**
 * Chronological (most-recent-first) log of incidents for a monitor.
 *
 * Author: Hanaan Mir
 */

import type { Incident } from "@/lib/types";
import { formatDateTime } from "@/lib/format";

function formatDuration(seconds: number | null): string {
  if (seconds === null) return "ongoing";
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${seconds % 60}s`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h ${minutes % 60}m`;
}

export function IncidentTimeline({ incidents }: { incidents: Incident[] }) {
  if (incidents.length === 0) {
    return <p style={{ color: "#71717a" }}>No incidents recorded. This monitor has never gone down.</p>;
  }

  return (
    <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 10 }}>
      {incidents.map((incident) => {
        const ongoing = incident.resolvedAt === null;
        return (
          <li
            key={incident.id}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 16,
              padding: "10px 14px",
              borderRadius: 8,
              border: `1px solid ${ongoing ? "#7f1d1d" : "#27272a"}`,
              background: ongoing ? "#2a1010" : "#18181b",
            }}
          >
            <div>
              <div style={{ fontWeight: 600, color: ongoing ? "#fca5a5" : "#e4e4e7" }}>
                {ongoing ? "Ongoing outage" : "Resolved outage"}
              </div>
              <div style={{ fontSize: 13, color: "#a1a1aa" }}>
                Started {formatDateTime(incident.startedAt)}
                {incident.resolvedAt && <> · Resolved {formatDateTime(incident.resolvedAt)}</>}
              </div>
              {incident.cause && (
                <div style={{ fontSize: 12, color: "#71717a", marginTop: 2 }}>Cause: {incident.cause}</div>
              )}
            </div>
            <div style={{ fontFamily: "monospace", fontSize: 13, color: "#e4e4e7", whiteSpace: "nowrap" }}>
              {formatDuration(incident.durationSec)}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
