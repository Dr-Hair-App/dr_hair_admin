import test from 'node:test';
import assert from 'node:assert/strict';
import { scheduleInput, scheduleValue, scheduleValid } from '../src/features/content/lib/sdui-schedule.ts';
import { homeItemFingerprint, assertUnchangedItem, readHomeDraft, saveCheckedHomeDraft } from '../src/features/content/lib/home-draft-transaction.ts';

test('UTC editing preserves original offset and handles midnight', () => {
  const original = '2026-12-18T00:30:00+05:30';
  assert.equal(scheduleInput(original), '2026-12-17T19:00:00');
  assert.equal(scheduleValue(scheduleInput(original), original), original);
  assert.equal(scheduleValue('2026-12-18T00:00'), '2026-12-18T00:00:00.000Z');
  assert.equal(scheduleValid('2026-12-18', '2026-12-18'), true);
  assert.equal(scheduleValid('2026-12-18T00:00:00Z', '2026-12-18T00:00:00Z'), false);
  assert.equal(scheduleValid('2026-12-19', '2026-12-18'), false);
});

test('same item changes conflict while unrelated edits remain safe', () => {
  const item = { id: 'a', title: 'Original', metadata: { b: 1, a: 2 } };
  const fingerprint = homeItemFingerprint(item);
  assert.doesNotThrow(() => assertUnchangedItem([{ items: [{ ...item, metadata: { a: 2, b: 1 } }, { id: 'other' }] }], 'a', fingerprint));
  assert.throws(() => assertUnchangedItem([{ items: [{ ...item, title: 'Changed' }] }], 'a', fingerprint), /another session/);
  assert.throws(() => assertUnchangedItem([], 'a', fingerprint), /another session/);
});

test('malformed drafts and previews never write', async t => {
  await assert.rejects(() => readHomeDraft(Response.json({ data: { sections: [] } })), /valid home draft/);
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => { calls++; return Response.json({ data: {} }); });
  await assert.rejects(() => saveCheckedHomeDraft('/home', [], 1), /validation failed/);
  assert.equal(calls, 1);
});
