export type SduiTextStyle = {
  size?: number; weight?: 400 | 500 | 600 | 700 | 800; italic?: boolean;
  family?: "system" | "serif" | "monospace"; lineHeight?: number; letterSpacing?: number;
  align?: "left" | "center" | "right"; opacity?: number; rotation?: number; width?: number;
  offsetX?: number; offsetY?: number;
};
export type SduiTextStyles = Record<string, SduiTextStyle>;
export function normalizeTextStyles(value: unknown): SduiTextStyles {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter(([key, style]) =>
    ["title", "subtitle", "badge", "cta", "message", "extra1", "extra2", "extra3"].includes(key) && style && typeof style === "object"
  ).map(([key, raw]) => {
    const style = raw as Record<string, unknown>;
    return [key, {
      ...(typeof style.size === "number" && Number.isFinite(style.size) ? { size: Math.max(10, Math.min(48, Math.round(style.size))) } : {}),
      ...([400, 500, 600, 700, 800].includes(Number(style.weight)) ? { weight: Number(style.weight) as SduiTextStyle["weight"] } : {}),
      ...(typeof style.italic === "boolean" ? { italic: style.italic } : {}),
      ...(["system", "serif", "monospace"].includes(String(style.family)) ? { family: style.family as SduiTextStyle["family"] } : {}),
      ...(["left", "center", "right"].includes(String(style.align)) ? { align: style.align as SduiTextStyle["align"] } : {}),
      ...Object.fromEntries(([
        ["lineHeight", 1, 2.5], ["letterSpacing", -2, 8], ["opacity", 0, 100], ["rotation", -180, 180], ["width", 20, 100],
        ["offsetX", -100, 100], ["offsetY", -100, 100],
      ] as const).filter(([key]) => typeof style[key] === "number" && Number.isFinite(style[key]))
        .map(([key, min, max]) => [key, Math.max(min, Math.min(max, Number(style[key])))])),
    }];
  }));
}
export function textStyleCss(style?: SduiTextStyle): React.CSSProperties {
  return { fontSize: style?.size, fontWeight: style?.weight, fontStyle: style?.italic ? "italic" : undefined,
    fontFamily: style?.family === "serif" ? "Georgia, serif" : style?.family === "monospace" ? "monospace" : undefined,
    lineHeight: style?.lineHeight, letterSpacing: style?.letterSpacing, textAlign: style?.align,
    opacity: style?.opacity === undefined ? undefined : style.opacity / 100,
    transform: style?.rotation || style?.offsetX || style?.offsetY ? `translate(${style.offsetX ?? 0}px,${style.offsetY ?? 0}px) rotate(${style.rotation ?? 0}deg)` : undefined };
}
