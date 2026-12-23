import { fetchBackendUrl } from "@/app/api/_lib/backend";
import { cookies } from "next/headers";
import { ADMIN_SESSION_COOKIE, backendUrl, noStoreJson, readJson } from "../../../../_lib/backend";

type Context = { params: Promise<{ surface: string }> };
export async function GET(_request: Request, { params }: Context) {
  const token = (await cookies()).get(ADMIN_SESSION_COOKIE)?.value;
  if (!token) return noStoreJson({ message: "Sign in to view the home layout." }, 401);
  try {
    const { surface } = await params;
    const upstream = await fetchBackendUrl(backendUrl(`/api/v1/admin/content/home/${encodeURIComponent(surface)}`), { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" }, cache: "no-store" });
    return noStoreJson(await readJson(upstream), upstream.status, upstream);
  } catch { return noStoreJson({ message: "Home layout service is temporarily unavailable." }, 503); }
}
