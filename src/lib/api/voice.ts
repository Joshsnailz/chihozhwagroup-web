import { ApiError, apiFetch } from "./http";
import type { Transcript, VoiceStatus } from "./types";

const sessions = "/api/chat/sessions";

export function getVoiceStatus(signal?: AbortSignal) {
  return apiFetch<VoiceStatus>("/api/voice", { cache: "no-store", signal });
}

/**
 * Sends a recording to be turned into text. The body is the recording
 * itself, with its own content type. Nothing is sent to the assistant: the
 * customer reads the text and sends it as a message.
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
