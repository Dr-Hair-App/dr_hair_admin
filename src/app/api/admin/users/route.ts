import { fetchBackendUrl } from "@/app/api/_lib/backend";
import { backendUrl, noStoreJson, readJson } from "../../_lib/backend";
import { getAdminToken } from "./_helpers";

export async function GET(request: Request) {
  const token = await getAdminToken(request);
  if (!token) return noStoreJson({ message: "Sign in to view patient profiles." }, 401);

  const incomingUrl = new URL(request.url);
  const query = new URLSearchParams();
  for (const key of ["page", "limit", "search", "segment"]) {
    const value = incomingUrl.searchParams.get(key);
    if (value) query.set(key, value);
  }

  try {
    const queryString = query.toString();
    const suffix = queryString ? `?${queryString}` : "";
    const upstream = await fetchBackendUrl(backendUrl(`/api/v1/admin/users${suffix}`), {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      cache: "no-store",
    });
    const result = await readJson(upstream);
    return noStoreJson(result, upstream.status, upstream);
  } catch (error) {
    console.error("Admin patient-list proxy failed:", error instanceof Error ? error.message : "unknown error");
    return noStoreJson({ message: "Patient profiles are temporarily unavailable." }, 503);
  }
}

export async function POST(request: Request) {
  const token = await getAdminToken(request);
  if (!token) return noStoreJson({ message: "Sign in to add a patient account." }, 401);
  let body: unknown;
  try { body = await request.json(); } catch { return noStoreJson({ message: "Send patient details as JSON." }, 400); }
  try {
    const upstream = await fetchBackendUrl(backendUrl("/api/v1/admin/users"), {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });
    return noStoreJson(await readJson(upstream), upstream.status, upstream);
  } catch {
    return noStoreJson({ message: "Patient account could not be created." }, 503);
  }
}
