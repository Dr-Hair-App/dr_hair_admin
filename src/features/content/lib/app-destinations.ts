export type AppScreen =
  | "hair_test"
  | "products"
  | "videos"
  | "reviews"
  | "clinic_appointment"
  | "wallet"
  | "referrals"
  | "orders"
  | "notifications";

export type AppDestination =
  | { type: "screen"; screen: AppScreen }
  | { type: "product"; entityId: string; fallback: "products" };

const screenRoutes: Record<AppScreen, string> = {
  hair_test: "/hair-test",
  products: "/products",
  videos: "/videos",
  reviews: "/reviews",
  clinic_appointment: "/clinic-appointment",
  wallet: "/wallet",
  referrals: "/referrals",
  orders: "/orders",
  notifications: "/notifications",
};

export function destinationFromRoute(route: string): AppDestination | null {
  const screen = (Object.keys(screenRoutes) as AppScreen[]).find((key) => screenRoutes[key] === route);
  if (screen) return { type: "screen", screen };
  const product = /^\/products\/([a-zA-Z0-9._-]{1,128})$/.exec(route);
  return product ? { type: "product", entityId: product[1], fallback: "products" } : null;
}

export function routeForDestination(destination: AppDestination): string {
  if (destination.type === "product") {
    return /^[a-zA-Z0-9._-]{1,128}$/.test(destination.entityId)
      ? `/products/${encodeURIComponent(destination.entityId)}`
      : "/products";
  }
  return screenRoutes[destination.screen] ?? "/";
}
