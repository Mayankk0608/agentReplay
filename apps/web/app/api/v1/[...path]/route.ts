import type { NextRequest } from "next/server";

const MAX_BYTES = 576 * 1024;
const exposedHeaders = [
  "authorization",
  "content-type",
  "cookie",
  "origin",
  "x-csrf-token",
];

function failure(status: number, message: string) {
  return Response.json(
    { message },
    { status, headers: { "Cache-Control": "private, no-store" } },
  );
}

async function forward(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  const origin = process.env.AGENTREPLAY_API_ORIGIN;
  if (!origin) return failure(503, "The workspace API is unavailable.");
  const { path } = await context.params;
  if (!path.every((segment) => /^[A-Za-z0-9_:-]+$/.test(segment))) {
    return failure(404, "Resource not found.");
  }

  const target = new URL("/api/v1/" + path.join("/"), origin);
  target.search = request.nextUrl.search;
  const headers = new Headers();
  for (const name of exposedHeaders) {
    const value = request.headers.get(name);
    if (value !== null) headers.set(name, value);
  }

  const reader = request.body?.getReader();
  let body: Uint8Array<ArrayBuffer> | undefined;
  if (reader) {
    body = new Uint8Array(MAX_BYTES);
    let length = 0;
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      if (length + part.value.length > MAX_BYTES) {
        await reader.cancel();
        return failure(413, "The request body is too large.");
      }
      body.set(part.value, length);
      length += part.value.length;
    }
    body = body.subarray(0, length);
  }

  try {
    const response = await fetch(target, {
      method: request.method,
      headers,
      body: body?.length ? body : undefined,
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    const resultHeaders = new Headers({
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
    });
    for (const name of [
      "content-type",
      "content-disposition",
      "location",
      "retry-after",
      "x-content-type-options",
    ]) {
      const value = response.headers.get(name);
      if (value !== null) resultHeaders.set(name, value);
    }
    for (const cookie of response.headers.getSetCookie())
      resultHeaders.append("Set-Cookie", cookie);
    return new Response(response.body, {
      status: response.status,
      headers: resultHeaders,
    });
  } catch {
    return failure(503, "The workspace API is unavailable. Try again.");
  }
}

export const GET = forward;
export const POST = forward;
export const PATCH = forward;
export const DELETE = forward;
