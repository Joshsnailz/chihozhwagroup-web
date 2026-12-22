import { type Page, type Route, expect, test } from "@playwright/test";

// The spoken conversation ("Talk to Izwi"), against the mock API.
//
// A headless browser has no voice for the detector to hear, so most tests
// put a stand-in detector in its place (window.__cgSpeechDetector, read only
// in a mock build). It opens the browser's stand-in microphone as the real
// one does, and the test makes it "hear" speech: a start, then an end that
// hands over a second of a generated 440 Hz tone at 16 kHz. The last test
// loads the real Silero detector to check that its files come from this site.

const PORT = Number(process.env.E2E_PORT ?? 3107);
const ORIGIN = `http://127.0.0.1:${PORT}`;
const HEARD = "How does roaming work abroad?";
const READ_ALOUD_REPLY = [
  "Roaming is switched on in the app.",
  "It costs £1.50 a day, e.g. in Japan.",
  "First, open Settings.",
  "Then choose Roaming.",
];
const sentence = (n: string) =>
  `This is the ${n} of five sentences, each long enough to take a while to read.`;
const MIC_OPENS = { timeout: 20_000 };

type Fake = {
  start: () => void;
  end: (seconds?: number) => void;
  say: (seconds?: number) => void;
  closed: () => boolean;
  strict: () => boolean[];
};

/**
 * Keeps every stream the page is given and every play() of a sound, and puts
 * the stand-in detector in place (unless `real`).
 */
async function setUp(page: Page, { real = false } = {}) {
  await page.addInitScript((useReal) => {
    const w = window as unknown as Record<string, unknown>;
    const streams: MediaStream[] = [];
    w.__streams = streams;
    const getUserMedia = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      const stream = await getUserMedia(constraints);
      streams.push(stream);
      return stream;
    };
    // The one element the replies are played on, once it has played.
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      w.__speech = this;
      return play.call(this);
    };
    if (useReal) return;

    type Events = { onSpeechStart: () => void; onSpeechEnd: (audio: Float32Array) => void };
    w.__cgSpeechDetector = async (events: Events) => {
      if (w.__failDetector) throw new DOMException("No device.", "NotFoundError");
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      let closed = false;
      const strict: boolean[] = [];
      const tone = (seconds: number) => {
        const audio = new Float32Array(Math.round(16000 * seconds));
        for (let i = 0; i < audio.length; i++) audio[i] = 0.3 * Math.sin((2 * Math.PI * 440 * i) / 16000);
        return audio;
      };
      w.__fakeVad = {
        start: () => events.onSpeechStart(),
        end: (seconds = 1) => events.onSpeechEnd(tone(seconds)),
        say: (seconds = 1) => {
          events.onSpeechStart();
          events.onSpeechEnd(tone(seconds));
        },
        closed: () => closed,
        strict: () => strict,
      };
      return {
        setStrict: (on: boolean) => strict.push(on),
        close: async () => {
          closed = true;
          stream.getTracks().forEach((track) => track.stop());
        },
      };
    };
  }, real);
}

function fake(page: Page, call: keyof Fake, seconds?: number) {
  return page.evaluate(
    ([name, s]) => {
      const vad = (window as unknown as { __fakeVad: Fake }).__fakeVad;
      return (vad[name as keyof Fake] as (x?: number) => unknown)(s as number | undefined);
    },
    [call, seconds] as const,
  );
}

function microphone(page: Page) {
  return page.evaluate(() => {
    const streams = (window as unknown as { __streams: MediaStream[] }).__streams;
    return {
      opened: streams.length,
      live: streams.flatMap((s) => s.getTracks()).filter((t) => t.readyState === "live").length,
    };
  });
}

/** True when the element the replies are played on is not playing. */
function speechPaused(page: Page) {
  return page.evaluate(() => {
    const el = (window as unknown as { __speech?: HTMLMediaElement }).__speech;
    return !el || el.paused;
  });
}

const isRoute = (url: string, name: string) => new URL(url).pathname.endsWith(`/voice/${name}`);

/** The text of every speak request from here on, in order. */
function spokenTexts(page: Page) {
  const texts: string[] = [];
  page.on("request", (request) => {
    if (isRoute(request.url(), "speak")) texts.push((request.postDataJSON() as { text: string }).text);
  });
  return texts;
}

