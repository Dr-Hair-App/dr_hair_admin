"use client";

import { useCallback, useEffect, useState } from "react";

const DEFAULT_SIGNER = "26a52cd0e32d50b11e801b74c001709ff4c1cf8b9a1d5670e8b661fc97200c1f";
const MAX_APK_BYTES = 500 * 1024 * 1024;

type Release = { id: string; version_name: string; version_code: number; status: string; channel: string; published_at: string | null };
type ApiResponse = { data?: { items?: Release[]; id?: string; chunkBytes?: number; partCount?: number }; error?: { message?: string }; message?: string };
type ReleaseForm = { versionName: string; versionCode: string; minSupportedBuild: string; minSdk: string; releaseNotes: string };

const initialForm: ReleaseForm = {
  versionName: "", versionCode: "", minSupportedBuild: "0", minSdk: "24", releaseNotes: "",
};

function responseMessage(body: ApiResponse, fallback: string) {
  return body.error?.message || body.message || fallback;
}

async function readResponse(response: Response): Promise<ApiResponse> {
  try { return await response.json() as ApiResponse; } catch { return {}; }
}

function hex(bytes: ArrayBuffer) {
  return Array.from(new Uint8Array(bytes), (value) => value.toString(16).padStart(2, "0")).join("");
}

function suggestedNextVersion(releases: Release[]) {
  const latest = releases
    .filter((release) => release.channel === "direct")
    .reduce<Release | null>((current, release) => !current || release.version_code > current.version_code ? release : current, null);
  const build = String((latest?.version_code || 0) + 1);
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(latest?.version_name || "1.0.0");
  const versionName = match ? `${match[1]}.${match[2]}.${Number(match[3]) + 1}` : "1.0.1";
  return { versionName, versionCode: build };
}

