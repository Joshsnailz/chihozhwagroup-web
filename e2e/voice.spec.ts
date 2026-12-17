import {
  type APIRequestContext,
  type Page,
  expect,
  test,
} from "@playwright/test";
import http from "node:http";

// Voice in the chat, against the mock API. The microphone is Chromium's
// stand-in device (see playwright.config.ts), so getUserMedia and
// MediaRecorder are the browser's own and the recording sent is real WebM.
// The mock hears every recording as the same words and speaks in silence;
// the cookie cg_mock_voice puts it into each of its other states.

const PORT = Number(process.env.E2E_PORT ?? 3107);
const ORIGIN = `http://127.0.0.1:${PORT}`;
const HEARD = "How does roaming work abroad?";
const MIB = 1024 * 1024;
// How long the microphone may take to open. The first opening in a run starts
// Chromium's stand-in device and its audio service, which took over five
// seconds once under load; later ones take a fraction of a second. A
// microphone that never opens still fails, only later.
const MIC_OPENS = { timeout: 20_000 };

type Mode =
  | "off"
  | "listen-only"
  | "speak-only"
  | "silent"
  | "slow"
  | "too-long"
  | "busy"
  | "down";

async function mockVoice(page: Page, mode: Mode) {
  await page
    .context()
    .addCookies([{ name: "cg_mock_voice", value: mode, url: ORIGIN }]);
}

/** Opens the chat and waits for the greeting and for the voice status to have been asked. */
async function openChat(page: Page) {
  await page.goto("/help");
  await openLauncher(page);
}

/** Opens the chat on the page already loaded. */
async function openLauncher(page: Page) {
  const status = page.waitForResponse(
    (r) => new URL(r.url()).pathname === "/api/voice",
  );
  await page.getByTestId("chat-launcher").click();
  await expect(page.getByTestId("chat-messages")).toContainText(
    "What can I help you with today?",
  );
  await status;
}

const mic = (page: Page) =>
  page.getByRole("button", { name: "Record a voice message" });
const readAloud = (page: Page) =>
  page.getByRole("button", { name: "Read replies aloud" });
const bar = (page: Page) => page.getByTestId("voice-bar");
const notice = (page: Page) => page.getByTestId("voice-notice");
const input = (page: Page) => page.locator("#chat-input");
const customerMessages = (page: Page) =>
  page.getByTestId("chat-messages").locator('li[data-role="customer"]');

const isRoute = (url: string, name: "transcribe" | "speak") =>
  new URL(url).pathname.endsWith(`/voice/${name}`);

/** Every recording the page sends from here on: its content type and the answer's status. */
function recordingsSent(page: Page) {
  const sent: { type: string; status: number }[] = [];
  page.on("response", (response) => {
    if (!isRoute(response.url(), "transcribe")) return;
    sent.push({
      type: response.request().headers()["content-type"] ?? "",
      status: response.status(),
    });
  });
  return sent;
}

/** The text of every speak request the page sends from here on, in order. */
function spokenTexts(page: Page) {
  const texts: string[] = [];
  page.on("request", (request) => {
    if (!isRoute(request.url(), "speak")) return;
    texts.push((request.postDataJSON() as { text: string }).text);
  });
  return texts;
}

/** Keeps every stream the page is given, so a test can see its tracks end. */
async function watchMicrophone(page: Page) {
  await page.addInitScript(() => {
    const streams: MediaStream[] = [];
    (window as unknown as { __streams: MediaStream[] }).__streams = streams;
    const real = navigator.mediaDevices.getUserMedia.bind(
      navigator.mediaDevices,
    );
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      const stream = await real(constraints);
      streams.push(stream);
      return stream;
    };
  });
}

/** How many streams were opened, and how many of their tracks are still live. */
function microphone(page: Page) {
  return page.evaluate(() => {
    const streams = (window as unknown as { __streams: MediaStream[] })
      .__streams;
    return {
      opened: streams.length,
      live: streams
        .flatMap((s) => s.getTracks())
        .filter((t) => t.readyState === "live").length,
    };
  });
}

