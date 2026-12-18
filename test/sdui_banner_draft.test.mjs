import { test } from "node:test";
import assert from "node:assert/strict";
import { saveBannerDraft } from "../src/features/content/lib/save-banner-draft.ts";

test("banner draft preserves other sections and never publishes", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options = {}) => {
    calls.push({ url, options });
    if (url.endsWith("/preview")) return Response.json({ data: { sections: JSON.parse(options.body).sections } });
    if (url.endsWith("/draft")) return Response.json({ data: {} });
    return Response.json({ data: { draftRevision: 3, sections: [
      { id: "home-banners", type: "banner", items: [{ id: "b1", title: "Old" }] },
      { id: "dialog", type: "dialog", items: [{ id: "d1" }] },
    ] } });
  });
  await saveBannerDraft({ id: "b1", type: "banner", title: "New", subtitle: "", imageUrl: "", actionUrl: "", sortOrder: 0, metadata: {} }, "home-cards");
  const body = JSON.parse(calls.at(-1).options.body);
  assert.equal(body.expectedDraftRevision, 3);
  assert.equal(body.sections[0].items.length, 0);
  assert.equal(body.sections[1].id, "dialog");
  assert.equal(body.sections[2].items[0].title, "New");
  assert.ok(calls.every(({ url }) => !url.endsWith("/publish")));
});
