import { test } from "node:test";
import assert from "node:assert/strict";
import { saveOverlayDraft } from "../src/features/content/lib/save-overlay-draft.ts";

test("editing an overlay preserves other sections and uses the current draft revision", async (t) => {
  const calls = [];
  const sections = [
    { id: "home-banners", type: "banner", items: [{ id: "b1" }] },
    { id: "overlay", type: "dialog", items: [{ id: "d1", title: "Old", metadata: { platforms: ["android"] } }] },
  ];
  t.mock.method(globalThis, "fetch", async (url, options = {}) => {
    calls.push({ url, options });
    if (url.endsWith("/preview")) return Response.json({ data: { sections: JSON.parse(options.body).sections } });
    if (url.endsWith("/draft")) return Response.json({ data: { draftRevision: 5 } });
    return Response.json({ data: { draftRevision: 4, sections } });
  });
  await saveOverlayDraft({ id: "d1", type: "dialog", title: "New", subtitle: "", content: "", imageUrl: "", actionUrl: "", metadata: { ctaColor: "#123456" } });
  const body = JSON.parse(calls.at(-1).options.body);
  assert.equal(body.expectedDraftRevision, 4);
  assert.equal(body.sections[0].items[0].id, "b1");
  assert.deepEqual(body.sections[1].items[0].metadata, { platforms: ["android"], ctaColor: "#123456" });
  assert.equal(body.sections[1].items[0].title, "New");
  assert.ok(calls.every(({ url }) => !url.endsWith("/publish")));
});

test("stale draft errors are surfaced", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) => url.endsWith("/draft")
    ? Response.json({ message: "Changed" }, { status: 409 })
    : Response.json({ data: { draftRevision: 1, sections: [] } }));
  await assert.rejects(() => saveOverlayDraft({ type: "dialog", title: "Test", subtitle: "", content: "", imageUrl: "", actionUrl: "", metadata: {} }), /Changed/);
});
