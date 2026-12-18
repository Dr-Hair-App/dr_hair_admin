export async function uploadHomeImage(file: File) {
  const body = new FormData();
  body.append("files", file);
  const response = await fetch("/api/admin/media/content-image", { method: "POST", body });
  const result = await response.json() as { message?: string; data?: { imageUrl?: string; mediaAssets?: Record<string, unknown> } };
  if (!response.ok || !result.data?.imageUrl) throw new Error(result.message || "Image upload failed. Please retry.");
  return { imageUrl: result.data.imageUrl, mediaAssets: result.data.mediaAssets };
}
