"use client";

import { LogoMark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { AlertIcon, RegenerateIcon, XIcon } from "@/icons";
import { Dialog } from "@base-ui/react/dialog";
import { useEffect, useRef, useState } from "react";
import { ConfirmationCard, HandOverCard } from "./cards";
import { Composer, QuickReplies } from "./composer";
import { MessageBubble } from "./message-bubble";
import { StatusLine, phaseText } from "./status-line";
import type { ChatController } from "./use-chat";

export const QUICK_REPLIES = [
  "Check my bill",
  "Roaming abroad",
  "Report a fault",
  "Talk to a person",
] as const;

export function ChatPanel({
  chat,
  inputRef,
}: {
  chat: ChatController;
  inputRef: React.RefObject<HTMLTextAreaElement | null>;
}) {
  const { state, send, retry, decide, restart, start } = chat;
  const scrollRef = useRef<HTMLDivElement>(null);
  const [stickToBottom, setStickToBottom] = useState(true);

  const last = state.messages[state.messages.length - 1];
  const showStatus =
    state.busy && state.phase && last?.role === "agent" && !last.text;
  const customerHasSpoken = state.messages.some((m) => m.role === "customer");

  // Keep the newest message in view unless the customer has scrolled up.
  useEffect(() => {
    const el = scrollRef.current;
    if (el && stickToBottom) el.scrollTop = el.scrollHeight;
  }, [state.messages, state.phase, stickToBottom]);

  // Text for screen readers: whole replies and the current step, not each token.
  const announcement = (() => {
    if (state.error) return state.error;
    if (state.busy && state.phase) return phaseText(state.phase, state.phaseTeam);
    if (last?.role === "agent" && !last.streaming) return `Support said: ${last.text}`;
    return "";
  })();

  return (
    <>
      <header className="flex items-center gap-3 border-b border-gray-200 bg-white px-4 py-3">
        <LogoMark className="size-10" />
        <div className="min-w-0 flex-1">
          <Dialog.Title className="truncate text-sm font-semibold text-gray-900">
            Chihozhwa Group Support
          </Dialog.Title>
          <Dialog.Description className="flex items-center gap-1.5 text-xs text-gray-500">
            <span aria-hidden className="size-2 rounded-full bg-green-500" />
            {state.verified ? "Online · details checked" : "Online · we usually reply in seconds"}
          </Dialog.Description>
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Start a new conversation"
          title="Start a new conversation"
          onClick={restart}
          disabled={state.status === "starting"}
          className="text-gray-500"
        >
          <RegenerateIcon className="size-4" />
        </Button>
        <Dialog.Close
          aria-label="Close chat"
          className="inline-flex size-9 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-800"
        >
          <XIcon className="size-5" />
        </Dialog.Close>
      </header>

      <div
        ref={scrollRef}
        onScroll={(event) => {
          const el = event.currentTarget;
          setStickToBottom(el.scrollHeight - el.scrollTop - el.clientHeight < 48);
        }}
        className="flex-1 overflow-y-auto bg-white px-4 py-4"
      >
        {state.status === "starting" && state.messages.length === 0 && (
          <div className="flex h-full items-center justify-center gap-2 text-sm text-gray-500">
            <Spinner /> Connecting…
          </div>
        )}

        {state.status === "error" && (
          <div role="alert" className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center text-sm text-gray-600">
            <AlertIcon className="size-8 text-amber-500" />
            <p>{state.error}</p>
            <Button size="sm" onClick={() => void start(true)}>
              Try again
            </Button>
          </div>
        )}

        <ol className="flex flex-col gap-3" aria-label="Conversation" data-testid="chat-messages">
          {state.messages.map((message) => {
            if (message.role === "agent" && message.streaming && !message.text) return null;
            return (
              <MessageBubbleWithExtras key={message.id} message={message} onDecide={decide} />
            );
          })}
        </ol>

        {showStatus && state.phase && (
          <div className="mt-3">
            <StatusLine phase={state.phase} team={state.phaseTeam} />
          </div>
        )}

        {state.error && state.status === "ready" && (
          <div role="alert" className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700" data-testid="chat-error">
            <AlertIcon className="mt-0.5 size-4 shrink-0" />
            <div className="flex-1">
              <p>{state.error}</p>
              {state.retryText && (
                <button type="button" onClick={retry} className="mt-1 font-medium underline underline-offset-2">
                  Try again
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {state.status === "ready" && !customerHasSpoken && (
        <QuickReplies options={QUICK_REPLIES} disabled={state.busy} onPick={(text) => void send(text)} />
      )}

      <Composer
        inputRef={inputRef}
        disabled={state.status !== "ready" || state.busy}
        onSend={(text) => {
          setStickToBottom(true);
          void send(text);
        }}
      />
      <p className="bg-white px-4 pb-2 text-center text-[11px] text-gray-400">
        Replies are written by an automated assistant and may contain mistakes.
      </p>

      <div aria-live="polite" aria-atomic="true" className="sr-only" data-testid="chat-announcer">
        {announcement}
      </div>
    </>
  );
}

function MessageBubbleWithExtras({
  message,
  onDecide,
}: {
  message: Parameters<typeof MessageBubble>[0]["message"];
  onDecide: (cid: string, approve: boolean) => void;
}) {
  return (
    <>
      <MessageBubble message={message} />
      {message.handedTo && (
        <li>
          <HandOverCard team={message.handedTo} />
        </li>
      )}
      {message.confirmations?.map((c) => (
        <li key={c.confirmation_id}>
          <ConfirmationCard confirmation={c} onDecide={(approve) => onDecide(c.confirmation_id, approve)} />
        </li>
      ))}
    </>
  );
}
