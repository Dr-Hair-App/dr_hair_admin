import { test } from "node:test";
import assert from "node:assert/strict";
import { saveOverlayDraft } from "../src/features/content/lib/save-overlay-draft.ts";

test("editing an overlay preserves its ID and other sections", async (t) => {
  let saved;
  t.mock.method(globalThis, "fetch", async (url, options = {}) => {
    if (url.endsWith("/preview")) return Response.json({ data: { sections: JSON.parse(options.body).sections } });
    if (url.endsWith("/draft")) { saved = JSON.parse(options.body); return Response.json({ data: { draftRevision: 8 } }); }
    return Response.json({ data: { draftRevision: 7, sections: [
      { id: "banner", type: "banner", items: [] },
      { id: "dialog", type: "dialog", items: [{ id: "existing", title: "Old" }] },
    ] } });
  });
  await saveOverlayDraft({ id: "existing", type: "dialog", title: "Updated", subtitle: "", content: "", imageUrl: "", actionUrl: "", metadata: {} });
  assert.equal(saved.expectedDraftRevision, 7);
  assert.equal(saved.sections.length, 2);
  assert.equal(saved.sections[1].items[0].id, "existing");
  assert.equal(saved.sections[1].items[0].title, "Updated");
});

test("overlay saves into the current layout draft without publishing", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options = {}) => {
    calls.push({ url, options });
    if (url.endsWith("/preview")) return Response.json({ data: { sections: JSON.parse(options.body).sections } });
    if (url.endsWith("/draft")) return Response.json({ data: { draftRevision: 5 } });
    return Response.json({ data: { draftRevision: 4, sections: [{ id: "existing" }] } });
  });
  await saveOverlayDraft({ type: "bottom_sheet", title: "Offer", subtitle: "Details", imageUrl: "", actionUrl: "/hair-test", metadata: { platforms: ["android"] } });
  assert.equal(calls.length, 3);
  const saved = JSON.parse(calls[2].options.body);
  assert.equal(saved.expectedDraftRevision, 4);
  assert.equal(saved.sections[0].id, "existing");
  assert.equal(saved.sections[1].type, "bottom_sheet");
  assert.equal(saved.sections[1].items[0].title, "Offer");
  assert.ok(!calls.some(({ url }) => url.endsWith("/publish")));
});

test("validation failure prevents draft writes", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    calls.push(url);
    return url.endsWith("/preview")
      ? Response.json({ message: "Invalid layout" }, { status: 400 })
      : Response.json({ data: { draftRevision: 2, sections: [] } });
  });
  await assert.rejects(saveOverlayDraft({ type: "dialog", title: "Offer", subtitle: "", imageUrl: "", actionUrl: "", metadata: {} }), /Invalid layout/);
  assert.equal(calls.length, 2);
});
