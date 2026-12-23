import { fetchBackendUrl } from "@/app/api/_lib/backend";
import { cookies } from "next/headers";
import { ADMIN_SESSION_COOKIE, backendUrl, noStoreJson, readJson } from "@/app/api/_lib/backend";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const token = (await cookies()).get(ADMIN_SESSION_COOKIE)?.value;
  if (!token) return noStoreJson({ message: "Sign in to manage releases." }, 401);
  if (request.headers.get("origin") !== new URL(request.url).origin) return noStoreJson({ message: "Request origin could not be verified." }, 403);
  const { id } = await context.params;
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) return noStoreJson({ message: "Invalid release." }, 400);
  let body: unknown;
  try { body = await request.json(); } catch { return noStoreJson({ message: "Invalid request." }, 400); }
  try {
    const upstream = await fetchBackendUrl(backendUrl(`/api/v1/admin/app-releases/${encodeURIComponent(id)}/suspend`), {
      method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(body), cache: "no-store",
    });
    return noStoreJson(await readJson(upstream), upstream.status, upstream);
  } catch {
    return noStoreJson({ message: "Release could not be suspended." }, 503);
  }
}
