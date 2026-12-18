export type BannerAppearance = {
  fillOpacity: number;
  cornerRadius: number;
  strokeWidth: number;
  strokeColor: string;
  shadowBlur: number;
  shadowY: number;
  shadowOpacity: number;
  shadowColor: string;
};

export const defaultBannerAppearance: BannerAppearance = {
  fillOpacity: 100, cornerRadius: 0, strokeWidth: 0, strokeColor: "#19375e",
  shadowBlur: 0, shadowY: 4, shadowOpacity: 0, shadowColor: "#19375e",
};

export function normalizeBannerAppearance(value: unknown): BannerAppearance {
  const input = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const number = (key: keyof BannerAppearance, min: number, max: number) =>
    typeof input[key] === "number" && Number.isFinite(input[key]) ? Math.max(min, Math.min(max, Number(input[key]))) : defaultBannerAppearance[key] as number;
  const color = (key: "strokeColor" | "shadowColor") =>
    /^#[0-9a-f]{6}$/i.test(String(input[key])) ? String(input[key]) : defaultBannerAppearance[key];
  return { fillOpacity: number("fillOpacity", 0, 100), cornerRadius: number("cornerRadius", 0, 48),
    strokeWidth: number("strokeWidth", 0, 12), strokeColor: color("strokeColor"),
    shadowBlur: number("shadowBlur", 0, 48), shadowY: number("shadowY", -24, 24),
    shadowOpacity: number("shadowOpacity", 0, 100), shadowColor: color("shadowColor") };
}

export function colorWithOpacity(hex: string, opacity: number) {
  const safe = /^#[0-9a-f]{6}$/i.test(hex) ? hex : "#ffffff";
  return `${safe}${Math.round(Math.max(0, Math.min(100, opacity)) * 2.55).toString(16).padStart(2, "0")}`;
}

export function bannerAppearanceStyle(appearance: BannerAppearance): React.CSSProperties {
  return {
    borderRadius: appearance.cornerRadius || undefined,
    boxShadow: appearance.shadowOpacity ? `0 ${appearance.shadowY}px ${appearance.shadowBlur}px ${colorWithOpacity(appearance.shadowColor, appearance.shadowOpacity)}` : undefined,
    outline: appearance.strokeWidth ? `${appearance.strokeWidth}px solid ${appearance.strokeColor}` : undefined,
    outlineOffset: appearance.strokeWidth ? -appearance.strokeWidth : undefined,
  };
}
