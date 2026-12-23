import { fetchBackendUrl } from "@/app/api/_lib/backend";
import { cookies } from "next/headers";
import { ADMIN_SESSION_COOKIE, backendUrl, noStoreJson, readJson } from "@/app/api/_lib/backend";

export async function GET() {
  const token = (await cookies()).get(ADMIN_SESSION_COOKIE)?.value;
  if (!token) return noStoreJson({ message: "Sign in to view releases." }, 401);
  try {
    const upstream = await fetchBackendUrl(backendUrl("/api/v1/admin/app-releases"), {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" }, cache: "no-store",
    });
    return noStoreJson(await readJson(upstream), upstream.status, upstream);
  } catch {
    return noStoreJson({ message: "Releases are temporarily unavailable." }, 503);
  }
}
