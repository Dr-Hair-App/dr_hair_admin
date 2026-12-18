type RecordValue = Record<string, unknown>;

function canonical(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value && typeof value === "object") {
    const record = value as RecordValue;
    return "{" + Object.keys(record).sort().map(key => JSON.stringify(key) + ":" + canonical(record[key])).join(",") + "}";
  }
  return JSON.stringify(value ?? null);
}

export function homeItemFingerprint(item: RecordValue): string {
  return canonical({
    id: item.id, title: item.title ?? "", subtitle: item.subtitle ?? "",
    content: item.content ?? "", imageUrl: item.imageUrl ?? "", actionUrl: item.actionUrl ?? "",
    sortOrder: item.sortOrder ?? 0, metadata: item.metadata ?? {},
  });
}

export function assertUnchangedItem(sections: unknown[], id: string, fingerprint?: string) {
  if (!fingerprint) return;
  const item = sections.flatMap(section => {
    const items = (section as { items?: unknown[] } | null)?.items;
    return Array.isArray(items) ? items : [];
  }).find(entry => (entry as RecordValue | null)?.id === id) as RecordValue | undefined;
  if (!item || homeItemFingerprint(item) !== fingerprint) {
    throw new Error("This item changed in another session. Close the editor and reopen the latest draft before saving.");
  }
}

export async function readHomeDraft(response: Response): Promise<{ sections: unknown[]; draftRevision: number }> {
  const body = await response.json().catch(() => null) as { message?: string; data?: { sections?: unknown[]; draftRevision?: number } } | null;
  if (!response.ok || !Array.isArray(body?.data?.sections) || !Number.isInteger(body?.data?.draftRevision)) {
    throw new Error(body?.message || "Could not load a valid home draft.");
  }
  return body.data as { sections: unknown[]; draftRevision: number };
}

export async function saveCheckedHomeDraft(base: string, sections: unknown[], revision: number) {
  const preview = await fetch(base + "/preview", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sections }),
  });
  const checked = await preview.json().catch(() => null) as { message?: string; data?: { sections?: unknown[] } } | null;
  if (!preview.ok || !Array.isArray(checked?.data?.sections)) throw new Error(checked?.message || "Home draft validation failed.");
  const saved = await fetch(base + "/draft", {
    method: "PUT", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ expectedDraftRevision: revision, sections: checked.data.sections }),
  });
  if (!saved.ok) {
    const error = await saved.json().catch(() => null) as { message?: string } | null;
    throw new Error(error?.message || "Home draft could not be saved.");
  }
}
