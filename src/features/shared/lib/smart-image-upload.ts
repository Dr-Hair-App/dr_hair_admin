const MAX_BYTES = 25 * 1024 * 1024;
const MAX_IMAGE_PIXELS = 40_000_000;

const MIME_BY_EXTENSION: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  avif: "image/avif",
  heic: "image/heic",
  heif: "image/heif",
  gif: "image/gif",
  bmp: "image/bmp",
};

export type SmartImageVariant = { file: File; format: "webp" | "avif" };
export type SmartImagePreparation = {
  original: File;
  variants: SmartImageVariant[];
  processingStatus: "webp_ready";
};

export type SmartImagePreparationOptions = {
  convertToWebp?: (file: File) => Promise<File>;
};

export type SmartImageBatchResult = PromiseSettledResult<SmartImagePreparation>;

function extensionOf(file: File): string {
  return file.name.split(".").pop()?.toLowerCase() || "";
}

function mimeOf(file: File): string {
  const mime = file.type.toLowerCase();
  const expected = MIME_BY_EXTENSION[extensionOf(file)];
  if (!mime) return expected || "";
  if (["image/jpg", "image/pjpeg"].includes(mime)) return "image/jpeg";
  return mime;
}

function ascii(bytes: Uint8Array, start: number, length: number): string {
  return String.fromCharCode(...bytes.slice(start, start + length));
}

