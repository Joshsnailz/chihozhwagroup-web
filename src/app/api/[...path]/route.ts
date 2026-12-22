// Mock API, used only when NEXT_PUBLIC_USE_MOCKS=1. Without the flag every
// /api/* request is forwarded to the API server by a rewrite in
// next.config.ts (checked before this route), and this handler answers 404.

import {
  createMockSession,
  decideMock,
  getMockSession,
  streamMockReply,
} from "@/lib/mocks/chat";
import { MOCK_ADMIN } from "@/lib/mocks/admin";
import { conversations, customers, stats, summarise } from "@/lib/mocks/data";
import {
  MOCK_SLOW_MS,
  MOCK_VOICE_COOKIE,
  mockSpeak,
  mockTranscribe,
  mockVoiceMode,
  mockVoiceStatus,
} from "@/lib/mocks/voice";
import { MAX_AUDIO_BYTES } from "@/lib/voice/limits";
import { NextResponse, type NextRequest } from "next/server";

export const dynamic = "force-dynamic";

const MOCKS = process.env.NEXT_PUBLIC_USE_MOCKS === "1";
const COOKIE = "cg_admin";
const MOCK_TOKEN = "mock-admin-session";

type Ctx = { params: Promise<{ path: string[] }> };

const notFound = () => NextResponse.json({ detail: "Not found" }, { status: 404 });

function isAdmin(req: NextRequest) {
  return req.cookies.get(COOKIE)?.value === MOCK_TOKEN;
}

function page<T>(items: T[], req: NextRequest) {
  const limit = Math.min(100, Number(req.nextUrl.searchParams.get("limit") ?? 20) || 20);
  const offset = Math.max(0, Number(req.nextUrl.searchParams.get("offset") ?? 0) || 0);
  return { total: items.length, items: items.slice(offset, offset + limit) };
}

async function body<T>(req: NextRequest): Promise<Partial<T>> {
  try {
    return (await req.json()) as Partial<T>;
  } catch {
    return {};
  }
}

// Voice answers are never to be kept by the browser or anything between.
const NO_STORE = { "Cache-Control": "no-store" };

function voiceMode(req: NextRequest) {
  return mockVoiceMode(req.cookies.get(MOCK_VOICE_COOKIE)?.value);
}

async function voiceRoute(req: NextRequest, sessionId: string, route: string) {
  if (route === "transcribe") {
    // The body is the recording itself. Too long a body is refused unread.
    const tooLarge = Number(req.headers.get("content-length") ?? 0) > MAX_AUDIO_BYTES;
    const recording = tooLarge
      ? new Uint8Array(MAX_AUDIO_BYTES + 1)
      : new Uint8Array(await req.arrayBuffer());
    const mode = voiceMode(req);
    const result = mockTranscribe(mode, sessionId, req.headers.get("content-type"), recording);
    if (mode === "slow") await new Promise((done) => setTimeout(done, MOCK_SLOW_MS));
    return NextResponse.json(result.body, { status: result.status, headers: NO_STORE });
  }
  if (route === "speak") {
    const { text } = await body<{ text: unknown }>(req);
    const result = mockSpeak(voiceMode(req), sessionId, text);
    if (result.status !== 200) {
      return NextResponse.json(result.body, { status: result.status, headers: NO_STORE });
    }
    return new Response(result.body, {
      headers: { ...NO_STORE, "Content-Type": "audio/wav" },
    });
  }
  return notFound();
}

