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
    const hero = { id: "home-banners", type: "banner", order: 0, items: publishable.filter((item) => item.placement !== "Home card").map(toItem) };
    const cards = { id: "home-cards", type: "banner", order: 1, items: publishable.filter((item) => item.placement === "Home card").map(toItem) };
    const editorialSections = layout.sections.filter((section) =>
      Boolean(section && typeof section === "object" && (section as { type?: unknown }).type !== "banner"),
    );
    return [hero, cards, ...editorialSections];
  }, [banners, layout.sections]);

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
  const bannerSections = sections as { id: string; items: unknown[] }[];
  const heroCount = bannerSections.find((section) => section.id === "home-banners")?.items.length ?? 0;
  const cardCount = bannerSections.find((section) => section.id === "home-cards")?.items.length ?? 0;
  return <section className="mb-4 rounded-xl border border-teal-200 bg-teal-50/70 p-4" aria-label="Shared home publishing">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-semibold text-slate-900">Home page publishing</h3><span className="rounded-full border border-teal-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-teal-800">Live revision {layout.activeRevision}</span></div><p className="mt-1 text-xs text-slate-600">Ready to publish: {heroCount} hero banners · {cardCount} home cards. One publish updates the website and apps.</p></div>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy || !canEdit} onClick={() => void save()} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50">{busy ? "Saving…" : "Save draft"}</button>
        <button type="button" disabled={busy || !canPublish} onClick={() => void publish()} className="rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{busy ? "Publishing…" : "Publish changes"}</button>
      </div>
    </div>
    {heroCount === 0 && <p className="mt-3 rounded-lg border border-amber-200 bg-white/80 px-3 py-2 text-xs leading-5 text-slate-700">No hero banner is published yet. The website will show its default Dr. Hair hero until you add a banner below and publish these changes.</p>}
    {error && <p role="alert" className="mt-3 text-xs text-red-700">{error}</p>}
    {history.length > 0 && <details className="mt-3 text-xs text-slate-600"><summary className="w-fit cursor-pointer font-medium">Revision history ({history.length})</summary><div className="mt-2 flex flex-wrap items-center gap-2">{history.slice(0, 5).map((entry) => <button type="button" key={entry.revision} disabled={busy || !canPublish || entry.revision === layout.activeRevision} onClick={() => void rollback(entry.revision)} className="rounded border border-slate-300 bg-white px-2 py-1 disabled:opacity-50">Restore revision {entry.revision}</button>)}</div></details>}
  </section>;
}
