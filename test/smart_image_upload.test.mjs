import assert from 'node:assert/strict';
import test from 'node:test';
import { prepareSmartImage } from '../src/features/shared/lib/smart-image-upload.ts';

const webpBytes = Uint8Array.from([
  0x52, 0x49, 0x46, 0x46, 0x04, 0x00, 0x00, 0x00,
  0x57, 0x45, 0x42, 0x50,
]);

function imageFile(name, mime, signature, size = signature.length) {
  const file = new File([signature], name, { type: mime });
  Object.defineProperty(file, 'size', { value: size });
  return file;
}

test('large supported image is prepared as lossless WebP before upload', async () => {
  const source = imageFile('photo.jpg', 'image/jpeg', Uint8Array.from([0xff, 0xd8, 0xff]), 21 * 1024 * 1024);
  let conversionCalls = 0;

  const prepared = await prepareSmartImage(source, {
    convertToWebp: async () => {
      conversionCalls++;
      return new File([webpBytes], 'converted.webp', { type: 'image/webp' });
    },
  });

  assert.equal(conversionCalls, 1);
  assert.equal(prepared.original.type, 'image/webp');
  assert.equal(prepared.original.name, 'photo.webp');
  assert.equal(prepared.processingStatus, 'webp_ready');
});

test('HEIC image is prepared as WebP for backend compatibility', async () => {
  const heicHeader = new Uint8Array(24);
  heicHeader.set([0, 0, 0, 24]);
  heicHeader.set(new TextEncoder().encode('ftypheic'), 4);
  const source = imageFile('photo.heic', 'image/heic', heicHeader);
  let conversionCalls = 0;

  const prepared = await prepareSmartImage(source, {
    convertToWebp: async () => {
      conversionCalls++;
      return new File([webpBytes], 'converted.webp', { type: 'image/webp' });
    },
  });

  assert.equal(conversionCalls, 1);
  assert.equal(prepared.original.type, 'image/webp');
});

test('rejects conversion output above the 25 MiB upload limit', async () => {
  const source = imageFile('photo.jpg', 'image/jpeg', Uint8Array.from([0xff, 0xd8, 0xff]), 21 * 1024 * 1024);
  const oversizedWebp = imageFile('converted.webp', 'image/webp', webpBytes, 26 * 1024 * 1024);

  await assert.rejects(
    prepareSmartImage(source, { convertToWebp: async () => oversizedWebp }),
    /25 MiB/,
  );
});

test('invalid image bytes are rejected before conversion', async () => {
  const source = imageFile('photo.jpg', 'image/jpeg', new TextEncoder().encode('not an image'));
  let conversionCalls = 0;

  await assert.rejects(
    prepareSmartImage(source, {
      convertToWebp: async () => {
        conversionCalls++;
        return new File([webpBytes], 'converted.webp', { type: 'image/webp' });
      },
    }),
    /content does not match/,
  );
  assert.equal(conversionCalls, 0);
});

test('small backend-supported photos are converted to WebP before upload', async () => {
  const source = imageFile('photo.jpg', 'image/jpeg', Uint8Array.from([0xff, 0xd8, 0xff]));
  let conversionCalls = 0;
  const prepared = await prepareSmartImage(source, {
    convertToWebp: async () => {
      conversionCalls++;
      return new File([webpBytes], 'converted.webp', { type: 'image/webp' });
    },
  });

  assert.equal(conversionCalls, 1);
  assert.equal(prepared.original.type, 'image/webp');
  assert.equal(prepared.original.name, 'photo.webp');
  assert.equal(prepared.processingStatus, 'webp_ready');
});

test('parallel preparation is bounded and keeps the input order', async () => {
  const files = [
    imageFile('one.jpg', 'image/jpeg', Uint8Array.from([0xff, 0xd8, 0xff])),
    imageFile('two.png', 'image/png', Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10])),
    imageFile('three.gif', 'image/gif', new TextEncoder().encode('GIF89a')),
  ];
  let active = 0;
  let peak = 0;
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const { prepareSmartImages } = await import('../src/features/shared/lib/smart-image-upload.ts');
  const preparing = prepareSmartImages(files, {
    parallelism: 2,
    convertToWebp: async (file) => {
      active++;
      peak = Math.max(peak, active);
      if (active === 2) release();
      await gate;
      active--;
      const bytes = new Uint8Array(await file.arrayBuffer());
      return new File([webpBytes, bytes.slice(0, 1)], 'converted.webp', { type: 'image/webp' });
    },
  });
  const prepared = await preparing;

  assert.equal(peak, 2);
  assert.deepEqual(
    prepared.map((item) => item.status === 'fulfilled' ? item.value.original.name : 'failed'),
    ['one.webp', 'two.webp', 'three.webp'],
  );
});

test('non-image clinical documents bypass image conversion unchanged', async () => {
  const document = new File(['report'], 'report.pdf', { type: 'application/pdf' });
  const { prepareMediaUploadFile } = await import('../src/features/shared/lib/smart-image-upload.ts');

  assert.equal(await prepareMediaUploadFile(document), document);
});
