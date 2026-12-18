import { useState } from "react";
import { textStyleCss, type SduiTextStyle } from "../lib/sdui-typography";

export function SduiCanvasText({ name, value, placeholder, style, selected, onSelect, onChange, color, background }: {
  name: string; value: string; placeholder: string; style?: SduiTextStyle; selected: boolean; color?: string; background?: string;
  onSelect: () => void; onChange: (value: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  return <div className={`sdui-canvas-text sdui-canvas-text--${name}${selected ? " is-selected" : ""}`} style={{ ...textStyleCss(style), color, background, width: style?.width ? `${style.width}%` : undefined }}
    tabIndex={0} role="button" aria-label={`Select ${name} layer`} onClick={onSelect}
    onDoubleClick={() => { onSelect(); setEditing(true); }}
    onKeyDown={(event) => { if (!editing && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); onSelect(); setEditing(true); } }}>
    {editing ? <textarea autoFocus onFocus={(event) => event.currentTarget.select()} aria-label={`Edit ${name}`} value={value} maxLength={name === "message" ? 12000 : 500}
      onClick={(event) => event.stopPropagation()} onChange={(event) => onChange(event.target.value)}
      onBlur={() => setEditing(false)} onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); setEditing(false); } }} />
      : value || placeholder}
  </div>;
}
