import { NextResponse } from "next/server.js";
import { readBoundedJson } from "./bounded-json.ts";

export const ADMIN_SESSION_COOKIE = "drhair_admin_session";

interface ServiceBinding {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

let backendServicePromise: Promise<ServiceBinding | null> | null = null;

async function getBackendService(): Promise<ServiceBinding | null> {
  if (backendServicePromise) return backendServicePromise;
  backendServicePromise = (async () => {
    try {
      const cf = await import(/* @vite-ignore */ "cloudflare:workers");
      const service = (cf?.env as Record<string, unknown> | undefined)?.BACKEND_SERVICE as ServiceBinding | undefined;
      if (service && typeof service.fetch === "function") {
        return service;
      }
    } catch {
      // Local dev or non-workerd environment
    }
    return null;
  })();
  return backendServicePromise;
}

export function backendUrl(path: string) {
  const defaultOrigin =
    process.env.NODE_ENV === "production"
      ? "https://api.drhairindia.com"
      : "https://dr-hair-backend-testing.drhair-app.workers.dev";
  const configuredOrigin =
    process.env.DRHAIR_BACKEND_URL?.trim() || defaultOrigin;
  const origin = configuredOrigin.replace(/\/+$/, "");
  return `${origin}${path}`;
}

export async function fetchBackendUrl(url: string, init: RequestInit = {}): Promise<Response> {
  const contentType = new Headers(init.headers).get("content-type") || "";
  const timeout = AbortSignal.timeout(/multipart|octet-stream/i.test(contentType) || init.body instanceof FormData ? 120_000 : 25_000);
  const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
  const options: RequestInit = { ...init, signal, redirect: "manual" };
  const target = new URL(url);
  const configured = new URL(backendUrl("/"));
  if (target.origin !== configured.origin) throw new Error("Unexpected backend origin.");
  if (process.env.NODE_ENV === "production" && !["localhost", "127.0.0.1"].includes(target.hostname)
      && !target.hostname.includes("dr-hair-backend-testing")) {
    const service = await getBackendService();
    // Never resend a request after a service-binding failure. A write may have committed.
    if (service) return service.fetch(url, options);
  }
  return fetch(url, options);
}

export async function fetchBackend(path: string, init?: RequestInit): Promise<Response> {
  return fetchBackendUrl(backendUrl(path), init);
}

export function noStoreJson(body: unknown, status = 200, upstream?: Response) {
  const headers = new Headers({ "Cache-Control": "no-store, max-age=0" });
  const serverRequestId = upstream?.headers.get("x-server-request-id");
  if (serverRequestId && /^req_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(serverRequestId)) {
    headers.set("X-Server-Request-ID", serverRequestId);
  }
  return NextResponse.json(body, {
    status,
    headers,
  });
}

export function cacheableJson(
  body: unknown,
  maxAgeSeconds = 60,
  staleWhileRevalidateSeconds = 300,
  status = 200,
) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": `public, max-age=${maxAgeSeconds}, stale-while-revalidate=${staleWhileRevalidateSeconds}`,
    },
  });
}

export async function readJson(response: Response): Promise<Record<string, unknown>> {
  try {
    const value = await readBoundedJson(response, 16 * 1024 * 1024);
    return value && typeof value === "object" ? value as Record<string, unknown> : {};
  } catch (error) {
    if (error instanceof SyntaxError) return {};
    throw error;
  }
}

export function apiMessage(body: Record<string, unknown>, fallback: string) {
  return typeof body.message === "string" && body.message.trim()
    ? body.message
    : fallback;
}
