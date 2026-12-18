"use client";

import { useEffect, useState } from "react";
import { HomeContentLibrary } from "./home-content-library";

type LayoutState = { draftRevision: number; activeRevision: number; sections: unknown[] };
type LayoutApiPayload = {
  message?: string;
  data?: {
    draftRevision?: number;
    activeRevision?: number;
    revision?: number;
    sections?: unknown[];
    items?: { revision: number; createdAt?: string; createdBy?: string }[];
  };
};
const SURFACE = "mobile_home";

export type EditableOverlay = { id: string; title: string; type: "dialog" | "bottom_sheet"; subtitle?: string; content?: string; imageUrl?: string; actionUrl?: string; metadata?: Record<string, unknown> };
export function HomeLayoutPublishingPanel({ canEdit, canPublish, onToast, onEditOverlay, onEditBanner }: {
  canEdit: boolean;
  canPublish: boolean;
  onToast: (message: string) => void;
  onEditOverlay: (item: EditableOverlay) => void;
  onEditBanner: (item: Record<string, unknown>) => void;
}) {
  const [layout, setLayout] = useState<LayoutState>({ draftRevision: 0, activeRevision: 0, sections: [] });
  const [busy, setBusy] = useState<"save" | "publish" | "rollback" | null>(null);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [confirmation, setConfirmation] = useState<"publish" | number | null>(null);
  const [history, setHistory] = useState<{ revision: number; createdAt?: string; createdBy?: string }[]>([]);
  const sections = layout.sections;

  const load = async () => {
    const [draftResponse, historyResponse] = await Promise.all([
      fetch(`/api/admin/content/home/${SURFACE}`, { cache: "no-store" }),
      fetch(`/api/admin/content/home/${SURFACE}/revisions`, { cache: "no-store" }),
    ]);
    const draft = (await draftResponse.json()) as LayoutApiPayload;
    if (!draftResponse.ok) throw new Error(draft.message || "Home layout could not be loaded.");
    const data = draft.data || {};
    setLayout({ draftRevision: Number(data.draftRevision || 0), activeRevision: Number(data.activeRevision || 0), sections: Array.isArray(data.sections) ? data.sections : [] });
    setLoaded(true);
    const historyPayload = (await historyResponse.json()) as LayoutApiPayload;
    if (historyResponse.ok) setHistory(Array.isArray(historyPayload?.data?.items) ? historyPayload.data.items : []);
  };

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void load().catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Home layout could not be loaded."));
    });
    return () => { cancelled = true; };
  }, []);

  const saveDraft = async () => {
    const previewResponse = await fetch(`/api/admin/content/home/${SURFACE}/preview`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sections }),
    });
    const previewResult = (await previewResponse.json()) as LayoutApiPayload;
    if (!previewResponse.ok) throw new Error(previewResult.message || "Home layout could not be validated.");
    const validatedSections = Array.isArray(previewResult.data?.sections) ? previewResult.data.sections : sections;
    const response = await fetch(`/api/admin/content/home/${SURFACE}/draft`, {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ expectedDraftRevision: layout.draftRevision, sections: validatedSections }),
    });
    const result = (await response.json()) as LayoutApiPayload;
    if (!response.ok) throw new Error(result.message || "Draft could not be saved.");
    setLayout((current) => ({ ...current, draftRevision: Number(result.data?.draftRevision || current.draftRevision + 1), sections: validatedSections }));
  };

  const save = async () => {
    setBusy("save"); setError("");
    try { await saveDraft(); onToast("Shared home layout draft saved for web, Android and iOS."); }
    catch (reason) { const message = reason instanceof Error ? reason.message : "Draft could not be saved."; setError(message); onToast(message); }
    finally { setBusy(null); }
  };

  const publish = async () => {
    setConfirmation(null);
    setBusy("publish"); setError("");
    try {
      const response = await fetch(`/api/admin/content/home/${SURFACE}/publish`, {
        method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({ expectedActiveRevision: layout.activeRevision, expectedDraftRevision: layout.draftRevision }),
      });
      const result = (await response.json()) as LayoutApiPayload;
      if (!response.ok) throw new Error(result.message || "Home layout could not be published.");
      setLayout((current) => ({ ...current, activeRevision: Number(result.data?.revision || current.activeRevision + 1) }));
      await load();
      onToast("Home content published to web, Android and iOS.");
    } catch (reason) { const message = reason instanceof Error ? reason.message : "Home layout could not be published."; setError(message); onToast(message); }
    finally { setBusy(null); }
  };

  const rollback = async (revision: number) => {
    setConfirmation(null);
    setBusy("rollback"); setError("");
    try {
      const response = await fetch(`/api/admin/content/home/${SURFACE}/rollback`, { method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() }, body: JSON.stringify({ revision }) });
      const result = (await response.json()) as LayoutApiPayload;
      if (!response.ok) throw new Error(result.message || "Rollback failed.");
      setLayout((current) => ({ ...current, activeRevision: Number(result.data?.revision || current.activeRevision + 1) }));
      await load(); onToast(`Revision ${revision} restored across web, Android and iOS.`);
    } catch (reason) { const message = reason instanceof Error ? reason.message : "Rollback failed."; setError(message); onToast(message); }
    finally { setBusy(null); }
  };

  if (!canEdit && !canPublish) return null;
  const bannerSections = sections as { id: string; items: unknown[] }[];
  const heroCount = bannerSections.find((section) => section.id === "home-banners")?.items.length ?? 0;
  const cardCount = bannerSections.find((section) => section.id === "home-cards")?.items.length ?? 0;
  const overlayCount = layout.sections.reduce<number>((total, section) => {
    if (!section || typeof section !== "object") return total;
    const value = section as { type?: unknown; items?: unknown[] };
    return ["dialog", "bottom_sheet"].includes(String(value.type)) ? total + (Array.isArray(value.items) ? value.items.length : 0) : total;
  }, 0);
  const changeItem = async (sectionId: string, itemId: string, duplicate: boolean) => {
    setBusy("save");
    try {
      const next = sections.map((entry) => {
        const section = entry as { id: string; items: { id: string; title?: string }[] };
        if (section.id !== sectionId || !Array.isArray(section.items)) return entry;
        const item = section.items.find((candidate) => candidate.id === itemId);
        if (!item) throw new Error("This item no longer exists.");
        const items = duplicate
          ? [...section.items, { ...item, id: `item-${crypto.randomUUID()}`, title: ((item.title || "Untitled") + " copy").slice(0, 160) }]
          : section.items.filter((candidate) => candidate.id !== itemId);
        return { ...section, items };
      });
      const response = await fetch(`/api/admin/content/home/${SURFACE}/draft`, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expectedDraftRevision: layout.draftRevision, sections: next }),
      });
      const result = (await response.json()) as LayoutApiPayload;
      if (!response.ok) throw new Error(result.message || "Draft update failed.");
      await load();
      onToast(duplicate ? "Item duplicated in the draft." : "Item removed from the draft.");
    } catch (reason) { onToast(reason instanceof Error ? reason.message : "Draft update failed."); }
    finally { setBusy(null); }
  };
  return <section className="home-layout-panel" aria-label="Shared home publishing">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-semibold text-slate-900">Home page publishing</h3><span className="rounded-full border border-teal-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-teal-800">Live revision {layout.activeRevision}</span></div><p className="mt-1 text-xs text-slate-600">Ready to publish: {heroCount} hero banners · {cardCount} home cards · {overlayCount} dialogs or sheets. One publish updates the website and apps.</p></div>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={Boolean(busy) || !canEdit} onClick={() => void save()} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50">{busy === "save" ? "Checking & saving…" : "Save draft"}</button>
        <button type="button" disabled={!loaded || !layout.draftRevision || Boolean(busy) || !canPublish} onClick={() => setConfirmation("publish")} className="rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{busy === "publish" ? "Checking & publishing…" : "Review & publish"}</button>
      </div>
    </div>
    {heroCount === 0 && <p className="mt-3 rounded-lg border border-amber-200 bg-white/80 px-3 py-2 text-xs leading-5 text-slate-700">No hero banner is published yet. The website will show its default Dr. Hair hero until you add a banner below and publish these changes.</p>}
    {error && <p role="alert" className="mt-3 text-xs text-red-700">{error}</p>}
    <HomeContentLibrary sections={sections} canEdit={canEdit} busy={!loaded || Boolean(busy)}
      onEditBanner={onEditBanner} onEditOverlay={onEditOverlay}
      onChange={(sectionId, itemId, duplicate) => void changeItem(sectionId, itemId, duplicate)} />
    {history.length > 0 && <details className="mt-3 text-xs text-slate-600"><summary className="w-fit cursor-pointer font-medium">Revision history ({history.length})</summary><div className="mt-2 flex flex-wrap items-center gap-2">{history.map((entry) => <button type="button" key={entry.revision} disabled={Boolean(busy) || !canPublish || entry.revision === layout.activeRevision} onClick={() => setConfirmation(entry.revision)} className="rounded border border-slate-300 bg-white px-2 py-1 disabled:opacity-50">Restore revision {entry.revision}</button>)}</div></details>}
    {confirmation !== null && <dialog open className="fixed inset-0 z-50 m-auto max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl" aria-label="Confirm publishing action">
      <h3 className="font-semibold text-slate-900">{confirmation === "publish" ? "Publish saved home layout?" : `Restore revision ${confirmation}?`}</h3>
      <p className="my-3 text-sm text-slate-600">{confirmation === "publish" ? `Publish saved draft revision ${layout.draftRevision} to the home experience.` : "This creates a new live revision from the selected version."}</p>
      <div className="flex justify-end gap-3"><button type="button" onClick={() => setConfirmation(null)}>Cancel</button><button type="button" onClick={() => confirmation === "publish" ? void publish() : void rollback(confirmation)}>{confirmation === "publish" ? "Publish" : "Restore"}</button></div>
    </dialog>}
  </section>;
}
