// A stand-in for the API's voice routes. It follows their shapes, status
// codes and error codes. Nothing is recognised or spoken: every recording
// gets the same words back, and speech is silence of about the length the
// words take.

import type { Transcript, VoiceStatus } from "@/lib/api/types";
import {
  DEFAULT_MAX_AUDIO_SECONDS,
  DEFAULT_MAX_SPEAK_CHARACTERS,
  MAX_AUDIO_BYTES,
} from "@/lib/voice/limits";
import { hasWords } from "@/lib/voice/speech-text";
import { silentWav } from "@/lib/voice/wav";
import { getMockSession } from "./chat";

/**
 * A cookie that sets how the mock behaves, so a test or a demonstration can
 * see each state of the chat:
 *   off          voice is not set up: the status says so, the routes answer 503
 *   listen-only  speech to text works, text to speech does not
 *   speak-only   text to speech works, speech to text does not
 *   silent       a recording comes back with no words (nothing was heard)
 *   slow         the words take three seconds to come back
 *   too-long     every recording is refused as longer than the limit (413)
 *   busy         the status says voice works, but both routes answer 429 (voice_busy)
 *   down         the status says voice works, but both routes answer 503
 */
export const MOCK_VOICE_COOKIE = "cg_mock_voice";
const MODES = [
  "off",
  "listen-only",
  "speak-only",
  "silent",
  "slow",
  "too-long",
  "busy",
  "down",
] as const;
export type MockVoiceMode = "on" | (typeof MODES)[number];

export function mockVoiceMode(value: string | undefined): MockVoiceMode {
  return MODES.find((mode) => mode === value) ?? "on";
}

/** What every recording is heard as. */
export const MOCK_TRANSCRIPT = "How does roaming work abroad?";
export const MOCK_SLOW_MS = 3000;

export function mockVoiceStatus(mode: MockVoiceMode): VoiceStatus {
  const listens = mode !== "off" && mode !== "speak-only";
  const speaks = mode !== "off" && mode !== "listen-only";
  return {
    // True only when both halves work.
    available: listens && speaks,
    speech_to_text: listens,
    text_to_speech: speaks,
    max_audio_seconds: DEFAULT_MAX_AUDIO_SECONDS,
    max_speak_characters: DEFAULT_MAX_SPEAK_CHARACTERS,
  };
}

type Refused = 404 | 413 | 422 | 429 | 500 | 503;
type Result<T> =
  | { status: 200; body: T }
  | { status: Refused; body: { error: string; message: string } };

const refuse = (status: Refused, error: string, message: string) => ({
  status,
  body: { error, message },
});

const UNKNOWN_SESSION = () =>
  refuse(404, "session_not_found", "There is no such chat.");
const NOT_SET_UP = () =>
  refuse(503, "voice_not_set_up", "Voice is not set up on this server.");
const BUSY = () =>
  refuse(429, "voice_busy", "Voice is busy. Try again in a moment.");

/** Content types a recording may come as. */
export function audioType(contentType: string | null) {
  const type = (contentType ?? "").split(";")[0].trim().toLowerCase();
  return (
    type.startsWith("audio/") ||
    type === "video/webm" ||
    type === "video/mp4" ||
    type === "application/ogg"
  );
}

/** True when the bytes start as a WebM, MP4, Ogg, WAV, FLAC or MP3 file does. */
export function looksLikeAudio(bytes: Uint8Array) {
  const starts = (at: number, ...codes: number[]) =>
    codes.every((code, i) => bytes[at + i] === code);
  return (
    starts(0, 0x1a, 0x45, 0xdf, 0xa3) || // WebM
    starts(4, 0x66, 0x74, 0x79, 0x70) || // MP4: "ftyp"
    starts(0, 0x4f, 0x67, 0x67, 0x53) || // "OggS"
    starts(0, 0x52, 0x49, 0x46, 0x46) || // "RIFF"
    starts(0, 0x66, 0x4c, 0x61, 0x43) || // "fLaC"
    starts(0, 0x49, 0x44, 0x33) || // "ID3"
    (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) // MP3 frame
  );
}

export function mockTranscribe(
  mode: MockVoiceMode,
  sessionId: string,
  contentType: string | null,
  recording: Uint8Array,
): Result<Transcript> {
  if (!getMockSession(sessionId)) return UNKNOWN_SESSION();
  if (mode === "off" || mode === "speak-only" || mode === "down")
    return NOT_SET_UP();
  if (recording.byteLength > MAX_AUDIO_BYTES) {
    return refuse(
      413,
      "audio_too_large",
      "The recording is larger than 5 MiB.",
    );
  }
  if (!audioType(contentType)) {
    return refuse(422, "not_audio", "The recording was not sent as audio.");
  }
  if (!looksLikeAudio(recording)) {
    return refuse(422, "audio_unreadable", "The recording could not be read.");
  }
  if (mode === "busy") return BUSY();
  if (mode === "too-long") {
    return refuse(
      413,
      "audio_too_long",
      `The recording is longer than ${DEFAULT_MAX_AUDIO_SECONDS} seconds.`,
    );
  }
  return {
    status: 200,
    body: { text: mode === "silent" ? "" : MOCK_TRANSCRIPT, seconds: 0.4 },
  };
}

/** Silence for as long as the words would take at a brisk reading pace. */
export function mockSpeechSeconds(text: string) {
  return Math.min(6, Math.max(0.4, text.length * 0.04));
}

export function mockSpeak(
  mode: MockVoiceMode,
  sessionId: string,
  text: unknown,
): Result<Uint8Array<ArrayBuffer>> {
  if (!getMockSession(sessionId)) return UNKNOWN_SESSION();
  if (mode === "off" || mode === "listen-only" || mode === "down")
    return NOT_SET_UP();
  if (
    typeof text !== "string" ||
    text.length === 0 ||
    text.length > DEFAULT_MAX_SPEAK_CHARACTERS
  ) {
    return refuse(
      422,
      "invalid_request",
      `Send between 1 and ${DEFAULT_MAX_SPEAK_CHARACTERS} characters of text.`,
    );
  }
  // Whitespace and marks survive the length check and still have nothing to speak.
  if (!hasWords(text))
    return refuse(422, "no_text", "There is nothing in the text to speak.");
  if (mode === "busy") return BUSY();
  return { status: 200, body: silentWav(mockSpeechSeconds(text)) };
}
