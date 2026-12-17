"use client";

import { ApiError } from "@/lib/api/http";
import { transcribe } from "@/lib/api/voice";
import { MAX_AUDIO_BYTES } from "@/lib/voice/limits";
import { useCallback, useEffect, useRef, useState } from "react";

export type VoiceInputState = "idle" | "starting" | "recording" | "transcribing";

export interface VoiceNotice {
  tone: "error" | "notice";
  text: string;
}

const TYPE_INSTEAD = "You can type your message instead.";

/**
 * How far short of the API's longest recording the app stops one by itself.
 * The API refuses anything over its limit, measured from the decoded audio,
 * so a recording stopped on the limit would be lost. The margin covers the
 * clock below, which looks every 200 ms; Chrome running a background tab's
 * timers only once a second; and the recorder's last piece of audio, which
 * ends after the moment `stop()` is called. Those add up to under 1.5 s.
 */
export const RECORDING_MARGIN_SECONDS = 2;

/** The longest recording the app makes, in whole seconds, for an API limit of `maxSeconds`. */
export function recordingLimit(maxSeconds: number) {
  return Math.max(1, Math.floor(maxSeconds - RECORDING_MARGIN_SECONDS));
}
const NOTHING_HEARD = "We didn't hear anything. Please try again, or type your message.";

/** True when this browser can record from a microphone. */
export function canRecord() {
  return (
    typeof window !== "undefined" &&
    typeof window.MediaRecorder !== "undefined" &&
    typeof navigator.mediaDevices?.getUserMedia === "function"
  );
}

/** The first recording format this browser offers, most widely read first. */
function recordingType() {
  return ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"].find(
    (type) => MediaRecorder.isTypeSupported(type),
  );
}

function microphoneError(error: unknown) {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") {
    return `The microphone is blocked for this page. You can allow it in your browser's settings. ${TYPE_INSTEAD}`;
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") {
    return `No microphone was found. ${TYPE_INSTEAD}`;
  }
  return `The microphone could not be started. ${TYPE_INSTEAD}`;
}

const TOO_LARGE = "That recording was too large to send. Please try a shorter one, or type your message.";

/** The API's `error` code, when it sent one. */
function errorCode(error: unknown) {
  const body = error instanceof ApiError ? error.body : null;
  const code = body && typeof body === "object" ? (body as { error?: unknown }).error : null;
  return typeof code === "string" ? code : "";
}

function transcribeError(error: unknown) {
  const status = error instanceof ApiError ? error.status : 0;
  if (status === 404) return "This conversation has ended. Please start a new one.";
  if (status === 413) {
    return errorCode(error) === "audio_too_large"
      ? TOO_LARGE
      : "That recording was too long. Please try a shorter one, or type your message.";
  }
  if (status === 422) return "We couldn't make out that recording. Please try again, or type your message.";
  if (status === 429) return "Voice is busy just now. Please try again in a moment, or type your message.";
  if (status === 503) return `Voice isn't available right now. ${TYPE_INSTEAD}`;
  // A timeout, a failure (500), or no answer at all.
  return "We couldn't turn that recording into text just now. Please try again, or type your message.";
}

/** One press of the microphone button, from asking for the microphone to the text. */
interface Take {
  stream: MediaStream | null;
  recorder: MediaRecorder | null;
  timer: ReturnType<typeof setInterval> | null;
  upload: AbortController | null;
  cancelled: boolean;
}

/** Stops the clock and lets the microphone go. */
function release(take: Take) {
  if (take.timer !== null) clearInterval(take.timer);
  take.timer = null;
  take.stream?.getTracks().forEach((track) => track.stop());
  take.stream = null;
}

/**
 * Records a spoken message and has it turned into text.
 *
 * The text is handed to `onTranscript` for the message box; it is never
 * sent as a message from here. The microphone is let go as soon as a
 * recording stops or is cancelled, and when the chat closes. While
 * `available` is false nothing can be started, and anything under way is
 * thrown away, because there is then no button on the screen to stop it.
 */
