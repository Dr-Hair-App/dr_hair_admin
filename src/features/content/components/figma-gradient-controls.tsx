"use client";

export function FigmaGradientControls({ type, startColor, endColor, start, end, angle, centerX, centerY, onChange }: {
  type: "linear" | "radial"; startColor: string; endColor: string; start: number; end: number;
  angle: number; centerX: number; centerY: number;
  onChange: (value: Partial<{ start: number; end: number; angle: number; centerX: number; centerY: number }>) => void;
}) {
  const move = (which: "start" | "end", value: number) => {
    const n = Math.round(Math.max(0, Math.min(100, value)));
    onChange(which === "start" ? { start: Math.min(n, end) } : { end: Math.max(n, start) });
  };
  const number = (label: string, key: "angle" | "centerX" | "centerY", value: number, max: number, unit: string) =>
    <label className="figma-number-control"><span>{label}</span><span><input type="number" min={0} max={max} value={value}
      onChange={(event) => { if (event.target.value !== "") onChange({ [key]: Math.max(0, Math.min(max, Number(event.target.value))) }); }} />{unit}</span></label>;
  return <div className="figma-gradient-controls">
    <div className="figma-gradient-track" style={{ background: `linear-gradient(to right, ${startColor} ${start}%, ${endColor} ${end}%)` }}>
      {(["start", "end"] as const).map((which) => <button key={which} type="button" role="slider"
        aria-label={`Gradient ${which} offset`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={which === "start" ? start : end}
        style={{ left: `${which === "start" ? start : end}%`, background: which === "start" ? startColor : endColor }}
        onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); }}
        onPointerMove={(event) => {
          if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
          const rect = event.currentTarget.parentElement!.getBoundingClientRect();
          move(which, (event.clientX - rect.left) / rect.width * 100);
        }}
        onKeyDown={(event) => {
          if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
          event.preventDefault();
          const current = which === "start" ? start : end;
          move(which, event.key === "Home" ? 0 : event.key === "End" ? 100 : current + (event.key === "ArrowRight" ? 1 : -1));
        }} />)}
    </div>
    <div className="figma-appearance-grid">
      <label className="figma-number-control"><span>Start</span><span><input type="number" min={0} max={end} value={start} onChange={(event) => move("start", Number(event.target.value))} />%</span></label>
      <label className="figma-number-control"><span>End</span><span><input type="number" min={start} max={100} value={end} onChange={(event) => move("end", Number(event.target.value))} />%</span></label>
      {type === "linear" ? number("Angle", "angle", angle, 360, "°") : <>{number("Center X", "centerX", centerX, 100, "%")}{number("Center Y", "centerY", centerY, 100, "%")}</>}
    </div>
  </div>;
}
