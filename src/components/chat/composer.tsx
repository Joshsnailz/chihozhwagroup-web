"use client";

import { MicrophoneIcon, SendIcon, StopIcon } from "@/icons";
import { LoaderCircleIcon } from "@/icons/loader-circle";
import { cn } from "@/utils";
import { useLayoutEffect, useRef, type KeyboardEvent } from "react";
import type { VoiceInputState } from "./use-voice-input";

export const MAX_LENGTH = 2000;

/** What the microphone button needs; left out when voice is not available. */
export interface ComposerVoice {
  state: VoiceInputState;
  /** Seconds spent recording or, while transcribing, waiting for the text. */
  seconds: number;
  /** The longest the recording is let run, a little short of the API's limit. */
  maxSeconds: number;
  onStart: () => void;
  onStop: () => void;
  onCancel: () => void;
}

export function Composer({
  disabled,
  value,
  onValueChange,
  onSend,
  inputRef,
  voice,
}: {
  disabled: boolean;
  value: string;
  onValueChange: (text: string) => void;
  onSend: (text: string) => void;
  inputRef?: React.RefObject<HTMLTextAreaElement | null>;
  voice?: ComposerVoice;
}) {
  const ownRef = useRef<HTMLTextAreaElement>(null);
  const ref = inputRef ?? ownRef;
  const microphoneRef = useRef<HTMLButtonElement>(null);

  // Grow with the text up to about five lines.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [value, ref]);

  const submit = () => {
    if (disabled || !value.trim()) return;
    onSend(value);
    onValueChange("");
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  };

  const canSend = !disabled && value.trim().length > 0;
  const recording = voice?.state === "recording";
  // Asking for the microphone, or waiting for the text.
  const waiting = voice?.state === "starting" || voice?.state === "transcribing";

  return (
    <form
      className="border-t border-gray-200 bg-white p-3"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      {voice && voice.state !== "idle" && (
        <RecordingBar
          voice={voice}
          onCancel={() => {
            voice.onCancel();
            // The bar goes away; keep the keyboard's place in the chat.
            microphoneRef.current?.focus();
          }}
        />
      )}
      <div className="flex items-end gap-2">
        <label htmlFor="chat-input" className="sr-only">
          Type your message
        </label>
        <textarea
          id="chat-input"
          ref={ref}
          rows={1}
          value={value}
          maxLength={MAX_LENGTH}
          onChange={(event) => onValueChange(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Type your message…"
          aria-describedby="chat-input-hint"
          className="max-h-32 min-h-11 flex-1 resize-none rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-sm text-gray-800 outline-hidden placeholder:text-gray-400 focus:border-brand-300 focus:ring-3 focus:ring-brand-500/20"
        />
        <span id="chat-input-hint" className="sr-only">
          Press Enter to send, Shift and Enter for a new line.
        </span>
        {voice && (
          <button
            ref={microphoneRef}
            type="button"
            aria-label="Record a voice message"
            aria-pressed={recording}
            aria-disabled={waiting || undefined}
            title={recording ? "Stop recording" : "Record a voice message"}
            onClick={() => {
              if (waiting) return;
              if (recording) voice.onStop();
              else voice.onStart();
            }}
            data-testid="voice-button"
            className={cn(
              "inline-flex size-11 shrink-0 items-center justify-center rounded-xl transition-colors",
              recording
                ? "bg-red-500 text-white hover:bg-red-600"
                : "bg-gray-100 text-gray-600 hover:bg-gray-200 hover:text-gray-800",
              waiting && "cursor-default opacity-60 hover:bg-gray-100 hover:text-gray-600",
            )}
          >
            {recording ? <StopIcon className="size-5" /> : <MicrophoneIcon className="size-5" />}
          </button>
        )}
        <button
          type="submit"
          disabled={!canSend}
          aria-label="Send message"
          className={cn(
            "inline-flex size-11 shrink-0 items-center justify-center rounded-xl transition-colors",
            canSend
              ? "bg-brand-500 text-white hover:bg-brand-600"
              : "bg-gray-100 text-gray-400",
          )}
        >
          <SendIcon className="size-5" />
        </button>
      </div>
    </form>
  );
}

function clock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** Shown above the message box from the press of the microphone button until the text arrives. */
function RecordingBar({ voice, onCancel }: { voice: ComposerVoice; onCancel: () => void }) {
  const recording = voice.state === "recording";
  return (
    <div
      className="mb-2 flex items-center gap-2.5 rounded-xl bg-gray-100 py-1.5 ps-3.5 pe-1.5 text-sm text-gray-700"
      data-testid="voice-bar"
      data-state={voice.state}
    >
      {recording ? (
        <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-red-500 motion-safe:animate-pulse" />
      ) : (
        <LoaderCircleIcon aria-hidden className="size-4 shrink-0 animate-spin text-gray-500 motion-reduce:animate-none" />
      )}
      <p className="min-w-0 flex-1">
        {recording && (
          <>
            Recording <span className="tabular-nums">{clock(voice.seconds)}</span>
            <span className="text-gray-500"> of {clock(voice.maxSeconds)}</span>
          </>
        )}
        {voice.state === "transcribing" && (
          <>
            Transcribing… <span className="tabular-nums">{clock(voice.seconds)}</span>
            {voice.seconds >= 5 && <span className="text-gray-500"> · this can take a while</span>}
          </>
        )}
        {voice.state === "starting" && "Waiting for the microphone…"}
      </p>
      <button
        type="button"
        onClick={onCancel}
        aria-label={recording ? "Cancel recording" : "Cancel"}
        className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-200 hover:text-gray-900"
      >
        Cancel
      </button>
    </div>
  );
}

export function QuickReplies({
  options,
  disabled,
  onPick,
}: {
  options: readonly string[];
  disabled: boolean;
  onPick: (text: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2 px-4 pb-3" role="group" aria-label="Suggested questions">
      {options.map((option) => (
        <button
          key={option}
          type="button"
          disabled={disabled}
          onClick={() => onPick(option)}
          className="rounded-full border border-brand-200 bg-white px-3 py-1.5 text-xs font-medium text-brand-600 transition-colors hover:bg-brand-50 disabled:opacity-50"
        >
          {option}
        </button>
      ))}
    </div>
  );
}