/**
 * Every recording sent to be turned into text: its content type and the
 * answer's status. The mock answers 422 to bytes that do not start as a WAV
 * (or WebM, MP4, Ogg) file, so a 200 says the recording was read as one.
 */
function recordingsSent(page: Page) {
  const sent: { type: string; status: number }[] = [];
  page.on("response", (response) => {
    if (!isRoute(response.url(), "transcribe")) return;
    sent.push({ type: response.request().headers()["content-type"] ?? "", status: response.status() });
  });
  return sent;
}

/** Has the mock hear each recording as the next of `texts` (then the last again), after `delayMs`. */
async function hearAs(page: Page, texts: string[], delayMs = 0) {
  let i = 0;
  await page.route("**/voice/transcribe", async (route: Route) => {
    const response = await route.fetch();
    if (delayMs) await new Promise((done) => setTimeout(done, delayMs));
    if (response.status() !== 200) return route.fulfill({ response });
    const text = texts[Math.min(i++, texts.length - 1)];
    await route.fulfill({ response, json: { text, seconds: 1 } });
  });
}

async function openChat(page: Page) {
  await page.goto("/help");
  const status = page.waitForResponse((r) => new URL(r.url()).pathname === "/api/voice");
  await page.getByTestId("chat-launcher").click();
  await expect(page.getByTestId("chat-messages")).toContainText("What can I help you with today?");
  await status;
}

const talk = (page: Page) => page.getByTestId("talk-toggle");
const input = (page: Page) => page.locator("#chat-input");
const bar = (page: Page) => page.getByTestId("voice-conversation");
const customerMessages = (page: Page) =>
  page.getByTestId("chat-messages").locator('li[data-role="customer"] p.whitespace-pre-wrap');

async function startTalking(page: Page) {
  await talk(page).click();
  await expect(bar(page)).toHaveAttribute("data-state", "listening", MIC_OPENS);
  // The voice view has taken the message box's place, button and all.
  await expect(talk(page)).toHaveCount(0);
}

