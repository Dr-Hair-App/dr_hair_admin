"use client";
import { readAdminObject } from "../../shared/lib/admin-json";

import { AlertCircle, BellRing, CalendarDays, CheckCircle2, ClipboardCheck, FileCheck2, FileText, Home, LockKeyhole, MapPin, Package, ShoppingBag, Star, UsersRound, Video } from "lucide-react";
import { useEffect, useMemo, useState, type Dispatch, type SetStateAction } from "react";
import type { FeatureRecord } from "../../shared/types";
import { Modal, ToggleSwitch } from "../../shared/components/ui";
import { cachedFetch, TTL_PROFILES } from "../../shared/lib/api-cache";

const iconFor: Record<string, React.ComponentType<{ size?: number }>> = {
  shop: ShoppingBag,
  clinic_appointment: CalendarDays,
  assessment: ClipboardCheck,
  videos: Video,
  reviews: Star,
  routine: CheckCircle2,
  reminders: BellRing,
  reports: FileCheck2,
};
const panelModules = [
  { id: "patients", title: "Patients & assessments", description: "Patient profiles, assessment review, and treatment history.", enabled: true, admins: "Individual access in Admin users" },
  { id: "catalog", title: "Product catalog", description: "Product content, pricing, supply plans, and stock state.", enabled: true, admins: "Individual access in Admin users" },
  { id: "content", title: "App Management", description: "Content, home placements, and app-facing experiences.", enabled: true, admins: "Individual access in Admin users" },
  { id: "orders", title: "Orders", description: "Order list, fulfilment state, and customer details.", enabled: true, admins: "Individual access in Admin users" },
  { id: "bookings", title: "Clinic appointments", description: "Record appointments arranged with the single clinic doctor outside the app.", enabled: true, admins: "Individual access in Admin users" },
  { id: "tests", title: "Hair tests & reports", description: "Patient test uploads, clinical review, and report sharing workflow.", enabled: true, admins: "Individual access in Admin users" },
];

