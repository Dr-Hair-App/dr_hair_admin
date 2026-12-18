"use client";

import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";

interface Check {
  id: string;
  label: string;
  state: "ready" | "warning" | "blocked";
  detail: string;
}
interface Readiness {
  live_ready: boolean;
  checks: Check[];
  verification: string;
}

export function CommerceReadiness() {
  const [data, setData] = useState<Readiness | null>(null);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      setLoading(true);
      setError("");
      setData(null);
      try {
        const response = await fetch("/api/admin/commerce-readiness", { cache: "no-store", signal: controller.signal });
        const body = await response.json() as { data?: Readiness };
        if (!response.ok || !Array.isArray(body.data?.checks)) throw new Error("Readiness is unavailable.");
        if (!controller.signal.aborted) setData(body.data);
      } catch {
        if (!controller.signal.aborted) setError("Could not load integration readiness.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();
    return () => controller.abort();
  }, [revision]);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" aria-label="Payment and delivery readiness">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold text-slate-800">Payment &amp; delivery readiness</h3>
          <p className="mt-1 text-xs text-slate-500">Configuration checks for live checkout.</p>
        </div>
        <button type="button" aria-label="Refresh readiness" disabled={loading} onClick={() => setRevision(v => v + 1)}
          className="rounded-xl border border-slate-200 p-2 text-slate-600 disabled:opacity-50">
          <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
        </button>
      </div>
      {loading && <p className="mt-3 text-sm text-slate-500">Checking configuration…</p>}
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      {data && <>
        <p className="mt-3 text-sm font-semibold text-slate-700">{data.live_ready ? "Configuration ready" : "Live setup incomplete"}</p>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {data.checks.map(check => (
            <li key={check.id} className="rounded-xl border border-slate-100 bg-slate-50 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-slate-800">{check.label}</span>
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${check.state === "ready" ? "bg-teal-100 text-teal-800" : check.state === "blocked" ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-800"}`}>
                  {check.state}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-600">{check.detail}</p>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-slate-500">{data.verification}</p>
      </>}
    </section>
  );
}