export async function GET(req: NextRequest, ctx: Ctx) {
  if (!MOCKS) return notFound();
  const path = (await ctx.params).path;
  const [area, resource, id] = path;

  if (area === "chat" && resource === "sessions" && id && path.length === 3) {
    const s = getMockSession(id);
    return s ? NextResponse.json(s) : notFound();
  }

  if (area === "voice" && path.length === 1) {
    return NextResponse.json(mockVoiceStatus(voiceMode(req)), { headers: NO_STORE });
  }

  if (area !== "admin") return notFound();
  if (!isAdmin(req)) {
    return NextResponse.json({ detail: "Not signed in" }, { status: 401 });
  }
  const q = (req.nextUrl.searchParams.get("q") ?? "").toLowerCase();

  switch (resource) {
    case "me":
      return NextResponse.json({ email: MOCK_ADMIN.email });
    case "stats":
      return NextResponse.json(stats());
    case "conversations": {
      if (id) {
        const c = conversations.find((x) => x.id === id);
        return c ? NextResponse.json(c) : notFound();
      }
      const flag = req.nextUrl.searchParams.get("flag");
      const decision = req.nextUrl.searchParams.get("decision");
      const rows = conversations
        .map(summarise)
        .filter(
          (c) =>
            (!q ||
              c.first_message.toLowerCase().includes(q) ||
              c.id.includes(q) ||
              (c.customer?.name.toLowerCase().includes(q) ?? false)) &&
            (!flag || c.flags.includes(flag)) &&
            (!decision ||
              conversations
                .find((x) => x.id === c.id)
                ?.turns.some((t) => t.decision === decision)),
        );
      return NextResponse.json(page(rows, req));
    }
    case "customers": {
      if (id) {
        const c = customers.find((x) => x.id === id);
        return c ? NextResponse.json(c) : notFound();
      }
      const rows = customers
        .filter(
          (c) =>
            !q ||
            c.full_name.toLowerCase().includes(q) ||
            c.id.toLowerCase().includes(q) ||
            c.postcode.toLowerCase().includes(q) ||
            c.phone.replace(/\s/g, "").includes(q.replace(/\s/g, "")),
        )
        .map((c) => ({
          id: c.id,
          full_name: c.full_name,
          date_of_birth: c.date_of_birth,
          postcode: c.postcode,
          phone: c.phone,
          plan: c.plan,
          email: c.email,
        }));
      return NextResponse.json(page(rows, req));
    }
    default:
      return notFound();
  }
}

export async function POST(req: NextRequest, ctx: Ctx) {
  if (!MOCKS) return notFound();
  const path = (await ctx.params).path;
  const [area, resource, id, sub, cid] = path;

  // Starting the speech-to-text engine: nothing to start in the mock.
  if (area === "voice" && resource === "warm" && path.length === 2) {
    return NextResponse.json({ warming: true }, { status: 202, headers: NO_STORE });
  }

  if (area === "chat" && resource === "sessions") {
    if (!id) return NextResponse.json(createMockSession());
    if (sub === "messages") {
      const { text } = await body<{ text: string }>(req);
      if (!text?.trim()) {
        return NextResponse.json({ detail: "Empty message" }, { status: 422 });
      }
      const stream = streamMockReply(id, text.trim());
      if (!stream) return notFound();
      return new Response(stream, {
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
        },
      });
    }
    if (sub === "voice" && cid && path.length === 5) return voiceRoute(req, id, cid);
    if (sub === "confirmations" && cid) {
      const { approve } = await body<{ approve: boolean }>(req);
      const result = decideMock(id, cid, approve === true);
      if (result.code === 404) return notFound();
      return NextResponse.json(result.body, { status: result.code });
    }
    return notFound();
  }

  if (area === "admin" && resource === "login") {
    const { email, password } = await body<{ email: string; password: string }>(req);
    if (
      email?.toLowerCase() !== MOCK_ADMIN.email ||
      password !== MOCK_ADMIN.password
    ) {
      return NextResponse.json(
        { detail: "Email or password is not right." },
        { status: 401 },
      );
    }
    const res = NextResponse.json({ email: MOCK_ADMIN.email });
    res.cookies.set(COOKIE, MOCK_TOKEN, {
      httpOnly: true,
      sameSite: "strict",
      path: "/",
    });
    return res;
  }

  if (area === "admin" && resource === "logout") {
    const res = NextResponse.json({ ok: true });
    res.cookies.delete(COOKIE);
    return res;
  }

  return notFound();
}
