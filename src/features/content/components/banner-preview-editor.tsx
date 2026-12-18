"use client";

import { useEffect, useRef, useState } from "react";
import { BatteryFull, Bell, ChevronDown, ChevronUp, Eye, EyeOff, Grip, ImagePlus, Menu, Monitor, MousePointer2, Plus, Save, Signal, Smartphone, Tablet, Trash2, Type, Wifi, X } from "lucide-react";
import { SduiCanvasText } from "./sdui-canvas-text";
import { SduiDeviceFrame } from "./sdui-device-frame";
import { SduiLayerList } from "./sdui-layer-list";
import { textStyleCss, type SduiTextStyles } from "../lib/sdui-typography";
import type { BannerContentItem, BannerLayerId, BannerLayerLayout } from "../types";
import { bannerAppearanceStyle, colorWithOpacity, defaultBannerAppearance, type BannerAppearance } from "../lib/banner-appearance";

const layerNames: Record<BannerLayerId, string> = {
  image: "Banner image",
  badge: "Care badge",
  title: "Heading",
  subtitle: "Supporting copy",
  cta: "Action button",
  extra1: "Layer 1",
  extra2: "Layer 2",
  extra3: "Layer 3",
};

const extraLayerIds = ["extra1", "extra2", "extra3"] as const;
const emptyExtraLayers = () => Object.fromEntries(extraLayerIds.map((id, index) => [id, {
  x: 12, y: 12, width: 40, height: 20, z: 6 + index, visible: false,
}])) as Pick<BannerLayerLayout, typeof extraLayerIds[number]>;

export function buildBannerBackgroundCss({
  backgroundType = "solid",
  backgroundColor = "#fff7ed",
  backgroundColorEnd = "#fde68a",
  gradientAngle = 135,
  gradientStopStart = 0,
  gradientStopEnd = 100,
  gradientCenterX = 50,
  gradientCenterY = 50,
  fillOpacity = 100,
}: {
  backgroundType?: "solid" | "linear" | "radial";
  backgroundColor?: string;
  backgroundColorEnd?: string;
  gradientAngle?: number;
  gradientStopStart?: number;
  gradientStopEnd?: number;
  gradientCenterX?: number;
  gradientCenterY?: number;
  fillOpacity?: number;
}): string {
  if (fillOpacity < 100) {
    backgroundColor = colorWithOpacity(backgroundColor, fillOpacity);
    backgroundColorEnd = colorWithOpacity(backgroundColorEnd, fillOpacity);
  }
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
      ...emptyExtraLayers(),
      image: { x: 0, y: 0, width: 100, height: 100, z: 0, visible: true, fit: "cover" },
      badge: { x: 6, y: 11, width: 76, height: 14, z: 2, visible: true },
      title: { x: 6, y: 45, width: 87, height: 24, z: 3, visible: true },
      subtitle: { x: 6, y: 68, width: 87, height: 16, z: 4, visible: true },
      cta: { x: 6, y: 84, width: 62, height: 14, z: 5, visible: true },
    };
  }
  return {
    ...emptyExtraLayers(),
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
      ...(candidate.kind === "text" || candidate.kind === "image" ? {
        kind: candidate.kind,
        text: typeof candidate.text === "string" ? candidate.text.slice(0, 200) : "",
        color: typeof candidate.color === "string" ? candidate.color : "#19375e",
        src: typeof candidate.src === "string" ? candidate.src : "",
      } : {}),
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
      if (event.key === "Enter") {
        event.preventDefault();
        commit();
        event.currentTarget.blur();
      }
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        event.nativeEvent.stopPropagation();
        setDraft(String(Math.round(value)));
        event.currentTarget.blur();
      }
    }}
  />;
}

