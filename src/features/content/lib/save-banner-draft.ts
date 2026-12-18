type BannerItem = {
  id: string; type: "banner"; title: string; subtitle: string; imageUrl: string;
  actionUrl: string; sortOrder: number; metadata: Record<string, unknown>;
};

export async function saveBannerDraft(item: BannerItem, sectionId: "home-banners" | "home-cards") {
  const base = "/api/admin/content/home/mobile_home";
  const response = await fetch(base, { cache: "no-store" });
  const layout = await response.json() as { message?: string; data?: { draftRevision: number; sections: unknown[] } };
  if (!response.ok || !layout.data) throw new Error(layout.message || "Could not load the home draft.");
  const sections = layout.data.sections.map((entry) => {
    const section = entry as { type?: string; items?: { id: string }[] };
    return section?.type === "banner" && Array.isArray(section.items)
      ? { ...section, items: section.items.filter((existing) => existing.id !== item.id) } : entry;
  });
  const index = sections.findIndex((entry) => (entry as { id?: string })?.id === sectionId);
  if (index < 0) sections.push({ id: sectionId, type: "banner", order: sectionId === "home-banners" ? 0 : 1, items: [item] });
  else {
    const section = sections[index] as { items: unknown[] };
    sections[index] = { ...section, items: [...section.items, item] };
  }
  const preview = await fetch(base + "/preview", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sections }) });
  const checked = await preview.json() as { message?: string; data?: { sections?: unknown[] } };
  if (!preview.ok || !Array.isArray(checked.data?.sections)) throw new Error(checked.message || "Home draft validation failed.");
  const saved = await fetch(base + "/draft", { method: "PUT", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ expectedDraftRevision: layout.data.draftRevision, sections: checked.data.sections }) });
  if (!saved.ok) {
    const error = await saved.json() as { message?: string };
    throw new Error(error.message || "Home draft could not be saved.");
  }
}
