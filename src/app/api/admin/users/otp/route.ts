import { fetchBackendUrl } from "@/app/api/_lib/backend";
import { backendUrl, noStoreJson, readJson } from "../../../_lib/backend";
import { getAdminToken } from "../_helpers";

export async function POST(request: Request) {
  const token = await getAdminToken(request);
  if (!token) return noStoreJson({ message: "Sign in to verify a patient number." }, 401);
  let body: unknown;
  try { body = await request.json(); } catch { return noStoreJson({ message: "Send the phone number as JSON." }, 400); }
  try {
    const upstream = await fetchBackendUrl(backendUrl("/api/v1/admin/users/otp"), {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });
    return noStoreJson(await readJson(upstream), upstream.status, upstream);
  } catch {
    return noStoreJson({ message: "Verification code could not be sent." }, 503);
  }
}
