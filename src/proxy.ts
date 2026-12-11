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

export function proxy(request: NextRequest) {
  if (!hostAllowed(request.headers.get("host"), process.env.PORT)) {
    return new NextResponse("Misdirected request: unknown host.\n", {
      status: 421,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
  return NextResponse.next();
}
