"use client";

/**
 * Client-side form for registering a new monitor. POSTs to
 * /api/monitors and refreshes the server-rendered dashboard on
 * success so the new monitor shows up immediately.
 *
 * Author: Hanaan Mir
 */

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { CreateMonitorInput } from "@/lib/types";

export function AddMonitorForm() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    const form = new FormData(event.currentTarget);
    const payload: CreateMonitorInput = {
      name: String(form.get("name") ?? "").trim(),
      url: String(form.get("url") ?? "").trim(),
      intervalSeconds: Number(form.get("intervalSeconds")) || 60,
      slaTargetPct: Number(form.get("slaTargetPct")) || 99.9,
      sslCheckEnabled: form.get("sslCheckEnabled") === "on",
      sslWarnDays: Number(form.get("sslWarnDays")) || 14,
    };

    try {
      const response = await fetch("/api/monitors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error ?? `Request failed with ${response.status}`);
      }
      setOpen(false);
      (event.target as HTMLFormElement).reset();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add monitor");
    } finally {
      setSubmitting(false);
    }
  }

  if (!open) {
    return (
      <button onClick={() => setOpen(true)} style={primaryButtonStyle}>
        + Add monitor
      </button>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: 10,
        alignItems: "flex-end",
        padding: 16,
        borderRadius: 10,
        border: "1px solid #27272a",
        background: "#18181b",
        marginBottom: 20,
      }}
    >
      <Field label="Name">
        <input name="name" required placeholder="Example site" style={inputStyle} />
      </Field>
      <Field label="URL">
        <input name="url" required type="url" placeholder="https://example.com" style={{ ...inputStyle, width: 260 }} />
      </Field>
      <Field label="Interval (s)">
        <input name="intervalSeconds" type="number" min={10} defaultValue={60} style={{ ...inputStyle, width: 90 }} />
      </Field>
      <Field label="SLA target %">
        <input
          name="slaTargetPct"
          type="number"
          min={0}
          max={100}
          step={0.01}
          defaultValue={99.9}
          style={{ ...inputStyle, width: 90 }}
        />
      </Field>
      <Field label="SSL warn (days)">
        <input name="sslWarnDays" type="number" min={1} defaultValue={14} style={{ ...inputStyle, width: 90 }} />
      </Field>
      <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "#d4d4d8" }}>
        <input name="sslCheckEnabled" type="checkbox" defaultChecked />
        Check SSL
      </label>
      <div style={{ display: "flex", gap: 8 }}>
        <button type="submit" disabled={submitting} style={primaryButtonStyle}>
          {submitting ? "Adding..." : "Add"}
        </button>
        <button type="button" onClick={() => setOpen(false)} style={secondaryButtonStyle}>
          Cancel
        </button>
      </div>
      {error && <div style={{ color: "#f87171", fontSize: 13, width: "100%" }}>{error}</div>}
    </form>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, color: "#a1a1aa" }}>
      {label}
      {children}
    </label>
  );
}

const inputStyle: React.CSSProperties = {
  padding: "7px 10px",
  borderRadius: 6,
  border: "1px solid #3f3f46",
  background: "#0a0a0b",
  color: "#e4e4e7",
  fontSize: 13,
};

const primaryButtonStyle: React.CSSProperties = {
  padding: "8px 16px",
  borderRadius: 6,
  border: "none",
  background: "#2563eb",
  color: "#fff",
  fontSize: 13,
  fontWeight: 600,
  cursor: "pointer",
};

const secondaryButtonStyle: React.CSSProperties = {
  padding: "8px 16px",
  borderRadius: 6,
  border: "1px solid #3f3f46",
  background: "transparent",
  color: "#d4d4d8",
  fontSize: 13,
  cursor: "pointer",
};
