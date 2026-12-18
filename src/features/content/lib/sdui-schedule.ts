// The editor displays UTC explicitly, independent of the browser's timezone.
export function scheduleInput(value: string): string {
  if (!value) return "";
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 19) : "";
}

export function scheduleValue(input: string, original = ""): string {
  if (!input) return "";
  if (input === scheduleInput(original)) return original;
  const date = new Date(input + "Z");
  return Number.isFinite(date.getTime()) ? date.toISOString() : "";
}

export function scheduleValid(start: string, end: string): boolean {
  if (!start || !end) return true;
  const from = Date.parse(start);
  const until = Date.parse(end) + (/^\d{4}-\d{2}-\d{2}$/.test(end) ? 86400000 : 0);
  return Number.isFinite(from) && Number.isFinite(until) && until > from;
}
