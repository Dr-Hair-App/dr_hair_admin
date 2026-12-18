import { useState } from "react";

type NumberControlProps = {
  label: string; value: number; min: number; max: number; unit?: string; step?: number; auto?: boolean; onChange: (value: number) => void;
};

export function SduiNumberControl(props: NumberControlProps) {
  return <NumberControlInput key={`${props.label}:${props.value}:${props.auto}`} {...props} />;
}

function NumberControlInput({ label, value, min, max, unit = "px", onChange, auto = false, step = 1 }: NumberControlProps) {
  const display = (number: number) => auto && number === 0 ? "" : String(number);
  const [draft, setDraft] = useState(() => display(value));
  const commit = () => {
    const next = draft === "" ? (auto ? 0 : value) : Math.max(min, Math.min(max, Number.isFinite(Number(draft)) ? Number(draft) : value));
    setDraft(display(next));
    onChange(next);
  };
  return <label className="figma-number-control"><span>{label}</span><span>
    <input aria-label={label} type="number" min={min} max={max} step={step} value={draft} placeholder={auto ? "Auto" : undefined}
      onChange={(event) => setDraft(event.target.value)} onBlur={commit}
      onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} />{unit}
  </span></label>;
}
