import { useId } from "react";

export function SduiTextControl({ id, label, value, onChange, placeholder, maxLength = 160, error }: {
  id?: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  maxLength?: number;
  error?: string;
}) {
  const generatedId = useId();
  const controlId = id ?? generatedId;
  return <div className="flex min-w-0 flex-col gap-1.5">
    <label htmlFor={controlId} className="text-[11px] font-semibold text-slate-600">{label}</label>
    <input id={controlId} value={value} maxLength={maxLength} placeholder={placeholder}
      aria-invalid={Boolean(error)}
      onChange={(event) => onChange(event.target.value)}
      className="h-10 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-800 focus-visible:outline-2 focus-visible:outline-teal-600" />
    {error && <p className="text-[11px] text-rose-700" role="alert">{error}</p>}
  </div>;
}