/** Has the voice status say that the longest recording the API takes is `seconds`. */
async function audioLimit(page: Page, seconds: number) {
  await page.route("**/api/voice", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      json: { ...(await response.json()), max_audio_seconds: seconds },
    });
  });
}

/**
 * Stands in front of the mock and does what the API does with a recording
 * over its limit: the audio is decoded, its length counted, and anything over
 * `limit` seconds is refused with 413 "audio_too_long". Returns the length of
 * every recording measured.
 */
async function refuseOverLimit(page: Page, limit: number) {
  const lengths: number[] = [];
  await page.route("**/voice/transcribe", async (route) => {
    const audio = route.request().postDataBuffer()?.toString("base64") ?? "";
    const seconds = await page.evaluate(async (data) => {
      const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
      const decoded = await new OfflineAudioContext(
        1,
        1,
        48_000,
      ).decodeAudioData(bytes.buffer);
      return decoded.duration;
    }, audio);
    lengths.push(seconds);
    if (seconds > limit) {
      await route.fulfill({
        status: 413,
        headers: { "Cache-Control": "no-store" },
        json: {
          error: "audio_too_long",
          message: `The recording is longer than ${limit} seconds.`,
        },
      });
    } else {
      await route.continue();
    }
  });
  return lengths;
}

async function record(page: Page) {
  await mic(page).click();
  await expect(bar(page)).toContainText("Recording", MIC_OPENS);
  await expect(mic(page)).toHaveAttribute("aria-pressed", "true");
  // Long enough for the recorder to have something to hand over.
  await page.waitForTimeout(700);
}

async function typingStillWorks(page: Page) {
  await input(page).fill("How does roaming work abroad?");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("chat-messages")).toContainText(
    "Here's how roaming works with us",
  );
}