export function useVoiceInput({
  available,
  sessionId,
  maxSeconds,
  onTranscript,
  onStart,
  onUnavailable,
}: {
  /** False while the chat shows no voice controls. */
  available: boolean;
  sessionId: string | null;
  /** The API's longest recording, in seconds. */
  maxSeconds: number;
  onTranscript: (text: string) => void;
  /** Called as a recording is asked for, before the microphone opens. */
  onStart?: () => void;
  /** The API said voice is not set up (503). */
  onUnavailable?: () => void;
}) {
  const [state, setState] = useState<VoiceInputState>("idle");
  /** Whole seconds spent recording, then whole seconds spent waiting for the text. */
  const [seconds, setSeconds] = useState(0);
  const [notice, setNotice] = useState<VoiceNotice | null>(null);
  /** True from a transcript landing in the message box until the next step. */
  const [heard, setHeard] = useState(false);
  const limit = recordingLimit(maxSeconds);

  const takeRef = useRef<Take | null>(null);
  const handlers = useRef({ onTranscript, onStart, onUnavailable });
  useEffect(() => {
    handlers.current = { onTranscript, onStart, onUnavailable };
  }, [onTranscript, onStart, onUnavailable]);

  const end = useCallback((take: Take, result?: VoiceNotice) => {
    release(take);
    if (takeRef.current !== take) return;
    takeRef.current = null;
    setState("idle");
    if (result) setNotice(result);
  }, []);

  const send = useCallback(
    async (take: Take, session: string, recording: Blob) => {
      if (recording.size === 0) return end(take, { tone: "notice", text: NOTHING_HEARD });
      if (recording.size > MAX_AUDIO_BYTES) return end(take, { tone: "error", text: TOO_LARGE });
      take.upload = new AbortController();
      // The text can take a good many seconds to come back. The request is
      // not timed out here: the seconds are shown, and Cancel ends the wait.
      const sentAt = performance.now();
      setSeconds(0);
      take.timer = setInterval(() => {
        setSeconds(Math.floor((performance.now() - sentAt) / 1000));
      }, 200);
      try {
        const result = await transcribe(session, recording, take.upload.signal);
        if (take.cancelled) return;
        const text = (result.text ?? "").trim();
        if (!text) return end(take, { tone: "notice", text: NOTHING_HEARD });
        handlers.current.onTranscript(text);
        setHeard(true);
        end(take);
      } catch (error) {
        if (take.cancelled) return;
        end(take, { tone: "error", text: transcribeError(error) });
        if (error instanceof ApiError && error.status === 503) handlers.current.onUnavailable?.();
      }
    },
    [end],
  );

  /** Ends the recording and sends it to be turned into text. */
  const stop = useCallback(() => {
    const take = takeRef.current;
    if (!take?.recorder || take.recorder.state === "inactive") return;
    if (take.timer !== null) clearInterval(take.timer);
    take.timer = null;
    setSeconds(0);
    setState("transcribing");
    // The recorder's "stop" event lets the microphone go and sends the recording.
    take.recorder.stop();
  }, []);

  /** Throws the recording away, at any point before its text has arrived. */
  const cancel = useCallback(() => {
    const take = takeRef.current;
    if (!take) return;
    take.cancelled = true;
    take.upload?.abort();
    if (take.recorder && take.recorder.state !== "inactive") take.recorder.stop();
    end(take);
  }, [end]);

  const start = useCallback(async () => {
    if (takeRef.current || !available || !sessionId || !canRecord()) return;
    const take: Take = { stream: null, recorder: null, timer: null, upload: null, cancelled: false };
    takeRef.current = take;
    setNotice(null);
    setHeard(false);
    setSeconds(0);
    setState("starting");
    handlers.current.onStart?.();

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (error) {
      if (!take.cancelled) end(take, { tone: "error", text: microphoneError(error) });
      return;
    }
    if (take.cancelled) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    take.stream = stream;

    let recorder: MediaRecorder;
    try {
      const mimeType = recordingType();
      recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    } catch {
      end(take, { tone: "error", text: `This browser could not start a recording. ${TYPE_INSTEAD}` });
      return;
    }
    take.recorder = recorder;

    const pieces: Blob[] = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) pieces.push(event.data);
    };
    recorder.onerror = () => {
      if (take.cancelled) return;
      take.cancelled = true;
      end(take, { tone: "error", text: `The recording stopped unexpectedly. ${TYPE_INSTEAD}` });
    };
    recorder.onstop = () => {
      release(take);
      if (take.cancelled) return;
      setSeconds(0);
      setState("transcribing");
      const type = recorder.mimeType || pieces[0]?.type || "audio/webm";
      void send(take, sessionId, new Blob(pieces, { type }));
    };

    const startedAt = performance.now();
    recorder.start();
    setState("recording");
    take.timer = setInterval(() => {
      const elapsed = (performance.now() - startedAt) / 1000;
      setSeconds(Math.min(limit, Math.floor(elapsed)));
      if (elapsed >= limit) stop();
    }, 200);
  }, [available, sessionId, limit, end, send, stop]);

  /** Clears the message and the "your words are in the box" state. */
  const dismiss = useCallback(() => {
    setNotice(null);
    setHeard(false);
  }, []);

  // A recording belongs to one conversation and to the open chat: a new
  // conversation or closing the chat throws it away and frees the microphone.
  useEffect(() => cancel, [sessionId, cancel]);

  // The controls were taken away (voice was found not to be set up, or the
  // conversation stopped taking messages): nothing may go on recording.
  useEffect(() => {
    if (!available) cancel();
  }, [available, cancel]);

  return { state, seconds, limit, notice, heard, start, stop, cancel, dismiss };
}

export type VoiceInput = ReturnType<typeof useVoiceInput>;
