"use client";

import { useEffect, useMemo, useState } from "react";
import type { BannerContentItem } from "../types";

type LayoutState = { draftRevision: number; activeRevision: number; sections: unknown[] };
const SURFACE = "mobile_home";

export function HomeLayoutPublishingPanel({ banners, canEdit, canPublish, onToast }: {
  banners: BannerContentItem[];
  canEdit: boolean;
  canPublish: boolean;
  onToast: (message: string) => void;
}) {
  const [layout, setLayout] = useState<LayoutState>({ draftRevision: 0, activeRevision: 0, sections: [] });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [cardsFirst, setCardsFirst] = useState(false);
  const [preview, setPreview] = useState<{ id: string; type: string; count: number }[] | null>(null);
  const [history, setHistory] = useState<{ revision: number; createdAt?: string; createdBy?: string }[]>([]);
  const sections = useMemo(() => {
    const publishable = banners.filter((banner) => String(banner.status).toLowerCase() === "published");
    const toItem = (banner: BannerContentItem) => ({
      id: banner.id,
      type: "banner",
      title: banner.title,
      subtitle: banner.subtitle,
      imageUrl: banner.imageUrl,
      actionUrl: banner.targetRoute,
      status: "published",
      sortOrder: banner.sortOrder ?? 0,
      metadata: {
        bannerPlacement: banner.placement ?? "Home hero",
        platforms: banner.platforms ?? ["web", "android", "ios"],
        startsAt: banner.startsAt,
        endsAt: banner.endsAt,
        ctaText: banner.ctaText,
        titleAccentText: banner.titleAccentText,
        titleAccentColor: banner.titleAccentColor,
        backgroundColor: banner.backgroundColor,
        contentAlignment: banner.contentAlignment,
        ctaPosition: banner.ctaPosition,
        layers: banner.layers,
      },
    });
    const hero = { id: "home-banners", type: "banner", order: cardsFirst ? 1 : 0, items: publishable.filter((item) => item.placement !== "Home card").map(toItem) };
    const cards = { id: "home-cards", type: "banner", order: cardsFirst ? 0 : 1, items: publishable.filter((item) => item.placement === "Home card").map(toItem) };
    const editorialSections = layout.sections.filter((section) =>
      Boolean(section && typeof section === "object" && (section as { type?: unknown }).type !== "banner"),
    );
    return cardsFirst ? [cards, hero, ...editorialSections] : [hero, cards, ...editorialSections];
  }, [banners, cardsFirst, layout.sections]);

  const load = async () => {
    const [draftResponse, historyResponse] = await Promise.all([
      fetch(`/api/admin/content/home/${SURFACE}`, { cache: "no-store" }),
      fetch(`/api/admin/content/home/${SURFACE}/revisions`, { cache: "no-store" }),
    ]);
    const draft = await draftResponse.json();
    if (!draftResponse.ok) throw new Error(draft.message || "Home layout could not be loaded.");
    const data = draft.data || {};
    setLayout({ draftRevision: Number(data.draftRevision || 0), activeRevision: Number(data.activeRevision || 0), sections: Array.isArray(data.sections) ? data.sections : [] });
    const historyPayload = await historyResponse.json();
    if (historyResponse.ok) setHistory(Array.isArray(historyPayload?.data?.items) ? historyPayload.data.items : []);
  };

  const publishedSignature = banners.filter((banner) => String(banner.status).toLowerCase() === "published").map((banner) => `${banner.id}:${banner.status}:${banner.updated}`).join("|");
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void load().catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Home layout could not be loaded."));
    });
    return () => { cancelled = true; };
  }, [publishedSignature]);

  const saveDraft = async () => {
    const response = await fetch(`/api/admin/content/home/${SURFACE}/draft`, {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ expectedDraftRevision: layout.draftRevision, sections }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || "Draft could not be saved.");
    setLayout((current) => ({ ...current, draftRevision: Number(result.data?.draftRevision || current.draftRevision + 1), sections }));
  };

  const save = async () => {
    setBusy(true); setError("");
    try { await saveDraft(); onToast("Shared home layout draft saved for web, Android and iOS."); }
    catch (reason) { const message = reason instanceof Error ? reason.message : "Draft could not be saved."; setError(message); onToast(message); }
    finally { setBusy(false); }
  };

  const publish = async () => {
    setBusy(true); setError("");
    try {
      await saveDraft();
      const response = await fetch(`/api/admin/content/home/${SURFACE}/publish`, {
        method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({ expectedActiveRevision: layout.activeRevision }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Home layout could not be published.");
      setLayout((current) => ({ ...current, activeRevision: Number(result.data?.revision || current.activeRevision + 1) }));
      await load();
      onToast("Home content published to web, Android and iOS.");
    } catch (reason) { const message = reason instanceof Error ? reason.message : "Home layout could not be published."; setError(message); onToast(message); }
    finally { setBusy(false); }
  };

  const requestPreview = async () => {
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/admin/content/home/${SURFACE}/preview`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sections }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Home layout preview failed.");
      setPreview((result.data?.sections || []).map((section: { id: string; type: string; items?: unknown[] }) => ({ id: section.id, type: section.type, count: section.items?.length || 0 })));
    } catch (reason) { const message = reason instanceof Error ? reason.message : "Home layout preview failed."; setError(message); onToast(message); }
    finally { setBusy(false); }
  };

  const rollback = async (revision: number) => {
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/admin/content/home/${SURFACE}/rollback`, { method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() }, body: JSON.stringify({ revision }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Rollback failed.");
      setLayout((current) => ({ ...current, activeRevision: Number(result.data?.revision || current.activeRevision + 1) }));
      await load(); onToast(`Revision ${revision} restored across web, Android and iOS.`);
    } catch (reason) { const message = reason instanceof Error ? reason.message : "Rollback failed."; setError(message); onToast(message); }
    finally { setBusy(false); }
  };

  if (!canEdit && !canPublish) return null;
  return <section className="mb-4 rounded-xl border border-teal-200 bg-teal-50/70 p-4" aria-label="Shared home publishing">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h3 className="text-sm font-semibold text-slate-900">Shared home content</h3><p className="mt-1 text-xs text-slate-600">Web, Android and iOS receive one published revision. Active revision: {layout.activeRevision} · Draft: {layout.draftRevision} · {sections.reduce((count, section) => count + (section.items as unknown[]).length, 0)} published banners.</p></div>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => setCardsFirst((value) => !value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50">Move {cardsFirst ? "hero" : "cards"} first</button>
        <button type="button" disabled={busy} onClick={() => void requestPreview()} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50">Preview layout</button>
        <button type="button" disabled={busy || !canEdit} onClick={() => void save()} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50">Save layout draft</button>
        <button type="button" disabled={busy || !canPublish} onClick={() => void publish()} className="rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Publish to all apps</button>
      </div>
    </div>
    {preview && <div role="status" className="mt-3 flex flex-wrap gap-2 text-xs text-slate-700"><strong>Preview:</strong>{preview.map((section) => <span key={section.id} className="rounded bg-white px-2 py-1">{section.id === "home-banners" ? "Hero banners" : section.id === "home-cards" ? "Home cards" : section.type} · {section.count}</span>)}</div>}
    {error && <p role="alert" className="mt-3 text-xs text-red-700">{error}</p>}
    {history.length > 0 && <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-600"><span>Revision history:</span>{history.slice(0, 5).map((entry) => <button type="button" key={entry.revision} disabled={busy || !canPublish || entry.revision === layout.activeRevision} onClick={() => void rollback(entry.revision)} className="rounded border border-slate-300 bg-white px-2 py-1 disabled:opacity-50">Restore {entry.revision}</button>)}</div>}
  </section>;
}
