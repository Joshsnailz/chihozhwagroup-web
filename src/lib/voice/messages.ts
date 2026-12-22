// What the spoken conversation tells the customer when something goes wrong.

import { ApiError } from "@/lib/api/http";

export interface VoiceNotice {
  tone: "error" | "notice";
  text: string;
}

export const TYPE_INSTEAD = "You can type your message instead.";
export const NOTHING_HEARD = "We didn't catch that. Please say it again.";

export const VOICE_UNAVAILABLE = `Voice isn't available right now. ${TYPE_INSTEAD}`;

/**
 * How far short of the API's longest recording an utterance has to be. The
 * API measures the decoded audio and refuses anything over its limit; the
 * margin keeps an utterance close to the limit from being lost to rounding.
 */
export const UTTERANCE_MARGIN_SECONDS = 1;

/** The longest utterance sent, in seconds, for an API limit of `maxSeconds`. */
export function utteranceLimit(maxSeconds: number) {
  return Math.max(1, maxSeconds - UTTERANCE_MARGIN_SECONDS);
}

/** Why the microphone could not be opened. The voice view has ended, so typing works. */
export function microphoneError(error: unknown) {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") {
    return `The microphone is blocked for this page. You can allow it in your browser's settings. ${TYPE_INSTEAD}`;
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") {
    return `No microphone was found. ${TYPE_INSTEAD}`;
  }
  return `The microphone could not be started. ${TYPE_INSTEAD}`;
}

/** The API's `error` code, when it sent one. */
function errorCode(error: unknown) {
  const body = error instanceof ApiError ? error.body : null;
  const code = body && typeof body === "object" ? (body as { error?: unknown }).error : null;
  return typeof code === "string" ? code : "";
}

/** Why what the customer said could not be turned into text. */
export function transcribeError(error: unknown) {
  const status = error instanceof ApiError ? error.status : 0;
  if (status === 404) return "This conversation has ended. Please start a new one.";
  if (status === 413) {
    return errorCode(error) === "audio_too_large"
      ? "That was too much to send in one go. Please say it in shorter parts."
      : "That was too long to send in one go. Please say it in shorter parts.";
  }
  if (status === 422) return "We couldn't make that out. Please say it again.";
  if (status === 429) return "Voice is busy just now. Please say it again in a moment.";
  if (status === 503) return VOICE_UNAVAILABLE;
  // A timeout, a failure (500), or no answer at all.
  return "We couldn't turn that into text just now. Please say it again.";
}
