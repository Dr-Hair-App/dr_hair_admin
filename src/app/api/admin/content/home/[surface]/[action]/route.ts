import { fetchBackendUrl } from "@/app/api/_lib/backend";
import { cookies } from "next/headers";
import { ADMIN_SESSION_COOKIE, backendUrl, noStoreJson, readJson } from "../../../../../_lib/backend";

type Context = { params: Promise<{ surface: string; action: string }> };
async function forward(request: Request, context: Context, method: "PUT" | "POST" | "GET") {
  const token = (await cookies()).get(ADMIN_SESSION_COOKIE)?.value;
  if (!token) return noStoreJson({ message: "Sign in to manage the home layout." }, 401);
  try {
    const { surface, action } = await context.params;
    if (!["draft", "preview", "publish", "revisions", "rollback"].includes(action)) return noStoreJson({ message: "Unknown home layout action." }, 404);
    const path = `/api/v1/admin/content/home/${encodeURIComponent(surface)}/${encodeURIComponent(action)}`;
    const headers: Record<string, string> = { Authorization: `Bearer ${token}`, Accept: "application/json" };
    let body: string | undefined;
    if (method !== "GET") {
      headers["Content-Type"] = "application/json";
      body = await request.text();
    }
    const idempotencyKey = request.headers.get("Idempotency-Key");
    if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
    const upstream = await fetchBackendUrl(backendUrl(path), { method, headers, body, cache: "no-store" });
    return noStoreJson(await readJson(upstream), upstream.status, upstream);
  } catch { return noStoreJson({ message: "Home layout service is temporarily unavailable." }, 503); }
}
export async function GET(request: Request, context: Context) { return forward(request, context, "GET"); }
export async function PUT(request: Request, context: Context) { return forward(request, context, "PUT"); }
export async function POST(request: Request, context: Context) { return forward(request, context, "POST"); }
