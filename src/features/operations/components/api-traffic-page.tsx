"use client";
import { readAdminObject } from "../../shared/lib/admin-json";

import { useEffect, useState } from "react";
import { Activity, RefreshCw } from "lucide-react";
import { PageHeader } from "../../shared/components/ui";
import { getAdminRequestRecords, subscribeAdminRequestRecords, type AdminRequestRecord } from "../../shared/lib/admin-request-recorder";

type TrafficRecord = {
  id: string;
  request_id: string | null;
  surface: string;
  method: string;
  route: string;
  status: number;
  duration_ms: number;
  cache_control: string;
  created_at: string;
};

export function ApiTrafficPage() {
  const [windowRange, setWindowRange] = useState("24h");
  const [statusClass, setStatusClass] = useState("");
  const [surface, setSurface] = useState("admin");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<TrafficRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [clientRequests, setClientRequests] = useState<AdminRequestRecord[]>(() => getAdminRequestRecords());

  useEffect(() => subscribeAdminRequestRecords(() => setClientRequests(getAdminRequestRecords())), []);
  const screenSummary = Object.values(clientRequests.reduce<Record<string, { view: string; count: number; errors: number; duration: number; cache: Record<string, number> }>>((summary, request) => {
    const entry = summary[request.view] || (summary[request.view] = { view: request.view, count: 0, errors: 0, duration: 0, cache: {} });
    entry.count += 1;
    entry.errors += request.status === null || request.status >= 400 ? 1 : 0;
    entry.duration += request.duration_ms;
    entry.cache[request.cache_outcome] = (entry.cache[request.cache_outcome] || 0) + 1;
    return summary;
  }, {}));

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ window: windowRange, limit: "100", page: String(page), surface });
    if (statusClass) query.set("statusClass", statusClass);
    const request = async () => {
      try {
        const response = await fetch(`/api/admin/api-traffic?${query}`, { cache: "no-store", signal: controller.signal });
        const payload = await readAdminObject(response);
        if (!response.ok) throw new Error(payload?.message || "API traffic could not be loaded.");
        const nextTotalPages = Math.max(1, Number(payload?.meta?.total_pages) || 1);
        setItems(Array.isArray(payload?.data?.items) ? payload.data.items : []);
        setTotal(Number(payload?.meta?.total) || 0);
        setTotalPages(nextTotalPages);
        setPage((current) => Math.min(current, nextTotalPages));
      } catch (cause) {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "API traffic could not be loaded.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    void request();
    return () => controller.abort();
  }, [page, statusClass, surface, windowRange, refreshKey]);

  return <div className="page-wrap workspace-page api-traffic-page">
    <PageHeader eyebrow="System operations" title="API Traffic" description="Review Admin or patient API traffic by source. Duration is Worker processing time; request bodies and patient data are never stored." />
    
    <section className="card" aria-label="API traffic history">
      <div className="traffic-toolbar">
        <div className="traffic-filters">
          <label className="sr-only" htmlFor="traffic-surface">Traffic source</label>
          <select id="traffic-surface" className="period-select" value={surface} onChange={(event) => { setLoading(true); setError(""); setPage(1); setSurface(event.target.value); }}>
            <option value="admin">Admin API</option><option value="patient">Patient API</option><option value="">All sources</option>
          </select>
          <label className="sr-only" htmlFor="traffic-window">Time window</label>
          <select id="traffic-window" className="period-select" value={windowRange} onChange={(event) => { setLoading(true); setError(""); setPage(1); setWindowRange(event.target.value); }}>
            <option value="1h">Last hour</option><option value="24h">Last 24 hours</option><option value="7d">Last 7 days</option><option value="30d">Last 30 days</option>
          </select>
          <label className="sr-only" htmlFor="traffic-status">Status filter</label>
          <select id="traffic-status" className="period-select" value={statusClass} onChange={(event) => { setLoading(true); setError(""); setPage(1); setStatusClass(event.target.value); }}>
            <option value="">All statuses</option><option value="2xx">2xx success</option><option value="4xx">4xx client errors</option><option value="5xx">5xx server errors</option>
          </select>
        </div>
        <div className="traffic-stats">
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700">
            <Activity size={14} className="text-teal-600" aria-hidden="true" />
            {loading ? "Loading traffic…" : error ? "Traffic count unavailable" : `${total.toLocaleString("en-IN")} requests in this window`}
          </div>
          <button type="button" className="button button-secondary button-small inline-flex items-center gap-1.5" onClick={() => { setLoading(true); setError(""); setRefreshKey((value) => value + 1); }} disabled={loading}>
            <RefreshCw size={13} className={loading ? "animate-spin" : ""} aria-hidden="true" /> Refresh
          </button>
        </div>
      </div>
      
      {error && <p role="alert" className="m-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      {!loading && !error && items.length === 0 && <p className="m-4 rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-600">No API traffic found for these filters.</p>}
      
      {!error && items.length > 0 && <div className="api-traffic-table-wrap">
        <table className="api-traffic-table">
          <colgroup>
            <col style={{ width: "17%" }} />
            <col style={{ width: "9%" }} />
            <col style={{ width: "31%" }} />
            <col style={{ width: "9%" }} />
            <col style={{ width: "10%" }} />
            <col style={{ width: "10%" }} />
            <col style={{ width: "14%" }} />
          </colgroup>
          <thead>
            <tr>
              <th>Time</th>
              <th>Source</th>
              <th>Request</th>
              <th>Status</th>
              <th>Worker time</th>
              <th>Cache policy</th>
              <th>Request ID</th>
            </tr>
          </thead>
          <tbody>{items.map((item) => <tr key={item.id}>
            <td className="whitespace-nowrap font-mono text-slate-600">{new Date(item.created_at).toLocaleString()}</td>
            <td className="whitespace-nowrap">
              <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${item.surface === "patient-api" ? "bg-teal-50 text-teal-700 border border-teal-200/60" : "bg-blue-50 text-blue-700 border border-blue-200/60"}`}>
                {item.surface === "patient-api" ? "Patient" : "Admin"}
              </span>
            </td>
            <td>
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-bold text-slate-700">{item.method}</span>
                <code className="text-xs truncate font-mono text-slate-800" title={item.route}>{item.route}</code>
              </div>
            </td>
            <td>
              <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold ${item.status >= 500 ? "bg-rose-50 text-rose-700 border border-rose-200" : item.status >= 400 ? "bg-amber-50 text-amber-700 border border-amber-200" : "bg-emerald-50 text-emerald-700 border border-emerald-200"}`}>
                {item.status || "—"}
              </span>
            </td>
            <td className="whitespace-nowrap font-mono text-slate-700">{Number(item.duration_ms).toFixed(1)} ms</td>
            <td className="truncate font-mono text-slate-500" title={item.cache_control || "—"}>{item.cache_control || "—"}</td>
            <td>
              <code className="font-mono text-slate-500 truncate block text-[11px]" title={item.request_id || "—"}>{item.request_id || "—"}</code>
            </td>
          </tr>)}</tbody>
        </table>
      </div>}
      
      {!error && totalPages > 1 && (
        <div className="traffic-footer">
          <span>Page {page} of {totalPages}</span>
          <div className="flex gap-2">
            <button type="button" className="button button-secondary button-small" onClick={() => { setLoading(true); setPage((current) => Math.max(1, current - 1)); }} disabled={loading || page <= 1}>Previous</button>
            <button type="button" className="button button-secondary button-small" onClick={() => { setLoading(true); setPage((current) => Math.min(totalPages, current + 1)); }} disabled={loading || page >= totalPages}>Next</button>
          </div>
        </div>
      )}
      
      <div className="px-5 py-2.5 bg-slate-50/70 border-t border-slate-100 text-[11px] text-slate-500">
        History is retained for up to 30 days. Only route templates and response metadata are recorded.
      </div>
    </section>
    
    <section className="card mt-6" aria-label="This tab request diagnostics">
      <div className="p-5 pb-3 border-b border-slate-100">
        <h2 className="text-base font-semibold text-slate-900">This tab’s Admin requests</h2>
        <p className="mt-1 text-xs text-slate-500">In-memory diagnostics from this browser tab only. Query strings, request bodies, headers, and record identifiers are not captured. API Traffic display requests are excluded.</p>
      </div>
      {clientRequests.length === 0 ? (
        <p className="p-5 text-sm text-slate-500">No Admin requests recorded in this tab yet.</p>
      ) : (
        <>
        <div className="api-traffic-table-wrap">
          <table className="api-traffic-table">
            <colgroup>
              <col style={{ width: "22%" }} />
              <col style={{ width: "14%" }} />
              <col style={{ width: "12%" }} />
              <col style={{ width: "18%" }} />
              <col style={{ width: "34%" }} />
            </colgroup>
            <thead><tr><th>Screen</th><th>Requests</th><th>Errors</th><th>Average time</th><th>Cache outcomes</th></tr></thead>
            <tbody>{screenSummary.map((summary) => <tr key={summary.view}>
              <td className="capitalize font-medium text-slate-800">{summary.view}</td>
              <td className="font-mono text-slate-700">{summary.count}</td>
              <td className="font-mono"><span className={summary.errors > 0 ? "font-bold text-rose-600" : "text-slate-400"}>{summary.errors}</span></td>
              <td className="whitespace-nowrap font-mono text-slate-700">{(summary.duration / summary.count).toFixed(1)} ms</td>
              <td className="text-xs text-slate-600 font-mono">{Object.entries(summary.cache).map(([outcome, count]) => `${outcome}: ${count}`).join(" · ")}</td>
            </tr>)}</tbody>
          </table>
        </div>
        <div className="api-traffic-table-wrap border-t border-slate-100">
          <table className="api-traffic-table">
            <colgroup>
              <col style={{ width: "18%" }} />
              <col style={{ width: "36%" }} />
              <col style={{ width: "10%" }} />
              <col style={{ width: "10%" }} />
              <col style={{ width: "12%" }} />
              <col style={{ width: "14%" }} />
            </colgroup>
            <thead><tr><th>Screen</th><th>Route template</th><th>Method</th><th>Status</th><th>Client time</th><th>Cache outcome</th></tr></thead>
            <tbody>{clientRequests.slice(0, 30).map((request) => <tr key={request.id}>
              <td className="capitalize text-slate-700 font-medium">{request.view}</td>
              <td><code className="break-all text-xs font-mono text-slate-800">{request.route}</code></td>
              <td><span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-bold text-slate-700">{request.method}</span></td>
              <td className="font-mono text-xs">{request.status ?? "Network error"}</td>
              <td className="whitespace-nowrap font-mono text-xs text-slate-700">{request.duration_ms.toFixed(1)} ms</td>
              <td className="text-xs text-slate-600 font-mono">{request.cache_outcome}</td>
            </tr>)}</tbody>
          </table>
        </div>
        </>
      )}
      <div className="px-5 py-2.5 bg-slate-50/70 border-t border-slate-100 text-[11px] text-slate-500">
        Keeping the latest 100 records in memory. Leaving this tab clears the diagnostics.
      </div>
    </section>
  </div>;
}