test.describe("voice in the chat: recording a message", () => {
  test("no microphone and no read-aloud switch when voice is not set up", async ({
    page,
  }) => {
    await mockVoice(page, "off");
    await openChat(page);
    await expect(mic(page)).toHaveCount(0);
    await expect(readAloud(page)).toHaveCount(0);
    await typingStillWorks(page);
  });

  test("the microphone and the switch each follow their own flag", async ({
    page,
  }) => {
    await mockVoice(page, "listen-only");
    await openChat(page);
    await expect(mic(page)).toBeVisible();
    await expect(readAloud(page)).toHaveCount(0);

    await mockVoice(page, "speak-only");
    await openChat(page);
    await expect(readAloud(page)).toBeVisible();
    await expect(mic(page)).toHaveCount(0);
  });

  test("no microphone in a browser that cannot record", async ({ page }) => {
    await page.addInitScript(() => {
      delete (window as { MediaRecorder?: unknown }).MediaRecorder;
    });
    await openChat(page);
    await expect(readAloud(page)).toBeVisible();
    await expect(mic(page)).toHaveCount(0);
  });

  test("a recording becomes text in the message box and is not sent", async ({
    page,
  }) => {
    await watchMicrophone(page);
    const sent = recordingsSent(page);
    let messagesSent = 0;
    page.on("request", (r) => {
      if (new URL(r.url()).pathname.endsWith("/messages")) messagesSent += 1;
    });
    await openChat(page);
    await expect(mic(page)).toHaveAttribute("aria-pressed", "false");

    await record(page);
    await expect(page.getByTestId("chat-announcer")).toContainText(
      "Recording.",
    );
    // Two seconds short of the API's 30, so that it is never refused as too long.
    await expect(bar(page)).toContainText("of 0:28");
    await mic(page).click();

    await expect(input(page)).toHaveValue(HEARD);
    await expect(input(page)).toBeFocused();
    await expect(bar(page)).toHaveCount(0);
    await expect(mic(page)).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByTestId("chat-announcer")).toContainText(
      "Your words are in the message box",
    );
    // The mock answers 422 to anything that is not audio, so 200 says the
    // bytes arrived as the browser recorded them.
    expect(sent).toHaveLength(1);
    expect(sent[0].status).toBe(200);
    expect(sent[0].type).toMatch(/^audio\//);
    // Nothing was sent for the customer, and the microphone was let go.
    expect(messagesSent).toBe(0);
    await expect(customerMessages(page)).toHaveCount(0);
    expect(await microphone(page)).toEqual({ opened: 1, live: 0 });

    // A second recording is added to what is in the box.
    await record(page);
    await mic(page).click();
    await expect(input(page)).toHaveValue(`${HEARD} ${HEARD}`);

    // The customer can correct the words, and sends them.
    await input(page).fill("How does roaming work in Japan?");
    await page.keyboard.press("Enter");
    await expect(customerMessages(page)).toHaveCount(1);
    await expect(customerMessages(page)).toContainText(
      "How does roaming work in Japan?",
    );
    expect(messagesSent).toBe(1);
  });

  test("the microphone button works from the keyboard", async ({ page }) => {
    await openChat(page);
    await mic(page).focus();
    await page.keyboard.press("Enter");
    await expect(bar(page)).toContainText("Recording", MIC_OPENS);
    await page.waitForTimeout(700);
    await page.keyboard.press("Space");
    await expect(input(page)).toHaveValue(HEARD);
  });

  test("cancel throws the recording away", async ({ page }) => {
    await watchMicrophone(page);
    const sent = recordingsSent(page);
    await openChat(page);
    await record(page);
    await bar(page).getByRole("button", { name: "Cancel recording" }).click();

    await expect(bar(page)).toHaveCount(0);
    await expect(mic(page)).toBeFocused();
    await expect(mic(page)).toHaveAttribute("aria-pressed", "false");
    expect(await microphone(page)).toEqual({ opened: 1, live: 0 });
    await expect(input(page)).toHaveValue("");
    await expect(notice(page)).toHaveCount(0);
    await typingStillWorks(page);
    expect(sent).toHaveLength(0);
  });

  test("nothing heard says so and leaves the message box empty", async ({
    page,
  }) => {
    await mockVoice(page, "silent");
    await openChat(page);
    await record(page);
    await mic(page).click();

    await expect(notice(page)).toHaveText(
      "We didn't hear anything. Please try again, or type your message.",
    );
    await expect(notice(page)).toHaveAttribute("role", "status");
    await expect(input(page)).toHaveValue("");
    await expect(mic(page)).toBeVisible();
    await typingStillWorks(page);
    // The message goes once the customer has moved on.
    await expect(notice(page)).toHaveCount(0);
  });

  test("a refused microphone says so and typing keeps working", async ({
    page,
  }) => {
    // The stand-in device always grants the microphone, so the refusal is put
    // in the page: getUserMedia fails as it does when the customer says no.
    await page.addInitScript(() => {
      navigator.mediaDevices.getUserMedia = () =>
        Promise.reject(
          new DOMException("Permission denied", "NotAllowedError"),
        );
    });
    const sent = recordingsSent(page);
    await openChat(page);
    await mic(page).click();

    await expect(notice(page)).toContainText(
      "The microphone is blocked for this page.",
    );
    await expect(notice(page)).toHaveAttribute("role", "alert");
    await expect(bar(page)).toHaveCount(0);
    await expect(mic(page)).toBeVisible();
    await typingStillWorks(page);
    expect(sent).toHaveLength(0);
  });

  test("a busy voice service (429) asks to try again and keeps the microphone", async ({
    page,
  }) => {
    await mockVoice(page, "busy");
    const sent = recordingsSent(page);
    await openChat(page);
    await record(page);
    await mic(page).click();

    await expect(notice(page)).toContainText(
      "Voice is busy just now. Please try again",
    );
    await expect(notice(page)).toHaveAttribute("role", "alert");
    expect(sent.map((s) => s.status)).toEqual([429]);
    await expect(input(page)).toHaveValue("");
    await expect(mic(page)).toBeVisible();
    await expect(readAloud(page)).toBeVisible();
    await typingStillWorks(page);
  });

  test("voice not set up (503) says so and takes the microphone and the switch away", async ({
    page,
  }) => {
    await mockVoice(page, "down");
    const sent = recordingsSent(page);
    await openChat(page);
    await expect(readAloud(page)).toBeVisible();
    await record(page);
    await mic(page).click();

    await expect(notice(page)).toHaveText(
      "Voice isn't available right now. You can type your message instead.",
    );
    expect(sent.map((s) => s.status)).toEqual([503]);
    await expect(mic(page)).toHaveCount(0);
    await expect(readAloud(page)).toHaveCount(0);
    await typingStillWorks(page);
    await expect(mic(page)).toHaveCount(0);
  });

  test("a recording refused as too long (413) says so", async ({ page }) => {
    await mockVoice(page, "too-long");
    const sent = recordingsSent(page);
    await openChat(page);
    await record(page);
    await mic(page).click();

    await expect(notice(page)).toContainText("That recording was too long.");
    expect(sent.map((s) => s.status)).toEqual([413]);
    await expect(mic(page)).toBeVisible();
    await typingStillWorks(page);
  });

  test("a recording stops by itself short of the longest length allowed", async ({
    page,
  }) => {
    // An API that takes three seconds at most, and refuses anything longer as
    // the real one does. Stopped on the limit, the recording would be refused.
    await audioLimit(page, 3);
    const lengths = await refuseOverLimit(page, 3);
    const sent = recordingsSent(page);
    await openChat(page);
    await mic(page).click();
    await expect(bar(page)).toContainText("of 0:01", MIC_OPENS);
    // Not pressed again: the recording ends and is sent when the second is up.
    await expect(input(page)).toHaveValue(HEARD);
    expect(sent.map((s) => s.status)).toEqual([200]);
    expect(lengths).toHaveLength(1);
    // At least a second to spare, whatever the timers did.
    expect(lengths[0]).toBeGreaterThan(0.5);
    expect(lengths[0]).toBeLessThanOrEqual(2);
  });

  test("a recording is thrown away when the microphone is taken away", async ({
    page,
  }) => {
    // Long enough for the steps below, short enough to wait out: a recording
    // left running would stop by itself at six seconds and be sent.
    await audioLimit(page, 8);
    await mockVoice(page, "down");
    await watchMicrophone(page);
    const sent = recordingsSent(page);
    await openChat(page);
    await readAloud(page).click();
    await record(page);
    const recordingFrom = Date.now();

    // The customer types and sends a message while recording. Its reply is
    // to be read aloud, the API answers 503, and voice is taken away.
    await input(page).fill("read-aloud-test");
    await page.keyboard.press("Enter");
    await expect(mic(page)).toHaveCount(0);
    await expect(bar(page)).toHaveCount(0);
    await expect
      .poll(() => microphone(page), { timeout: 2000 })
      .toEqual({ opened: 1, live: 0 });

    // Past the moment the recording would have stopped by itself: nothing was sent.
    await page.waitForTimeout(Math.max(0, recordingFrom + 7500 - Date.now()));
    expect(sent).toHaveLength(0);
    await expect(input(page)).toHaveValue("");
    await expect(notice(page)).toHaveCount(0);
  });

  test("the 404 page's link to help opens a page that may use the microphone", async ({
    page,
  }) => {
    await watchMicrophone(page);
    const missing = await page.goto("/no-such-page");
    expect(missing?.status()).toBe(404);
    expect(missing?.headers()["permissions-policy"]).toBe(
      "camera=(), microphone=(), geolocation=()",
    );

    // A page changed in place would keep the 404 page's header, and with it
    // the microphone turned off. The link loads /help as a page of its own.
    const help = page.waitForResponse(
      (r) =>
        new URL(r.url()).pathname === "/help" &&
        r.request().resourceType() === "document",
    );
    await page.getByRole("link", { name: "Go to help and support" }).click();
    expect((await help).headers()["permissions-policy"]).toBe(
      "camera=(), microphone=(self), geolocation=()",
    );
    await expect(page).toHaveURL(/\/help$/);
    await page.waitForLoadState("load");
    await openLauncher(page);
    await mic(page).click();
    await expect(bar(page)).toContainText("Recording", MIC_OPENS);
    await expect(notice(page)).toHaveCount(0);
    expect(await microphone(page)).toEqual({ opened: 1, live: 1 });
    await bar(page).getByRole("button", { name: "Cancel recording" }).click();
  });

  test("a slow transcription shows its seconds and can be cancelled", async ({
    page,
  }) => {
    await mockVoice(page, "slow");
    await openChat(page);

    await record(page);
    await mic(page).click();
    await expect(bar(page)).toHaveAttribute("data-state", "transcribing");
    await expect(page.getByTestId("chat-announcer")).toContainText(
      "Turning your recording into text",
    );
    await expect(mic(page)).toHaveAttribute("aria-disabled", "true");
    await expect(bar(page)).toContainText(/Transcribing… 0:0[12]/);
    await expect(input(page)).toHaveValue(HEARD);

    // Cancelled while waiting: the request is dropped and no words arrive.
    await input(page).fill("");
    await record(page);
    const dropped = page.waitForEvent("requestfailed", (r) =>
      isRoute(r.url(), "transcribe"),
    );
    await mic(page).click();
    await expect(bar(page)).toHaveAttribute("data-state", "transcribing");
    await bar(page).getByRole("button", { name: "Cancel" }).click();
    await dropped;
    await expect(bar(page)).toHaveCount(0);
    await expect(input(page)).toHaveValue("");
    await expect(notice(page)).toHaveCount(0);
  });

  test("closing the chat while recording lets the microphone go", async ({
    page,
  }) => {
    await watchMicrophone(page);
    const sent = recordingsSent(page);
    await openChat(page);
    await record(page);
    expect(await microphone(page)).toEqual({ opened: 1, live: 1 });
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("chat-dialog")).toBeHidden();
    await expect.poll(() => microphone(page)).toEqual({ opened: 1, live: 0 });
    expect(sent).toHaveLength(0);
  });

  test("records and shows the words on a phone @phone", async ({ page }) => {
    await openChat(page);
    await record(page);
    const width = page.viewportSize()!.width;
    for (const part of [bar(page), mic(page), readAloud(page)]) {
      const box = (await part.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
    }
    await mic(page).click();
    await expect(input(page)).toHaveValue(HEARD);
  });
});

