import { ChevronDown, ChevronUp, Eye, EyeOff, Grip } from "lucide-react";

export type SduiLayerRow = { id: string; label: string; visible: boolean };
export function SduiLayerList({ rows, selected, onSelect, onToggle, onMove }: {
  rows: SduiLayerRow[]; selected: string; onSelect: (id: string) => void;
  onToggle: (id: string) => void; onMove: (id: string, direction: -1 | 1) => void;
}) {
  return <div className="banner-layer-list">
    {rows.map((row, index) => <div key={row.id} className={`banner-layer-row${selected === row.id ? " is-active" : ""}`}>
      <button type="button" className="banner-layer-select" onClick={() => onSelect(row.id)}><Grip size={13} /><span>{row.label}</span></button>
      <button type="button" className="banner-layer-visibility" aria-label={`${row.visible ? "Hide" : "Show"} ${row.label}`} onClick={() => onToggle(row.id)}>
        {row.visible ? <Eye size={13} /> : <EyeOff size={13} />}
      </button>
      <button type="button" className="banner-layer-order" aria-label={`Bring ${row.label} forward`} disabled={index === 0} onClick={() => onMove(row.id, 1)}><ChevronUp size={13} /></button>
      <button type="button" className="banner-layer-order" aria-label={`Send ${row.label} backward`} disabled={index === rows.length - 1} onClick={() => onMove(row.id, -1)}><ChevronDown size={13} /></button>
    </div>)}
  </div>;
}
