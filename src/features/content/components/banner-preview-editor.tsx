"use client";

import { useRef, useState } from "react";
import { BatteryFull, Bell, ChevronDown, ChevronUp, Eye, EyeOff, Grip, Menu, Monitor, Signal, Smartphone, Tablet, Wifi } from "lucide-react";
import type { BannerContentItem, BannerLayerId, BannerLayerLayout } from "../types";

const layerNames: Record<BannerLayerId, string> = {
  image: "Banner image",
  badge: "Care badge",
  title: "Heading",
  subtitle: "Supporting copy",
  cta: "Action button",
};

export function buildBannerBackgroundCss({
  backgroundType = "solid",
  backgroundColor = "#fff7ed",
  backgroundColorEnd = "#fde68a",
  gradientAngle = 135,
  gradientStopStart = 0,
  gradientStopEnd = 100,
  gradientCenterX = 50,
  gradientCenterY = 50,
}: {
  backgroundType?: "solid" | "linear" | "radial";
  backgroundColor?: string;
  backgroundColorEnd?: string;
  gradientAngle?: number;
  gradientStopStart?: number;
  gradientStopEnd?: number;
  gradientCenterX?: number;
  gradientCenterY?: number;
}): string {
  if (backgroundType === "linear") {
    return `linear-gradient(${gradientAngle}deg, ${backgroundColor} ${gradientStopStart}%, ${backgroundColorEnd} ${gradientStopEnd}%)`;
  }
  if (backgroundType === "radial") {
    return `radial-gradient(circle at ${gradientCenterX}% ${gradientCenterY}%, ${backgroundColor} ${gradientStopStart}%, ${backgroundColorEnd} ${gradientStopEnd}%)`;
  }
  return backgroundColor;
}

export function createDefaultBannerLayers(placement: BannerContentItem["placement"] = "Home hero"): BannerLayerLayout {
  if (placement === "Home card") {
    return {
      image: { x: 0, y: 0, width: 100, height: 100, z: 0, visible: true, fit: "cover" },
      badge: { x: 6, y: 11, width: 76, height: 14, z: 2, visible: true },
      title: { x: 6, y: 45, width: 87, height: 24, z: 3, visible: true },
      subtitle: { x: 6, y: 68, width: 87, height: 16, z: 4, visible: true },
      cta: { x: 6, y: 84, width: 62, height: 14, z: 5, visible: true },
    };
  }
  return {
    image: { x: 38, y: 30, width: 78, height: 70, z: 0, visible: true, fit: "contain" },
    badge: { x: 6, y: 17, width: 49, height: 12, z: 2, visible: true },
      title: { x: 6, y: 33, width: 45, height: 27, z: 3, visible: true },
      subtitle: { x: 6, y: 59, width: 48, height: 14, z: 4, visible: false },
    cta: { x: 6, y: 76, width: 48, height: 17, z: 5, visible: true },
  };
}

export function normalizeBannerLayers(value: unknown, placement: BannerContentItem["placement"] = "Home hero"): BannerLayerLayout {
  const defaults = createDefaultBannerLayers(placement);
  if (!value || typeof value !== "object" || Array.isArray(value)) return defaults;
  const source = value as Partial<BannerLayerLayout>;
  return Object.fromEntries((Object.keys(defaults) as BannerLayerId[]).map((id) => {
    const candidate = source[id];
    if (!candidate || typeof candidate !== "object") return [id, defaults[id]];
    const isImage = id === "image";
    const bounded = (number: unknown, fallback: number, min: number, max: number) =>
      typeof number === "number" && Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback;
    const width = bounded(candidate.width, defaults[id].width, 8, isImage ? 200 : 100);
    const height = bounded(candidate.height, defaults[id].height, 6, isImage ? 200 : 100);
    return [id, {
      x: bounded(candidate.x, defaults[id].x, isImage ? -100 : 0, isImage ? 100 : 100 - width),
      y: bounded(candidate.y, defaults[id].y, isImage ? -100 : 0, isImage ? 100 : 100 - height),
      width,
      height,
      z: bounded(candidate.z, defaults[id].z, 0, 10),
      visible: typeof candidate.visible === "boolean" ? candidate.visible : defaults[id].visible,
      ...(id === "image" ? { fit: candidate.fit === "cover" ? "cover" as const : "contain" as const } : {}),
    }];
  })) as BannerLayerLayout;
}

