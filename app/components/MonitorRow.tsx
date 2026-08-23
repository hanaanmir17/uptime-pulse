"use client";

/**
 * One row in the dashboard monitor list. Client component so it can
 * offer a "Check now" button that hits the check API route and
 * refreshes the server-rendered list in place.
 *
 * Author: Hanaan Mir
 */

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { StatusBadge } from "./StatusBadge";
import type { MonitorSummary } from "@/lib/types";

export function MonitorRow({ summary }: { summary: MonitorSummary }) {
  const router = useRouter();
  const [checking, setChecking] = useState(false);

  async function handleCheckNow() {
    setChecking(true);
    try {
      await fetch(`/api/monitors/${summary.monitor.id}/check`, { method: "POST" });
      router.refresh();
    } finally {
      setChecking(false);
    }
  }

  const { monitor, latestCheck, status, uptimePct24h } = summary;

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "1.6fr 0.9fr 0.7fr 0.7fr 0.9fr auto",
        alignItems: "center",
        gap: 12,
        padding: "14px 16px",
        borderRadius: 10,
        border: "1px solid #27272a",
        background: "#131316",
      }}
    >
      <div>
        <Link href={`/monitors/${monitor.id}`} style={{ color: "#e4e4e7", fontWeight: 600, textDecoration: "none" }}>
          {monitor.name}
        </Link>
        <div style={{ fontSize: 12, color: "#71717a" }}>{monitor.url}</div>
      </div>

      <StatusBadge status={status} />

      <div style={{ fontSize: 13, color: "#d4d4d8" }}>
        {latestCheck?.latencyMs !== null && latestCheck?.latencyMs !== undefined
          ? `${latestCheck.latencyMs}ms`
          : "—"}
      </div>

      <div style={{ fontSize: 13, color: "#d4d4d8" }}>
        {latestCheck?.httpStatus ?? (latestCheck ? latestCheck.outcome : "—")}
      </div>

      <div style={{ fontSize: 13, color: "#d4d4d8" }}>
        {uptimePct24h !== null ? `${uptimePct24h.toFixed(1)}% / 24h` : "no data"}
      </div>

      <button
        onClick={handleCheckNow}
        disabled={checking}
        style={{
          padding: "6px 12px",
          borderRadius: 6,
          border: "1px solid #3f3f46",
          background: "transparent",
          color: "#d4d4d8",
          fontSize: 12,
          cursor: "pointer",
        }}
      >
        {checking ? "Checking..." : "Check now"}
      </button>
    </div>
  );
}
