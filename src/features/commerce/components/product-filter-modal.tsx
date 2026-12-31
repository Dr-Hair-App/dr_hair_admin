"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, FlaskConical, RotateCcw, Search, Sliders, Stethoscope, Tag, X } from "lucide-react";
import type { ProductRecord } from "../types";

export type AdminFacetSelection = {
  brand: string;
  disease: string;
  salt: string;
};

export type AdminFacetOption = {
  value: string;
  count: number;
};

type FilterTab = "brand" | "disease" | "salt";

export function adminProductBrand(product: ProductRecord): string {
  if (product.brand?.trim()) return product.brand.trim();
  const firstWord = product.name.trim().split(/\s+/)[0] || "";
  return firstWord.replace(/[^A-Za-z0-9&-]/g, "");
}

export function adminProductDiseases(product: ProductRecord): string[] {
  const explicit = (product.diseases ?? []).map((d) => d.trim()).filter(Boolean);
  if (explicit.length > 0) return [...new Set(explicit)];
  const fallback = (product.rootCauses ?? []).map((r) => r.trim()).filter(Boolean);
  if (fallback.length > 0) return [...new Set(fallback)];
  return product.category?.trim() ? [product.category.trim()] : [];
}

export function adminProductSalts(product: ProductRecord): string[] {
  const explicit = (product.salts ?? []).map((s) => s.trim()).filter(Boolean);
  if (explicit.length > 0) return [...new Set(explicit)];
  return [
    ...new Set(
      (product.ingredients ?? []).map((item) => item.name?.trim()).filter(Boolean) as string[],
    ),
  ];
}

function buildOptions(valuesList: string[][]): AdminFacetOption[] {
  const counts = new Map<string, { label: string; count: number }>();
  for (const values of valuesList) {
    const seen = new Set<string>();
    for (const raw of values) {
      const label = raw.trim();
      if (!label) continue;
      const key = label.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const current = counts.get(key);
      if (current) current.count += 1;
      else counts.set(key, { label, count: 1 });
    }
  }
  return [...counts.values()]
    .map(({ label, count }) => ({ value: label, count }))
    .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
}

export function deriveAdminProductFacets(products: ProductRecord[]) {
  return {
    brands: buildOptions(
      products.map((product) => {
        const b = adminProductBrand(product);
        return b ? [b] : [];
      }),
    ),
    diseases: buildOptions(products.map(adminProductDiseases)),
    salts: buildOptions(products.map(adminProductSalts)),
  };
}

export function matchesAdminProductFacets(
  product: ProductRecord,
  facets: AdminFacetSelection,
): boolean {
  if (facets.brand) {
    if (adminProductBrand(product).toLowerCase() !== facets.brand.trim().toLowerCase()) {
      return false;
    }
  }
  if (facets.disease) {
    const target = facets.disease.trim().toLowerCase();
    if (!adminProductDiseases(product).some((d) => d.toLowerCase() === target)) {
      return false;
    }
  }
  if (facets.salt) {
    const target = facets.salt.trim().toLowerCase();
    if (!adminProductSalts(product).some((s) => s.toLowerCase() === target || s.toLowerCase().includes(target))) {
      return false;
    }
  }
  return true;
}

