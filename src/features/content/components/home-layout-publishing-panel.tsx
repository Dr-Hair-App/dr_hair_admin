"use client";

import { useEffect, useMemo, useState } from "react";
import type { BannerContentItem } from "../types";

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

export function HomeLayoutPublishingPanel({ banners, canEdit, canPublish, onToast }: {
  banners: BannerContentItem[];
  canEdit: boolean;
  canPublish: boolean;
  onToast: (message: string) => void;
}) {
  const [layout, setLayout] = useState<LayoutState>({ draftRevision: 0, activeRevision: 0, sections: [] });
  const [busy, setBusy] = useState<"save" | "publish" | "rollback" | null>(null);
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
        category: banner.category ?? banner.badge ?? "",
        badge: banner.badge ?? banner.category ?? "",
        ctaText: banner.ctaText,
        bannerPlacement: banner.placement ?? "Home hero",
        platforms: banner.platforms ?? ["web", "android", "ios"],
        featuredOfferCode: banner.featuredOfferCode ?? "",
        startsAt: banner.startsAt ?? "",
        endsAt: banner.endsAt ?? "",
        backgroundColor: banner.backgroundColor ?? "#fff7ed",
        backgroundType: banner.backgroundType ?? "solid",
        backgroundColorEnd: banner.backgroundColorEnd ?? "#fde68a",
        gradientAngle: banner.gradientAngle ?? 135,
        gradientStopStart: banner.gradientStopStart ?? 0,
        gradientStopEnd: banner.gradientStopEnd ?? 100,
        gradientCenterX: banner.gradientCenterX ?? 50,
        gradientCenterY: banner.gradientCenterY ?? 50,
        contentAlignment: banner.contentAlignment ?? "left",
        ctaPosition: banner.ctaPosition ?? "below_text",
        richTextTitle: banner.richTextTitle ?? false,
        titleColor: banner.titleColor ?? (banner.placement === "Home card" ? "#ffffff" : "#19375e"),
        titleAccentText: banner.titleAccentText ?? "",
        titleAccentColor: banner.titleAccentColor ?? "#0b8980",
        subtitleColor: banner.subtitleColor ?? (banner.placement === "Home card" ? "#ffffff" : "#465a70"),
        badgeColor: banner.badgeColor ?? "#ffffff",
        badgeTextColor: banner.badgeTextColor ?? "#1d5661",
        ctaColor: banner.ctaColor ?? "#1a365d",
        ctaTextColor: banner.ctaTextColor ?? "#ffffff",
        secondaryCtaLabel: banner.secondaryCtaLabel ?? "",
        secondaryActionUrl: banner.secondaryActionUrl ?? "",
        ...(banner.trustTitle ? { trustTitle: banner.trustTitle } : {}),
        ...(banner.trustSubtitle ? { trustSubtitle: banner.trustSubtitle } : {}),
        heightPercent: banner.heightPercent ?? (banner.placement === "Home card" ? 26 : 34),
        mediaAssets: banner.mediaAssets ?? null,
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
    const draft = (await draftResponse.json()) as LayoutApiPayload;
    if (!draftResponse.ok) throw new Error(draft.message || "Home layout could not be loaded.");
    const data = draft.data || {};
    setLayout({ draftRevision: Number(data.draftRevision || 0), activeRevision: Number(data.activeRevision || 0), sections: Array.isArray(data.sections) ? data.sections : [] });
    const historyPayload = (await historyResponse.json()) as LayoutApiPayload;
    if (historyResponse.ok) setHistory(Array.isArray(historyPayload?.data?.items) ? historyPayload.data.items : []);
  };

  const publishedSignature = useMemo(
    () =>
      banners
        .filter((banner) => String(banner.status).toLowerCase() === "published")
        .map((banner) =>
          JSON.stringify({
            id: banner.id,
            status: banner.status,
            updated: banner.updated,
            title: banner.title,
            subtitle: banner.subtitle,
            category: banner.category,
            badge: banner.badge,
            imageUrl: banner.imageUrl,
            ctaText: banner.ctaText,
            targetRoute: banner.targetRoute,
            placement: banner.placement,
            platforms: banner.platforms,
            sortOrder: banner.sortOrder,
            heightPercent: banner.heightPercent,
            backgroundColor: banner.backgroundColor,
            backgroundType: banner.backgroundType,
            backgroundColorEnd: banner.backgroundColorEnd,
            gradientAngle: banner.gradientAngle,
            gradientStopStart: banner.gradientStopStart,
            gradientStopEnd: banner.gradientStopEnd,
            gradientCenterX: banner.gradientCenterX,
            gradientCenterY: banner.gradientCenterY,
            contentAlignment: banner.contentAlignment,
            ctaPosition: banner.ctaPosition,
            richTextTitle: banner.richTextTitle,
            titleColor: banner.titleColor,
            titleAccentText: banner.titleAccentText,
            titleAccentColor: banner.titleAccentColor,
            subtitleColor: banner.subtitleColor,
            badgeColor: banner.badgeColor,
            badgeTextColor: banner.badgeTextColor,
            ctaColor: banner.ctaColor,
            ctaTextColor: banner.ctaTextColor,
            secondaryCtaLabel: banner.secondaryCtaLabel,
            secondaryActionUrl: banner.secondaryActionUrl,
            startsAt: banner.startsAt,
            endsAt: banner.endsAt,
            featuredOfferCode: banner.featuredOfferCode,
            mediaAssets: banner.mediaAssets,
            layers: banner.layers,
          }),
        )
        .join("|"),
    [banners],
  );
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void load().catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Home layout could not be loaded."));
    });
    return () => { cancelled = true; };
  }, [publishedSignature]);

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
    setBusy("publish"); setError("");
    try {
      await saveDraft();
      const response = await fetch(`/api/admin/content/home/${SURFACE}/publish`, {
        method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({ expectedActiveRevision: layout.activeRevision }),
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
  return <section className="mb-4 rounded-xl border border-teal-200 bg-teal-50/70 p-4" aria-label="Shared home publishing">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-semibold text-slate-900">Home page publishing</h3><span className="rounded-full border border-teal-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-teal-800">Live revision {layout.activeRevision}</span></div><p className="mt-1 text-xs text-slate-600">Ready to publish: {heroCount} hero banners · {cardCount} home cards. One publish updates the website and apps.</p></div>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={Boolean(busy) || !canEdit} onClick={() => void save()} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50">{busy === "save" ? "Checking & saving…" : "Save draft"}</button>
        <button type="button" disabled={Boolean(busy) || !canPublish} onClick={() => void publish()} className="rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{busy === "publish" ? "Checking & publishing…" : "Publish changes"}</button>
      </div>
    </div>
    {heroCount === 0 && <p className="mt-3 rounded-lg border border-amber-200 bg-white/80 px-3 py-2 text-xs leading-5 text-slate-700">No hero banner is published yet. The website will show its default Dr. Hair hero until you add a banner below and publish these changes.</p>}
    {error && <p role="alert" className="mt-3 text-xs text-red-700">{error}</p>}
    {history.length > 0 && <details className="mt-3 text-xs text-slate-600"><summary className="w-fit cursor-pointer font-medium">Revision history ({history.length})</summary><div className="mt-2 flex flex-wrap items-center gap-2">{history.slice(0, 5).map((entry) => <button type="button" key={entry.revision} disabled={busy || !canPublish || entry.revision === layout.activeRevision} onClick={() => void rollback(entry.revision)} className="rounded border border-slate-300 bg-white px-2 py-1 disabled:opacity-50">Restore revision {entry.revision}</button>)}</div></details>}
  </section>;
}