export function BannerLayersPanel({
  placement,
  onSelectPlacement,
  layers,
  onLayersChange,
  onResetLayout,
  selectedLayer,
  onSelectLayer,
  heightPercent,
  onHeightPercentChange,
}: {
  placement: BannerContentItem["placement"];
  onSelectPlacement: (placement: "Home hero" | "Home card") => void;
  layers: BannerLayerLayout;
  onLayersChange: (layers: BannerLayerLayout) => void;
  onResetLayout: () => void;
  selectedLayer: BannerLayerId;
  onSelectLayer: (id: BannerLayerId) => void;
  heightPercent: number;
  onHeightPercentChange: (height: number) => void;
}) {
  const orderedLayers = (Object.keys(layerNames) as BannerLayerId[]).filter((id) => !id.startsWith("extra") || layers[id].kind).sort((a, b) => layers[b].z - layers[a].z);

  const updateLayer = (id: BannerLayerId, updates: Partial<BannerLayerLayout[BannerLayerId]>) => {
    onLayersChange({ ...layers, [id]: { ...layers[id], ...updates } });
  };

  const moveLayerInStack = (id: BannerLayerId, direction: -1 | 1) => {
    const sorted = (Object.keys(layerNames) as BannerLayerId[]).filter((key) => !key.startsWith("extra") || layers[key].kind).sort((a, b) => layers[a].z - layers[b].z);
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

  return (
    <aside className="banner-layer-panel" aria-label="Banner layers">
      <div className="banner-preset-section">
        <span className="banner-rail-eyebrow">Banner layout</span>
        <div className="banner-preset-grid" role="group" aria-label="Banner layout">
          <button
            type="button"
            data-testid="banner-layout-hero"
            aria-pressed={placement === "Home hero"}
            onClick={() => onSelectPlacement("Home hero")}
            className={`banner-layout-choice${placement === "Home hero" ? " is-selected" : ""}`}
          >
            <span className="banner-layout-thumb banner-layout-thumb--hero"><i /><b /></span>
            <span><strong>Hero banner</strong><small>Top of home screen</small></span>
          </button>
          <button
            type="button"
            data-testid="banner-layout-card"
            aria-pressed={placement === "Home card"}
            onClick={() => onSelectPlacement("Home card")}
            className={`banner-layout-choice${placement === "Home card" ? " is-selected" : ""}`}
          >
            <span className="banner-layout-thumb banner-layout-thumb--card"><i /><b /></span>
            <span><strong>Standard banner</strong><small>Compact home card</small></span>
          </button>
        </div>
      </div>

      <div className="banner-layer-panel-heading">
        <div>
          <h4>Layers</h4>
          <p>Click a layer in preview or select below. Drag to move; resize corner.</p>
        </div>
        <button type="button" onClick={() => { onResetLayout(); onSelectLayer("image"); }}>Reset layout</button>
      </div>

      <SduiLayerList rows={orderedLayers.map((id) => ({ id, label: layerNames[id], visible: layers[id].visible }))}
        selected={selectedLayer} onSelect={(id) => onSelectLayer(id as BannerLayerId)}
        onToggle={(id) => updateLayer(id as BannerLayerId, { visible: !layers[id as BannerLayerId].visible })}
        onMove={(id, direction) => moveLayerInStack(id as BannerLayerId, direction)} />
      {selectedLayer.startsWith("extra") && layers[selectedLayer].kind && <div className="extra-layer-properties">
        {layers[selectedLayer].kind === "text" ? <>
      <span>Double-click the canvas text to edit.</span>
          <label>Text color<input type="color" value={layers[selectedLayer].color || "#19375e"} onChange={(event) => updateLayer(selectedLayer, { color: event.target.value })} /></label>
        </> : <label>Image URL<input type="url" value={layers[selectedLayer].src ?? ""} placeholder="https://…" onChange={(event) => updateLayer(selectedLayer, { src: event.target.value })} /></label>}
        <button type="button" onClick={() => { updateLayer(selectedLayer, { kind: undefined, visible: false, text: "", src: "" }); onSelectLayer("image"); }}>Remove layer</button>
      </div>}

      <label className="banner-height-control">
        Banner height
        <PercentNumberInput
          key={`banner-height:${heightPercent}`}
          label="Banner height value"
          value={heightPercent}
          min={18}
          max={52}
          onCommit={onHeightPercentChange}
          resetKey={`banner-height:${heightPercent}`}
        />
      </label>
    </aside>
  );
}

export function BannerTransformInspector({
  placement,
  layers,
  onLayersChange,
  selectedLayer,
}: {
  placement: BannerContentItem["placement"];
  layers: BannerLayerLayout;
  onLayersChange: (layers: BannerLayerLayout) => void;
  selectedLayer: BannerLayerId;
}) {
  const isHero = placement === "Home hero";
  const selected = layers[selectedLayer];
  const updateLayer = (id: BannerLayerId, updates: Partial<BannerLayerLayout[BannerLayerId]>) => {
    onLayersChange({ ...layers, [id]: { ...layers[id], ...updates } });
  };

  return (
    <div className="banner-layer-inspector">
      <div className="banner-layer-inspector-title">
        <strong>{layerNames[selectedLayer]}</strong>
        <span>Drag on canvas or enter a value</span>
      </div>
      {selectedLayer === "image" && (
        <label className="banner-layer-fit-row">
          <span>Image fit</span>
          <select
            aria-label="Image fit"
            value={selected.fit || (isHero ? "contain" : "cover")}
            onChange={(event) => updateLayer("image", { fit: event.target.value as "cover" | "contain" })}
          >
            <option value="contain">Contain</option>
            <option value="cover">Cover</option>
          </select>
        </label>
      )}
      <div className="banner-layer-ranges">
        <label>
          Left
          <PercentNumberInput
            key={`${selectedLayer}:x:${selected.x}`}
            label="Layer left value"
            value={selected.x}
            min={selectedLayer === "image" ? -100 : 0}
            max={selectedLayer === "image" ? 100 : 100 - selected.width}
            onCommit={(x) => updateLayer(selectedLayer, { x })}
            resetKey={`${selectedLayer}:x:${selected.x}`}
          />
        </label>
        <label>
          Top
          <PercentNumberInput
            key={`${selectedLayer}:y:${selected.y}`}
            label="Layer top value"
            value={selected.y}
            min={selectedLayer === "image" ? -100 : 0}
            max={selectedLayer === "image" ? 100 : 100 - selected.height}
            onCommit={(y) => updateLayer(selectedLayer, { y })}
            resetKey={`${selectedLayer}:y:${selected.y}`}
          />
        </label>
        <label>
          Width
          <PercentNumberInput
            key={`${selectedLayer}:width:${selected.width}`}
            label="Layer width value"
            value={selected.width}
            min={8}
            max={selectedLayer === "image" ? 200 : 100 - selected.x}
            onCommit={(width) => updateLayer(selectedLayer, { width })}
            resetKey={`${selectedLayer}:width:${selected.width}`}
          />
        </label>
        <label>
          Height
          <PercentNumberInput
            key={`${selectedLayer}:height:${selected.height}`}
            label="Layer height value"
            value={selected.height}
            min={6}
            max={selectedLayer === "image" ? 200 : 100 - selected.y}
            onCommit={(height) => updateLayer(selectedLayer, { height })}
            resetKey={`${selectedLayer}:height:${selected.height}`}
          />
        </label>
      </div>
    </div>
  );
}

type BannerPreviewEditorProps = {
  previewMode?: "banner" | "dialog" | "bottom_sheet";
  animationPreset?: "none" | "fade" | "slide_up" | "scale" | "fade_slide";
  animationDurationMs?: number;
  animationDelayMs?: number;
  overlayMessage?: string;
  placement: BannerContentItem["placement"];
  layers: BannerLayerLayout;
  onLayersChange: (layers: BannerLayerLayout) => void;
  onResetLayout?: () => void;
  selectedLayer?: BannerLayerId;
  onSelectLayer?: (id: BannerLayerId) => void;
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
  trustTitle?: string;
  trustSubtitle?: string;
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
  onHeightPercentChange?: (height: number) => void;
  contentAlignment: "left" | "center" | "right";
  imageUrl: string;
  onImageFile?: (file: File) => void;
  onUploadLayerImage?: (file: File) => Promise<string>;
  appearance?: BannerAppearance;
  onSave?: () => void;
  onCancel?: () => void;
  saveLabel?: string;
  saving?: boolean;
  modeSwitch?: React.ReactNode;
  textStyles?: SduiTextStyles;
  selectedOverlayText?: string;
  onSelectOverlayText?: (id: string) => void;
  onDeleteOverlayLayer?: () => void;
  onOverlayMessageChange?: (value: string) => void;
  hiddenOverlayLayers?: string[];
  overlayLayers?: BannerLayerLayout;
  overlayOrder?: string[];
  overlayColors?: { subtitle: string; message: string };
  onOverlayLayersChange?: (layers: BannerLayerLayout) => void;
  sheetHeightPercent?: number;
  onSheetHeightChange?: (height: number) => void;
  selectedTextLayers?: string[];
  onSelectAllText?: () => void;
  previewDevice: "mobile" | "tablet" | "web";
  onPreviewDeviceChange: (device: "mobile" | "tablet" | "web") => void;
};

export function BannerPreviewEditor({
  previewMode = "banner",
  animationPreset = "none",
  animationDurationMs = 320,
  animationDelayMs = 0,
  overlayMessage = "",
  placement,
  layers,
  onLayersChange,
  selectedLayer: controlledSelectedLayer,
  onSelectLayer,
  title,
  subtitle,
  badge,
  cta,
  richTextTitle,
  titleColor,
  titleAccentText,
  titleAccentColor,
  subtitleColor,
  badgeColor,
  badgeTextColor,
  ctaColor,
  ctaTextColor,
  secondaryCtaLabel,
  trustTitle,
  trustSubtitle,
  backgroundColor,
  backgroundType,
  backgroundColorEnd,
  gradientAngle,
  gradientStopStart,
  gradientStopEnd,
  gradientCenterX,
  gradientCenterY,
  onTitleChange,
  onSubtitleChange,
  onBadgeChange,
  onCtaChange,
  heightPercent,
  onHeightPercentChange,
  onImageFile,
  onUploadLayerImage,
  appearance = defaultBannerAppearance,
  onSave,
  onCancel,
  saveLabel = "Save banner",
  saving = false,
  modeSwitch,
  textStyles = {},
  selectedOverlayText = "title",
  onSelectOverlayText,
  onDeleteOverlayLayer,
  onOverlayMessageChange,
  hiddenOverlayLayers = [],
  overlayLayers,
  overlayOrder = ["image", "title", "subtitle", "message", "extra1", "extra2", "extra3", "cta"],
  overlayColors,
  onOverlayLayersChange,
  sheetHeightPercent = 0,
  onSheetHeightChange,
  selectedTextLayers = [],
  onSelectAllText,
  contentAlignment,
  imageUrl,
  previewDevice,
  onPreviewDeviceChange,
}: BannerPreviewEditorProps) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const heightGesture = useRef<{ pointerId: number; y: number; value: number; scale: number } | null>(null);
  const [imageDragOver, setImageDragOver] = useState(false);
  const [showWebsite, setShowWebsite] = useState(false);
  const [previewOnly, setPreviewOnly] = useState(false);
  const [addLayerMenu, setAddLayerMenu] = useState(false);
  const [uploadingLayer, setUploadingLayer] = useState(false);
  const imageInput = useRef<HTMLInputElement>(null);
  const layerImageInput = useRef<HTMLInputElement>(null);
  const pendingImageLayer = useRef<BannerLayerId>("extra1");
  const sheetResize = useRef<{ y: number; height: number; frameHeight: number } | null>(null);
  const overlaySurface = useRef<HTMLDivElement>(null);
  const uploadLayerImage = async (file: File, id: BannerLayerId) => {
    if (!onUploadLayerImage) return;
    setUploadingLayer(true);
    try {
      const src = await onUploadLayerImage(file);
      if (previewMode !== "banner" && overlayLayers) onOverlayLayersChange?.({ ...overlayLayers, [id]: { ...overlayLayers[id], src, kind: "image", visible: true } });
      else onLayersChange({ ...layers, [id]: { ...layers[id], src, kind: "image", visible: true } });
    } finally {
      setUploadingLayer(false);
    }
  };
  useEffect(() => {
    if (!onImageFile) return;
    const pasteImage = (event: ClipboardEvent) => {
      const file = Array.from(event.clipboardData?.files ?? []).find((entry) => entry.type.startsWith("image/"));
      if (file) {
        event.preventDefault();
        const activeId = (previewMode === "banner" ? selectedLayer : selectedOverlayText) as BannerLayerId;
        const activeLayers = previewMode === "banner" ? layers : overlayLayers;
        if (activeId?.startsWith("extra") && activeLayers?.[activeId]?.kind === "image" && onUploadLayerImage) {
          void uploadLayerImage(file, activeId).catch(() => {});
        } else onImageFile(file);
      }
    };
    window.addEventListener("paste", pasteImage);
    return () => window.removeEventListener("paste", pasteImage);
  });
  const gestureRef = useRef<{
    id: BannerLayerId;
    mode: "move" | "resize";
    edge?: string;
    pointerId: number;
    x: number;
    y: number;
    canvasWidth: number;
    canvasHeight: number;
    start: BannerLayerLayout[BannerLayerId];
  } | null>(null);
  const [uncontrolledSelectedLayer, setUncontrolledSelectedLayer] = useState<BannerLayerId>("image");
  const selectedLayer = controlledSelectedLayer ?? uncontrolledSelectedLayer;
  const setSelectedLayer = (id: BannerLayerId) => {
    setUncontrolledSelectedLayer(id);
    onSelectLayer?.(id);
  };
  const addLayer = (kind: "text" | "image") => {
    const activeLayers = previewMode === "banner" ? layers : overlayLayers;
    if (!activeLayers) return;
    const id = extraLayerIds.find((key) => !activeLayers[key].kind);
    if (!id) return;
    const z = Math.min(100, Math.max(...Object.values(activeLayers).map((layer) => layer.z)) + 1);
    const next = { ...activeLayers, [id]: { x: 12, y: 12, width: 40, height: 20, z, visible: true, kind, text: kind === "text" ? "New text" : "", color: "#19375e", src: "" } };
    if (previewMode === "banner") { onLayersChange(next); setSelectedLayer(id); }
    else { onOverlayLayersChange?.(next); onSelectOverlayText?.(id); }
    setAddLayerMenu(false);
    setPreviewOnly(false);
    if (kind === "image") {
      pendingImageLayer.current = id;
      layerImageInput.current?.click();
    }
  };
  const deleteSelectedLayer = () => {
    if (previewMode !== "banner") {
      if (selectedOverlayText.startsWith("extra") && overlayLayers) {
        const id = selectedOverlayText as BannerLayerId;
        onOverlayLayersChange?.({ ...overlayLayers, [id]: { ...overlayLayers[id], kind: undefined, visible: false, text: "", src: "" } });
        onSelectOverlayText?.("title");
      } else onDeleteOverlayLayer?.();
      return;
    }
    const layer = layers[selectedLayer];
    onLayersChange({ ...layers, [selectedLayer]: selectedLayer.startsWith("extra")
      ? { ...layer, visible: false, kind: undefined, text: "", src: "" }
      : { ...layer, visible: false } });
    setSelectedLayer("image");
  };
  const [editingTextLayer, setEditingTextLayer] = useState<Exclude<BannerLayerId, "image"> | null>(null);
  const isHero = placement === "Home hero";
  const resolvedBackground = buildBannerBackgroundCss({
    backgroundType,
    backgroundColor,
    backgroundColorEnd,
    gradientAngle,
    gradientStopStart,
    gradientStopEnd,
    gradientCenterX,
    gradientCenterY,
    fillOpacity: appearance.fillOpacity,
  });

  const beginGesture = (event: React.PointerEvent, id: BannerLayerId, mode: "move" | "resize", edge = "se") => {
    if (event.button !== 0 || !canvasRef.current) return;
    event.preventDefault();
    event.stopPropagation();
    const bounds = canvasRef.current.getBoundingClientRect();
    (mode === "move" ? event.currentTarget : canvasRef.current).setPointerCapture(event.pointerId);
    setSelectedLayer(id);
    gestureRef.current = {
      id,
      mode,
      edge,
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
    const start = gesture.start;
    const image = gesture.id === "image";
    const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
    let next = { ...start };
    if (gesture.mode === "move") {
      next.x = clamp(start.x + deltaX, image ? -100 : 0, image ? 100 : 100 - start.width);
      next.y = clamp(start.y + deltaY, image ? -100 : 0, image ? 100 : 100 - start.height);
    } else {
      const edge = gesture.edge ?? "se";
      if (edge.includes("e")) next.width = clamp(start.width + deltaX, 8, image ? 200 : 100 - start.x);
      if (edge.includes("s")) next.height = clamp(start.height + deltaY, 6, image ? 200 : 100 - start.y);
      if (edge.includes("w")) {
        const shift = clamp(deltaX, Math.max((image ? -100 : 0) - start.x, start.width - (image ? 200 : 100)), start.width - 8);
        next.x = start.x + shift; next.width = start.width - shift;
      }
      if (edge.includes("n")) {
        const shift = clamp(deltaY, Math.max((image ? -100 : 0) - start.y, start.height - (image ? 200 : 100)), start.height - 6);
        next.y = start.y + shift; next.height = start.height - shift;
      }
    }
    onLayersChange({ ...layers, [gesture.id]: next });
  };

  const finishGesture = (event: React.PointerEvent<HTMLDivElement>) => {
    if (gestureRef.current?.pointerId !== event.pointerId) return;
    gestureRef.current = null;
    if (canvasRef.current?.hasPointerCapture(event.pointerId)) canvasRef.current.releasePointerCapture(event.pointerId);
  };

  const renderInlineEditor = (id: Exclude<BannerLayerId, "image">, currentValue: string, onCommit?: (next: string) => void) => (
    <input
      autoFocus
      type="text"
      onFocus={(event) => event.currentTarget.select()}
      className="banner-inline-text-input"
      value={currentValue}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => onCommit?.(e.target.value)}
      onBlur={() => setEditingTextLayer(null)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          e.nativeEvent.stopPropagation();
          setEditingTextLayer(null);
        }
      }}
    />
  );

  const renderRichTitle = (fallbackText: string) => {
    const value = title.trim() || fallbackText;
    const accent = richTextTitle ? titleAccentText.trim() : "";
    const accentIndex = accent ? value.indexOf(accent) : -1;
    return accentIndex < 0 ? value : (
      <>
        {value.slice(0, accentIndex)}
        <span style={{ color: titleAccentColor }}>{accent}</span>
        {value.slice(accentIndex + accent.length)}
      </>
    );
  };

  const renderLayerContent = (id: BannerLayerId) => {
    if (id.startsWith("extra")) {
      const layer = layers[id];
      return layer.kind === "image" ? (layer.src
        ? <img className="banner-editor-image" src={layer.src} alt="" draggable={false} style={{ objectFit: layer.fit || "contain" }} />
        : <span className="extra-layer-placeholder">Add image URL</span>)
        : editingTextLayer === id ? renderInlineEditor(id, layer.text ?? "", (text) => onLayersChange({ ...layers, [id]: { ...layer, text } }))
        : <span style={{ color: layer.color || "#19375e", ...textStyleCss(textStyles[id]) }}>{layer.text || "New text"}</span>;
    }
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
      return <span className="banner-editor-badge" style={{ backgroundColor: badgeColor, color: badgeTextColor, ...textStyleCss(textStyles.badge) }}>{badge || (isHero ? "Personal Care" : "Featured")}</span>;
    }
    if (id === "title") {
      if (editingTextLayer === "title") return renderInlineEditor("title", title, onTitleChange);
      return <strong className={`banner-editor-title ${isHero ? "is-hero" : "is-card"}`} style={{ color: titleColor, ...textStyleCss(textStyles.title) }}>
        {renderRichTitle("Your hair care journey starts right here")}
      </strong>;
    }
    if (id === "subtitle") {
      if (editingTextLayer === "subtitle") return renderInlineEditor("subtitle", subtitle, onSubtitleChange);
      return <span className="banner-editor-subtitle" style={{ color: subtitleColor, ...textStyleCss(textStyles.subtitle) }}>{subtitle.trim() || "Thoughtful care, made for your journey."}</span>;
    }
    if (editingTextLayer === "cta") return renderInlineEditor("cta", cta, onCtaChange);
    return <span className="banner-editor-cta" style={{ backgroundColor: ctaColor, color: ctaTextColor, ...textStyleCss(textStyles.cta) }}>{cta.trim() || "Free Hair Test"}<span aria-hidden="true"> →</span></span>;
  };

  const renderOverlayLayer = (id: string) => {
    if (hiddenOverlayLayers.includes(id)) return null;
    if (id === "image") return imageUrl ? <button key={id} type="button" aria-label="Select image layer" className="sdui-shared-preview-image"
      style={{ backgroundImage: `url(${JSON.stringify(imageUrl)})` }} onClick={() => { onSelectOverlayText?.("image"); if (!previewOnly) imageInput.current?.click(); }} /> : null;
    if (id.startsWith("extra") && overlayLayers) {
      const layer = overlayLayers[id as BannerLayerId];
      if (!layer?.kind || !layer.visible) return null;
      if (layer.kind === "image") return <button key={id} type="button" className={`sdui-overlay-extra-image${selectedOverlayText === id ? " is-selected" : ""}`}
        aria-label={`Select ${id} image`} onClick={() => { if (previewOnly) return; onSelectOverlayText?.(id); pendingImageLayer.current = id as BannerLayerId; layerImageInput.current?.click(); }}>
        {layer.src ? <img src={layer.src} alt="" /> : "Choose image"}</button>;
      if (previewOnly) return <div key={id} style={{ ...textStyleCss(textStyles[id]), color: layer.color }}>{layer.text}</div>;
      return <SduiCanvasText key={id} name={id} value={layer.text ?? ""} placeholder="New text" style={textStyles[id]} color={layer.color} selected={selectedOverlayText === id || selectedTextLayers.includes(id)}
        onSelect={() => onSelectOverlayText?.(id)} onChange={(text) => onOverlayLayersChange?.({ ...overlayLayers, [id]: { ...layer, text } })} />;
    }
    const fields: Record<string, [string, string, ((value: string) => void) | undefined]> = {
      title: [title, "Your title", onTitleChange], subtitle: [subtitle, "Supporting text", onSubtitleChange],
      message: [overlayMessage, "Add message", onOverlayMessageChange], cta: [cta, "Add button label", onCtaChange],
    };
    const field = fields[id];
    if (!field) return null;
    const [value, placeholder, change] = field;
    const color = id === "subtitle" ? overlayColors?.subtitle : id === "message" ? overlayColors?.message : id === "cta" ? ctaTextColor : titleColor;
    const background = id === "cta" ? ctaColor : undefined;
    if (previewOnly) return value ? <div key={id} className={`sdui-canvas-text sdui-canvas-text--${id}`} style={{ ...textStyleCss(textStyles[id]), color, background }}>{value}</div> : null;
    return <SduiCanvasText key={id} name={id} value={value} placeholder={placeholder} style={textStyles[id]} color={color} background={background}
      selected={selectedOverlayText === id || selectedTextLayers.includes(id)} onSelect={() => onSelectOverlayText?.(id)} onChange={(next) => change?.(next)} />;
  };

  const deviceIndex = previewDevice === "mobile" ? 0 : previewDevice === "tablet" ? 1 : 2;
  const dimensionLabel = previewDevice === "mobile" ? "390 × 844" : previewDevice === "tablet" ? "768 × 1024" : "1280 × Web";
  const webAlignItems = contentAlignment === "center" ? "center" : contentAlignment === "right" ? "flex-end" : "flex-start";
  const webJustifyContent = contentAlignment === "center" ? "center" : contentAlignment === "right" ? "flex-end" : "flex-start";

  return (
    <section className={`banner-builder-preview banner-builder-preview--${previewDevice}`} id="banner-live-preview" aria-label="Live preview canvas">
      <div className="banner-preview-toolbar">
        <div className="banner-preview-toolbar-meta">
          <h3>Live app preview</h3>
          <p>{previewMode === "dialog" ? "Centered dialog on the home screen." : previewMode === "bottom_sheet" ? "Bottom sheet on the home screen." : previewDevice === "web" ? "Web preview matches desktop proportions." : isHero ? "Home hero uses the current Dr. Hair home screen proportions." : "Standard banner appears as a compact home feed card."}</p>
        </div>
        {modeSwitch}
        <div className="banner-preview-toolbar-controls">
          {!onSave && previewDevice === "web" && previewMode === "banner" && <button type="button" className="banner-preview-mode-toggle"
            onClick={() => setShowWebsite((value) => !value)}>{showWebsite ? "Edit canvas" : "Website preview"}</button>}
          <span className="banner-viewport-chip" aria-label="Active preview frame dimensions">{dimensionLabel}</span>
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
      </div>

      <div className={`banner-figma-stage${imageDragOver ? " is-image-drag-over" : ""}`} tabIndex={-1}
        onKeyDown={(event) => { if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "a" && !(event.target instanceof HTMLInputElement) && !(event.target instanceof HTMLTextAreaElement)) { event.preventDefault(); onSelectAllText?.(); } }}
        onDragOver={(event) => { if (onImageFile && event.dataTransfer.types.includes("Files")) { event.preventDefault(); setImageDragOver(true); } }}
        onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setImageDragOver(false); }}
        onDrop={(event) => {
          setImageDragOver(false);
          const file = Array.from(event.dataTransfer.files).find((entry) => entry.type.startsWith("image/"));
          const activeId = (previewMode === "banner" ? selectedLayer : selectedOverlayText) as BannerLayerId;
          const activeLayers = previewMode === "banner" ? layers : overlayLayers;
          if (file && activeId.startsWith("extra") && activeLayers?.[activeId]?.kind === "image" && onUploadLayerImage) {
            event.preventDefault(); void uploadLayerImage(file, activeId).catch(() => {});
          } else if (file && onImageFile) { event.preventDefault(); onImageFile(file); }
        }}>
        {onSave && <div className="figma-canvas-toolbar" role="toolbar" aria-label="Canvas tools">
          <button type="button" title="Edit canvas" aria-label="Edit canvas" aria-pressed={!previewOnly} onClick={() => { setPreviewOnly(false); setShowWebsite(false); }}><MousePointer2 size={16} /></button>
          <button type="button" title="Preview" aria-label="Preview" aria-pressed={previewOnly} onClick={() => setPreviewOnly((value) => !value)}><Eye size={16} /></button>
          <button type="button" title="Select all text layers" aria-label="Select all text layers" onClick={onSelectAllText}><Type size={16} /></button>
          <button type="button" title="Add image" aria-label="Add image" disabled={!onImageFile || saving} onClick={() => imageInput.current?.click()}><ImagePlus size={16} /></button>
          <div className="figma-add-layer">
            <button type="button" title="Add layer" aria-label="Add layer" aria-expanded={addLayerMenu} disabled={extraLayerIds.every((id) => Boolean((previewMode === "banner" ? layers : overlayLayers)?.[id].kind))} onClick={() => setAddLayerMenu((value) => !value)}><Plus size={16} /></button>
            {addLayerMenu && <div className="figma-add-layer-menu">
              <button type="button" onClick={() => addLayer("text")}>Text layer</button>
              <button type="button" onClick={() => addLayer("image")}>Image layer</button>
            </div>}
          </div>
          <input id="sdui-main-image-input" ref={imageInput} type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif,image/gif,image/bmp" hidden
            onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) onImageFile?.(file); }} />
          <input id="sdui-extra-image-input" ref={layerImageInput} type="file" accept="image/*" hidden
            onChange={(event) => {
              const input = event.currentTarget;
              const file = input.files?.[0];
              const id = extraLayerIds.find((key) => key === input.dataset.layerId) ?? pendingImageLayer.current;
              delete input.dataset.layerId;
              input.value = "";
              if (file) void uploadLayerImage(file, id).catch(() => {});
            }} />
          {((previewMode === "banner" ? selectedLayer : selectedOverlayText).startsWith("extra")) &&
            (previewMode === "banner" ? layers[selectedLayer] : overlayLayers?.[selectedOverlayText as BannerLayerId])?.kind === "image" &&
            <button type="button" aria-label="Upload layer image" title="Upload layer image" disabled={!onUploadLayerImage || uploadingLayer} onClick={() => { pendingImageLayer.current = (previewMode === "banner" ? selectedLayer : selectedOverlayText) as BannerLayerId; layerImageInput.current?.click(); }}><ImagePlus size={16} /></button>}
          {!previewOnly && <button type="button" aria-label="Delete selected layer" title={selectedTextLayers.length ? "Select one layer to delete" : "Delete selected layer"} disabled={Boolean(selectedTextLayers.length)} onClick={deleteSelectedLayer}><Trash2 size={16} /></button>}
          <span className="figma-toolbar-divider" />
          <button type="button" title="Cancel" aria-label="Cancel" onClick={onCancel}><X size={16} /></button>
          <button type="button" className="figma-toolbar-save" title={saveLabel} aria-label={saveLabel} disabled={saving || uploadingLayer} onClick={onSave}><Save size={16} /></button>
        </div>}
        {previewMode !== "banner" ? (
          <SduiDeviceFrame device={previewDevice} hero mode={previewMode}>
            <div className="banner-device-art banner-device-art--hero sdui-home-backdrop" aria-hidden="true">
              <strong>Hair care made personal</strong>
              <img src="/images/hair_bennar.png" alt="" />
            </div>
            <div className="sdui-shared-preview-scrim" data-testid="overlay-preview">
              <div ref={overlaySurface} key={previewMode} className={`sdui-shared-preview-surface sdui-motion-${animationPreset}`} style={{ background: resolvedBackground, ...bannerAppearanceStyle(appearance), color: titleColor, textAlign: contentAlignment, animationDuration: `${animationDurationMs}ms`, animationDelay: `${animationDelayMs}ms`, ...(previewMode === "bottom_sheet" && sheetHeightPercent ? { minHeight: `${sheetHeightPercent}%` } : {}) }}>
                {previewMode === "bottom_sheet" && <button type="button" className="sdui-sheet-resize" aria-label="Resize bottom sheet height"
                  onPointerDown={(event) => {
                    const frame = overlaySurface.current?.closest(".banner-device-frame");
                    if (!frame || !overlaySurface.current || !onSheetHeightChange) return;
                    event.currentTarget.setPointerCapture(event.pointerId);
                    const frameHeight = frame.getBoundingClientRect().height;
                    sheetResize.current = { y: event.clientY, height: overlaySurface.current.getBoundingClientRect().height / frameHeight * 100, frameHeight };
                  }}
                  onPointerMove={(event) => { const start = sheetResize.current; if (start) onSheetHeightChange?.(Math.round(Math.max(20, Math.min(90, start.height + (start.y - event.clientY) / start.frameHeight * 100)))); }}
                  onPointerUp={() => { sheetResize.current = null; }} onPointerCancel={() => { sheetResize.current = null; }}
                  onKeyDown={(event) => { if (event.key === "ArrowUp" || event.key === "ArrowDown") { event.preventDefault(); onSheetHeightChange?.(Math.max(20, Math.min(90, (sheetHeightPercent || 40) + (event.key === "ArrowUp" ? 1 : -1)))); } }}>
                  <i className="sdui-sheet-handle" />
                </button>}
                {overlayOrder.map(renderOverlayLayer)}
              </div>
            </div>
          </SduiDeviceFrame>
        ) : (
          <SduiDeviceFrame device={previewDevice} hero={isHero} mode="banner">
            <div
              ref={canvasRef}
              className={`banner-device-art banner-device-art--${isHero ? "hero" : "card"}`}
              data-testid="banner-canvas"
              style={{ "--banner-background": resolvedBackground, background: resolvedBackground, ...bannerAppearanceStyle(appearance), aspectRatio: `${previewDevice === "mobile" ? 390 : previewDevice === "tablet" ? 768 : 1280} / ${Math.round((previewDevice === "mobile" ? 844 : previewDevice === "tablet" ? 1024 : 720) * heightPercent / 100)}` } as React.CSSProperties}
              onPointerMove={updateGesture}
              onPointerUp={finishGesture}
              onPointerCancel={finishGesture}
            >
              {(Object.keys(layerNames) as BannerLayerId[])
                .filter((id) => layers[id].visible && (!id.startsWith("extra") || layers[id].kind))
                .sort((a, b) => layers[a].z - layers[b].z)
                .map((id) => {
                  const layout = layers[id];
                  const isSelected = (selectedLayer === id || selectedTextLayers.includes(id)) && !previewOnly && !(previewDevice === "web" && showWebsite);
                  return (
                    <div
                      key={id}
                      className={`banner-editor-layer banner-editor-layer--${id}${isSelected ? " is-selected" : ""}${previewDevice === "web" && showWebsite ? " is-preview" : ""}`}
                      data-banner-layer-id={id}
                      data-testid={`banner-layer-${id}`}
                      aria-label={layerNames[id]}
                      tabIndex={0}
                      style={{
                        left: `${layout.x}%`,
                        top: `${layout.y}%`,
                        width: `${layout.width}%`,
                        height: `${layout.height}%`,
                        zIndex: layout.z,
                        pointerEvents: "auto",
                        ...(id !== "image" ? {
                          alignItems: contentAlignment === "left" ? "flex-start" : contentAlignment === "center" ? "center" : "flex-end",
                          textAlign: contentAlignment,
                        } : {}),
                      }}
                      onPointerDown={(event) => { if (!previewOnly && !(previewDevice === "web" && showWebsite)) beginGesture(event, id, "move"); }}
                      onKeyDown={(event) => {
                        if (previewOnly || event.target !== event.currentTarget || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
                        event.preventDefault();
                        const step = event.altKey ? 0.1 : 1;
                        const dx = event.key === "ArrowRight" ? step : event.key === "ArrowLeft" ? -step : 0;
                        const dy = event.key === "ArrowDown" ? step : event.key === "ArrowUp" ? -step : 0;
                        const image = id === "image";
                        const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
                        const next = event.shiftKey
                          ? { ...layout, width: clamp(layout.width + dx, 8, image ? 200 : 100 - layout.x), height: clamp(layout.height + dy, 6, image ? 200 : 100 - layout.y) }
                          : { ...layout, x: clamp(layout.x + dx, image ? -100 : 0, image ? 100 : 100 - layout.width), y: clamp(layout.y + dy, image ? -100 : 0, image ? 100 : 100 - layout.height) };
                        onLayersChange({ ...layers, [id]: next });
                      }}
                      onClick={() => { if (!previewOnly) setSelectedLayer(id); }}
                      onDoubleClick={() => {
                        if (!previewOnly && id !== "image" && (!id.startsWith("extra") || layers[id].kind === "text")) setEditingTextLayer(id);
                      }}
                    >
                      {renderLayerContent(id)}
                      {isSelected && !selectedTextLayers.length && ["nw", "n", "ne", "e", "se", "s", "sw", "w"].map((edge) =>
                        <button key={edge} type="button" className={`banner-editor-resize-handle banner-resize-${edge}`}
                          aria-label={edge === "se" ? `Resize ${layerNames[id]}` : `Resize ${layerNames[id]} ${edge}`}
                          onPointerDown={(event) => beginGesture(event, id, "resize", edge)} />)}
                    </div>
                  );
                })}
            </div>
            {onHeightPercentChange && !previewOnly && !(previewDevice === "web" && showWebsite) && <button type="button" className="banner-canvas-height-handle" aria-label="Resize banner height"
              onPointerDown={(event) => {
                if (!canvasRef.current || event.button !== 0) return;
                event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId);
                heightGesture.current = { pointerId: event.pointerId, y: event.clientY, value: heightPercent,
                  scale: canvasRef.current.getBoundingClientRect().height / heightPercent };
              }}
              onPointerMove={(event) => {
                const gesture = heightGesture.current;
                if (!gesture || gesture.pointerId !== event.pointerId) return;
                onHeightPercentChange(Math.max(18, Math.min(52, Math.round(gesture.value + (event.clientY - gesture.y) / gesture.scale))));
              }}
              onPointerUp={() => { heightGesture.current = null; }}
              onPointerCancel={() => { heightGesture.current = null; }}
              onKeyDown={(event) => {
                if (event.key === "ArrowUp" || event.key === "ArrowDown") {
                  event.preventDefault(); onHeightPercentChange(Math.max(18, Math.min(52, heightPercent + (event.key === "ArrowDown" ? 1 : -1))));
                }
              }}><span /></button>}
          </SduiDeviceFrame>
        )}
      </div>
    </section>
  );
}
