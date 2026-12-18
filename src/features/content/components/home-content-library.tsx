"use client";

import { useMemo, useState } from "react";
import type { EditableOverlay } from "./home-layout-publishing-panel";

type Item = Record<string, unknown> & { id: string };
type Section = { id: string; type: string; items: Item[] };

export function HomeContentLibrary({ sections, canEdit, busy, onEditBanner, onEditOverlay, onChange }: {
  sections: unknown[]; canEdit: boolean; busy: boolean;
  onEditBanner: (item: Record<string, unknown>) => void;
  onEditOverlay: (item: EditableOverlay) => void;
  onChange: (sectionId: string, itemId: string, duplicate: boolean) => void;
}) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("all");
  const [remove, setRemove] = useState<{ sectionId: string; itemId: string; title: string } | null>(null);
  const rows = useMemo(() => (sections as Section[]).flatMap((section) =>
    section && ["banner", "dialog", "bottom_sheet"].includes(section.type) && Array.isArray(section.items)
      ? section.items.map((item) => ({ section, item, kind: section.type === "banner" ? section.id === "home-cards" ? "card" : "banner" : section.type }))
      : []), [sections]);
  const filtered = rows.filter((row) => (kind === "all" || row.kind === kind) &&
    String(row.item.title ?? "").toLowerCase().includes(query.trim().toLowerCase()));
  const labels: Record<string, string> = { banner: "Hero banner", card: "Home card", dialog: "Dialog", bottom_sheet: "Bottom sheet" };
  return <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-4" aria-label="Home content library">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h3 className="text-sm font-semibold text-slate-900">Home content library</h3><p className="text-xs text-slate-500">Saved layout items · {rows.length} total</p></div>
      <div className="flex flex-wrap gap-2">
        <input aria-label="Search home content" placeholder="Search by title" value={query} onChange={(event) => setQuery(event.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
        <select aria-label="Filter home content type" value={kind} onChange={(event) => setKind(event.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs">
          <option value="all">All types</option>{Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
    </div>
    <div className="mt-3 divide-y divide-slate-100">
      {filtered.map(({ section, item, kind: itemKind }) => <div key={section.id + item.id} className="flex flex-wrap items-center gap-3 py-3">
        <div className="min-w-0 flex-1"><strong className="block truncate text-sm text-slate-800">{String(item.title || "Untitled")}</strong><span className="text-xs text-slate-500">{labels[itemKind]}</span></div>
        <button type="button" disabled={!canEdit || busy} onClick={() => {
          if (section.type === "banner") onEditBanner(item);
          else onEditOverlay({ ...item, id: item.id, title: String(item.title ?? ""), type: section.type as EditableOverlay["type"] } as EditableOverlay);
        }}>Edit</button>
        <button type="button" disabled={!canEdit || busy} onClick={() => onChange(section.id, item.id, true)}>Duplicate</button>
        <button type="button" disabled={!canEdit || busy} onClick={() => setRemove({ sectionId: section.id, itemId: item.id, title: String(item.title || "Untitled") })}>Remove</button>
      </div>)}
      {!filtered.length && <p className="py-6 text-center text-xs text-slate-500">{rows.length ? "No matching content." : "Create an SDUI item to get started."}</p>}
    </div>
    {remove && <dialog open className="fixed inset-0 z-50 m-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl" aria-label="Confirm removal">
      <p>Remove “{remove.title}” from the saved layout?</p>
      <div className="mt-3 flex justify-end gap-3"><button onClick={() => setRemove(null)}>Cancel</button><button onClick={() => { onChange(remove.sectionId, remove.itemId, false); setRemove(null); }}>Remove</button></div>
    </dialog>}
  </section>;
}
