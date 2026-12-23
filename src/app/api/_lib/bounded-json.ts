export async function readBoundedJson(response: Pick<Response, "headers" | "body">, maxBytes: number): Promise<unknown> {
  const length = response.headers.get("content-length");
  if (length !== null && Number(length) > maxBytes) {
    await response.body?.cancel();
    throw new RangeError("Backend response exceeds the size limit.");
  }
  const reader = response.body?.getReader();
  if (!reader) throw new SyntaxError("Empty backend response.");
  const decoder = new TextDecoder();
  const parts: string[] = [];
  let bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        await reader.cancel();
        throw new RangeError("Backend response exceeds the size limit.");
      }
      parts.push(decoder.decode(value, { stream: true }));
    }
    parts.push(decoder.decode());
    return JSON.parse(parts.join("")) as unknown;
  } finally {
    reader.releaseLock();
  }
}
