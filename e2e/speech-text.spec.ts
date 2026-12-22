import { expect, test } from "@playwright/test";
import { voiceRefusal, voiceRoute } from "../src/proxy";
import { MAX_AUDIO_BYTES } from "../src/lib/voice/limits";
import { SentenceFeed, cutSentences, hasWords, splitLong, stripMarkdown } from "../src/lib/voice/speech-text";
import { silentWav } from "../src/lib/voice/wav";

// The functions that decide what is read aloud, and the proxy's checks on a
// voice request, called directly: no page is opened.

test.describe("words to read aloud", () => {
  test("Markdown marks are left out and the words kept", () => {
    expect(stripMarkdown("**Roaming** is [switched on](/help#roaming) in the *app*.")).toBe(
      "Roaming is switched on in the app.",
    );
    expect(stripMarkdown("## Your bill\n\n> It is `£12.50`, ~~not £15~~.")).toBe("Your bill It is £12.50, not £15.");
    expect(stripMarkdown("- [x] Done\n* Next\n+ Last")).toBe("Done Next Last");
    expect(stripMarkdown("![A phone](https://example.com/a_(1).png) on a desk")).toBe("A phone on a desk");
    expect(stripMarkdown("A <b>bold</b> word and a <br/> break")).toBe("A bold word and a break");
    expect(stripMarkdown("| Plan | Price |\n| --- | --- |\n| Lite | £10 |")).toBe("Plan, Price Lite, £10");
    // Marks inside a word, or written with a backslash, are part of the words.
    expect(stripMarkdown("the snake_case_name and 2*3*4")).toBe("the snake_case_name and 2*3*4");
    expect(stripMarkdown("\\*not emphasis\\* and \\# not a heading")).toBe("*not emphasis* and # not a heading");
  });

  test("a finished reply is cut into its sentences", () => {
    expect(cutSentences("Hello there. How are you? Fine!", true)).toEqual(["Hello there.", "How are you?", "Fine!"]);
    expect(cutSentences('She said "stop." Then she left.', true)).toEqual(['She said "stop."', "Then she left."]);
    expect(cutSentences("Wait… Really?! Yes.", true)).toEqual(["Wait…", "Really?!", "Yes."]);
  });

  test("a full stop inside a sentence does not end it", () => {
    expect(cutSentences("It costs £1.50 a day, e.g. in Japan. Dr. Moyo agrees.", true)).toEqual([
      "It costs £1.50 a day, e.g. in Japan.",
      "Dr. Moyo agrees.",
    ]);
    expect(cutSentences("Open chihozhwa.example today. Version 2.1 is out.", true)).toEqual([
      "Open chihozhwa.example today.",
      "Version 2.1 is out.",
    ]);
  });

  test("each line is its own sentence, and a list number stays with its line", () => {
    expect(cutSentences("Three steps:\n\n1. Restart the router. Wait.\n2. Check the lights\n\nThen call us", true)).toEqual([
      "Three steps:",
      "1. Restart the router.",
      "Wait.",
      "2. Check the lights",
      "Then call us",
    ]);
  });

  test("code blocks and lines with nothing to say are left out", () => {
    expect(cutSentences("Run this:\n```\nls -la. Now.\n```\nDone.\n\n---\n\n→ ✓\n\n…", true)).toEqual(["Run this:", "Done."]);
    expect(hasWords("→ ✓ …")).toBe(false);
    expect(hasWords("5")).toBe(true);
    expect(hasWords("é")).toBe(true);
  });

  test("while a reply streams, only sentences known to be finished are given", () => {
    expect(cutSentences("Hello there", false)).toEqual([]);
    expect(cutSentences("Hello there.", false)).toEqual([]);
    // The next word may be a lower-case continuation ("e.g. in"), so wait for it.
    expect(cutSentences("Hello there. ", false)).toEqual([]);
    expect(cutSentences("Hello there. H", false)).toEqual(["Hello there."]);
    expect(cutSentences("First line\nSecond", false)).toEqual(["First line"]);
    expect(cutSentences("Hello there.", true)).toEqual(["Hello there."]);
  });

  test("a sentence over the limit is cut at a clause, else between words, else at the limit", () => {
    const clause = "First clause of a long sentence that keeps going, second clause that also keeps going on";
    expect(splitLong(clause, 60)).toEqual([
      "First clause of a long sentence that keeps going,",
      "second clause that also keeps going on",
    ]);
    expect(splitLong("one two three four five six seven", 12)).toEqual(["one two", "three four", "five six", "seven"]);
    expect(splitLong("a".repeat(1300), 600).map((part) => part.length)).toEqual([600, 600, 100]);
    expect(splitLong("Short enough.", 600)).toEqual(["Short enough."]);
    for (const part of splitLong(`${"word, ".repeat(400)}end.`, 600)) {
      expect(part.length).toBeLessThanOrEqual(600);
    }
    // A part with no letter or digit is not kept.
    expect(splitLong(`${"a".repeat(600)} …`, 600)).toEqual(["a".repeat(600)]);
  });

  test("a reply that is withdrawn starts again from its first sentence", () => {
    const feed = new SentenceFeed();
    expect(feed.update("Draft one. Draft two. Dr", false)).toEqual({ keep: 0, fresh: ["Draft one.", "Draft two."] });
    expect(feed.update("Draft one. Draft two. Draft three. X", false)).toEqual({ keep: 2, fresh: ["Draft three."] });
    // Withdrawn: nothing stands.
    expect(feed.update("", false)).toEqual({ keep: 0, fresh: [] });
    expect(feed.update("Second answer. Yes.", true)).toEqual({ keep: 0, fresh: ["Second answer.", "Yes."] });
  });

  test("a reply whose end is rewritten keeps the sentences that still stand", () => {
    const feed = new SentenceFeed();
    feed.update("Same start. Old middle. Old end. X", false);
    expect(feed.update("Same start. New middle. New end.", true)).toEqual({
      keep: 1,
      fresh: ["New middle.", "New end."],
    });
  });

  test("the stand-in speech is a well-formed WAV of the length asked for", () => {
    const wav = Buffer.from(silentWav(0.5, 8000));
    expect(wav.subarray(0, 4).toString("latin1")).toBe("RIFF");
    expect(wav.subarray(8, 12).toString("latin1")).toBe("WAVE");
    expect(wav.readUInt32LE(4)).toBe(wav.length - 8);
    expect(wav.readUInt32LE(24)).toBe(8000);
    expect(wav.readUInt32LE(40)).toBe(8000);
    expect(wav.length).toBe(44 + 8000);
  });
});