test.describe("voice in the chat: reading replies aloud", () => {
  const READ_ALOUD_REPLY = [
    "Roaming is switched on in the app.",
    "It costs £1.50 a day, e.g. in Japan.",
    "First, open Settings.",
    "Then choose Roaming.",
  ];
  const sentence = (n: string) =>
    `This is the ${n} of five sentences, each long enough to take a while to read.`;

  async function say(page: Page, text: string) {
    await input(page).fill(text);
    await page.keyboard.press("Enter");
  }

  async function replyFinished(page: Page, text: string) {
    const latest = page
      .getByTestId("chat-messages")
      .locator('li[data-role="agent"]')
      .last();
    await expect(latest).toContainText(text);
    await expect(latest).not.toHaveAttribute("data-streaming", "true");
  }

  test("the switch is off to begin with and is remembered", async ({
    page,
  }) => {
    await openChat(page);
    await expect(readAloud(page)).toHaveAttribute("aria-pressed", "false");
    await readAloud(page).focus();
    await page.keyboard.press("Enter");
    await expect(readAloud(page)).toHaveAttribute("aria-pressed", "true");
    expect(
      await page.evaluate(() => localStorage.getItem("cg_chat_read_aloud")),
    ).toBe("1");

    await openChat(page);
    await expect(readAloud(page)).toHaveAttribute("aria-pressed", "true");
    await readAloud(page).click();
    await expect(readAloud(page)).toHaveAttribute("aria-pressed", "false");
    expect(
      await page.evaluate(() => localStorage.getItem("cg_chat_read_aloud")),
    ).toBe("0");
  });

  test("a reply is spoken sentence by sentence, in order, without its markup", async ({
    page,
  }) => {
    const spoken = spokenTexts(page);
    const answers: string[] = [];
    page.on("response", (r) => {
      if (!isRoute(r.url(), "speak")) return;
      answers.push(
        `${r.status()} ${r.headers()["content-type"]} ${r.headers()["cache-control"]}`,
      );
    });
    await openChat(page);

    // With the switch off nothing is asked for.
    await say(page, "read-aloud-test");
    await replyFinished(page, "Then choose");
    expect(spoken).toEqual([]);

    // Switched on: the reply already on the screen is not read back; the next one is.
    await readAloud(page).click();
    await say(page, "read-aloud-test");
    await expect(readAloud(page)).toHaveAttribute("data-speaking", "true");
    // The last line of the reply is two symbols: nothing to say, so not sent.
    await expect
      .poll(() => spoken, { timeout: 20_000 })
      .toEqual(READ_ALOUD_REPLY);
    await expect(readAloud(page)).not.toHaveAttribute("data-speaking", "true", {
      timeout: 20_000,
    });
    expect(spoken).toEqual(READ_ALOUD_REPLY);
    expect(answers).toEqual(
      READ_ALOUD_REPLY.map(() => "200 audio/wav no-store"),
    );
  });

  test("the words on a card and its buttons are not spoken", async ({
    page,
  }) => {
    const spoken = spokenTexts(page);
    await openChat(page);
    await readAloud(page).click();
    await say(page, "Jane Doe, 12/03/1985, SW1A 1AA");
    await replyFinished(page, "you're verified");
    await say(page, "Please turn on roaming");
    const card = page.getByTestId("confirmation-card");
    await expect(card).toContainText("Turn roaming on for line ending 0123");
    await card.getByRole("button", { name: "Approve" }).click();
    await expect(page.getByTestId("chat-messages")).toContainText(
      "Roaming is now on",
    );

    await expect
      .poll(() => spoken.join(" "), { timeout: 20_000 })
      .toContain("Roaming is now on");
    const all = spoken.join(" ");
    expect(all).toContain("Thanks, Jane, you're verified.");
    expect(all).toContain("I can switch roaming on for your main line.");
    expect(all).not.toContain("line ending 0123");
    expect(all).not.toContain("Approve");
    expect(all).not.toContain("Decline");
    expect(all).not.toContain("You approved this change");
  });

  test("a withdrawn draft is no longer spoken", async ({ page }) => {
    const spoken = spokenTexts(page);
    await openChat(page);
    await readAloud(page).click();
    await say(page, "withdrawn-aloud-test");
    await replyFinished(page, "This is the reply that stands.");

    // The draft's first sentence was being read, and its second fetched to
    // follow it, when the draft was withdrawn. Its third and fourth are never
    // asked for, and the reply that stands is read from its start.
    const expected = [
      "The first draft sentence is a long one, so that it is still being read aloud when the whole draft is withdrawn.",
      "Draft sentence two.",
      "The answer was written again.",
      "This is the reply that stands.",
    ];
    await expect.poll(() => spoken, { timeout: 20_000 }).toEqual(expected);
    await expect(readAloud(page)).not.toHaveAttribute("data-speaking", "true", {
      timeout: 20_000,
    });
    expect(spoken).toEqual(expected);
  });

  test("starting a recording stops the reading", async ({ page }) => {
    const spoken = spokenTexts(page);
    await openChat(page);
    await readAloud(page).click();
    await say(page, "long-aloud-test");
    await expect(readAloud(page)).toHaveAttribute("data-speaking", "true");

    await mic(page).click();
    await expect(readAloud(page)).not.toHaveAttribute("data-speaking", "true");
    await expect(bar(page)).toContainText("Recording", MIC_OPENS);
    const asked = [...spoken];
    expect(asked.length).toBeLessThanOrEqual(2);
    // Each sentence takes over three seconds to play: left alone, the third
    // would have been asked for by now.
    await page.waitForTimeout(4000);
    expect(spoken).toEqual(asked);
    await bar(page).getByRole("button", { name: "Cancel recording" }).click();
  });

  test("switching it off, or sending a message, stops the reading", async ({
    page,
  }) => {
    const spoken = spokenTexts(page);
    await openChat(page);
    await readAloud(page).click();
    await say(page, "long-aloud-test");
    await expect(readAloud(page)).toHaveAttribute("data-speaking", "true");
    await readAloud(page).click();
    await expect(readAloud(page)).toHaveAttribute("aria-pressed", "false");
    await expect(readAloud(page)).not.toHaveAttribute("data-speaking", "true");
    await replyFinished(page, "the fifth of five");

    await readAloud(page).click();
    await say(page, "long-aloud-test");
    await expect(readAloud(page)).toHaveAttribute("data-speaking", "true");
    await replyFinished(page, "the fifth of five");
    const before = spoken.length;
    await say(page, "read-aloud-test");
    await expect
      .poll(() => spoken.slice(before), { timeout: 20_000 })
      .toEqual(READ_ALOUD_REPLY);
    // The long reply gave way: its later sentences were never asked for.
    expect(spoken).not.toContain(sentence("fourth"));
    expect(spoken).not.toContain(sentence("fifth"));
  });

  test("closing the chat stops the reading", async ({ page }) => {
    const spoken = spokenTexts(page);
    await openChat(page);
    await readAloud(page).click();
    await say(page, "long-aloud-test");
    await expect(readAloud(page)).toHaveAttribute("data-speaking", "true");
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("chat-dialog")).toBeHidden();
    const asked = [...spoken];
    await page.waitForTimeout(4000);
    expect(spoken).toEqual(asked);
  });

  test("a reply that cannot be spoken while voice is busy (429) is left unread, quietly", async ({
    page,
  }) => {
    await mockVoice(page, "busy");
    const spoken = spokenTexts(page);
    await openChat(page);
    await readAloud(page).click();
    await say(page, "read-aloud-test");
    await replyFinished(page, "Then choose");
    await expect.poll(() => spoken).toEqual(READ_ALOUD_REPLY.slice(0, 1));

    await expect(notice(page)).toHaveCount(0);
    await expect(page.getByTestId("chat-error")).toHaveCount(0);
    await expect(readAloud(page)).toHaveAttribute("aria-pressed", "true");
    await expect(mic(page)).toBeVisible();
    // The next reply is tried again.
    await say(page, "read-aloud-test");
    await replyFinished(page, "Then choose");
    await expect
      .poll(() => spoken)
      .toEqual([READ_ALOUD_REPLY[0], READ_ALOUD_REPLY[0]]);
  });

  test("speech not set up (503) takes the switch and the microphone away, quietly", async ({
    page,
  }) => {
    await mockVoice(page, "down");
    const spoken = spokenTexts(page);
    await openChat(page);
    await readAloud(page).click();
    await say(page, "read-aloud-test");
    await replyFinished(page, "Then choose");

    await expect(readAloud(page)).toHaveCount(0);
    await expect(mic(page)).toHaveCount(0);
    await expect(notice(page)).toHaveCount(0);
    await expect(page.getByTestId("chat-error")).toHaveCount(0);
    expect(spoken).toEqual(READ_ALOUD_REPLY.slice(0, 1));
    await typingStillWorks(page);
  });

  test("a help topic's reply is read aloud when reading was already on", async ({
    page,
  }) => {
    await page.addInitScript(() =>
      localStorage.setItem("cg_chat_read_aloud", "1"),
    );
    const spoken = spokenTexts(page);
    await page.goto("/help");
    await page.getByRole("button", { name: /Roaming abroad/ }).click();
    await expect(page.getByTestId("chat-messages")).toContainText(
      "Here's how roaming works",
    );
    // What was sent to be spoken is the check: the mock's audio is short, and on a slow
    // runner it can end before a look at the "speaking" mark would see it.
    await expect.poll(() => spoken.join(" ")).toContain("Europe");
    expect(spoken.join(" ")).not.toContain("What can I help");
  });
});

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
