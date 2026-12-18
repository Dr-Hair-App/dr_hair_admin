import { assertUnchangedItem, readHomeDraft, saveCheckedHomeDraft } from "./home-draft-transaction.ts";
type OverlayDraftInput = {
  id?: string;
  type: "dialog" | "bottom_sheet";
  title: string;
  subtitle: string;
  content: string;
  imageUrl: string;
  actionUrl: string;
  metadata: Record<string, unknown>;
};

// Keep overlay edits in the shared home draft until the publishing action is used.
export async function saveOverlayDraft(input: OverlayDraftInput, fingerprint?: string) {
  const base = "/api/admin/content/home/mobile_home";
  const layout = await readHomeDraft(await fetch(base, { cache: "no-store" }));
  if (input.id) assertUnchangedItem(layout.sections, input.id, fingerprint);
  const id = input.id || `overlay-${crypto.randomUUID()}`;
  const section = {
    id: `sdui-${input.type}-${id}`,
    type: input.type,
    order: 10,
    enabled: true,
    items: [{ id, title: input.title, subtitle: input.subtitle, content: input.content, imageUrl: input.imageUrl,
      actionUrl: input.actionUrl, sortOrder: 0, metadata: input.metadata }],
  };
  const sections = [...(layout.sections ?? [])];
  if (input.id) {
    const index = sections.findIndex((entry) => {
      const section = entry as { type?: string; items?: { id: string }[] };
      return ["dialog", "bottom_sheet"].includes(section.type || "") && section.items?.some((item) => item.id === id);
    });
    if (index < 0) throw new Error("This overlay was removed. Reload the layout.");
    const previous = sections[index] as { id: string; items: { id: string; metadata?: Record<string, unknown> }[] };
    const item = section.items[0];
    sections[index] = { ...previous, type: input.type, items: previous.items.map((entry) => entry.id === id ? { ...entry, ...item, metadata: { ...entry.metadata, ...item.metadata } } : entry) };
    if (previous.items.length > 1 && (previous as { type?: string }).type !== input.type) {
      throw new Error("Move this overlay to a separate section before changing its type.");
    }
  } else sections.push(section);
  await saveCheckedHomeDraft(base, sections, layout.draftRevision);
}