function PercentNumberInput({
  label,
  value,
  min,
  max,
  onCommit,
  resetKey,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onCommit: (value: number) => void;
  resetKey: string;
}) {
  void resetKey;
  const [draft, setDraft] = useState(String(Math.round(value)));
  const commit = () => {
    const parsed = Number(draft);
    if (!Number.isFinite(parsed)) {
      setDraft(String(Math.round(value)));
      return;
    }
    const next = Math.max(min, Math.min(max, Math.round(parsed)));
    setDraft(String(next));
    onCommit(next);
  };
  return <input
    className="banner-layer-number-input"
    aria-label={label}
    inputMode="decimal"
    type="text"
    value={draft}
    onChange={(event) => setDraft(event.target.value)}
    onBlur={commit}
    onKeyDown={(event) => {
      if (event.key === "Enter") { event.preventDefault(); commit(); event.currentTarget.blur(); }
      if (event.key === "Escape") { setDraft(String(Math.round(value))); event.currentTarget.blur(); }
    }}
  />;
}

type BannerPreviewEditorProps = {
  placement: BannerContentItem["placement"];
  layers: BannerLayerLayout;
  onLayersChange: (layers: BannerLayerLayout) => void;
  onResetLayout: () => void;
  title: string;
  subtitle: string;
  badge: string;
  cta: string;
  richTextTitle: boolean;
  titleColor: string;
  titleAccentText: string;
  titleAccentColor: string;
  subtitleColor: string;
  badgeColor: string;
  badgeTextColor: string;
  ctaColor: string;
  ctaTextColor: string;
  secondaryCtaLabel?: string;
  backgroundColor: string;
  backgroundType: "solid" | "linear" | "radial";
  backgroundColorEnd: string;
  gradientAngle: number;
  gradientStopStart: number;
  gradientStopEnd: number;
  gradientCenterX: number;
  gradientCenterY: number;
  onTitleChange?: (value: string) => void;
  onSubtitleChange?: (value: string) => void;
  onBadgeChange?: (value: string) => void;
  onCtaChange?: (value: string) => void;
  heightPercent: number;
  onHeightPercentChange: (height: number) => void;
  contentAlignment: "left" | "center" | "right";
  imageUrl: string;
  previewDevice: "mobile" | "tablet" | "web";
  onPreviewDeviceChange: (device: "mobile" | "tablet" | "web") => void;
};

