"use client";

import { SendIcon, WaveformIcon } from "@/icons";
import { cn } from "@/utils";
import { useLayoutEffect, useRef, type KeyboardEvent } from "react";

export const MAX_LENGTH = 2000;

export function Composer({
  disabled,
  value,
  onValueChange,
  onSend,
  inputRef,
  onTalk,
}: {
  disabled: boolean;
  value: string;
  onValueChange: (text: string) => void;
  onSend: (text: string) => void;
  inputRef?: React.RefObject<HTMLTextAreaElement | null>;
  /** Starts the voice chat; the button is shown only when this is given. */
  onTalk?: () => void;
}) {
  const ownRef = useRef<HTMLTextAreaElement>(null);
  const ref = inputRef ?? ownRef;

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

  return (
    <form data-testid="chat-composer"
      className="border-t border-gray-200 bg-white p-3"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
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
        {onTalk && (
          <button
            type="button"
            aria-label="Talk to Izwi"
            // The voice view takes the message box's place while it is on, so
            // this button is only ever seen with the voice chat off.
            aria-pressed={false}
            title="Talk to Izwi, hands free"
            onClick={onTalk}
            data-testid="talk-toggle"
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-gray-100 text-gray-600 transition-colors hover:bg-gray-200 hover:text-gray-800"
          >
            <WaveformIcon className="size-5" />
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
