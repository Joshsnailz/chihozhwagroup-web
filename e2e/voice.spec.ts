import {
  type APIRequestContext,
  expect,
  test,
} from "@playwright/test";
import http from "node:http";

// The voice routes, against the mock API. The voice chat in the page has its
// own tests in voice-conversation.spec.ts. The mock hears every recording as the same
// words and speaks in silence; the cookie cg_mock_voice puts it into each of
// its other states.

const PORT = Number(process.env.E2E_PORT ?? 3107);
const HEARD = "How does roaming work abroad?";
const MIB = 1024 * 1024;
type Mode =
  | "off"
  | "listen-only"
  | "speak-only"
  | "silent"
  | "slow"
  | "too-long"
  | "busy"
  | "down";

test.describe("voice routes", () => {
  const WEBM = Buffer.from([
    0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0x01,
  ]);

  async function newSession(request: APIRequestContext) {
    const response = await request.post("/api/chat/sessions");
    return ((await response.json()) as { session_id: string }).session_id;
  }

  const transcribeUrl = (id: string) =>
    `/api/chat/sessions/${id}/voice/transcribe`;
  const speakUrl = (id: string) => `/api/chat/sessions/${id}/voice/speak`;

  test("the status says what is set up and is not cached", async ({
    request,
  }) => {
    const response = await request.get("/api/voice");
    expect(response.status()).toBe(200);
    expect(response.headers()["cache-control"]).toBe("no-store");
    expect(await response.json()).toEqual({
      available: true,
      speech_to_text: true,
      text_to_speech: true,
      max_audio_seconds: 30,
      max_speak_characters: 600,
    });

    const oneHalf = await request.get("/api/voice", {
      headers: { Cookie: "cg_mock_voice=listen-only" },
    });
    expect(await oneHalf.json()).toMatchObject({
      available: false,
      speech_to_text: true,
      text_to_speech: false,
    });
  });

  test("only the three routes, each by its own method", async ({ request }) => {
    const id = await newSession(request);
    const wrongMethod = await request.get(transcribeUrl(id));
    expect(wrongMethod.status()).toBe(405);
    expect(wrongMethod.headers()["allow"]).toBe("POST");
    expect(await wrongMethod.json()).toMatchObject({
      error: "method_not_allowed",
    });
    expect((await request.get(speakUrl(id))).status()).toBe(405);
    expect((await request.post("/api/voice")).status()).toBe(405);
    expect((await request.delete("/api/voice")).status()).toBe(405);

    for (const path of [
      "voice",
      "voice/other",
      "voice/transcribe/extra",
      "voice/%74ranscribe/extra",
    ]) {
      const response = await request.post(`/api/chat/sessions/${id}/${path}`, {
        headers: { "Content-Type": "audio/webm" },
        data: WEBM,
      });
      expect(response.status(), path).toBe(404);
      expect(response.headers()["cache-control"], path).toBe("no-store");
    }
  });

  test("a recording is taken as bytes with its content type", async ({
    request,
  }) => {
    const id = await newSession(request);
    for (const type of [
      "audio/webm;codecs=opus",
      "video/webm",
      "application/ogg",
    ]) {
      const response = await request.post(transcribeUrl(id), {
        headers: { "Content-Type": type },
        data: WEBM,
      });
      expect(response.status(), type).toBe(200);
      expect(response.headers()["cache-control"]).toBe("no-store");
      expect(await response.json()).toEqual({
        text: HEARD,
        seconds: expect.any(Number),
      });
    }
    const mp4 = await request.post(transcribeUrl(id), {
      headers: { "Content-Type": "audio/mp4" },
      data: Buffer.concat([
        Buffer.from([0, 0, 0, 0x1c]),
        Buffer.from("ftypM4A "),
      ]),
    });
    expect(mp4.status()).toBe(200);
  });

  test("a recording that is refused says why", async ({ request }) => {
    const id = await newSession(request);
    const post = (url: string, type: string, data: Buffer, mode?: Mode) =>
      request.post(url, {
        headers: {
          "Content-Type": type,
          ...(mode ? { Cookie: `cg_mock_voice=${mode}` } : {}),
        },
        data,
      });

    const unknown = await post(
      transcribeUrl("no-such-conversation"),
      "audio/webm",
      WEBM,
    );
    expect(unknown.status()).toBe(404);
    expect(await unknown.json()).toEqual({
      error: "session_not_found",
      message: expect.any(String),
    });

    const notAudio = await post(transcribeUrl(id), "text/plain", WEBM);
    expect(notAudio.status()).toBe(422);
    expect(await notAudio.json()).toMatchObject({ error: "not_audio" });

    const unreadable = await post(
      transcribeUrl(id),
      "audio/webm",
      Buffer.from("not a recording"),
    );
    expect(unreadable.status()).toBe(422);
    expect(await unreadable.json()).toMatchObject({
      error: "audio_unreadable",
    });

    const tooLong = await post(
      transcribeUrl(id),
      "audio/webm",
      WEBM,
      "too-long",
    );
    expect(tooLong.status()).toBe(413);
    expect(await tooLong.json()).toMatchObject({ error: "audio_too_long" });

    const busy = await post(transcribeUrl(id), "audio/webm", WEBM, "busy");
    expect(busy.status()).toBe(429);
    expect(await busy.json()).toMatchObject({ error: "voice_busy" });

    const notSetUp = await post(transcribeUrl(id), "audio/webm", WEBM, "off");
    expect(notSetUp.status()).toBe(503);
    expect(await notSetUp.json()).toMatchObject({ error: "voice_not_set_up" });
  });

  test("a recording of more than 5 MiB is refused before it is passed on", async ({
    request,
  }) => {
    const id = await newSession(request);
    const atTheCap = Buffer.concat([WEBM, Buffer.alloc(5 * MIB - WEBM.length)]);
    const within = await request.post(transcribeUrl(id), {
      headers: { "Content-Type": "audio/webm" },
      data: atTheCap,
    });
    expect(within.status()).toBe(200);

    const over = await request.post(transcribeUrl(id), {
      headers: { "Content-Type": "audio/webm" },
      data: Buffer.concat([atTheCap, Buffer.alloc(1)]),
    });
    expect(over.status()).toBe(413);
    expect(over.headers()["cache-control"]).toBe("no-store");
    expect(await over.json()).toMatchObject({ error: "audio_too_large" });
  });

  test("a recording that does not say how long it is gets 411", async () => {
    // Sent in chunks, so with no Content-Length for the size check to read.
    const status = await new Promise<number>((resolve, reject) => {
      const req = http.request(
        {
          host: "127.0.0.1",
          port: PORT,
          path: transcribeUrl("any"),
          method: "POST",
          headers: {
            Host: `127.0.0.1:${PORT}`,
            "Content-Type": "audio/webm",
            "Transfer-Encoding": "chunked",
          },
        },
        (res) => {
          res.resume();
          resolve(res.statusCode ?? 0);
        },
      );
      req.on("error", reject);
      req.write(WEBM);
      req.end();
    });
    expect(status).toBe(411);
  });

  test("speech comes back as WAV bytes, uncached", async ({ request }) => {
    const id = await newSession(request);
    const response = await request.post(speakUrl(id), {
      data: { text: "Roaming is on." },
    });
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toBe("audio/wav");
    expect(response.headers()["cache-control"]).toBe("no-store");
    const wav = await response.body();
    expect(wav.subarray(0, 4).toString("latin1")).toBe("RIFF");
    expect(wav.subarray(8, 12).toString("latin1")).toBe("WAVE");
    expect(wav.readUInt32LE(4)).toBe(wav.length - 8);

    const longest = await request.post(speakUrl(id), {
      data: { text: "a".repeat(600) },
    });
    expect(longest.status()).toBe(200);
  });

  test("speech that is refused says why", async ({ request }) => {
    const id = await newSession(request);
    const speak = (url: string, data: unknown, mode?: Mode) =>
      request.post(url, {
        headers: mode ? { Cookie: `cg_mock_voice=${mode}` } : {},
        data,
      });

    for (const data of [
      { text: "" },
      {},
      { text: 5 },
      { text: "a".repeat(601) },
    ]) {
      const response = await speak(speakUrl(id), data);
      expect(response.status()).toBe(422);
      expect(await response.json()).toMatchObject({ error: "invalid_request" });
    }
    const blank = await speak(speakUrl(id), { text: "   " });
    expect(blank.status()).toBe(422);
    expect(await blank.json()).toMatchObject({ error: "no_text" });
    const noWords = await speak(speakUrl(id), { text: "→ ✓ …" });
    expect(noWords.status()).toBe(422);
    expect(await noWords.json()).toMatchObject({ error: "no_text" });

    const unknown = await speak(speakUrl("no-such-conversation"), {
      text: "Hello.",
    });
    expect(unknown.status()).toBe(404);
    expect(await unknown.json()).toMatchObject({ error: "session_not_found" });

    const busy = await speak(speakUrl(id), { text: "Hello." }, "busy");
    expect(busy.status()).toBe(429);
    expect(await busy.json()).toMatchObject({ error: "voice_busy" });

    const notSetUp = await speak(
      speakUrl(id),
      { text: "Hello." },
      "listen-only",
    );
    expect(notSetUp.status()).toBe(503);
    expect(await notSetUp.json()).toMatchObject({ error: "voice_not_set_up" });
  });

  test("only the help page may ask for the microphone", async ({ request }) => {
    const policy = async (path: string) =>
      (await request.get(path)).headers()["permissions-policy"];
    expect(await policy("/help")).toBe(
      "camera=(), microphone=(self), geolocation=()",
    );
    expect(await policy("/admin")).toBe(
      "camera=(), microphone=(), geolocation=()",
    );
    expect(await policy("/admin/login")).toBe(
      "camera=(), microphone=(), geolocation=()",
    );
    expect(await policy("/api/voice")).toBe(
      "camera=(), microphone=(), geolocation=()",
    );
  });
});
