import { fetchBackendUrl } from "@/app/api/_lib/backend";
import { cookies } from "next/headers";
import { ADMIN_SESSION_COOKIE, backendUrl, noStoreJson, readJson } from "../../../../../../_lib/backend";

export async function GET(request: Request, { params }: { params: Promise<{ userId: string; reportId: string }> }) {
  const token = (await cookies()).get(ADMIN_SESSION_COOKIE)?.value;
  if (!token) return noStoreJson({ message: "Sign in to download this patient report." }, 401);
  const { userId, reportId } = await params;
  const inline = new URL(request.url).searchParams.get("inline") === "true";
  try {
    const upstream = await fetchBackendUrl(backendUrl(`/api/v1/admin/users/${encodeURIComponent(userId)}/reports/${encodeURIComponent(reportId)}/download${inline ? "?inline=true" : ""}`), { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" }, cache: "no-store" });
    return noStoreJson(await readJson(upstream), upstream.status, upstream);
  } catch {
    return noStoreJson({ message: "The report download is temporarily unavailable." }, 503);
  }
}