export function ProductFilterModal({
  open,
  onClose,
  selection,
  onApply,
  brands,
  diseases,
  salts,
}: {
  open: boolean;
  onClose: () => void;
  selection: AdminFacetSelection;
  onApply: (next: AdminFacetSelection) => void;
  brands: AdminFacetOption[];
  diseases: AdminFacetOption[];
  salts: AdminFacetOption[];
}) {
  const [activeTab, setActiveTab] = useState<FilterTab>("brand");
  const [draft, setDraft] = useState<AdminFacetSelection>(selection);
  const [facetSearch, setFacetSearch] = useState("");

  useEffect(() => {
    if (open) {
      setDraft(selection);
      setFacetSearch("");
    }
  }, [open, selection]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const activeCount =
    (draft.brand ? 1 : 0) + (draft.disease ? 1 : 0) + (draft.salt ? 1 : 0);

  const tabs = useMemo(
    () => [
      {
        id: "brand" as const,
        label: "Brand",
        icon: Tag,
        options: brands,
        selected: draft.brand,
        emptyText: "No brands found yet.",
      },
      {
        id: "disease" as const,
        label: "Disease",
        icon: Stethoscope,
        options: diseases,
        selected: draft.disease,
        emptyText: "No diseases or concerns found yet.",
      },
      {
        id: "salt" as const,
        label: "Salt",
        icon: FlaskConical,
        options: salts,
        selected: draft.salt,
        emptyText: "No salts or active ingredients found yet.",
      },
    ],
    [brands, diseases, salts, draft.brand, draft.disease, draft.salt],
  );

  const currentTab = tabs.find((tab) => tab.id === activeTab) ?? tabs[0];
  const filteredOptions = useMemo(() => {
    const q = facetSearch.trim().toLowerCase();
    if (!q) return currentTab.options;
    return currentTab.options.filter((opt) =>
      opt.value.toLowerCase().includes(q),
    );
  }, [currentTab.options, facetSearch]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-filter-management-title"
    >
      <div
        className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]"
        onClick={onClose}
      />

      <div className="relative z-10 flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-800">
              <Sliders size={15} />
            </span>
            <div>
              <h2
                id="admin-filter-management-title"
                className="m-0 text-sm font-bold text-slate-900"
              >
                Filter products
              </h2>
              <p className="m-0 text-[11px] text-slate-500">
                Filter catalog by brand, disease, or salt composition
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close filters"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X size={16} />
          </button>
        </div>

        <div className="grid min-h-[270px] flex-1 grid-cols-1 overflow-hidden sm:grid-cols-[165px_1fr]">
          <div
            role="tablist"
            aria-label="Filter categories"
            className="flex gap-1 overflow-x-auto border-b border-slate-100 bg-slate-50 p-2 sm:flex-col sm:border-b-0 sm:border-r"
          >
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = tab.id === activeTab;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setActiveTab(tab.id);
                    setFacetSearch("");
                  }}
                  className={`flex shrink-0 items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition-colors ${
                    active
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-600 hover:bg-white/70 hover:text-slate-900"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Icon size={14} className={active ? "text-teal-700" : "text-slate-400"} />
                    <span>{tab.label}</span>
                  </span>
                  {tab.selected ? (
                    <span className="h-2 w-2 rounded-full bg-teal-600" />
                  ) : (
                    <span className="text-[10px] font-bold text-slate-400">
                      {tab.options.length}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col overflow-hidden p-4">
            <div className="mb-3 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5">
              <Search size={13} className="shrink-0 text-slate-400" />
              <input
                type="search"
                value={facetSearch}
                onChange={(event) => setFacetSearch(event.target.value)}
                placeholder={`Search ${currentTab.label.toLowerCase()}…`}
                aria-label={`Search ${currentTab.label.toLowerCase()}`}
                className="w-full min-w-0 border-0 bg-transparent text-xs text-slate-900 outline-none placeholder:text-slate-400"
              />
              {facetSearch && (
                <button
                  type="button"
                  onClick={() => setFacetSearch("")}
                  aria-label="Clear filter search"
                  className="text-slate-400 hover:text-slate-700"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto pr-1">
              {filteredOptions.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500">
                  {facetSearch
                    ? `No ${currentTab.label.toLowerCase()} matches “${facetSearch}”.`
                    : currentTab.emptyText}
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({ ...prev, [activeTab]: "" }))
                    }
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      !currentTab.selected
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                    }`}
                  >
                    {!currentTab.selected && <Check size={12} />}
                    <span>All {currentTab.label.toLowerCase()}s</span>
                  </button>

                  {filteredOptions.map((option) => {
                    const selected =
                      currentTab.selected.toLowerCase() ===
                      option.value.toLowerCase();
                    return (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            [activeTab]:
                              prev[activeTab].toLowerCase() ===
                              option.value.toLowerCase()
                                ? ""
                                : option.value,
                          }))
                        }
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                          selected
                            ? "border-teal-700 bg-teal-700 text-white"
                            : "border-slate-200 bg-white text-slate-700 hover:border-teal-300"
                        }`}
                      >
                        {selected && <Check size={12} />}
                        <span>{option.value}</span>
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                            selected
                              ? "bg-white/20 text-white"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {option.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {activeCount > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5">
                {draft.brand && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-800">
                    Brand: {draft.brand}
                    <button
                      type="button"
                      onClick={() => setDraft((p) => ({ ...p, brand: "" }))}
                      aria-label={`Remove brand filter ${draft.brand}`}
                    >
                      <X size={11} />
                    </button>
                  </span>
                )}
                {draft.disease && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-1 text-[11px] font-semibold text-teal-800">
                    Disease: {draft.disease}
                    <button
                      type="button"
                      onClick={() => setDraft((p) => ({ ...p, disease: "" }))}
                      aria-label={`Remove disease filter ${draft.disease}`}
                    >
                      <X size={11} />
                    </button>
                  </span>
                )}
                {draft.salt && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
                    Salt: {draft.salt}
                    <button
                      type="button"
                      onClick={() => setDraft((p) => ({ ...p, salt: "" }))}
                      aria-label={`Remove salt filter ${draft.salt}`}
                    >
                      <X size={11} />
                    </button>
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-5 py-3">
          <button
            type="button"
            disabled={activeCount === 0}
            onClick={() => setDraft({ brand: "", disease: "", salt: "" })}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 disabled:opacity-40"
          >
            <RotateCcw size={13} />
            <span>Reset all</span>
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="button button-secondary button-small"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onApply(draft);
                onClose();
              }}
              className="button button-primary button-small"
            >
              Apply filters{activeCount > 0 ? ` (${activeCount})` : ""}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