export function FeatureControls({
  onToast, features, onFeaturesChange, panelAccess, onPanelAccessChange, onAudit,
}: {
  onToast: (message: string) => void;
  features: FeatureRecord[];
  onFeaturesChange: Dispatch<SetStateAction<FeatureRecord[]>>;
  panelAccess: Record<string, boolean>;
  onPanelAccessChange: (id: string, enabled: boolean) => void;
  onAudit: (action: string, target: string) => void;
}) {
  const [tab, setTab] = useState<"app" | "panel">("app");
  const [target, setTarget] = useState<{ id: string; title: string; enabled: boolean; kind: "app" | "panel" } | null>(null);
  const [locationTarget, setLocationTarget] = useState<{
    id: string;
    title: string;
    mode: "all" | "cities";
    citiesText: string;
    serviceLocation: string;
    allowTravelOptIn: boolean;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const panelState = panelModules.map((item) => ({ ...item, enabled: panelAccess[item.id] ?? item.enabled }));
  const grouped = useMemo(() => features.reduce<Record<string, FeatureRecord[]>>((acc, feature) => { (acc[feature.group] ??= []).push(feature); return acc; }, {}), [features]);

  useEffect(() => {
    let active = true;
    cachedFetch(
      "/api/admin/features",
      undefined,
      TTL_PROFILES.features,
    )
      .then(async (appResponse) => {
        if (!appResponse.ok) throw new Error("Feature settings could not be loaded.");
        return readAdminObject(appResponse);
      })
      .then((appPayload) => {
        if (!active) return;
        const appItems = Array.isArray(appPayload?.data?.items) ? appPayload.data.items : [];
        const liveAppMap = new Map(appItems.filter((item: { platform?: string }) => item.platform !== "admin").map((item: { key: string }) => [item.key, item]));
        onFeaturesChange((current) => current.map((feature) => {
          const live = liveAppMap.get(feature.id) as {
            title?: string;
            description?: string;
            group?: string;
            enabled?: boolean;
            allowed_cities?: string[];
            service_location?: string;
            allow_travel_opt_in?: boolean;
          } | undefined;
          return live ? {
            ...feature,
            title: live.title || feature.title,
            description: live.description || feature.description,
            group: live.group || feature.group,
            enabled: typeof live.enabled === "boolean" ? live.enabled : feature.enabled,
            allowedCities: Array.isArray(live.allowed_cities) ? live.allowed_cities : feature.allowedCities ?? [],
            serviceLocation: typeof live.service_location === "string" ? live.service_location : feature.serviceLocation ?? "",
            allowTravelOptIn: typeof live.allow_travel_opt_in === "boolean" ? live.allow_travel_opt_in : feature.allowTravelOptIn ?? false,
          } : feature;
        }));
        setLoadError("");
      })
      .catch((error: unknown) => {
        if (active) setLoadError(error instanceof Error ? error.message : "Feature settings could not be loaded.");
      });
    return () => {
      active = false;
    };
  }, [onFeaturesChange]);

  const commitToggle = async () => {
    if (!target) return;
    const newEnabled = !target.enabled;
    setSaving(true);
    try {
      const key = target.kind === "panel" ? `admin_${target.id}` : target.id;
      const response = await fetch(`/api/admin/features/${encodeURIComponent(key)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: newEnabled, ...(target.kind === "panel" ? { platform: "admin", group: "Admin panel access" } : {}) }),
      });
      const payload = await readAdminObject(response);
      if (!response.ok || payload?.status === "error") throw new Error(payload?.message || "Could not save this setting.");
      if (target.kind === "app") {
        onFeaturesChange((current) => current.map((item) => item.id === target.id ? { ...item, enabled: newEnabled } : item));
      } else {
        onPanelAccessChange(target.id, newEnabled);
      }
      onAudit(target.enabled ? "disabled" : "enabled", target.title);
      onToast(`${target.title} ${newEnabled ? "enabled" : "disabled"}.`);
      setTarget(null);
    } catch (error) {
      onToast(error instanceof Error ? error.message : "Could not save this setting.");
    } finally {
      setSaving(false);
    }
  };

  const commitLocationRules = async () => {
    if (!locationTarget) return;
    const allowedCities = locationTarget.mode === "all"
      ? []
      : locationTarget.citiesText
          .split(",")
          .map((city) => city.trim())
          .filter(Boolean);
    if (locationTarget.mode === "cities" && allowedCities.length === 0) {
      onToast("Enter at least one city name or switch to All locations.");
      return;
    }
    const serviceLocation = locationTarget.mode === "all"
      ? ""
      : locationTarget.serviceLocation.trim() || allowedCities[0] || "";
    setSaving(true);
    try {
      const response = await fetch(`/api/admin/features/${encodeURIComponent(locationTarget.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          allowed_cities: allowedCities,
          service_location: serviceLocation,
          allow_travel_opt_in: locationTarget.mode === "cities" ? locationTarget.allowTravelOptIn : false,
        }),
      });
      const payload = await readAdminObject(response);
      if (!response.ok || payload?.status === "error") throw new Error(payload?.message || "Could not save location rules.");
      onFeaturesChange((current) => current.map((item) => item.id === locationTarget.id ? {
        ...item,
        allowedCities,
        serviceLocation,
        allowTravelOptIn: locationTarget.mode === "cities" ? locationTarget.allowTravelOptIn : false,
      } : item));
      onAudit("updated location rules", `${locationTarget.title}: ${allowedCities.length ? allowedCities.join(", ") : "All locations"}`);
      onToast(`${locationTarget.title} location rules saved.`);
      setLocationTarget(null);
    } catch (error) {
      onToast(error instanceof Error ? error.message : "Could not save location rules.");
    } finally {
      setSaving(false);
    }
  };

  return <section className="space-y-4">
    <div className="notice"><AlertCircle size={14} /><span>These are live global feature flags. Toggling a feature updates the mobile app configuration immediately, controlling what sections, buttons, and care flows are active for patients.</span></div>
    {loadError && <div className="notice" role="alert"><AlertCircle size={14} /><span>{loadError} Check your connection and reload this section before changing flags.</span></div>}
    <div style={{ display: "flex", gap: 8, borderBottom: "1px solid var(--line)", margin: "17px 0 12px" }}>
      <button className={`filter-button ${tab === "app" ? "selected" : ""}`} style={tab === "app" ? { borderColor: "#c7e2dd", color: "var(--teal)", background: "#f3faf8" } : { borderColor: "transparent" }} onClick={() => setTab("app")}><Home size={13} />App features</button>
      <button className={`filter-button ${tab === "panel" ? "selected" : ""}`} style={tab === "panel" ? { borderColor: "#c7e2dd", color: "var(--teal)", background: "#f3faf8" } : { borderColor: "transparent" }} onClick={() => setTab("panel")}><LockKeyhole size={13} />Admin panel access</button>
    </div>
    {tab === "app" ? <>
      {Object.entries(grouped).map(([group, items]) => <section key={group}>
        <div className="feature-top"><div><h2>{group}</h2><p>Control availability for customers using the Dr. Hair app.</p></div><span style={{ color: "#8490a0", fontSize: 10 }}>{items.filter((item) => item.enabled).length} of {items.length} enabled</span></div>
        <div className="module-grid grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">{items.map((item) => { const Icon = iconFor[item.id] ?? Package; return <article className="card module-card" key={item.id}>
          <div className="module-top"><span className="module-symbol"><Icon size={17} /></span><ToggleSwitch checked={item.enabled} label={`${item.enabled ? "Disable" : "Enable"} ${item.title}`} onChange={() => setTarget({ id: item.id, title: item.title, enabled: item.enabled, kind: "app" })} /></div>
          <h3 className="module-title">{item.title}</h3><p className="module-desc">{item.description}</p>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 8, marginBottom: 8 }}>
            <span style={{ fontSize: 11, color: "#52606d", display: "inline-flex", alignItems: "center", gap: 4 }}>
              <MapPin size={12} />
              {item.allowedCities && item.allowedCities.length > 0
                ? `${item.allowedCities.join(", ")}${item.allowTravelOptIn ? " · Travel prompt" : ""}`
                : "All locations"}
            </span>
            <button
              type="button"
              className="filter-button"
              style={{ fontSize: 11, padding: "4px 8px" }}
              onClick={() => setLocationTarget({
                id: item.id,
                title: item.title,
                mode: item.allowedCities && item.allowedCities.length > 0 ? "cities" : "all",
                citiesText: (item.allowedCities ?? []).join(", "),
                serviceLocation: item.serviceLocation || (item.allowedCities?.[0] ?? ""),
                allowTravelOptIn: item.allowTravelOptIn ?? item.id === "clinic_appointment",
              })}
            >
              Location rules
            </button>
          </div>
          <div className="module-foot"><span>{item.admins} can manage</span><span className={`status ${item.enabled ? "status-active" : "status-inactive"}`}>{item.enabled ? "Enabled" : "Disabled"}</span></div>
        </article>; })}</div>
      </section>)}
    </> : <>
      <div className="feature-top"><div><h2>Admin panel modules</h2><p>Choose which operational sections are available to Admin users.</p></div><span style={{ color: "#8490a0", fontSize: 10 }}>{panelState.filter((item) => item.enabled).length} of {panelState.length} enabled</span></div>
      <div className="module-grid grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">{panelState.map((item) => { const Icon = item.id === "patients" ? ClipboardCheck : item.id === "catalog" ? Package : item.id === "orders" ? ShoppingBag : item.id === "bookings" ? UsersRound : item.id === "tests" ? FileCheck2 : FileText; return <article className="card module-card" key={item.id}>
        <div className="module-top"><span className="module-symbol"><Icon size={17} /></span><ToggleSwitch checked={item.enabled} label={`${item.enabled ? "Disable" : "Enable"} ${item.title}`} onChange={() => setTarget({ id: item.id, title: item.title, enabled: item.enabled, kind: "panel" })} /></div>
        <h3 className="module-title">{item.title}</h3><p className="module-desc">{item.description}</p><div className="module-foot"><span>Available to: {item.admins}</span><span className={`status ${item.enabled ? "status-active" : "status-inactive"}`}>{item.enabled ? "Enabled" : "Disabled"}</span></div>
      </article>; })}</div>
    </>}
    <div className="callout" style={{ marginTop: 17, display: "flex", gap: 12 }}><div className="callout-icon"><LockKeyhole size={16} /></div><div><h3>Admin navigation availability</h3><p>Panel flags are stored in the backend and control navigation visibility for staff. Backend APIs still enforce each admin account’s permissions. Super Admins retain access to this control center.</p></div></div>
    {target && <Modal title={`${target.enabled ? "Disable" : "Enable"} ${target.title}?`} description={target.enabled ? "This will hide the section from staff navigation. Existing records remain saved." : "This will show the section again for staff accounts with the required permissions."} submitLabel={target.enabled ? "Disable feature" : "Enable feature"} submitLoading={saving} submitDisabled={saving} onClose={() => !saving && setTarget(null)} onSubmit={commitToggle}><div className="notice"><AlertCircle size={14} /><span>This change is saved to the backend and applies to navigation visibility. User and data permissions remain enforced separately.</span></div></Modal>}
    {locationTarget && <Modal
      title={`Location availability · ${locationTarget.title}`}
      description="Control which cities can access this feature directly, and whether out-of-area users can confirm travelling to your clinic location."
      submitLabel="Save location rules"
      submitLoading={saving}
      submitDisabled={saving}
      onClose={() => !saving && setLocationTarget(null)}
      onSubmit={commitLocationRules}
    >
      <div className="space-y-3">
        <div style={{ display: "flex", gap: 8 }}>
          <button
            type="button"
            className={`filter-button ${locationTarget.mode === "all" ? "selected" : ""}`}
            onClick={() => setLocationTarget((cur) => cur ? { ...cur, mode: "all" } : cur)}
          >
            All locations
          </button>
          <button
            type="button"
            className={`filter-button ${locationTarget.mode === "cities" ? "selected" : ""}`}
            onClick={() => setLocationTarget((cur) => cur ? { ...cur, mode: "cities" } : cur)}
          >
            Specific cities only
          </button>
        </div>
        {locationTarget.mode === "cities" && (
          <>
            <label className="block text-xs font-medium text-slate-700">
              Allowed cities (comma-separated, e.g. Jaipur)
              <input
                type="text"
                className="input mt-1 w-full"
                placeholder="Jaipur"
                value={locationTarget.citiesText}
                onChange={(e) => setLocationTarget((cur) => cur ? { ...cur, citiesText: e.target.value } : cur)}
              />
            </label>
            <label className="block text-xs font-medium text-slate-700">
              Provided clinic location shown to out-of-area users
              <input
                type="text"
                className="input mt-1 w-full"
                placeholder="Jaipur"
                value={locationTarget.serviceLocation}
                onChange={(e) => setLocationTarget((cur) => cur ? { ...cur, serviceLocation: e.target.value } : cur)}
              />
            </label>
            <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={locationTarget.allowTravelOptIn}
                onChange={(e) => setLocationTarget((cur) => cur ? { ...cur, allowTravelOptIn: e.target.checked } : cur)}
                style={{ marginTop: 2 }}
              />
              <span>Ask out-of-area users if they are comfortable travelling to this provided location before booking.</span>
            </label>
          </>
        )}
      </div>
    </Modal>}
  </section>;
}
