/**
 * Small colored badge for a MonitorStatus: green (up), red (down),
 * yellow (degraded - e.g. SSL expiring soon), gray (unknown - no
 * checks recorded yet).
 *
 * Author: Hanaan Mir
 */

import type { MonitorStatus } from "@/lib/types";

const STYLES: Record<MonitorStatus, { bg: string; fg: string; dot: string; label: string }> = {
  up: { bg: "#0f2e1d", fg: "#4ade80", dot: "#22c55e", label: "Operational" },
  down: { bg: "#3a1414", fg: "#fca5a5", dot: "#ef4444", label: "Down" },
  degraded: { bg: "#3a2f0d", fg: "#fde68a", dot: "#eab308", label: "Degraded" },
  unknown: { bg: "#26262c", fg: "#a1a1aa", dot: "#71717a", label: "Unknown" },
};

export function StatusBadge({ status }: { status: MonitorStatus }) {
  const style = STYLES[status];
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        padding: "3px 10px",
        borderRadius: 999,
        fontSize: 12,
        fontWeight: 600,
        letterSpacing: 0.2,
        background: style.bg,
        color: style.fg,
        whiteSpace: "nowrap",
      }}
    >
      <span
        style={{
          width: 7,
          height: 7,
          borderRadius: "50%",
          background: style.dot,
          boxShadow: status === "up" ? `0 0 6px ${style.dot}` : "none",
        }}
      />
      {style.label}
    </span>
  );
}