test.describe("voice in the chat: talking to Izwi", () => {
  test("an utterance is turned into text and sent without typing, and the reply is spoken", async ({
    page,
  }) => {
    await setUp(page);
    const sent = recordingsSent(page);
    const spoken = spokenTexts(page);
    await openChat(page);
    await startTalking(page);
    // There is no separate read-aloud switch: the voice chat reads replies itself.
    await expect(page.getByTestId("read-aloud-toggle")).toHaveCount(0);

    await fake(page, "say");
    await expect(customerMessages(page)).toHaveText([HEARD]);
    // Typing is off: the words were sent, not put in a message box.
    await expect(input(page)).toHaveCount(0);
    expect(sent).toEqual([{ type: "audio/wav", status: 200 }]);
    await expect(page.getByTestId("chat-messages")).toContainText("Here's how roaming works with us");
    await expect.poll(() => spoken[0], { timeout: 20_000 }).toBe("Here's how roaming works with us:");
    await expect(bar(page)).toHaveAttribute("data-state", "speaking");
  });

  test("each turn records its time to first audio and the parts of it", async ({ page }) => {
    await setUp(page);
    await hearAs(page, ["read-aloud-test"]);
    await openChat(page);
    await startTalking(page);
    await expect(bar(page)).not.toHaveAttribute("data-time-to-first-audio-ms");

    await fake(page, "say");
    await expect(bar(page)).toHaveAttribute("data-time-to-first-audio-ms", /^\d+$/, { timeout: 20_000 });
    await expect(bar(page)).toHaveAttribute("data-reply-ms", /^\d+$/, { timeout: 20_000 });
    const read = async (name: string) => Number(await bar(page).getAttribute(name));
    const total = await read("data-time-to-first-audio-ms");
    const transcribe = await read("data-transcribe-ms");
    const reply = await read("data-reply-ms");
    const fetch = await read("data-first-speech-fetch-ms");
    expect(await bar(page).getAttribute("data-timing-turn")).toBe("1");
    expect(await read("data-end-of-speech-pause-ms")).toBe(700);
    for (const part of [transcribe, reply, fetch]) expect(part).toBeGreaterThanOrEqual(0);
    // The mock's reply takes at least its 450 ms "thinking" step.
    expect(reply).toBeGreaterThanOrEqual(400);
    // The mock streams its reply, so the first sentence can start before the
    // whole reply has arrived; the real API sends it whole.
    expect(total).toBeGreaterThanOrEqual(transcribe + fetch);
    // A second turn starts its own figures.
    await expect(bar(page)).toHaveAttribute("data-state", "listening", { timeout: 20_000 });
    await fake(page, "say");
    await expect(bar(page)).toHaveAttribute("data-timing-turn", "2");
  });

  test("speaking over a reply stops it at once, and the new words are the next message", async ({
    page,
  }) => {
    await setUp(page);
    await hearAs(page, ["long-aloud-test", "read-aloud-test"]);
    const spoken = spokenTexts(page);
    await openChat(page);
    await startTalking(page);

    await fake(page, "say");
    await expect(bar(page)).toHaveAttribute("data-state", "speaking", { timeout: 20_000 });
    await expect.poll(() => speechPaused(page)).toBe(false);

    // The customer starts to speak: the reading stops there and then.
    await fake(page, "start");
    expect(await speechPaused(page)).toBe(true);
    await expect(bar(page)).toHaveAttribute("data-state", "hearing");
    const asked = [...spoken];
    expect(asked.length).toBeLessThanOrEqual(2);

    await fake(page, "end");
    await expect(customerMessages(page)).toHaveText(["long-aloud-test", "read-aloud-test"]);
    await expect.poll(() => spoken.slice(asked.length), { timeout: 20_000 }).toEqual(READ_ALOUD_REPLY);
    // The rest of the long reply was dropped, never asked for.
    for (const n of ["third", "fourth", "fifth"]) expect(spoken).not.toContain(sentence(n));
  });

  test("the detector is stricter while Izwi speaks, and a start early in a sentence is barge-in", async ({
    page,
  }) => {
    await setUp(page);
    await hearAs(page, ["long-aloud-test", "read-aloud-test"]);
    await openChat(page);
    await startTalking(page);
    await fake(page, "say");
    await expect.poll(() => speechPaused(page), { timeout: 20_000 }).toBe(false);
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { __fakeVad: Fake }).__fakeVad.strict().at(-1)))
      .toBe(true);
    // The mock streams its reply: wait until it is whole, as the real API's always is.
    await expect(bar(page)).toHaveAttribute("data-reply-ms", /^\d+$/, { timeout: 20_000 });
    await fake(page, "start");
    expect(await speechPaused(page)).toBe(true);
    await fake(page, "end");
    await expect(customerMessages(page)).toHaveText(["long-aloud-test", "read-aloud-test"]);
  });

  test("typing is off in the voice view and back when it ends", async ({ page }) => {
    await setUp(page);
    await openChat(page);
    await expect(input(page)).toBeVisible();
    await expect(talk(page)).toHaveAccessibleName("Talk to Izwi");
    await expect(talk(page)).toHaveAttribute("title", "Talk to Izwi, hands free");
    await expect(talk(page)).toHaveAttribute("aria-pressed", "false");
    // It sits in the message box's row, beside the send button, not in the header.
    await expect(page.getByTestId("chat-composer").getByTestId("talk-toggle")).toBeVisible();
    await expect(page.locator("header").getByTestId("talk-toggle")).toHaveCount(0);
    await startTalking(page);
    await expect(talk(page)).toHaveCount(0);
    await expect(input(page)).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Send message" })).toHaveCount(0);
    await expect(page.getByRole("group", { name: "Suggested questions" })).toHaveCount(0);
    await expect(bar(page)).toContainText("Typing is off while you talk to Izwi.");

    await bar(page).getByRole("button", { name: "End voice chat and type" }).click();
    await expect(bar(page)).toHaveCount(0);
    await expect(input(page)).toBeFocused();
    await input(page).fill("How does roaming work abroad?");
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("chat-messages")).toContainText("Here's how roaming works with us");
  });

  test("the bubble moves through listening, hearing, thinking and speaking", async ({ page }) => {
    await setUp(page);
    // Slow enough to see the words being worked out.
    await hearAs(page, ["read-aloud-test"], 800);
    await openChat(page);
    await startTalking(page);
    const bubble = page.getByTestId("voice-bubble");
    await expect(bubble).toHaveAttribute("data-state", "listening");
    await fake(page, "start");
    await expect(bubble).toHaveAttribute("data-state", "hearing");
    await fake(page, "end");
    await expect(bubble).toHaveAttribute("data-state", "transcribing");
    await expect(bubble).toHaveAttribute("data-state", "thinking");
    await expect(bubble).toHaveAttribute("data-state", "speaking", { timeout: 20_000 });
    await expect(bubble).toHaveAttribute("data-state", "listening", { timeout: 20_000 });
  });

  test("captions show the words heard, then the sentence Izwi is speaking", async ({ page }) => {
    await setUp(page);
    await hearAs(page, ["read-aloud-test"]);
    const spoken = spokenTexts(page);
    await openChat(page);
    await startTalking(page);
    const caption = page.getByTestId("voice-caption");
    await expect(caption).toHaveText("");

    await fake(page, "say");
    await expect(caption).toHaveAttribute("data-who", "you");
    await expect(caption).toHaveText("You: read-aloud-test");
    await expect(caption).toHaveAttribute("data-who", "izwi", { timeout: 20_000 });
    await expect(caption).toHaveText(`Izwi: ${READ_ALOUD_REPLY[0]}`);
    // Each sentence in turn, as it plays.
    await expect(caption).toHaveText(`Izwi: ${READ_ALOUD_REPLY[1]}`, { timeout: 20_000 });
    await expect.poll(() => spoken, { timeout: 20_000 }).toEqual(READ_ALOUD_REPLY);
    // The full exchange is in the conversation as well.
    await expect(customerMessages(page)).toHaveText(["read-aloud-test"]);
  });

  test("the 404 page's link to help opens a page where Izwi can be talked to", async ({ page }) => {
    await setUp(page);
    await page.goto("/no-such-page");
    await page.getByRole("link", { name: "Go to help and support" }).click();
    await expect(page).toHaveURL(/\/help$/);
    await page.waitForLoadState("load");
    const status = page.waitForResponse((r) => new URL(r.url()).pathname === "/api/voice");
    await page.getByTestId("chat-launcher").click();
    await status;
    await startTalking(page);
    expect(await microphone(page)).toEqual({ opened: 1, live: 1 });
    await expect(page.getByTestId("voice-notice")).toHaveCount(0);
  });

  test("nothing is sent while a reply is being worked out", async ({ page }) => {
    await setUp(page);
    // A draft that is withdrawn and written again keeps the chat busy for about four seconds.
    await hearAs(page, ["withdrawn-aloud-test", "Please turn on roaming"]);
    const spoken = spokenTexts(page);
    const sent = recordingsSent(page);
    await openChat(page);
    await startTalking(page);

    await fake(page, "say");
    await expect(customerMessages(page)).toHaveCount(1);
    await expect(bar(page)).toHaveAttribute("data-state", "thinking");
    await fake(page, "say");
    await expect(page.getByTestId("voice-notice")).toContainText("still working on a reply");
    await expect(page.getByTestId("chat-messages")).toContainText("This is the reply that stands.", {
      timeout: 20_000,
    });
    expect(sent).toHaveLength(1);
    await expect(customerMessages(page)).toHaveCount(1);
    // Speaking too soon does not cost the customer the reply.
    await expect.poll(() => spoken.join(" "), { timeout: 20_000 }).toContain("This is the reply that stands.");
  });

  test("a reply that arrives while the customer is talking waits for them, then is read", async ({ page }) => {
    await setUp(page);
    await hearAs(page, ["read-aloud-test"]);
    const sent = recordingsSent(page);
    await openChat(page);
    await startTalking(page);
    await fake(page, "say");
    await expect(bar(page)).toHaveAttribute("data-state", "thinking");
    await fake(page, "start");
    await expect(page.getByTestId("chat-messages")).toContainText(READ_ALOUD_REPLY[3], { timeout: 20_000 });
    await expect(bar(page)).toHaveAttribute("data-state", "listening");
    await page.waitForTimeout(500);
    expect(await speechPaused(page)).toBe(true);

    await fake(page, "end");
    await expect(page.getByTestId("voice-notice")).toContainText("that wasn't sent");
    await expect(bar(page)).toHaveAttribute("data-state", "speaking");
    await expect.poll(() => speechPaused(page)).toBe(false);
    expect(sent).toHaveLength(1);
    await expect(customerMessages(page)).toHaveCount(1);
  });

  test("speech while the last words are being turned into text is not sent, and a note says so", async ({
    page,
  }) => {
    await setUp(page);
    await hearAs(page, ["read-aloud-test"], 1500);
    const spoken = spokenTexts(page);
    await openChat(page);
    await startTalking(page);
    await fake(page, "say");
    await expect(bar(page)).toHaveAttribute("data-state", "transcribing");
    await fake(page, "say");
    await expect(page.getByTestId("voice-notice")).toContainText("still working on a reply");
    await expect.poll(() => spoken, { timeout: 20_000 }).toEqual(READ_ALOUD_REPLY);
    await expect(customerMessages(page)).toHaveText(["read-aloud-test"]);
  });

  test("an utterance over the limit is not sent, and a note asks for shorter parts", async ({ page }) => {
    await setUp(page);
    const sent = recordingsSent(page);
    await openChat(page);
    await startTalking(page);
    await fake(page, "say", 40);
    await expect(page.getByTestId("voice-notice")).toContainText("too long to send in one go");
    await expect(bar(page)).toHaveAttribute("data-state", "listening");
    expect(sent).toHaveLength(0);
    await expect(customerMessages(page)).toHaveCount(0);
  });

  test("a reply that cannot be spoken because voice is not set up (503) says so", async ({ page }) => {
    await setUp(page);
    await page.route("**/voice/speak", (route) =>
      route.fulfill({ status: 503, contentType: "application/json", body: '{"error":"voice_unavailable"}' }),
    );
    await openChat(page);
    await startTalking(page);
    await fake(page, "say");
    await expect(page.getByTestId("voice-notice")).toContainText("Voice isn't available right now", {
      timeout: 20_000,
    });
    await expect(bar(page)).toHaveCount(0);
    expect((await microphone(page)).live).toBe(0);
  });

  test("ending the spoken conversation lets the microphone go", async ({ page }) => {
    await setUp(page);
    await openChat(page);
    await startTalking(page);
    expect(await microphone(page)).toEqual({ opened: 1, live: 1 });

    await bar(page).getByRole("button", { name: "End voice chat and type" }).click();
    await expect(bar(page)).toHaveCount(0);
    await expect(talk(page)).toBeVisible();
    expect(await microphone(page)).toEqual({ opened: 1, live: 0 });
    expect(await page.evaluate(() => (window as unknown as { __fakeVad: Fake }).__fakeVad.closed())).toBe(true);

  });

  test("starting a new conversation lets the microphone go", async ({ page }) => {
    await setUp(page);
    await openChat(page);
    await startTalking(page);
    await page.getByRole("button", { name: "Start a new conversation" }).click();
    await expect(bar(page)).toHaveCount(0);
    await expect.poll(async () => (await microphone(page)).live).toBe(0);
    await expect(talk(page)).toBeVisible();
  });

  test("a microphone that cannot be opened says so and leaves typing on", async ({ page }) => {
    await setUp(page);
    await openChat(page);
    await page.evaluate(() => ((window as unknown as Record<string, unknown>).__failDetector = true));
    await talk(page).click();
    await expect(page.getByTestId("voice-notice")).toContainText("No microphone was found");
    await expect(bar(page)).toHaveCount(0);
    await expect(input(page)).toBeVisible();
    await expect(talk(page)).toBeVisible();
  });

  test("closing the chat lets the microphone go", async ({ page }) => {
    await setUp(page);
    await openChat(page);
    await startTalking(page);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("chat-dialog")).toBeHidden();
    await expect.poll(async () => (await microphone(page)).live).toBe(0);
  });

  test("voice found not to be available (503) ends it and lets the microphone go", async ({ page }) => {
    await setUp(page);
    await page.context().addCookies([{ name: "cg_mock_voice", value: "down", url: ORIGIN }]);
    await openChat(page);
    await startTalking(page);
    await fake(page, "say");
    await expect(page.getByTestId("voice-notice")).toContainText("Voice isn't available right now");
    await expect(bar(page)).toHaveCount(0);
    await expect(talk(page)).toHaveCount(0);
    expect((await microphone(page)).live).toBe(0);
    await expect(customerMessages(page)).toHaveCount(0);
  });

  test("the words on a card and its buttons are not spoken", async ({ page }) => {
    await setUp(page);
    await hearAs(page, ["Jane Doe, 12/03/1985, SW1A 1AA", "Please turn on roaming"]);
    const spoken = spokenTexts(page);
    await openChat(page);
    await startTalking(page);
    const bubble = page.getByTestId("voice-bubble");
    await fake(page, "say");
    await expect.poll(() => spoken.join(" "), { timeout: 20_000 }).toContain("you're verified");
    await expect(bubble).toHaveAttribute("data-state", "listening", { timeout: 20_000 });
    await fake(page, "say");
    const card = page.getByTestId("confirmation-card");
    await expect(card).toContainText("Turn roaming on for line ending 0123", { timeout: 20_000 });
    await expect(bubble).toHaveAttribute("data-state", "listening", { timeout: 20_000 });
    await card.getByRole("button", { name: "Approve" }).click();
    await expect(page.getByTestId("chat-messages")).toContainText("Roaming is now on");

    await expect.poll(() => spoken.join(" "), { timeout: 20_000 }).toContain("Roaming is now on");
    const all = spoken.join(" ");
    expect(all).toContain("I can switch roaming on for your main line.");
    expect(all).not.toContain("line ending 0123");
    expect(all).not.toContain("Approve");
    expect(all).not.toContain("Decline");
    expect(all).not.toContain("You approved this change");
  });

  test("opening the chat starts the speech-to-text engine once, quietly", async ({ page }) => {
    await setUp(page);
    const warms: string[] = [];
    page.on("request", (request) => {
      if (new URL(request.url()).pathname === "/api/voice/warm") warms.push(request.method());
    });
    // An older back end without the route answers 404; nothing is shown for it.
    await page.route("**/api/voice/warm", (route) =>
      route.fulfill({ status: 404, contentType: "application/json", body: '{"detail":"Not found"}' }),
    );
    await openChat(page);
    await expect.poll(() => warms).toEqual(["POST"]);
    // Typing a message does not call it again.
    await input(page).fill("How does roaming work abroad?");
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("chat-messages")).toContainText("Here's how roaming works with us");
    expect(warms).toEqual(["POST"]);
    await expect(page.getByTestId("voice-notice")).toHaveCount(0);
    await expect(page.getByTestId("chat-error")).toHaveCount(0);
    await expect(talk(page)).toBeVisible();
  });

  test("the chat is not warmed for speech when voice cannot listen", async ({ page }) => {
    await setUp(page);
    await page.context().addCookies([{ name: "cg_mock_voice", value: "speak-only", url: ORIGIN }]);
    const warms: string[] = [];
    page.on("request", (request) => {
      if (new URL(request.url()).pathname === "/api/voice/warm") warms.push(request.method());
    });
    await openChat(page);
    await page.waitForTimeout(500);
    expect(warms).toEqual([]);
  });

  test("not offered unless voice both listens and speaks", async ({ page }) => {
    await setUp(page);
    for (const mode of ["off", "listen-only", "speak-only"]) {
      await page.context().addCookies([{ name: "cg_mock_voice", value: mode, url: ORIGIN }]);
      await openChat(page);
      await expect(talk(page)).toHaveCount(0);
      // Speech alone no longer gives a read-aloud switch.
      await expect(page.getByTestId("read-aloud-toggle")).toHaveCount(0);
    }
  });

  test("the real detector loads its files from this site only", async ({ page }) => {
    test.setTimeout(90_000);
    await setUp(page, { real: true });
    const elsewhere: string[] = [];
    const assets: string[] = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (url.protocol === "data:" || url.protocol === "blob:") return;
      if (url.origin !== ORIGIN) elsewhere.push(request.url());
      else if (url.pathname.startsWith("/vad/")) assets.push(url.pathname);
    });
    const failed: string[] = [];
    page.on("response", (response) => {
      if (new URL(response.url()).pathname.startsWith("/vad/") && response.status() !== 200) {
        failed.push(`${response.status()} ${response.url()}`);
      }
    });
    await openChat(page);
    await talk(page).click();
    await expect(bar(page)).toHaveAttribute("data-state", "listening", { timeout: 60_000 });
    expect((await microphone(page)).live).toBe(1);
    // The audio worklet is fetched by the audio context, which the page's
    // request events do not report; its address is built from the same
    // base, and it is checked below to be served from here.
    expect(new Set(assets)).toEqual(
      new Set([
        "/vad/silero_vad_v5.onnx",
        "/vad/ort-wasm-simd-threaded.mjs",
        "/vad/ort-wasm-simd-threaded.wasm",
      ]),
    );
    const worklet = await page.request.get("/vad/vad.worklet.bundle.min.js");
    expect(worklet.status()).toBe(200);
    expect(failed).toEqual([]);
    expect(elsewhere).toEqual([]);

    await bar(page).getByRole("button", { name: "End voice chat and type" }).click();
    await expect(bar(page)).toHaveCount(0);
    await expect.poll(async () => (await microphone(page)).live).toBe(0);
  });
});
