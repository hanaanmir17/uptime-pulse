/**
 * Lightweight, dependency-free SVG latency chart. Renders each check
 * as a bar (height proportional to latency, color by up/down/timeout)
 * plus a connecting line across successful checks. No charting
 * library - just plain SVG math - which keeps the core lib's "no
 * heavy dependencies" spirit going in the UI layer too.
 *
 * Native <title> elements give free hover tooltips without any
 * client-side JavaScript.
 *
 * Author: Hanaan Mir
 */

import type { CheckResult } from "@/lib/types";
import { formatDateTime } from "@/lib/format";

const WIDTH = 720;
const HEIGHT = 220;
const PADDING = { top: 16, right: 16, bottom: 28, left: 44 };

function outcomeColor(result: CheckResult): string {
  if (result.isUp) return "#22c55e";
  if (result.outcome === "timeout") return "#eab308";
  return "#ef4444";
}

export function LatencyChart({ history }: { history: CheckResult[] }) {
  if (history.length === 0) {
    return (
      <div style={{ padding: 32, textAlign: "center", color: "#71717a" }}>
        No check history yet. Run a check to start collecting data.
      </div>
    );
  }

  const latencies = history.map((h) => h.latencyMs ?? 0);
  const maxLatency = Math.max(...latencies, 100);
  const plotWidth = WIDTH - PADDING.left - PADDING.right;
  const plotHeight = HEIGHT - PADDING.top - PADDING.bottom;
  const step = history.length > 1 ? plotWidth / (history.length - 1) : 0;

  const points = history.map((h, i) => {
    const x = PADDING.left + step * i;
    const latency = h.latencyMs ?? 0;
    const y = PADDING.top + plotHeight - (latency / maxLatency) * plotHeight;
    return { x, y, result: h, latency };
  });

  const linePath = points
    .filter((p) => p.result.isUp)
    .map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(" ");

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => ({
    value: Math.round(maxLatency * f),
    y: PADDING.top + plotHeight - f * plotHeight,
  }));

  return (
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} width="100%" height={HEIGHT} role="img" aria-label="Latency over time">
      {/* gridlines + y axis labels */}
      {yTicks.map((tick) => (
        <g key={tick.value}>
          <line
            x1={PADDING.left}
            x2={WIDTH - PADDING.right}
            y1={tick.y}
            y2={tick.y}
            stroke="#27272a"
            strokeWidth={1}
          />
          <text x={PADDING.left - 8} y={tick.y + 4} textAnchor="end" fontSize={10} fill="#71717a">
            {tick.value}ms
          </text>
        </g>
      ))}

      {/* per-check bars, colored by outcome */}
      {points.map((p, i) => {
        // <title> requires a single string child - React rejects an
        // array of interpolated JSX text nodes - so build the tooltip
        // text with a template literal rather than inline expressions.
        const statusText = p.result.isUp ? "up" : p.result.outcome;
        const httpText = p.result.httpStatus ? ` — HTTP ${p.result.httpStatus}` : "";
        const tooltip = `${formatDateTime(p.result.timestamp)} — ${statusText} — ${p.result.latencyMs ?? "n/a"}ms${httpText}`;
        return (
          <rect
            key={history[i].id}
            x={p.x - Math.min(step, 6) / 2}
            y={p.y}
            width={Math.max(Math.min(step, 6), 2)}
            height={Math.max(PADDING.top + plotHeight - p.y, 1)}
            fill={outcomeColor(p.result)}
            opacity={0.85}
          >
            <title>{tooltip}</title>
          </rect>
        );
      })}

      {/* connecting line across successful checks */}
      {linePath && <path d={linePath} fill="none" stroke="#60a5fa" strokeWidth={1.5} opacity={0.6} />}
    </svg>
  );
}
