"use client";

import { ChatIcon, XIcon } from "@/icons";
import { Dialog } from "@base-ui/react/dialog";
import { useEffect, useRef, useState } from "react";
import { ChatPanel } from "./chat-panel";
import { onOpenChat } from "./open-chat";
import { unlockSpeech } from "./speech-queue";
import { useChat } from "./use-chat";
import { readAloudRemembered } from "./use-read-aloud";

/**
 * The chat bubble in the bottom-right corner and the chat window it opens.
 * The conversation lives here, not in the window, so closing the window
 * mid-reply does not lose the reply.
 */
export function ChatWidget() {
  const chat = useChat();
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  // A question waiting to be sent once the session is ready.
  const queued = useRef<string | null>(null);
  const [queuedAt, setQueuedAt] = useState(0);
  const { start, send, state } = chat;

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) void start();
  };

  // Links on the page can open the chat with a question ready to send.
  useEffect(
    () =>
      onOpenChat((prompt) => {
        // The dialog is not mounted yet, so its player does not exist on this
        // click. Unlock the element the player will use, or the reply is silent.
        if (prompt && readAloudRemembered()) unlockSpeech();
        setOpen(true);
        void start();
        if (prompt) {
          queued.current = prompt;
          setQueuedAt(Date.now());
        }
      }),
    [start],
  );

  useEffect(() => {
    const prompt = queued.current;
    if (prompt && state.status === "ready" && !state.busy) {
      queued.current = null;
      void send(prompt);
    }
  }, [queuedAt, state.status, state.busy, send]);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Trigger
        aria-label={open ? "Close chat" : "Chat with us"}
        className="fixed end-5 bottom-5 z-40 inline-flex h-14 items-center gap-2 rounded-full bg-brand-500 ps-4 pe-5 text-sm font-medium text-white shadow-theme-lg transition hover:bg-brand-600 focus-visible:ring-4 focus-visible:ring-brand-500/30 focus-visible:outline-none sm:end-6 sm:bottom-6"
        data-testid="chat-launcher"
      >
        {open ? <XIcon className="size-6" /> : <ChatIcon className="size-6" />}
        <span className="hidden sm:inline">
          {open ? "Close" : "Chat with us"}
        </span>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-gray-900/20 transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0 max-sm:bg-transparent" />
        <Dialog.Popup
          initialFocus={inputRef}
          className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-white transition duration-150 outline-none data-ending-style:translate-y-3 data-ending-style:opacity-0 data-starting-style:translate-y-3 data-starting-style:opacity-0 sm:inset-auto sm:end-6 sm:bottom-24 sm:h-[min(640px,calc(100dvh-8rem))] sm:w-[400px] sm:rounded-2xl sm:border sm:border-gray-200 sm:shadow-theme-xl"
          data-testid="chat-dialog"
        >
          <ChatPanel chat={chat} inputRef={inputRef} />
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