function hasValidSignature(mime: string, bytes: Uint8Array): boolean {
  if (mime === "image/jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mime === "image/png") return [137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => bytes[index] === value);
  if (mime === "image/gif") return ["GIF87a", "GIF89a"].includes(ascii(bytes, 0, 6));
  if (mime === "image/webp") return ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP";
  if (mime === "image/avif") return ascii(bytes, 4, 4) === "ftyp" && /avif|avis/.test(ascii(bytes, 8, 24));
  if (mime === "image/heic") return ascii(bytes, 4, 4) === "ftyp" && /heic|heix|hevc|hevx/.test(ascii(bytes, 8, 24));
  if (mime === "image/heif") return ascii(bytes, 4, 4) === "ftyp" && /heif|mif1|msf1/.test(ascii(bytes, 8, 24));
  if (mime === "image/bmp") return ascii(bytes, 0, 2) === "BM";
  return false;
}

export async function validateSmartImage(file: File): Promise<void> {
  if (file.size <= 0) throw new Error("The selected image is empty.");
  if (file.size > MAX_BYTES) throw new Error("Each image must be 25 MiB or smaller.");
  const extension = extensionOf(file);
  const expectedMime = MIME_BY_EXTENSION[extension];
  const mime = mimeOf(file);
  if (!expectedMime || !mime || mime !== expectedMime) {
    throw new Error("Choose a valid JPG, PNG, WebP, AVIF, HEIC, HEIF, GIF, or BMP image.");
  }

  const bytes = new Uint8Array(await file.slice(0, 32).arrayBuffer());
  if (!hasValidSignature(mime, bytes)) {
    throw new Error("The file content does not match its selected image format.");
  }
}

async function decodeImage(file: File): Promise<ImageData> {
  const mime = mimeOf(file);
  if (mime === "image/heic" || mime === "image/heif") {
    const { decode } = await import("@discourse/heic");
    return decode(await file.arrayBuffer());
  }

  if (typeof createImageBitmap !== "function") {
    throw new Error("This browser cannot decode the selected image format.");
  }
  const bitmap = await createImageBitmap(file);
  try {
    if (bitmap.width * bitmap.height > MAX_IMAGE_PIXELS) {
      throw new Error("The image dimensions exceed the 40 megapixel safety limit.");
    }
    const canvas = typeof OffscreenCanvas === "function"
      ? new OffscreenCanvas(bitmap.width, bitmap.height)
      : Object.assign(document.createElement("canvas"), {
          width: bitmap.width,
          height: bitmap.height,
        });
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("The browser could not prepare this image.");
    context.drawImage(bitmap, 0, 0);
    return context.getImageData(0, 0, bitmap.width, bitmap.height);
  } finally {
    bitmap.close();
  }
}

async function loadWebpEncoder() {
  const [{ default: encode, init }, { default: standardWasm }, { default: simdWasm }] = await Promise.all([
    import("@jsquash/webp/encode.js"),
    import("@jsquash/webp/codec/enc/webp_enc.wasm?url"),
    import("@jsquash/webp/codec/enc/webp_enc_simd.wasm?url"),
  ]);
  // Resolve the encoder binary through the bundler, including in the dev worker.
  await init({ locateFile: (name: string) => name.includes("simd") ? simdWasm : standardWasm });
  return encode;
}

let webpEncoder: ReturnType<typeof loadWebpEncoder> | undefined;

async function convertImageToLosslessWebp(file: File): Promise<File> {
  const imageData = await decodeImage(file);
  if (imageData.width * imageData.height > MAX_IMAGE_PIXELS) {
    throw new Error("The image dimensions exceed the 40 megapixel safety limit.");
  }
  webpEncoder ??= loadWebpEncoder().catch((error) => {
    webpEncoder = undefined;
    throw error;
  });
  const encode = await webpEncoder;
  const encoded = await encode(imageData, {
    lossless: 1,
    quality: 100,
    exact: 1,
  });
  const bytes = new Uint8Array(encoded);
  if (!hasValidSignature("image/webp", bytes)) {
    throw new Error("The WebP encoder returned an invalid image.");
  }
  const baseName = file.name.replace(/\.[^.]+$/, "") || "image";
  return new File([bytes], `${baseName}.webp`, {
    type: "image/webp",
    lastModified: file.lastModified,
  });
}

export async function prepareSmartImage(
  file: File,
  options: SmartImagePreparationOptions = {},
): Promise<SmartImagePreparation> {
  await validateSmartImage(file);
  const mime = mimeOf(file);
  if (mime === "image/webp") {
    return {
      original: file,
      variants: [],
      processingStatus: "webp_ready",
    };
  }

  const converted = await (options.convertToWebp || convertImageToLosslessWebp)(file);
  if (converted.type !== "image/webp" || !hasValidSignature("image/webp", new Uint8Array(await converted.slice(0, 32).arrayBuffer()))) {
    throw new Error("Image conversion did not produce a valid WebP file. It was not uploaded.");
  }
  if (converted.size <= 0 || converted.size > MAX_BYTES) {
    throw new Error("The converted WebP image must be 25 MiB or smaller.");
  }
  const baseName = file.name.replace(/\.[^.]+$/, "") || "image";
  const webpFile = new File([new Uint8Array(await converted.arrayBuffer())], `${baseName}.webp`, {
    type: "image/webp",
    lastModified: file.lastModified,
  });

  return {
    original: webpFile,
    variants: [],
    processingStatus: "webp_ready",
  };
}

/** Prepare image batches with a small worker pool to cap CPU and memory use. */
export async function prepareSmartImages(
  files: File[],
  options: SmartImagePreparationOptions & { parallelism?: number } = {},
): Promise<SmartImageBatchResult[]> {
  const parallelism = options.parallelism ?? 2;
  if (!Number.isInteger(parallelism) || parallelism < 1 || parallelism > 4) {
    throw new Error("Image preparation parallelism must be between 1 and 4.");
  }
  const results: SmartImageBatchResult[] = new Array(files.length);
  let nextIndex = 0;
  const worker = async () => {
    while (true) {
      const index = nextIndex++;
      if (index >= files.length) return;
      try {
        results[index] = {
          status: "fulfilled",
          value: await prepareSmartImage(files[index], options),
        };
      } catch (reason) {
        results[index] = { status: "rejected", reason };
      }
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(parallelism, files.length) }, () => worker()),
  );
  return results;
}

export function isImageUploadFile(file: File): boolean {
  return mimeOf(file).startsWith("image/") || Boolean(MIME_BY_EXTENSION[extensionOf(file)]);
}

export async function prepareMediaUploadFile(file: File): Promise<File> {
  return isImageUploadFile(file) ? (await prepareSmartImage(file)).original : file;
}
