import { assertUnchangedItem, readHomeDraft, saveCheckedHomeDraft } from "./home-draft-transaction.ts";
type BannerItem = {
  id: string; type: "banner"; title: string; subtitle: string; imageUrl: string;
  actionUrl: string; sortOrder: number; metadata: Record<string, unknown>;
};

export async function saveBannerDraft(item: BannerItem, sectionId: "home-banners" | "home-cards", fingerprint?: string) {
  const base = "/api/admin/content/home/mobile_home";
  const layout = await readHomeDraft(await fetch(base, { cache: "no-store" }));
  assertUnchangedItem(layout.sections, item.id, fingerprint);
  const sections = layout.sections.map((entry) => {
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
  await saveCheckedHomeDraft(base, sections, layout.draftRevision);
}