test.describe("checks on a voice request", () => {
  test("the three routes are told apart from everything else", () => {
    expect(voiceRoute("/api/voice")).toBe("status");
    expect(voiceRoute("/api/voice/")).toBe("status");
    expect(voiceRoute("/api/voice/warm")).toBe("warm");
    expect(voiceRoute("/api/voice/other")).toBe("unknown");
    expect(voiceRoute("/api/chat/sessions/abc/voice/transcribe")).toBe("transcribe");
    expect(voiceRoute("/api/chat/sessions/abc/voice/speak")).toBe("speak");
    expect(voiceRoute("/api/chat/sessions/abc/%76oice/%73peak")).toBe("speak");
    expect(voiceRoute("/api/chat/sessions/abc/voice")).toBe("unknown");
    expect(voiceRoute("/api/chat/sessions/abc/voice/delete")).toBe("unknown");
    expect(voiceRoute("/api/chat/sessions/abc/voice/speak/extra")).toBe("unknown");
    expect(voiceRoute("/api/chat/sessions/abc/messages")).toBeNull();
    expect(voiceRoute("/api/chat/sessions/abc")).toBeNull();
    expect(voiceRoute("/api/voices")).toBeNull();
    expect(voiceRoute("/help")).toBeNull();
    expect(voiceRoute("/api/%E0%A4%A")).toBeNull();
  });

  test("method, length and size are checked", () => {
    expect(voiceRefusal("status", "GET", null)).toBeNull();
    expect(voiceRefusal("status", "POST", null)).toMatchObject({ status: 405, allow: "GET" });
    expect(voiceRefusal("speak", "POST", null)).toBeNull();
    expect(voiceRefusal("warm", "POST", null)).toBeNull();
    expect(voiceRefusal("warm", "GET", null)).toMatchObject({ status: 405, allow: "POST" });
    expect(voiceRefusal("speak", "GET", null)).toMatchObject({ status: 405, allow: "POST" });
    expect(voiceRefusal("unknown", "POST", "10")).toMatchObject({ status: 404 });

    expect(voiceRefusal("transcribe", "POST", String(MAX_AUDIO_BYTES))).toBeNull();
    expect(voiceRefusal("transcribe", "POST", String(MAX_AUDIO_BYTES + 1))).toMatchObject({
      status: 413,
      error: "audio_too_large",
    });
    expect(voiceRefusal("transcribe", "POST", null)).toMatchObject({ status: 411 });
    expect(voiceRefusal("transcribe", "POST", "-1")).toMatchObject({ status: 411 });
    expect(voiceRefusal("transcribe", "PUT", "10")).toMatchObject({ status: 405, allow: "POST" });
    expect(MAX_AUDIO_BYTES).toBe(5 * 1024 * 1024);
  });
});
