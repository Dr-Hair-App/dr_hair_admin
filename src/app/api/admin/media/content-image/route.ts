import { cookies } from "next/headers";
import { ADMIN_SESSION_COOKIE, fetchBackend, noStoreJson, readJson } from "../../../_lib/backend";
import { forwardAdminMediaMultipart } from "../../forward-admin-media-multipart.js";

export async function POST(request: Request) {
  const token = (await cookies()).get(ADMIN_SESSION_COOKIE)?.value;
  if (!token) return noStoreJson({ message: "Sign in to upload media." }, 401);
  try {
    const response = await forwardAdminMediaMultipart(request, "/api/v1/admin/media/content-image", "POST", token, fetchBackend);
    return noStoreJson(await readJson(response), response.status, response);
  } catch {
    return noStoreJson({ message: "Image upload is unavailable. Please retry." }, 503);
  }
}
