import { ApiError, apiFetch } from "./http";
import type { Transcript, VoiceStatus } from "./types";

const sessions = "/api/chat/sessions";

export function getVoiceStatus(signal?: AbortSignal) {
  return apiFetch<VoiceStatus>("/api/voice", { cache: "no-store", signal });
}

/**
 * Asks the API to start its speech-to-text engine, so that the first thing
 * the customer says is not kept waiting for it to load. Sent once when the
 * chat opens with speech-to-text available. Any failure is ignored: an older
 * back end without the route answers 404, and the voice chat still works,
 * only the first turn is slower.
 */
export async function warmVoice(signal?: AbortSignal) {
  try {
    await fetch("/api/voice/warm", { method: "POST", credentials: "same-origin", cache: "no-store", signal });
  } catch {
    // Nothing to tell the customer.
  }
}

/**
 * Sends a recording to be turned into text. The body is the recording
 * itself, with its own content type. Nothing is sent to the assistant from
 * here: the voice view sends the text as the customer's message itself.
 */
export function transcribe(sessionId: string, recording: Blob, signal?: AbortSignal) {
  return apiFetch<Transcript>(
    `${sessions}/${encodeURIComponent(sessionId)}/voice/transcribe`,
    {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": recording.type || "audio/webm" },
      body: recording,
      signal,
    },
  );
}

/** Asks for `text` as speech. Resolves with a WAV file. */
export async function speak(sessionId: string, text: string, signal?: AbortSignal) {
  const response = await fetch(
    `${sessions}/${encodeURIComponent(sessionId)}/voice/speak`,
    {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: { "Content-Type": "application/json", Accept: "audio/wav" },
      body: JSON.stringify({ text }),
      signal,
    },
  );
  const type = response.headers.get("Content-Type") ?? "";
  if (!response.ok || !type.startsWith("audio/")) {
    throw new ApiError(response.status, `The reply could not be read aloud (${response.status}).`);
  }
  return response.blob();
}
