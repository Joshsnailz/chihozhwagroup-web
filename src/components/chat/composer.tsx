"use client";

import { SendIcon } from "@/icons";
import { cn } from "@/utils";
import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";

const MAX_LENGTH = 2000;

export function Composer({
  disabled,
  onSend,
  inputRef,
}: {
  disabled: boolean;
  onSend: (text: string) => void;
  inputRef?: React.RefObject<HTMLTextAreaElement | null>;
}) {
  const [text, setText] = useState("");
  const ownRef = useRef<HTMLTextAreaElement>(null);
  const ref = inputRef ?? ownRef;

  // Grow with the text up to about five lines.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [text, ref]);

  const submit = () => {
    if (disabled || !text.trim()) return;
    onSend(text);
    setText("");
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  };

  const canSend = !disabled && text.trim().length > 0;

  return (
    <form
      className="flex items-end gap-2 border-t border-gray-200 bg-white p-3"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <label htmlFor="chat-input" className="sr-only">
        Type your message
      </label>
      <textarea
        id="chat-input"
        ref={ref}
        rows={1}
        value={text}
        maxLength={MAX_LENGTH}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
        placeholder="Type your message…"
        aria-describedby="chat-input-hint"
        className="max-h-32 min-h-11 flex-1 resize-none rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-sm text-gray-800 outline-hidden placeholder:text-gray-400 focus:border-brand-300 focus:ring-3 focus:ring-brand-500/20"
      />
      <span id="chat-input-hint" className="sr-only">
        Press Enter to send, Shift and Enter for a new line.
      </span>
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
