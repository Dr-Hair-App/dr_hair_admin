import { cookies } from "next/headers";
import { ADMIN_SESSION_COOKIE } from "../../_lib/backend";

export async function getAdminToken(request: Request) {
  const cookieStore = await cookies();
  const cookieToken = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
  if (cookieToken) return cookieToken;
  const authHeader = request.headers.get("authorization") || request.headers.get("Authorization");
  return authHeader?.toLowerCase().startsWith("bearer ") ? authHeader.slice(7).trim() : undefined;
}
