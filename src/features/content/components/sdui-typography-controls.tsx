import type { SduiTextStyle } from "../lib/sdui-typography";
import { SduiInspectorSection } from "./sdui-inspector-section";
import { SduiNumberControl } from "./sdui-number-control";

export function SduiTypographyControls({ layer, value, onChange, overlay = false }: {
  layer: string; value: SduiTextStyle; onChange: (style: SduiTextStyle) => void; overlay?: boolean;
}) {
  return <>
  {overlay && <SduiInspectorSection title="Position & layout" caption={layer}>
    <div className="figma-appearance-grid">
      <SduiNumberControl label="X offset" value={value.offsetX ?? 0} min={-100} max={100} onChange={(offsetX) => onChange({ offsetX })} />
      <SduiNumberControl label="Y offset" value={value.offsetY ?? 0} min={-100} max={100} onChange={(offsetY) => onChange({ offsetY })} />
    </div>
  </SduiInspectorSection>}
  <SduiInspectorSection title="Layer appearance" caption={layer}>
    <div className="figma-appearance-grid">
      <SduiNumberControl label="Opacity" value={value.opacity ?? 100} min={0} max={100} unit="%" onChange={(opacity) => onChange({ opacity })} />
      <SduiNumberControl label="Rotation" value={value.rotation ?? 0} min={-180} max={180} unit="°" onChange={(rotation) => onChange({ rotation })} />
      {overlay && <SduiNumberControl label="Width" value={value.width ?? 100} min={20} max={100} unit="%" onChange={(width) => onChange({ width })} />}
    </div>
    <div className="grid grid-cols-3 gap-1" role="group" aria-label="Text alignment">
      {(["left", "center", "right"] as const).map((align) => <button key={align} type="button" className={`sdui-align-button${(value.align ?? "left") === align ? " is-active" : ""}`}
        aria-pressed={(value.align ?? "left") === align} onClick={() => onChange({ align })}>{align}</button>)}
    </div>
  </SduiInspectorSection>
  <SduiInspectorSection title="Typography" caption={layer}>
    <label className="sdui-control-label">Font family<select value={value.family ?? "system"} onChange={(event) => onChange({ family: event.target.value as SduiTextStyle["family"] })}>
      <option value="system">System sans</option><option value="serif">Serif</option><option value="monospace">Monospace</option>
    </select></label>
    <div className="figma-appearance-grid">
      <SduiNumberControl label="Font size" min={10} max={48} value={value.size ?? (layer === "title" ? 24 : 14)}
        onChange={(size) => onChange({ size })} />
      <label className="sdui-control-label">Font weight<select value={value.weight ?? (layer === "title" || layer === "cta" ? 700 : 400)}
        onChange={(event) => onChange({ weight: Number(event.target.value) as SduiTextStyle["weight"] })}>
        <option value={400}>Regular</option><option value={500}>Medium</option><option value={600}>Semibold</option><option value={700}>Bold</option><option value={800}>Extra bold</option>
      </select></label>
    </div>
    <div className="figma-appearance-grid">
      <SduiNumberControl label="Line height" value={value.lineHeight ?? 1.4} min={1} max={2.5} step={0.1} unit="×" onChange={(lineHeight) => onChange({ lineHeight })} />
      <SduiNumberControl label="Letter spacing" value={value.letterSpacing ?? 0} min={-2} max={8} step={0.1} onChange={(letterSpacing) => onChange({ letterSpacing })} />
    </div>
    <label className="sdui-toggle-control"><input type="checkbox" checked={value.italic ?? false} onChange={(event) => onChange({ italic: event.target.checked })} />Italic</label>
  </SduiInspectorSection></>;
}
