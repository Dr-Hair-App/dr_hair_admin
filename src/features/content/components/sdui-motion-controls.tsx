import { SduiInspectorSection } from "./sdui-inspector-section";

export type SduiMotionPreset = "none" | "fade" | "slide_up" | "scale" | "fade_slide";

export function SduiMotionControls({ preset, duration, delay, onPresetChange, onDurationChange, onDelayChange }: {
  preset: SduiMotionPreset;
  duration: number;
  delay: number;
  onPresetChange: (value: SduiMotionPreset) => void;
  onDurationChange: (value: number) => void;
  onDelayChange: (value: number) => void;
}) {
  return <SduiInspectorSection title="Motion" caption="Entrance timing">
    <label className="sdui-control-label">Animation preset
      <select value={preset} onChange={(event) => onPresetChange(event.target.value as SduiMotionPreset)}>
        <option value="none">No motion</option><option value="fade">Fade</option><option value="slide_up">Slide up</option>
        <option value="scale">Scale</option><option value="fade_slide">Fade + slide</option>
      </select>
    </label>
    <div className="grid grid-cols-2 gap-3">
      <label className="sdui-range-control">Duration · {duration} ms<input aria-label="Animation duration" type="range" min={0} max={1200} step={40} value={duration} onChange={(event) => onDurationChange(Number(event.target.value))} /></label>
      <label className="sdui-range-control">Delay · {delay} ms<input aria-label="Animation delay" type="range" min={0} max={1500} step={50} value={delay} onChange={(event) => onDelayChange(Number(event.target.value))} /></label>
    </div>
    <p className="m-0 text-[10px] text-slate-500">The app respects reduced-motion settings.</p>
  </SduiInspectorSection>;
}
