import { fetchBackendUrl } from "@/app/api/_lib/backend";
import { cookies } from "next/headers";
import { ADMIN_SESSION_COOKIE, backendUrl, noStoreJson, readJson } from "@/app/api/_lib/backend";

export async function PUT(request: Request, context: { params: Promise<{ id: string; partNumber: string }> }) {
  const token = (await cookies()).get(ADMIN_SESSION_COOKIE)?.value;
  if (!token) return noStoreJson({ message: "Sign in to upload an Android release." }, 401);
  if (request.headers.get("origin") !== new URL(request.url).origin) return noStoreJson({ message: "Request origin could not be verified." }, 403);
  const { id, partNumber } = await context.params;
  if (!/^upload_[A-Za-z0-9_-]{20,64}$/.test(id) || !/^\d{1,4}$/.test(partNumber)) return noStoreJson({ message: "Invalid upload part." }, 400);
  if (request.headers.get("content-type") !== "application/octet-stream") return noStoreJson({ message: "Invalid upload content type." }, 415);
  try {
    const body = await request.arrayBuffer();
    if (body.byteLength < 1 || body.byteLength > 10 * 1024 * 1024) return noStoreJson({ message: "Upload part size is invalid." }, 413);
    const upstream = await fetchBackendUrl(backendUrl(`/api/v1/admin/app-releases/uploads/${encodeURIComponent(id)}/parts/${partNumber}`), {
      method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/octet-stream" },
      body, cache: "no-store",
    });
    return noStoreJson(await readJson(upstream), upstream.status, upstream);
  } catch {
    return noStoreJson({ message: "APK part could not be uploaded." }, 503);
  }
}
