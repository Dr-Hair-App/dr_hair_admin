import { fetchBackendUrl } from "@/app/api/_lib/backend";
import { cookies } from "next/headers";
import { ADMIN_SESSION_COOKIE, backendUrl, noStoreJson, readJson } from "../../_lib/backend";

async function adminToken() {
  return (await cookies()).get(ADMIN_SESSION_COOKIE)?.value;
}

export async function GET() {
  const token = await adminToken();
  if (!token) return noStoreJson({ message: "Sign in to view patient reports." }, 401);

  try {
    const upstream = await fetchBackendUrl(backendUrl("/api/v1/admin/reports"), {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
      cache: "no-store",
    });
    return noStoreJson(await readJson(upstream), upstream.status, upstream);
  } catch {
    return noStoreJson({ message: "Clinical reports service is temporarily unavailable." }, 503);
  }
}

