"use client";

import { ApiError } from "@/lib/api/http";
import { transcribe } from "@/lib/api/voice";
import {
  DETECTOR_SAMPLE_RATE,
  END_OF_SPEECH_PAUSE_MS,
  type SpeechDetector,
  speechDetector,
} from "@/lib/voice/speech-detector";
import { encodeWav } from "@/lib/voice/wav";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ChatMessage } from "./use-chat";
import {
  NOTHING_HEARD,
  VOICE_UNAVAILABLE,
  type VoiceNotice,
  microphoneError,
  transcribeError,
  utteranceLimit,
} from "@/lib/voice/messages";

/** What the spoken conversation is doing, apart from the chat and the reading. */
export type ConversationStep = "off" | "starting" | "listening" | "hearing" | "transcribing";

/** What the customer is shown: the step, or what the chat and the reading are doing. */
export type ConversationState =
  | ConversationStep
  | "thinking"
  | "speaking";

/** The order of precedence: what the customer is doing first, then Izwi. */
export function conversationState(
  step: ConversationStep,
  thinking: boolean,
  speaking: boolean,
): ConversationState {
  if (step === "off" || step === "starting" || step === "hearing" || step === "transcribing") {
    return step;
  }
  if (thinking) return "thinking";
  if (speaking) return "speaking";
  return "listening";
}

/**
 * The timings of one spoken turn, in milliseconds, from the moment the
 * detector said the speech had ended. Filled in as the turn goes on; a part
 * that never happened (nothing was read aloud, or the customer spoke over the
 * reply first) stays null.
 */
export interface TurnTiming {
  /** A count of spoken turns in this conversation, from 1. */
  turn: number;
  /** Turning the utterance into text. */
  transcribeMs: number | null;
  /** From sending the text to the whole reply arriving. */
  replyMs: number | null;
  /** Fetching the speech for the reply's first sentence. */
  firstSpeechFetchMs: number | null;
  /** From the end of speech to the first sentence of the reply starting to play. */
  timeToFirstAudioMs: number | null;
  /** The pause the detector waited for before calling it the end; not in the figures above. */
  endOfSpeechPauseMs: number;
}

interface Turn extends TurnTiming {
  endedAt: number;
  sentAt: number | null;
  /** True once the chat has been seen working on the message. */
  sawBusy: boolean;
  /** The reply the timing follows: the agent message added when the text was sent. */
  replyId: string | null;
}

/** Turned on by `localStorage.cg_voice_debug = "1"`: each turn's timings go to the console. */
const DEBUG_KEY = "cg_voice_debug";