export function DirectReleasesPanel() {
  const [releases, setReleases] = useState<Release[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [publishId, setPublishId] = useState<string | null>(null);
  const [apk, setApk] = useState<File | null>(null);
  const [signatureConfirmed, setSignatureConfirmed] = useState(false);
  const [form, setForm] = useState<ReleaseForm>(initialForm);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/app-releases", { cache: "no-store" });
      const body = await readResponse(response);
      if (!response.ok || !Array.isArray(body.data?.items)) throw new Error(responseMessage(body, "Could not load releases."));
      setReleases(body.data.items);
      setForm((current) => current.versionName || current.versionCode
        ? current
        : { ...current, ...suggestedNextVersion(body.data!.items!) });
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load releases.");
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { void Promise.resolve().then(refresh); }, [refresh]);

  async function uploadApk(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    if (!apk || busy) return;
    const versionName = form.versionName.trim();
    const versionCode = Number(form.versionCode);
    const minSupportedBuild = Number(form.minSupportedBuild);
    const minSdk = Number(form.minSdk);
    const signerSha256 = DEFAULT_SIGNER;
    if (!/^\d+\.\d+\.\d+$/.test(versionName) || !Number.isSafeInteger(versionCode) || versionCode < 1 ||
        !Number.isSafeInteger(minSupportedBuild) || minSupportedBuild < 0 || minSupportedBuild > versionCode ||
        !Number.isSafeInteger(minSdk) || minSdk < 1 ||
        form.releaseNotes.trim().length > 4000) {
      setError("Check version, build, minimum supported build, SDK, signer fingerprint and release notes.");
      return;
    }
    if (!signatureConfirmed) {
      setError("Confirm that you checked this APK signer with apksigner before uploading.");
      return;
    }
    if (!apk.name.toLowerCase().endsWith(".apk") || apk.size < 1 || apk.size > MAX_APK_BYTES) {
      setError("Choose an APK file up to 500 MB.");
      return;
    }
    setBusy(true);
    setError("");
    setUploadProgress(0);
    let uploadId: string | null = null;
    try {
      const sha256 = hex(await crypto.subtle.digest("SHA-256", await apk.arrayBuffer()));
      const startResponse = await fetch("/api/admin/app-releases/uploads", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packageId: "com.drhair", versionName, versionCode, minSupportedBuild, minSdk,
          sizeBytes: apk.size, sha256, signerSha256, signatureVerified: signatureConfirmed, releaseNotes: form.releaseNotes.trim() }),
      });
      const started = await readResponse(startResponse);
      if (!startResponse.ok || !started.data?.id || !started.data.chunkBytes || !started.data.partCount) {
        throw new Error(responseMessage(started, "APK upload could not be started."));
      }
      uploadId = started.data.id;
      const chunkBytes = started.data.chunkBytes;
      const partCount = started.data.partCount;
      for (let part = 0; part < partCount; part += 1) {
        const chunk = apk.slice(part * chunkBytes, Math.min(apk.size, (part + 1) * chunkBytes));
        const response = await fetch(`/api/admin/app-releases/uploads/${encodeURIComponent(uploadId)}/parts/${part + 1}`, {
          method: "PUT", headers: { "Content-Type": "application/octet-stream" }, body: chunk,
        });
        const body = await readResponse(response);
        if (!response.ok) throw new Error(responseMessage(body, `APK upload stopped at part ${part + 1}.`));
        setUploadProgress(Math.round(((part + 1) / partCount) * 100));
      }
      const completeResponse = await fetch(`/api/admin/app-releases/uploads/${encodeURIComponent(uploadId)}/complete`, { method: "POST" });
      const completed = await readResponse(completeResponse);
      if (!completeResponse.ok) throw new Error(responseMessage(completed, "APK upload could not be verified."));
      setUploadProgress(null);
      setApk(null);
      setSignatureConfirmed(false);
      setForm(initialForm);
      formElement.reset();
      await refresh();
    } catch (err) {
      if (uploadId) {
        await fetch(`/api/admin/app-releases/uploads/${encodeURIComponent(uploadId)}/abort`, { method: "POST" }).catch(() => undefined);
      }
      setError(err instanceof Error ? err.message : "APK upload failed.");
      setUploadProgress(null);
    } finally { setBusy(false); }
  }

  async function suspend() {
    if (!selected || reason.trim().length < 8 || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/app-releases/${encodeURIComponent(selected)}/suspend`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reason: reason.trim() }),
      });
      const body = await readResponse(response);
      if (!response.ok) throw new Error(responseMessage(body, "Release could not be suspended."));
      setSelected(null);
      setReason("");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Release could not be suspended.");
    } finally { setBusy(false); }
  }

  async function publish() {
    if (!publishId || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/app-releases/${encodeURIComponent(publishId)}/publish`, { method: "POST" });
      const body = await readResponse(response);
      if (!response.ok) throw new Error(responseMessage(body, "Release could not be published."));
      setPublishId(null);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Release could not be published.");
    } finally { setBusy(false); }
  }

  return <section className="rounded-2xl border border-slate-200 bg-white p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h3 className="text-base font-bold">Android app downloads</h3><p className="text-sm text-slate-600">Upload a signed APK, check its details, then publish it on the website and in the app.</p></div>
    </div>
    {error && <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"><p role="alert">{error}</p><button className="button" type="button" disabled={busy} onClick={() => { setLoading(true); void refresh(); }}>Retry</button></div>}

    <form className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4" onSubmit={uploadApk}>
      <h4 className="font-semibold">Upload a new release</h4>
      <p className="mt-1 text-xs leading-5 text-slate-600">Choose the APK built with the official Dr. Hair signing key. It stays private until you publish it.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="field"><span>APK file</span><input type="file" accept=".apk,application/vnd.android.package-archive" required disabled={busy} onChange={(event) => setApk(event.currentTarget.files?.[0] || null)} /></label>
        <label className="field"><span>App version</span><input required pattern="\d+\.\d+\.\d+" placeholder="1.0.3" value={form.versionName} disabled={busy} onChange={(event) => setForm((old) => ({ ...old, versionName: event.target.value }))} /></label>
        <label className="field"><span>Build number</span><input required type="number" min="1" max="2100000000" placeholder="18" value={form.versionCode} disabled={busy} onChange={(event) => setForm((old) => ({ ...old, versionCode: event.target.value }))} /></label>
      </div>
      <details className="mt-4 rounded-lg border border-slate-200 bg-white px-3 py-2.5">
        <summary className="cursor-pointer text-xs font-semibold text-slate-700">Advanced release options</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="field"><span>Minimum supported build</span><input required type="number" min="0" max={form.versionCode || undefined} value={form.minSupportedBuild} disabled={busy} onChange={(event) => setForm((old) => ({ ...old, minSupportedBuild: event.target.value }))} /><small>Older app builds below this number will be asked to update.</small></label>
          <label className="field"><span>Minimum Android SDK</span><input required type="number" min="1" max="100" value={form.minSdk} disabled={busy} onChange={(event) => setForm((old) => ({ ...old, minSdk: event.target.value }))} /></label>
          <label className="field sm:col-span-2"><span>Release notes (optional)</span><textarea maxLength={4000} value={form.releaseNotes} disabled={busy} onChange={(event) => setForm((old) => ({ ...old, releaseNotes: event.target.value }))} /></label>
          <p className="sm:col-span-2 break-all rounded-lg bg-slate-50 p-2 text-[11px] text-slate-600">Approved signing certificate: <code>{DEFAULT_SIGNER}</code></p>
          <p className="sm:col-span-2 text-[11px] leading-5 text-slate-600">To check an APK on your computer, run <code>apksigner verify --print-certs your-app.apk</code> and compare its certificate SHA-256 with the approved value above.</p>
        </div>
      </details>
      <label className="mt-3 flex items-start gap-2 text-xs leading-5 text-slate-700"><input type="checkbox" checked={signatureConfirmed} disabled={busy} onChange={(event) => setSignatureConfirmed(event.target.checked)} /><span>I confirmed this APK uses the approved Dr. Hair signing certificate.</span></label>
      {uploadProgress !== null && <div className="mt-3" role="status" aria-live="polite"><div className="flex justify-between text-xs"><span>Uploading and verifying</span><span>{uploadProgress}%</span></div><progress className="mt-1 w-full" max={100} value={uploadProgress} /></div>}
      <button className="button button-primary mt-4" type="submit" disabled={busy || loading || !apk || !signatureConfirmed}>{busy ? uploadProgress !== null ? `Uploading ${uploadProgress}%…` : "Working…" : "Upload and verify"}</button>
    </form>

    {loading ? <p className="mt-4 text-sm" role="status">Loading releases…</p> : releases.length === 0 ? <p className="mt-4 text-sm text-slate-600">No releases uploaded yet.</p> : <div className="mt-4 space-y-2">{releases.map((release) => <div key={release.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3"><div><p className="font-semibold">Version {release.version_name} · build {release.version_code}</p><p className="text-xs capitalize text-slate-600">{release.status}</p></div>{release.channel === "direct" && release.status === "published" && <button className="button" type="button" onClick={() => { setSelected(release.id); setReason(""); }}>Suspend download</button>}{release.channel === "direct" && release.status === "verified" && <button className="button button-primary" type="button" onClick={() => setPublishId(release.id)}>Publish download</button>}</div>)}</div>}
    {publishId && <div className="mt-4 rounded-xl border border-teal-200 bg-teal-50 p-4"><p className="text-sm font-semibold">Publish this release?</p><p className="mt-1 text-xs">It will appear on the website download page and become available to eligible app users.</p><div className="mt-3 flex gap-2"><button className="button button-primary" type="button" disabled={busy} onClick={() => void publish()}>{busy ? "Publishing…" : "Publish release"}</button><button className="button" type="button" disabled={busy} onClick={() => setPublishId(null)}>Cancel</button></div></div>}
    {selected && <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4"><p className="text-sm font-semibold">Suspend this release?</p><p className="mt-1 text-xs">The app and website will stop offering this APK.</p><label className="field mt-3"><span>Reason</span><textarea value={reason} maxLength={300} onChange={(event) => setReason(event.target.value)} /></label><div className="mt-3 flex gap-2"><button className="button button-primary" type="button" disabled={busy || reason.trim().length < 8} onClick={() => void suspend()}>{busy ? "Suspending…" : "Confirm suspension"}</button><button className="button" type="button" disabled={busy} onClick={() => setSelected(null)}>Cancel</button></div></div>}
  </section>;
}
