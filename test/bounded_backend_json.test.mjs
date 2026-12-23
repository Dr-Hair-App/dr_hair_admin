import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

const source = await readFile(new URL('../src/app/api/_lib/bounded-json.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText;
const { readBoundedJson } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);

test('backend JSON reads split UTF-8 and enforces the actual byte limit', async () => {
  const bytes = new TextEncoder().encode('{"name":"₹"}');
  const response = () => new Response(new ReadableStream({
    start(controller) { controller.enqueue(bytes.slice(0, 10)); controller.enqueue(bytes.slice(10)); controller.close(); },
  }));
  assert.deepEqual(await readBoundedJson(response(), bytes.length), { name: '₹' });
  await assert.rejects(readBoundedJson(response(), bytes.length - 1), RangeError);
});

test('backend JSON rejects oversized declared lengths and propagates stream failures', async () => {
  await assert.rejects(readBoundedJson(new Response('{}', { headers: { 'content-length': '100' } }), 10), RangeError);
  const response = new Response(new ReadableStream({ start(controller) { controller.error(new Error('upstream failed')); } }));
  await assert.rejects(readBoundedJson(response, 100), /upstream failed/);
});
