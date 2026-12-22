"use client";

import { cn } from "@/utils";
import type { Caption, ConversationState, TurnTiming } from "./use-voice-conversation";

const TEXT: Record<Exclude<ConversationState, "off">, string> = {
  starting: "Getting ready to listen…",
  listening: "Listening. Speak when you're ready.",
  hearing: "Listening to you…",
  transcribing: "Working out what you said…",
  thinking: "Izwi is thinking…",
  speaking: "Izwi is speaking. Talk to interrupt.",
};

/** A timing as a whole number of milliseconds, or nothing when it was not measured. */
const ms = (value: number | null | undefined) =>
  value === null || value === undefined ? undefined : String(Math.round(value));

const NO_MOTION = "motion-reduce:animate-none";

/** The circle in the middle of the voice view; its look follows the state. */
function Bubble({ state }: { state: ConversationState }) {
  const hearing = state === "hearing";
  const speaking = state === "speaking";
  const waiting = state === "starting" || state === "transcribing" || state === "thinking";
  return (
    <div className="relative flex size-28 items-center justify-center" data-testid="voice-bubble" data-state={state}>
      {hearing &&
        [0, 0.6].map((delay) => (
          <span
            key={delay}
            aria-hidden
            className={cn(
              "absolute inset-2 rounded-full bg-brand-400 animate-[voice-ripple_1.2s_ease-out_infinite]",
              NO_MOTION,
            )}
            style={{ animationDelay: `${delay}s` }}
          />
        ))}
      {waiting && (
        <span
          aria-hidden
          className={cn(
            "absolute inset-0 rounded-full border-4 border-brand-100 border-t-brand-500 animate-spin [animation-duration:1.4s]",
            NO_MOTION,
          )}
        />
      )}
      <div
        aria-hidden
        className={cn(
          "relative flex size-20 items-center justify-center gap-1 rounded-full shadow-theme-xs transition-colors",
          hearing || speaking ? "bg-brand-500" : "bg-brand-400",
          state === "listening" && "animate-[voice-breathe_2.4s_ease-in-out_infinite]",
          hearing && "scale-110",
          NO_MOTION,
        )}
      >
        {[0, 0.15, 0.3, 0.45, 0.6].map((delay, i) => (
          <span
            key={delay}
            className={cn(
              "w-1.5 origin-center rounded-full bg-white/90",
              speaking
                ? "h-9 animate-[voice-bar_0.9s_ease-in-out_infinite]"
                : hearing
                  ? "h-7 animate-[voice-bar_0.5s_ease-in-out_infinite]"
                  : i === 2
                    ? "h-4"
                    : "h-2.5",
              NO_MOTION,
            )}
            style={speaking || hearing ? { animationDelay: `${delay}s` } : undefined}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * Takes the place of the message box while the customer talks to Izwi:
 * the voice bubble, what is happening, a closed caption, and the way back
 * to typing. The last turn's timings are kept on the element's data
 * attributes for a measurement to read; they are not shown.
 */
export function VoiceView({
  state,
  caption,
  timing,
  turns,
  onEnd,
}: {
  state: ConversationState;
  caption: Caption | null;
  timing: TurnTiming | null;
  turns: number;
  onEnd: () => void;
}) {
  if (state === "off") return null;
  return (
    <div
      className="flex flex-col items-center gap-2 border-t border-gray-200 bg-gray-50 px-4 pt-4 pb-3 text-center"
      data-testid="voice-conversation"
      data-state={state}
      data-turns={turns}
      data-timing-turn={timing?.turn}
      data-transcribe-ms={ms(timing?.transcribeMs)}
      data-reply-ms={ms(timing?.replyMs)}
      data-first-speech-fetch-ms={ms(timing?.firstSpeechFetchMs)}
      data-time-to-first-audio-ms={ms(timing?.timeToFirstAudioMs)}
      data-end-of-speech-pause-ms={ms(timing?.endOfSpeechPauseMs)}
    >
      <Bubble state={state} />
      <p className="text-sm font-medium text-gray-700" data-testid="voice-conversation-text">
        {TEXT[state]}
      </p>
      {/* Visual only: the full exchange is in the conversation above, and
          screen readers hear the replies from the chat's announcer. */}
      <p
        aria-hidden
        className="min-h-10 max-w-full text-sm text-gray-600"
        data-testid="voice-caption"
        data-who={caption?.who}
      >
        {caption && (
          <>
            <span className="font-semibold text-gray-800">{caption.who === "you" ? "You: " : "Izwi: "}</span>
            {caption.text}
          </>
        )}
      </p>
      <p className="text-xs text-gray-500">Typing is off while you talk to Izwi.</p>
      <button
        type="button"
        onClick={onEnd}
        className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 shadow-theme-xs hover:bg-gray-50 hover:text-gray-900"
      >
        End voice chat and type
      </button>
    </div>
  );
}
