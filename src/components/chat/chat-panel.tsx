"use client";

import { LogoMark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { AlertIcon, RegenerateIcon, SpeakerIcon, SpeakerOffIcon, XIcon } from "@/icons";
import type { VoiceStatus } from "@/lib/api/types";
import { getVoiceStatus } from "@/lib/api/voice";
import { DEFAULT_MAX_AUDIO_SECONDS, DEFAULT_MAX_SPEAK_CHARACTERS } from "@/lib/voice/limits";
import { cn } from "@/utils";
import { Dialog } from "@base-ui/react/dialog";
import { useCallback, useEffect, useRef, useState } from "react";
import { ConfirmationCard, HandOverCard } from "./cards";
import { Composer, MAX_LENGTH, QuickReplies } from "./composer";
import { MessageBubble } from "./message-bubble";
import { StatusLine, phaseText } from "./status-line";
import type { ChatController } from "./use-chat";
import { useReadAloud } from "./use-read-aloud";
import { canRecord, useVoiceInput } from "./use-voice-input";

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
  const [draft, setDraft] = useState("");

  // What the API can do with voice, asked once each time the chat opens.
  // Until it answers, and if it does not, the chat is typing only.
  const [voice, setVoice] = useState<VoiceStatus | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    getVoiceStatus(controller.signal)
      .then((status) => setVoice(status))
      .catch(() => {});
    return () => controller.abort();
  }, []);
  const [recordable] = useState(canRecord);
  // Set when a voice route answers that voice is not set up: the microphone
  // and the read-aloud switch then stay away until the chat is opened again.
  const [voiceGone, setVoiceGone] = useState(false);
  const onUnavailable = useCallback(() => setVoiceGone(true), []);
  // Each half stands on its own flag: one can work without the other.
  const canListen = Boolean(voice?.speech_to_text) && recordable && !voiceGone;
  const canSpeak = Boolean(voice?.text_to_speech) && !voiceGone;

  const readAloud = useReadAloud({
    available: canSpeak,
    sessionId: state.sessionId,
    messages: state.messages,
    maxCharacters: voice?.max_speak_characters || DEFAULT_MAX_SPEAK_CHARACTERS,
    onUnavailable,
  });

  // The words go into the message box, after anything already typed, for the
  // customer to read, correct and send.
  const onTranscript = useCallback(
    (text: string) => {
      setDraft((typed) => (typed.trim() ? `${typed.trimEnd()} ${text}` : text).slice(0, MAX_LENGTH));
      inputRef.current?.focus();
    },
    [inputRef],
  );
  // The microphone is offered only while the conversation takes messages.
  const voiceControls = canListen && state.status === "ready";
  const voiceInput = useVoiceInput({
    available: voiceControls,
    sessionId: state.sessionId,
    maxSeconds: voice?.max_audio_seconds || DEFAULT_MAX_AUDIO_SECONDS,
    onTranscript,
    // Speaking over a reply stops it being read.
    onStart: readAloud.stop,
    onUnavailable,
  });

  const submit = (text: string) => {
    setStickToBottom(true);
    voiceInput.dismiss();
    readAloud.wake();
    void send(text);
  };

  const last = state.messages[state.messages.length - 1];
  const showStatus =
    state.busy && state.phase && last?.role === "agent" && !last.text;
  const customerHasSpoken = state.messages.some((m) => m.role === "customer");

  // Keep the newest message in view unless the customer has scrolled up.
  useEffect(() => {
    const el = scrollRef.current;
    if (el && stickToBottom) el.scrollTop = el.scrollHeight;
  }, [state.messages, state.phase, voiceInput.notice, stickToBottom]);

  // Text for screen readers: whole replies and the current step, not each token.
  const announcement = (() => {
    if (voiceInput.state === "recording") {
      return "Recording. Press the microphone button again when you have finished.";
    }
    if (voiceInput.state === "transcribing") {
      return "Turning your recording into text. This can take a while.";
    }
    if (state.error) return state.error;
    if (state.busy && state.phase) return phaseText(state.phase, state.phaseTeam);
    if (voiceInput.heard) return "Your words are in the message box. Check them, then send.";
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
        {canSpeak && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Read replies aloud"
            aria-pressed={readAloud.enabled}
            title="Read replies aloud"
            onClick={() => readAloud.setEnabled(!readAloud.enabled)}
            data-testid="read-aloud-toggle"
            data-speaking={readAloud.speaking ? "true" : undefined}
            className={cn(
              "text-gray-500",
              readAloud.enabled && "bg-brand-50 text-brand-600 hover:bg-brand-100 hover:text-brand-700",
            )}
          >
            {readAloud.enabled ? <SpeakerIcon className="size-4" /> : <SpeakerOffIcon className="size-4" />}
          </Button>
        )}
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

        {voiceInput.notice && state.status === "ready" && (
          <div
            role={voiceInput.notice.tone === "error" ? "alert" : "status"}
            className={cn(
              "mt-3 flex items-start gap-2 rounded-xl border p-3 text-sm",
              voiceInput.notice.tone === "error"
                ? "border-red-200 bg-red-50 text-red-700"
                : "border-gray-200 bg-gray-50 text-gray-700",
            )}
            data-testid="voice-notice"
            data-tone={voiceInput.notice.tone}
          >
            <AlertIcon className="mt-0.5 size-4 shrink-0" />
            <p className="flex-1">{voiceInput.notice.text}</p>
          </div>
        )}
      </div>

      {state.status === "ready" && !customerHasSpoken && (
        <QuickReplies options={QUICK_REPLIES} disabled={state.busy} onPick={submit} />
      )}

      <Composer
        inputRef={inputRef}
        disabled={state.status !== "ready" || state.busy}
        value={draft}
        onValueChange={setDraft}
        onSend={submit}
        voice={
          voiceControls
            ? {
                state: voiceInput.state,
                seconds: voiceInput.seconds,
                maxSeconds: voiceInput.limit,
                onStart: () => void voiceInput.start(),
                onStop: voiceInput.stop,
                onCancel: voiceInput.cancel,
              }
            : undefined
        }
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
