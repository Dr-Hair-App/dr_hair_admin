"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import { ChevronLeft, ChevronRight, Download, RotateCcw, X, ZoomIn, ZoomOut } from "lucide-react";

export type ViewerImage = {
  src: string;
  alt: string;
  fileName: string;
  caption?: string;
  downloadHref?: string;
};

export function FullSizeImageViewer({
  image,
  images,
  currentIndex = 0,
  onIndexChange,
  onClose,
}: {
  image: ViewerImage | null;
  images?: ViewerImage[];
  currentIndex?: number;
  onIndexChange?: (index: number) => void;
  onClose: () => void;
}) {
  const [isClosing, setIsClosing] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [prevImage, setPrevImage] = useState(image);
  if (image !== prevImage) {
    setPrevImage(image);
    setIsClosing(false);
    setZoom(1);
  }
  const closingRef = useRef(false);
  const onCloseRef = useRef(onClose);
  const gallery = images && images.length > 0 ? images : image ? [image] : [];
  const safeIndex = gallery.length > 0 ? Math.max(0, Math.min(currentIndex, gallery.length - 1)) : 0;
  const activeImage = gallery[safeIndex] ?? image;
  const hasMultiple = gallery.length > 1 && Boolean(onIndexChange);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const requestClose = () => {
    if (closingRef.current) return;
    closingRef.current = true;
    setIsClosing(true);
    const prefersReducedMotion = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReducedMotion) {
      onCloseRef.current();
    } else {
      window.setTimeout(() => {
        onCloseRef.current();
      }, 160);
    }
  };

  useEffect(() => {
    if (!activeImage) return;
    closingRef.current = false;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") requestClose();
      if (hasMultiple && onIndexChange) {
        if (event.key === "ArrowLeft") {
          setZoom(1);
          onIndexChange((safeIndex - 1 + gallery.length) % gallery.length);
        }
        if (event.key === "ArrowRight") {
          setZoom(1);
          onIndexChange((safeIndex + 1) % gallery.length);
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [activeImage, hasMultiple, onIndexChange, safeIndex, gallery.length]);

  if (!activeImage || typeof document === "undefined") return null;

  const downloadUrl = activeImage.downloadHref || activeImage.src;
  const goPrev = () => {
    if (!hasMultiple || !onIndexChange) return;
    setZoom(1);
    onIndexChange((safeIndex - 1 + gallery.length) % gallery.length);
  };
  const goNext = () => {
    if (!hasMultiple || !onIndexChange) return;
    setZoom(1);
    onIndexChange((safeIndex + 1) % gallery.length);
  };

  return createPortal(
    <div
      className={`fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/90 p-2 backdrop-blur-sm sm:p-5 transition-opacity duration-200 ${
        isClosing ? "opacity-0 pointer-events-none" : "opacity-100 animate-in fade-in"
      }`}
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) requestClose();
      }}
    >
      <section
        className={`relative flex max-h-[94dvh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0f172a] shadow-2xl transition-transform duration-200 ${
          isClosing ? "scale-95" : "animate-in zoom-in-95"
        }`}
        role="dialog"
        aria-modal="true"
        aria-label={`Image preview: ${activeImage.alt}`}
      >
        <header className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-b border-white/10 px-3 py-2.5 text-white sm:px-5 sm:py-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <p className="truncate text-sm font-semibold">{activeImage.alt}</p>
              {hasMultiple && (
                <span className="shrink-0 rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-slate-200">
                  {safeIndex + 1} / {gallery.length}
                </span>
              )}
            </div>
            {activeImage.caption && <p className="mt-0.5 truncate text-xs text-slate-300">{activeImage.caption}</p>}
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <div className="hidden items-center gap-1 rounded-lg border border-white/10 bg-white/5 p-0.5 sm:inline-flex">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
                disabled={zoom <= 1}
                className="grid h-7 w-7 place-items-center rounded text-slate-200 transition hover:bg-white/10 disabled:opacity-40"
                aria-label="Zoom out"
                title="Zoom out"
              >
                <ZoomOut size={14} />
              </button>
              <span className="min-w-[38px] text-center text-[11px] font-semibold text-slate-200">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(3, Number((z + 0.5).toFixed(1))))}
                disabled={zoom >= 3}
                className="grid h-7 w-7 place-items-center rounded text-slate-200 transition hover:bg-white/10 disabled:opacity-40"
                aria-label="Zoom in"
                title="Zoom in"
              >
                <ZoomIn size={14} />
              </button>
              {zoom > 1 && (
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  className="grid h-7 w-7 place-items-center rounded text-slate-200 transition hover:bg-white/10"
                  aria-label="Reset zoom"
                  title="Reset zoom"
                >
                  <RotateCcw size={13} />
                </button>
              )}
            </div>
            {downloadUrl && (
              <a
                href={downloadUrl}
                download={activeImage.fileName}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 text-xs font-semibold text-white transition hover:bg-white/10"
              >
                <Download size={14} aria-hidden="true" />
                <span className="hidden sm:inline">Download</span>
              </a>
            )}
            <button
              type="button"
              onClick={requestClose}
              className="grid h-8 w-8 place-items-center rounded-lg text-slate-200 transition hover:bg-white/10 hover:text-white"
              aria-label="Close image preview"
            >
              <X size={18} />
            </button>
          </div>
        </header>
        <div className="relative min-h-0 flex-1 overflow-auto bg-black/35 p-3 sm:p-5">
          {hasMultiple && (
            <>
              <button
                type="button"
                onClick={goPrev}
                aria-label="Previous image"
                className="fixed left-3 top-1/2 z-10 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-white/15 bg-slate-900/80 text-white shadow-lg backdrop-blur-sm transition hover:bg-slate-800 sm:left-6"
              >
                <ChevronLeft size={20} />
              </button>
              <button
                type="button"
                onClick={goNext}
                aria-label="Next image"
                className="fixed right-3 top-1/2 z-10 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-white/15 bg-slate-900/80 text-white shadow-lg backdrop-blur-sm transition hover:bg-slate-800 sm:right-6"
              >
                <ChevronRight size={20} />
              </button>
            </>
          )}
          <div className="relative mx-auto flex h-[min(74dvh,760px)] w-full items-center justify-center overflow-auto">
            <div
              className="relative h-full w-full transition-transform duration-150"
              style={{ transform: `scale(${zoom})`, transformOrigin: "center center" }}
            >
              <Image src={activeImage.src} alt={activeImage.alt} fill unoptimized sizes="100vw" className="object-contain" priority />
            </div>
          </div>
        </div>
        <p className="sr-only">Use Escape to close this image preview, or Left and Right arrow keys to switch photos.</p>
      </section>
    </div>,
    document.body
  );
}