export function BannerPreviewEditor({
  placement, layers, onLayersChange, onResetLayout, title, subtitle, badge, cta, richTextTitle, titleColor, titleAccentText, titleAccentColor, subtitleColor, badgeColor, badgeTextColor, ctaColor, ctaTextColor, secondaryCtaLabel, backgroundColor, backgroundType, backgroundColorEnd, gradientAngle, gradientStopStart, gradientStopEnd, gradientCenterX, gradientCenterY, onTitleChange, onSubtitleChange, onBadgeChange, onCtaChange, heightPercent, onHeightPercentChange, contentAlignment, imageUrl,
  previewDevice, onPreviewDeviceChange,
}: BannerPreviewEditorProps) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const gestureRef = useRef<{
    id: BannerLayerId;
    mode: "move" | "resize";
    pointerId: number;
    x: number;
    y: number;
    canvasWidth: number;
    canvasHeight: number;
    start: BannerLayerLayout[BannerLayerId];
  } | null>(null);
  const [selectedLayer, setSelectedLayer] = useState<BannerLayerId>("image");
  const [editingTextLayer, setEditingTextLayer] = useState<Exclude<BannerLayerId, "image"> | null>(null);
  const isHero = placement === "Home hero";
  const orderedLayers = (Object.keys(layerNames) as BannerLayerId[]).sort((a, b) => layers[b].z - layers[a].z);
  const selected = layers[selectedLayer];
  const resolvedBackground = buildBannerBackgroundCss({
    backgroundType,
    backgroundColor,
    backgroundColorEnd,
    gradientAngle,
    gradientStopStart,
    gradientStopEnd,
    gradientCenterX,
    gradientCenterY,
  });

  const beginGesture = (event: React.PointerEvent, id: BannerLayerId, mode: "move" | "resize") => {
    if (event.button !== 0 || !canvasRef.current) return;
    event.preventDefault();
    event.stopPropagation();
    const bounds = canvasRef.current.getBoundingClientRect();
    canvasRef.current.setPointerCapture(event.pointerId);
    setSelectedLayer(id);
    gestureRef.current = {
      id,
      mode,
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      canvasWidth: bounds.width,
      canvasHeight: bounds.height,
      start: { ...layers[id] },
    };
  };

  const updateGesture = (event: React.PointerEvent<HTMLDivElement>) => {
    const gesture = gestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const deltaX = ((event.clientX - gesture.x) / gesture.canvasWidth) * 100;
    const deltaY = ((event.clientY - gesture.y) / gesture.canvasHeight) * 100;
    onLayersChange({
      ...layers,
      [gesture.id]: gesture.mode === "move"
        ? {
            ...gesture.start,
            x: Math.max(gesture.id === "image" ? -100 : 0, Math.min(gesture.id === "image" ? 100 : 100 - gesture.start.width, gesture.start.x + deltaX)),
            y: Math.max(gesture.id === "image" ? -100 : 0, Math.min(gesture.id === "image" ? 100 : 100 - gesture.start.height, gesture.start.y + deltaY)),
          }
        : {
            ...gesture.start,
            width: Math.max(8, Math.min(gesture.id === "image" ? 200 : 100 - gesture.start.x, gesture.start.width + deltaX)),
            height: Math.max(6, Math.min(gesture.id === "image" ? 200 : 100 - gesture.start.y, gesture.start.height + deltaY)),
          },
    });
  };

  const finishGesture = (event: React.PointerEvent<HTMLDivElement>) => {
    if (gestureRef.current?.pointerId !== event.pointerId) return;
    gestureRef.current = null;
    if (canvasRef.current?.hasPointerCapture(event.pointerId)) canvasRef.current.releasePointerCapture(event.pointerId);
  };

  const updateLayer = (id: BannerLayerId, updates: Partial<BannerLayerLayout[BannerLayerId]>) => {
    onLayersChange({ ...layers, [id]: { ...layers[id], ...updates } });
  };

  const moveLayerInStack = (id: BannerLayerId, direction: -1 | 1) => {
    const sorted = (Object.keys(layerNames) as BannerLayerId[]).sort((a, b) => layers[a].z - layers[b].z);
    const index = sorted.indexOf(id);
    const neighborIndex = index + direction;
    if (neighborIndex < 0 || neighborIndex >= sorted.length) return;
    const neighbor = sorted[neighborIndex];
    const currentZ = layers[id].z;
    const neighborZ = layers[neighbor].z;
    onLayersChange({
      ...layers,
      [id]: { ...layers[id], z: neighborZ },
      [neighbor]: { ...layers[neighbor], z: currentZ },
    });
  };

  const renderInlineEditor = (id: Exclude<BannerLayerId, "image">, currentValue: string, onCommit?: (next: string) => void) => (
    <input
      autoFocus
      type="text"
      className="banner-inline-text-input"
      value={currentValue}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => onCommit?.(e.target.value)}
      onBlur={() => setEditingTextLayer(null)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === "Escape") {
          e.preventDefault();
          setEditingTextLayer(null);
        }
      }}
    />
  );

  const renderLayerContent = (id: BannerLayerId) => {
    if (id === "image") {
      const source = imageUrl || (isHero ? "/images/hair_bennar.png" : "");
      return source
        ? <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="banner-editor-image" src={source} alt="" draggable={false} style={{ objectFit: layers.image.fit || (isHero ? "contain" : "cover") }} />
          </>
        : <div className="banner-editor-image-empty" aria-hidden="true" />;
    }
    if (id === "badge") {
      if (editingTextLayer === "badge") return renderInlineEditor("badge", badge, onBadgeChange);
      return <span className="banner-editor-badge" style={{ backgroundColor: badgeColor, color: badgeTextColor }}>{badge || (isHero ? "Personal Care" : "Featured")}</span>;
    }
    if (id === "title") {
      if (editingTextLayer === "title") return renderInlineEditor("title", title, onTitleChange);
      const value = title.trim() || "Your hair care journey starts right here";
      const accent = richTextTitle ? titleAccentText.trim() : "";
      const accentIndex = accent ? value.indexOf(accent) : -1;
      return <strong className={`banner-editor-title ${isHero ? "is-hero" : "is-card"}`} style={{ color: titleColor }}>
        {accentIndex < 0 ? value : <>{value.slice(0, accentIndex)}<span style={{ color: titleAccentColor }}>{accent}</span>{value.slice(accentIndex + accent.length)}</>}
      </strong>;
    }
    if (id === "subtitle") {
      if (editingTextLayer === "subtitle") return renderInlineEditor("subtitle", subtitle, onSubtitleChange);
      return <span className="banner-editor-subtitle" style={{ color: subtitleColor }}>{subtitle.trim() || "Thoughtful care, made for your journey."}</span>;
    }
    if (editingTextLayer === "cta") return renderInlineEditor("cta", cta, onCtaChange);
    return <span className="banner-editor-cta" style={{ backgroundColor: ctaColor, color: ctaTextColor }}>{cta.trim() || "Free Hair Test"}<span aria-hidden="true"> →</span></span>;
  };

  const deviceIndex = previewDevice === "mobile" ? 0 : previewDevice === "tablet" ? 1 : 2;

  return (
    <aside className={`banner-builder-preview banner-builder-preview--${previewDevice}`} id="banner-live-preview">
      <div className="banner-preview-toolbar">
        <div><h3>Live app preview</h3><p>{previewDevice === "web" ? "Web preview matches portal.drhairindia.com desktop proportions." : isHero ? "Home hero uses the current Dr. Hair home screen proportions." : "Standard banner appears as a compact home feed card."}</p></div>
        <div className="banner-preview-device-switch" role="group" aria-label="Preview device size">
          <span
            aria-hidden="true"
            className="banner-preview-device-pill"
            style={{ transform: `translateX(${deviceIndex * 100}%)` }}
          />
          <button type="button" aria-pressed={previewDevice === "mobile"} onClick={() => onPreviewDeviceChange("mobile")} aria-label="Mobile preview"><Smartphone size={13} /><span>Mobile</span></button>
          <button type="button" aria-pressed={previewDevice === "tablet"} onClick={() => onPreviewDeviceChange("tablet")} aria-label="Tablet preview"><Tablet size={13} /><span>Tablet</span></button>
          <button type="button" aria-pressed={previewDevice === "web"} onClick={() => onPreviewDeviceChange("web")} aria-label="Web preview"><Monitor size={13} /><span>Web</span></button>
        </div>
      </div>

      <div className="banner-figma-stage">
      {previewDevice === "web" ? (
        <div className="banner-device-frame banner-device-frame--web" data-testid="banner-web-preview">
          <div className="banner-web-topbar">
            <div className="banner-web-dots"><span /><span /><span /></div>
            <div className="banner-web-url">portal.drhairindia.com</div>
          </div>
          <div className="banner-web-navbar">
            <strong className="banner-web-brand">Dr.Hair</strong>
            <div className="banner-web-navlinks">
              <span className="is-active">Home</span>
              <span>Products</span>
              <span>Reviews</span>
              <span>Video Stories</span>
              <span>About</span>
              <span>Get App</span>
            </div>
            <span className="banner-web-navcta">Create account</span>
          </div>
          <div
            className={`banner-web-hero banner-web-hero--${isHero ? "hero" : "card"}`}
            style={{
              background: resolvedBackground,
              textAlign: contentAlignment,
            }}
          >
            <div
              className={`banner-web-hero-copy${layers.image.visible === false ? " is-full" : ""}`}
              style={{
                alignItems: contentAlignment === "center" ? "center" : contentAlignment === "right" ? "flex-end" : "flex-start",
              }}
            >
              {layers.badge.visible && (
                <span className="banner-web-badge" style={{ backgroundColor: badgeColor, color: badgeTextColor }}>
                  {badge || (isHero ? "Surgeon-led hair restoration" : "Featured")}
                </span>
              )}
              {layers.title.visible && (
                <h4 className="banner-web-title" style={{ color: titleColor }}>
                  {(() => {
                    const value = title.trim() || "Hair transplant in Jaipur, by the surgeon you actually meet.";
                    const accent = richTextTitle ? titleAccentText.trim() : "";
                    const accentIndex = accent ? value.indexOf(accent) : -1;
                    return accentIndex < 0 ? value : <>{value.slice(0, accentIndex)}<span style={{ color: titleAccentColor }}>{accent}</span>{value.slice(accentIndex + accent.length)}</>;
                  })()}
                </h4>
              )}
              {layers.subtitle.visible && (
                <p className="banner-web-subtitle" style={{ color: subtitleColor }}>
                  {subtitle.trim() || "Dr. Jai Bansal has performed more than 4,000 hair transplants over 15 years."}
                </p>
              )}
              {layers.cta.visible && (
                <div
                  className="banner-web-actions"
                  style={{
                    justifyContent: contentAlignment === "center" ? "center" : contentAlignment === "right" ? "flex-end" : "flex-start",
                  }}
                >
                  <span className="banner-web-cta" style={{ backgroundColor: ctaColor, color: ctaTextColor }}>
                    {cta.trim() || "Start Free Hair Assessment"} →
                  </span>
                  {secondaryCtaLabel?.trim() && (
                    <span className="banner-web-cta-secondary" style={{ color: titleColor, borderColor: `${titleColor}33` }}>
                      {secondaryCtaLabel.trim()}
                    </span>
                  )}
                </div>
              )}
            </div>
            {layers.image.visible && (
              <div className="banner-web-hero-media">
                {(imageUrl || isHero) ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={imageUrl || "/images/hair_bennar.png"}
                      alt=""
                      draggable={false}
                      style={{ objectFit: layers.image.fit || (isHero ? "contain" : "cover") }}
                    />
                  </>
                ) : (
                  <div className="banner-editor-image-empty" aria-hidden="true" />
                )}
                {isHero && (
                  <div className="banner-web-trust-pill">
                    <strong>Care led by your surgeon</strong>
                    <small>Dr. Jai Bansal · Jaipur &amp; New Delhi</small>
                  </div>
                )}
              </div>
            )}
          </div>
          {isHero && (
            <div className="banner-web-metrics">
              <span><strong>4,000+</strong><small>Transplants</small></span>
              <span><strong>15+ Yrs</strong><small>Surgeon Led</small></span>
              <span><strong>4.8/5</strong><small>550+ Ratings</small></span>
            </div>
          )}
          <div className="banner-device-note">{placement} · Web home screen preview (portal.drhairindia.com)</div>
        </div>
      ) : (
      <div className={`banner-device-frame banner-device-frame--${previewDevice}`}>
        <div className="banner-device-notch" />
        <div className="banner-device-status"><span>9:41</span><span className="inline-flex items-center gap-1" aria-label="Signal, Wi-Fi, and battery"><Signal size={9} /><Wifi size={9} /><BatteryFull size={11} /></span></div>
        <div className="banner-device-appbar"><Menu size={17} className="banner-device-menu" aria-hidden="true" /><strong>Dr. Hair</strong><Bell size={16} className="banner-device-bell" aria-hidden="true" /></div>
        <div
          ref={canvasRef}
          className={`banner-device-art banner-device-art--${isHero ? "hero" : "card"}`}
          data-testid="banner-canvas"
          style={{ "--banner-background": resolvedBackground, background: resolvedBackground, aspectRatio: `${previewDevice === "mobile" ? 390 : 768} / ${Math.round((previewDevice === "mobile" ? 844 : 1024) * heightPercent / 100)}` } as React.CSSProperties}
          onPointerMove={updateGesture}
          onPointerUp={finishGesture}
          onPointerCancel={finishGesture}
        >
          {(Object.keys(layerNames) as BannerLayerId[])
            .filter((id) => layers[id].visible)
            .sort((a, b) => layers[a].z - layers[b].z)
            .map((id) => {
              const layout = layers[id];
              const isSelected = selectedLayer === id;
              return (
                <div
                  key={id}
                  className={`banner-editor-layer banner-editor-layer--${id}${isSelected ? " is-selected" : ""}`}
                  data-banner-layer-id={id}
                  data-testid={`banner-layer-${id}`}
                  aria-label={layerNames[id]}
                  style={{
                    left: `${layout.x}%`, top: `${layout.y}%`, width: `${layout.width}%`, height: `${layout.height}%`, zIndex: layout.z,
                    // Let the visible layer receive input so admins can select
                    // and drag it directly on the canvas. Higher z-index layers
                    // naturally receive clicks where layers overlap; the layer
                    // list remains available for fully covered elements.
                    pointerEvents: "auto",
                    ...(id !== "image" ? {
                      alignItems: contentAlignment === "left" ? "flex-start" : contentAlignment === "center" ? "center" : "flex-end",
                      textAlign: contentAlignment,
                    } : {}),
                  }}
                  onPointerDown={(event) => beginGesture(event, id, "move")}
                  onClick={() => setSelectedLayer(id)}
                  onDoubleClick={() => {
                    if (id !== "image") setEditingTextLayer(id);
                  }}
                >
                  {renderLayerContent(id)}
                  {isSelected && <button type="button" className="banner-editor-resize-handle" aria-label={`Resize ${layerNames[id]}`} onPointerDown={(event) => beginGesture(event, id, "resize")} />}
                </div>
              );
            })}
        </div>
        {isHero
          ? <div className="banner-device-below"><span /><span /><span /></div>
          : <div className="banner-device-below banner-device-below--card"><span /><span /></div>}
        <div className="banner-device-note">{placement} · Preview is scaled to the selected device · Double-click text to edit</div>
      </div>
      )}
      </div>

      <section className="banner-layer-panel" aria-label="Banner layers">
        <div className="banner-layer-panel-heading"><div><h4>Layers</h4><p>Click a layer in preview or select it below. Drag to move; resize from its corner.</p></div><button type="button" onClick={() => { onResetLayout(); setSelectedLayer("image"); }}>Reset layout</button></div>
        <div className="banner-layer-list">
          {orderedLayers.map((id, index) => (
            <div key={id} className={`banner-layer-row${selectedLayer === id ? " is-active" : ""}`}>
              <button type="button" className="banner-layer-select" onClick={() => setSelectedLayer(id)}><Grip size={13} /><span>{layerNames[id]}</span></button>
              <button type="button" className="banner-layer-visibility" aria-label={`${layers[id].visible ? "Hide" : "Show"} ${layerNames[id]}`} onClick={() => updateLayer(id, { visible: !layers[id].visible })}>{layers[id].visible ? <Eye size={13} /> : <EyeOff size={13} />}</button>
              <button type="button" className="banner-layer-order" aria-label={`Bring ${layerNames[id]} forward`} disabled={index === 0} onClick={() => moveLayerInStack(id, 1)}><ChevronUp size={13} /></button>
              <button type="button" className="banner-layer-order" aria-label={`Send ${layerNames[id]} backward`} disabled={index === orderedLayers.length - 1} onClick={() => moveLayerInStack(id, -1)}><ChevronDown size={13} /></button>
            </div>
          ))}
        </div>
        <div className="banner-layer-inspector">
          <div className="banner-layer-inspector-title"><strong>{layerNames[selectedLayer]}</strong><span>Drag or enter a value</span></div>
          {selectedLayer === "image" && <label>Image fit<select aria-label="Image fit" value={selected.fit || (isHero ? "contain" : "cover")} onChange={(event) => updateLayer("image", { fit: event.target.value as "cover" | "contain" })}><option value="contain">Contain</option><option value="cover">Cover</option></select></label>}
          <div className="banner-layer-ranges">
            <label>Left <input aria-label="Layer left position" type="range" min={selectedLayer === "image" ? -100 : 0} max={selectedLayer === "image" ? 100 : Math.round(100 - selected.width)} value={Math.round(selected.x)} onChange={(event) => updateLayer(selectedLayer, { x: Number(event.target.value) })} /><PercentNumberInput key={`${selectedLayer}:x:${selected.x}`} label="Layer left value" value={selected.x} min={selectedLayer === "image" ? -100 : 0} max={selectedLayer === "image" ? 100 : 100 - selected.width} onCommit={(x) => updateLayer(selectedLayer, { x })} resetKey={`${selectedLayer}:x:${selected.x}`} /></label>
            <label>Top <input aria-label="Layer top position" type="range" min={selectedLayer === "image" ? -100 : 0} max={selectedLayer === "image" ? 100 : Math.round(100 - selected.height)} value={Math.round(selected.y)} onChange={(event) => updateLayer(selectedLayer, { y: Number(event.target.value) })} /><PercentNumberInput key={`${selectedLayer}:y:${selected.y}`} label="Layer top value" value={selected.y} min={selectedLayer === "image" ? -100 : 0} max={selectedLayer === "image" ? 100 : 100 - selected.height} onCommit={(y) => updateLayer(selectedLayer, { y })} resetKey={`${selectedLayer}:y:${selected.y}`} /></label>
            <label>Width <input aria-label="Layer width" type="range" min="8" max={selectedLayer === "image" ? 200 : Math.round(100 - selected.x)} value={Math.round(selected.width)} onChange={(event) => updateLayer(selectedLayer, { width: Number(event.target.value) })} /><PercentNumberInput key={`${selectedLayer}:width:${selected.width}`} label="Layer width value" value={selected.width} min={8} max={selectedLayer === "image" ? 200 : 100 - selected.x} onCommit={(width) => updateLayer(selectedLayer, { width })} resetKey={`${selectedLayer}:width:${selected.width}`} /></label>
            <label>Height <input aria-label="Layer height" type="range" min="6" max={selectedLayer === "image" ? 200 : Math.round(100 - selected.y)} value={Math.round(selected.height)} onChange={(event) => updateLayer(selectedLayer, { height: Number(event.target.value) })} /><PercentNumberInput key={`${selectedLayer}:height:${selected.height}`} label="Layer height value" value={selected.height} min={6} max={selectedLayer === "image" ? 200 : 100 - selected.y} onCommit={(height) => updateLayer(selectedLayer, { height })} resetKey={`${selectedLayer}:height:${selected.height}`} /></label>
          </div>
          <label className="banner-height-control">Banner height <input aria-label="Banner height" type="range" min="18" max="52" value={heightPercent} onChange={(event) => onHeightPercentChange(Number(event.target.value))} /><PercentNumberInput key={`banner-height:${heightPercent}`} label="Banner height value" value={heightPercent} min={18} max={52} onCommit={onHeightPercentChange} resetKey={`banner-height:${heightPercent}`} /></label>
        </div>
      </section>
    </aside>
  );
}
