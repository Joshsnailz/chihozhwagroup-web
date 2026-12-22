import { MAX_AUDIO_BYTES } from "@/lib/voice/limits";
import { type NextRequest, NextResponse } from "next/server";

/**
 * Answers 421 to any request whose Host is not this app on the loopback
 * address. The rewrite of /api/* to the back end replaces the Host, so the
 * back end's own host check cannot see the browser's; this check holds it
 * here instead (a page on another name that resolves to 127.0.0.1, as in DNS
 * rebinding, is refused).
 *
 * The port is the one the server listens on (Next.js sets PORT at start-up).
 */
export function allowedHosts(port: string | undefined): Set<string> {
  const p = port && /^\d+$/.test(port) ? port : "3000";
  return new Set([`127.0.0.1:${p}`, `localhost:${p}`]);
}

export function hostAllowed(host: string | null, port: string | undefined): boolean {
  if (!host) return false;
  return allowedHosts(port).has(host.toLowerCase());
}

export type VoiceRoute = "status" | "warm" | "transcribe" | "speak" | "unknown";

/**
 * Which voice route a path is, or null when it is not one. The path is read
 * as the back end reads it, with percent-encoding undone, so that a route
 * spelt another way does not slip past the checks below.
 */
export function voiceRoute(pathname: string): VoiceRoute | null {
  let path: string;
  try {
    path = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  path = path.replace(/\/+$/, "");
  if (path === "/api/voice") return "status";
  if (path === "/api/voice/warm") return "warm";
  if (path.startsWith("/api/voice/")) return "unknown";
  const match = /^\/api\/chat\/sessions\/[^/]+\/voice(?:\/(.*))?$/.exec(path);
  if (!match) return null;
  return match[1] === "transcribe" || match[1] === "speak" ? match[1] : "unknown";
}

export interface Refusal {
  status: number;
  error: string;
  message: string;
  allow?: string;
}

/**
 * The checks made on a voice request before it is passed on: the route is
 * one of the four, the method is the route's, and a recording says how long
 * it is and is no more than MAX_AUDIO_BYTES. Returns null when it may pass.
 */
export function voiceRefusal(
  route: VoiceRoute,
  method: string,
  contentLength: string | null,
): Refusal | null {
  if (route === "unknown") {
    return { status: 404, error: "not_found", message: "There is no such voice route." };
  }
  const allow = route === "status" ? "GET" : "POST";
  if (method !== allow && !(allow === "GET" && method === "HEAD")) {
    return { status: 405, error: "method_not_allowed", message: `Use ${allow} for this route.`, allow };
  }
  if (route === "transcribe") {
    if (!contentLength || !/^\d+$/.test(contentLength)) {
      return { status: 411, error: "length_required", message: "Say how long the recording is." };
    }
    if (Number(contentLength) > MAX_AUDIO_BYTES) {
      return { status: 413, error: "audio_too_large", message: "The recording is too large." };
    }
  }
  return null;
}

export function proxy(request: NextRequest) {
  if (!hostAllowed(request.headers.get("host"), process.env.PORT)) {
    return new NextResponse("Misdirected request: unknown host.\n", {
      status: 421,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const route = voiceRoute(request.nextUrl.pathname);
  if (route) {
    const refusal = voiceRefusal(route, request.method, request.headers.get("content-length"));
    if (refusal) {
      const { status, allow, ...body } = refusal;
      return NextResponse.json(body, {
        status,
        headers: { "Cache-Control": "no-store", ...(allow ? { Allow: allow } : {}) },
      });
    }
  }
  // Passed on as it is. A header set here does not reach a response that the
  // rewrite fetches from the back end, so "no-store" on a voice answer is the
  // back end's to send (the chat also asks for the status with no caching).
  return NextResponse.next();
}