function debugOn() {
  try {
    return localStorage.getItem(DEBUG_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * The closed caption under the voice bubble: the customer's words once
 * transcribed, or the sentence Izwi is speaking. Shown only; never stored.
 */
export interface Caption {
  who: "you" | "izwi";
  text: string;
}

const STILL_THINKING = "Izwi is still working on a reply. Please wait for it, then speak.";
const TOO_LONG = "That was too long to send in one go. Please say it in shorter parts.";
const LATE = "We heard you while Izwi was still answering, so that wasn't sent. Please say it again.";
const NOT_READY = "We couldn't start listening. You can type your message instead.";

/**
 * The spoken conversation with Izwi, hands free.
 *
 * While it is on, the detector listens all the time. When the customer
 * stops speaking, what they said is turned into text and sent as a message,
 * and the reply is read aloud (the caller forces reading on). Speaking over a
 * reply stops it at once. Speech that begins while a reply is being worked
 * out, or while the last utterance is still being turned into text, is not
 * sent, and a note says so; a reply that arrives meanwhile waits for the
 * speech to end and is then read. The
 * microphone is let go when the mode ends, when the conversation changes,
 * when the chat closes and when voice is found not to be available.
 */
export function useVoiceConversation({
  available,
  sessionId,
  busy,
  messages,
  maxSeconds,
  send,
  stopReading,
  holdReading,
  onUnavailable,
}: {
  /** False while the chat cannot take a spoken message. */
  available: boolean;
  sessionId: string | null;
  /** The chat is working out a reply. */
  busy: boolean;
  messages: ChatMessage[];
  /** The API's longest recording, in seconds. */
  maxSeconds: number;
  /** Sends the words as the customer's message. */
  send: (text: string) => void;
  /** Stops the reply being read, and what was waiting to be read. */
  stopReading: () => void;
  /** Keeps a reply from starting to be read while the customer talks. */
  holdReading: (on: boolean) => void;
  /** The API said voice is not set up (503). */
  onUnavailable: () => void;
}) {
  const [step, setStep] = useState<ConversationStep>("off");
  const [notice, setNotice] = useState<VoiceNotice | null>(null);
  const [timing, setTiming] = useState<TurnTiming | null>(null);
  const [turns, setTurns] = useState(0);
  const [caption, setCaption] = useState<Caption | null>(null);

  const detectorRef = useRef<SpeechDetector | null>(null);
  /** Changes each time the mode starts or ends, so late answers know they are stale. */
  const runRef = useRef(0);
  const stepRef = useRef(step);
  const busyRef = useRef(busy);
  const uploadRef = useRef<AbortController | null>(null);
  const turnRef = useRef<Turn | null>(null);
  /** A reply is being read: speech now is barge-in. */
  const readingRef = useRef(false);
  /** The current speech began while Izwi was working: it is not sent, and the reply waits for it. */
  const tooSoonRef = useRef(false);
  const countRef = useRef(0);
  const props = useRef({ sessionId, send, stopReading, holdReading, onUnavailable, maxSeconds });
  useEffect(() => {
    props.current = { sessionId, send, stopReading, holdReading, onUnavailable, maxSeconds };
  }, [sessionId, send, stopReading, holdReading, onUnavailable, maxSeconds]);
  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);

  const go = useCallback((next: ConversationStep) => {
    stepRef.current = next;
    setStep(next);
  }, []);

  const publish = useCallback((turn: Turn) => {
    const { turn: n, transcribeMs, replyMs, firstSpeechFetchMs, timeToFirstAudioMs, endOfSpeechPauseMs } =
      turn;
    const shown = { turn: n, transcribeMs, replyMs, firstSpeechFetchMs, timeToFirstAudioMs, endOfSpeechPauseMs };
    setTiming(shown);
    if (debugOn()) console.info("[voice] turn timing", shown);
  }, []);

  /** Ends the mode: the microphone goes, and so does anything under way. */
  const end = useCallback(() => {
    runRef.current += 1;
    tooSoonRef.current = false;
    readingRef.current = false;
    setCaption(null);
    uploadRef.current?.abort();
    uploadRef.current = null;
    turnRef.current = null;
    const detector = detectorRef.current;
    detectorRef.current = null;
    if (detector) void detector.close();
    if (stepRef.current !== "off") props.current.stopReading();
    props.current.holdReading(false);
    go("off");
  }, [go]);

  const heard = useCallback(
    async (run: number, audio: Float32Array) => {
      const session = props.current.sessionId;
      if (runRef.current !== run || !session) return;
      if (tooSoonRef.current) {
        tooSoonRef.current = false;
        const working = busyRef.current || stepRef.current === "transcribing";
        setNotice({ tone: "notice", text: working ? STILL_THINKING : LATE });
        props.current.holdReading(false);
        return;
      }
      if (stepRef.current !== "hearing" && stepRef.current !== "listening") {
        // Still turning the last utterance into text.
        setNotice({ tone: "notice", text: STILL_THINKING });
        return;
      }
      if (busyRef.current) {
        go("listening");
        setNotice({ tone: "notice", text: STILL_THINKING });
        return;
      }
      const endedAt = performance.now();
      if (audio.length / DETECTOR_SAMPLE_RATE > utteranceLimit(props.current.maxSeconds)) {
        go("listening");
        setNotice({ tone: "notice", text: TOO_LONG });
        return;
      }
      countRef.current += 1;
      const turn: Turn = {
        turn: countRef.current,
        transcribeMs: null,
        replyMs: null,
        firstSpeechFetchMs: null,
        timeToFirstAudioMs: null,
        endOfSpeechPauseMs: END_OF_SPEECH_PAUSE_MS,
        endedAt,
        sentAt: null,
        sawBusy: false,
        replyId: null,
      };
      turnRef.current = turn;
      setTurns(turn.turn);
      setNotice(null);
      go("transcribing");

      const upload = new AbortController();
      uploadRef.current = upload;
      const recording = new Blob([encodeWav(audio, DETECTOR_SAMPLE_RATE)], { type: "audio/wav" });
      try {
        const result = await transcribe(session, recording, upload.signal);
        if (runRef.current !== run) return;
        turn.transcribeMs = performance.now() - endedAt;
        const text = (result.text ?? "").trim();
        go("listening");
        if (!text) {
          turnRef.current = null;
          setNotice({ tone: "notice", text: NOTHING_HEARD });
          return;
        }
        if (busyRef.current) {
          // The chat started on another message (typing is off in the
          // voice view, but "Try again" on a failed turn still sends) while
          // this was being turned into text: it is not sent on top of it.
          publish(turn);
          turnRef.current = null;
          setNotice({ tone: "notice", text: LATE });
          return;
        }
        turn.sentAt = performance.now();
        publish(turn);
        setCaption({ who: "you", text });
        props.current.send(text);
      } catch (error) {
        if (runRef.current !== run) return;
        turnRef.current = null;
        if (error instanceof ApiError && error.status === 503) {
          setNotice({ tone: "error", text: transcribeError(error) });
          props.current.onUnavailable();
          end();
          return;
        }
        go("listening");
        setNotice({ tone: "error", text: transcribeError(error) });
      } finally {
        if (uploadRef.current === upload) uploadRef.current = null;
      }
    },
    [end, go, publish],
  );

  const start = useCallback(async () => {
    if (stepRef.current !== "off" || !available || !props.current.sessionId) return;
    const run = ++runRef.current;
    setNotice(null);
    setTiming(null);
    go("starting");
    let detector: SpeechDetector;
    try {
      detector = await speechDetector()({
        onSpeechStart: () => {
          if (runRef.current !== run) return;
          const working = busyRef.current || stepRef.current === "transcribing";
          if (working && !readingRef.current) {
            // Nothing to interrupt yet: the reply is kept, and waits for them.
            tooSoonRef.current = true;
            props.current.holdReading(true);
            return;
          }
          // Barge-in: the customer is talking, so Izwi stops.
          props.current.stopReading();
          if (stepRef.current === "listening" && !busyRef.current) go("hearing");
        },
        onSpeechEnd: (audio) => void heard(run, audio),
      });
    } catch (error) {
      if (runRef.current !== run) return;
      const name = error instanceof DOMException ? error.name : "";
      setNotice({ tone: "error", text: name ? microphoneError(error) : NOT_READY });
      go("off");
      return;
    }
    if (runRef.current !== run) {
      // Ended while the microphone was opening.
      void detector.close();
      return;
    }
    detectorRef.current = detector;
    go("listening");
  }, [available, go, heard]);

  /** Call when a sentence of a reply starts to play. */
  const onPlaying = useCallback(
    (messageId: string, index: number, fetchMs: number | null, text: string) => {
      readingRef.current = true;
      if (stepRef.current !== "off") setCaption({ who: "izwi", text });
      const turn = turnRef.current;
      if (!turn || turn.replyId !== messageId || index !== 0) return;
      if (turn.timeToFirstAudioMs !== null) return;
      turn.firstSpeechFetchMs = fetchMs;
      turn.timeToFirstAudioMs = performance.now() - turn.endedAt;
      publish(turn);
    },
    [publish],
  );

  // The reply to a spoken message: which it is (the agent message the send
  // added) and when it was complete. A reply that streams in may start to be
  // read before it is complete, so either can come first.
  useEffect(() => {
    const turn = turnRef.current;
    if (!turn || turn.sentAt === null || turn.replyMs !== null) return;
    if (busy) {
      if (!turn.sawBusy) {
        turn.sawBusy = true;
        turn.replyId = [...messages].reverse().find((m) => m.role === "agent")?.id ?? null;
      }
      return;
    }
    if (!turn.sawBusy) return;
    turn.replyMs = performance.now() - turn.sentAt;
    const reply = messages.find((m) => m.id === turn.replyId);
    if (!reply || reply.failed) turn.replyId = null;
    publish(turn);
  }, [busy, messages, publish]);

  // Voice was taken away, the conversation changed, or the chat closed: the
  // microphone (outside React) is let go, and the step follows it.
  const endRef = useRef(end);
  useEffect(() => {
    endRef.current = end;
  }, [end]);
  useEffect(() => {
    if (!available) endRef.current();
  }, [available]);
  useEffect(() => () => endRef.current(), [sessionId]);

  /** Call when the reading starts or stops: the detector is stricter while Izwi speaks. */
  const readingChanged = useCallback((speaking: boolean) => {
    if (!speaking) readingRef.current = false;
    detectorRef.current?.setStrict?.(speaking);
  }, []);

  /** Call when a reply cannot be spoken because voice is not set up (503). */
  const unavailable = useCallback(() => {
    setNotice({ tone: "error", text: VOICE_UNAVAILABLE });
    props.current.onUnavailable();
    end();
  }, [end]);

  /** The customer's own "End": also clears any message shown. */
  const stop = useCallback(() => {
    setNotice(null);
    end();
  }, [end]);

  return {
    step,
    on: step !== "off",
    notice,
    timing,
    turns,
    caption,
    start,
    end: stop,
    onPlaying,
    readingChanged,
    unavailable,
  };
}

export type VoiceConversation = ReturnType<typeof useVoiceConversation>;
