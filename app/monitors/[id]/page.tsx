/**
 * Monitor detail page: latency chart, incident timeline, and SLA
 * compliance for a single monitor. All data is fetched server-side
 * directly through the lib/ layer (no internal HTTP round-trip).
 *
 * Author: Hanaan Mir
 */

import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { getMonitorSummary } from "@/lib/summary";
import { toDomainCheckResult, toDomainIncident, toCheckPoint } from "@/lib/mappers";
import { computeSLAReport } from "@/lib/sla";
import { LatencyChart } from "@/app/components/LatencyChart";
import { IncidentTimeline } from "@/app/components/IncidentTimeline";
import { SLAPanel } from "@/app/components/SLAPanel";
import { StatusBadge } from "@/app/components/StatusBadge";
import type { SLAPeriod } from "@/lib/types";
import { formatDate, formatDateTime } from "@/lib/format";

export const dynamic = "force-dynamic";

const VALID_PERIODS: SLAPeriod[] = ["24h", "7d", "30d"];

interface PageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ period?: string }>;
}

export default async function MonitorDetailPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  const { period: periodParam } = await searchParams;
  const period: SLAPeriod = VALID_PERIODS.includes(periodParam as SLAPeriod)
    ? (periodParam as SLAPeriod)
    : "30d";

  let summary;
  try {
    summary = await getMonitorSummary(id);
  } catch {
    notFound();
  }

  // Computed once and reused below rather than calling Date.now() /
  // new Date() again inline - keeps this render pass idempotent, which
  // matters for React Server Components (a non-deterministic value used
  // during render can otherwise produce a client/server mismatch).
  const now = new Date();
  const slaLookbackStart = new Date(now.getTime() - 31 * 24 * 60 * 60 * 1000);

  const [historyRows, incidentRows] = await Promise.all([
    prisma.checkResult.findMany({ where: { monitorId: id }, orderBy: { timestamp: "desc" }, take: 200 }),
    prisma.checkResult.findMany({
      where: { monitorId: id, timestamp: { gte: slaLookbackStart } },
    }),
  ]);
  const history = historyRows.reverse().map(toDomainCheckResult);

  const incidents = await prisma.incident.findMany({ where: { monitorId: id }, orderBy: { startedAt: "desc" } });

  const slaReport = computeSLAReport(id, incidentRows.map(toCheckPoint), period, summary.monitor.slaTargetPct, now);

  const latest = summary.latestCheck;

  return (
    <main style={{ maxWidth: 980, margin: "0 auto", padding: "40px 24px 80px" }}>
      <Link href="/" style={{ fontSize: 13, color: "#71717a" }}>
        &larr; All monitors
      </Link>

      <header style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 12, marginBottom: 8 }}>
        <h1 style={{ fontSize: 24, fontWeight: 700 }}>{summary.monitor.name}</h1>
        <StatusBadge status={summary.status} />
      </header>
      <p style={{ color: "#a1a1aa", marginBottom: 24 }}>{summary.monitor.url}</p>

      {summary.activeIncident && (
        <div
          style={{
            padding: "10px 14px",
            borderRadius: 8,
            border: "1px solid #7f1d1d",
            background: "#2a1010",
            color: "#fca5a5",
            marginBottom: 24,
            fontSize: 13,
          }}
        >
          This monitor is currently down. Incident started{" "}
          {formatDateTime(summary.activeIncident.startedAt)}.
        </div>
      )}

      <Section title="Latency (last 200 checks)">
        <LatencyChart history={history} />
      </Section>

      {latest?.sslValidUntil && (
        <Section title="TLS certificate">
          <div style={{ display: "flex", gap: 24, fontSize: 13, color: "#d4d4d8" }}>
            <div>
              <div style={{ color: "#71717a", fontSize: 11, textTransform: "uppercase" }}>Issuer</div>
              {latest.sslIssuer ?? "unknown"}
            </div>
            <div>
              <div style={{ color: "#71717a", fontSize: 11, textTransform: "uppercase" }}>Valid until</div>
              {formatDate(latest.sslValidUntil)}
            </div>
            <div>
              <div style={{ color: "#71717a", fontSize: 11, textTransform: "uppercase" }}>Days left</div>
              <span style={{ color: (latest.sslDaysLeft ?? 999) <= summary.monitor.sslWarnDays ? "#fbbf24" : "#4ade80" }}>
                {latest.sslDaysLeft ?? "n/a"}
              </span>
            </div>
          </div>
        </Section>
      )}

      <Section title="SLA compliance">
        <SLAPanel monitorId={id} report={slaReport} currentPeriod={period} />
      </Section>

      <Section title="Incident timeline">
        <IncidentTimeline incidents={incidents.map(toDomainIncident)} />
      </Section>
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section style={{ marginBottom: 32 }}>
      <h2 style={{ fontSize: 15, fontWeight: 600, marginBottom: 12, color: "#d4d4d8" }}>{title}</h2>
      <div style={{ padding: 16, borderRadius: 10, border: "1px solid #27272a", background: "#131316" }}>
        {children}
      </div>
    </section>
  );
}
