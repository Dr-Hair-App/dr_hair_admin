"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

function hexToHsv(hex: string): [number, number, number] {
  const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  if (rgb.some((v) => !Number.isFinite(v))) return [0, 0, 1];
  const [r, g, b] = rgb, max = Math.max(...rgb), min = Math.min(...rgb), d = max - min;
  let h = d === 0 ? 0 : max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  return [h, max === 0 ? 0 : d / max, max];
}

function hsvToHex(h: number, s: number, v: number) {
  const c = v * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = v - c;
  const rgb = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return "#" + rgb.map((n) => Math.round((n + m) * 255).toString(16).padStart(2, "0")).join("");
}

export function FigmaColorControl({ label, value, onChange, id }: {
  label: string; value: string; onChange: (value: string) => void; id?: string;
}) {
  const [open, setOpen] = useState(false);
  const [hsv, setHsv] = useState<[number, number, number]>(() => hexToHsv(value));
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const anchor = useRef<HTMLButtonElement>(null);
  const popover = useRef<HTMLDivElement>(null);
  const valid = /^#[0-9a-f]{6}$/i.test(value);
  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!popover.current?.contains(event.target as Node) && !anchor.current?.contains(event.target as Node)) setOpen(false);
    };
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") { event.stopPropagation(); setOpen(false); anchor.current?.focus(); } };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", key, true);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", key, true); };
  }, [open]);
  const update = (next: [number, number, number]) => { setHsv(next); onChange(hsvToHex(...next)); };
  const pick = (event: React.PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const clamp = (n: number) => Math.max(0, Math.min(1, n));
    update([hsv[0], clamp((event.clientX - rect.left) / rect.width), 1 - clamp((event.clientY - rect.top) / rect.height)]);
  };
  return <div className="figma-color-control">
    <span className="figma-color-label">{label}</span>
    <div className="figma-color-field">
      <button ref={anchor} type="button" aria-label={`Open ${label} picker`} aria-expanded={open} className="figma-color-swatch"
        style={{ background: valid ? value : "#ffffff" }} onClick={() => {
          if (!open && anchor.current) {
            const rect = anchor.current.getBoundingClientRect();
            setPosition({ left: Math.max(8, Math.min(window.innerWidth - 264, rect.left - 230)), top: Math.max(8, Math.min(window.innerHeight - 340, rect.bottom + 6)) });
            setHsv(hexToHsv(value));
          }
          setOpen(!open);
        }} />
      <input id={id} aria-label={`${label} hex`} value={value} maxLength={7} onChange={(event) => {
        const next = event.target.value;
        if (/^#[0-9a-f]{0,6}$/i.test(next)) { onChange(next); if (/^#[0-9a-f]{6}$/i.test(next)) setHsv(hexToHsv(next)); }
      }} onBlur={() => { if (!valid) onChange(hsvToHex(...hsv)); }} />
    </div>
    {open && createPortal(<div ref={popover} role="dialog" aria-label={`${label} color picker`} className="figma-color-popover" style={position}>
      <div className="figma-color-popover-head"><strong>{label}</strong><button type="button" aria-label="Close color picker" onClick={() => { setOpen(false); anchor.current?.focus(); }}>×</button></div>
      <div className="figma-saturation" style={{ backgroundColor: `hsl(${hsv[0]} 100% 50%)` }}
        onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); pick(event); }}
        onPointerMove={(event) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) pick(event); }}>
        <i style={{ left: `${hsv[1] * 100}%`, top: `${(1 - hsv[2]) * 100}%` }} />
      </div>
      <label className="block text-xs">Saturation
        <input type="range" min={0} max={100} aria-label="Saturation" value={Math.round(hsv[1] * 100)}
          onChange={(event) => update([hsv[0], Number(event.target.value) / 100, hsv[2]])} />
      </label>
      <label className="block text-xs">Brightness
        <input type="range" min={0} max={100} aria-label="Brightness" value={Math.round(hsv[2] * 100)}
          onChange={(event) => update([hsv[0], hsv[1], Number(event.target.value) / 100])} />
      </label>
      <input className="figma-hue" type="range" aria-label="Hue" min={0} max={359} value={Math.round(hsv[0])} onChange={(event) => update([Number(event.target.value), hsv[1], hsv[2]])} />
      <div className="figma-picker-value"><span style={{ background: hsvToHex(...hsv) }} /><code>{hsvToHex(...hsv).toUpperCase()}</code></div>
    </div>, document.body)}
  </div>;
}
