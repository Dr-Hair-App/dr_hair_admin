import { fetchBackendUrl } from "@/app/api/_lib/backend";
import { cookies } from "next/headers";
import { ADMIN_SESSION_COOKIE, backendUrl, noStoreJson, readJson } from "@/app/api/_lib/backend";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const token = (await cookies()).get(ADMIN_SESSION_COOKIE)?.value;
  if (!token) return noStoreJson({ message: "Sign in to finish an Android release upload." }, 401);
  if (request.headers.get("origin") !== new URL(request.url).origin) return noStoreJson({ message: "Request origin could not be verified." }, 403);
  const { id } = await context.params;
  if (!/^upload_[A-Za-z0-9_-]{20,64}$/.test(id)) return noStoreJson({ message: "Invalid APK upload." }, 400);
  try {
    const upstream = await fetchBackendUrl(backendUrl(`/api/v1/admin/app-releases/uploads/${encodeURIComponent(id)}/complete`), {
      method: "POST", headers: { Authorization: `Bearer ${token}` }, cache: "no-store",
    });
    return noStoreJson(await readJson(upstream), upstream.status, upstream);
  } catch {
    return noStoreJson({ message: "APK upload could not be completed." }, 503);
  }
}
