"use client";

import { FigmaColorControl } from "./figma-color-control";
import { defaultBannerAppearance, type BannerAppearance } from "../lib/banner-appearance";

export function BannerAppearanceControls({ value, onChange }: {
  value: BannerAppearance; onChange: (value: BannerAppearance) => void;
}) {
  const update = <K extends keyof BannerAppearance>(key: K, next: BannerAppearance[K]) => onChange({ ...value, [key]: next });
  const number = (key: "fillOpacity" | "cornerRadius" | "strokeWidth" | "shadowBlur" | "shadowY" | "shadowOpacity", label: string, min: number, max: number, unit: string) =>
    <label className="figma-number-control"><span>{label}</span><span><input type="number" min={min} max={max} value={value[key]}
      onChange={(event) => { if (event.target.value !== "") update(key, Math.max(min, Math.min(max, Number(event.target.value)))); }} />{unit}</span></label>;
  return <section className="banner-inspector-section" aria-label="Banner appearance">
    <div className="banner-inspector-section-head"><h3>Appearance</h3><button type="button" className="figma-reset" onClick={() => onChange(defaultBannerAppearance)}>Reset</button></div>
    <div className="figma-appearance-grid">
      {number("fillOpacity", "Fill opacity", 0, 100, "%")}
      {number("cornerRadius", "Corner radius", 0, 48, "px")}
    </div>
    <div className="figma-appearance-group"><strong>Stroke</strong>
      <div className="figma-appearance-grid">
        <FigmaColorControl label="Stroke color" value={value.strokeColor} onChange={(color) => update("strokeColor", color)} />
        {number("strokeWidth", "Weight", 0, 12, "px")}
      </div>
    </div>
    <div className="figma-appearance-group"><strong>Effects</strong>
      <div className="figma-appearance-grid">
        {number("shadowBlur", "Shadow blur", 0, 48, "px")}
        {number("shadowY", "Y offset", -24, 24, "px")}
        {number("shadowOpacity", "Shadow opacity", 0, 100, "%")}
        <FigmaColorControl label="Shadow color" value={value.shadowColor} onChange={(color) => update("shadowColor", color)} />
      </div>
    </div>
  </section>;
}
