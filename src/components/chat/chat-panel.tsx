"use client";

import { LogoMark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { AlertIcon, RegenerateIcon, XIcon } from "@/icons";
import type { VoiceStatus } from "@/lib/api/types";
import { getVoiceStatus, warmVoice } from "@/lib/api/voice";
import { DEFAULT_MAX_AUDIO_SECONDS, DEFAULT_MAX_SPEAK_CHARACTERS } from "@/lib/voice/limits";
import { canDetectSpeech } from "@/lib/voice/speech-detector";
import { cn } from "@/utils";
import { Dialog } from "@base-ui/react/dialog";
import { useCallback, useEffect, useRef, useState } from "react";
import { ConfirmationCard, HandOverCard } from "./cards";
import { Composer, QuickReplies } from "./composer";
import { MessageBubble } from "./message-bubble";
import { StatusLine, phaseText } from "./status-line";
import type { ChatController } from "./use-chat";
import { useReadAloud } from "./use-read-aloud";
import { conversationState, useVoiceConversation } from "./use-voice-conversation";
import { VoiceView } from "./voice-view";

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
  // Until it answers, and if it does not, the chat is typing only. When it
  // can hear, its speech-to-text engine is started now, while the customer
  // reads the greeting (the chat model is started by opening the session).
  const [voice, setVoice] = useState<VoiceStatus | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    getVoiceStatus(controller.signal)
      .then((status) => {
        setVoice(status);
        if (status.speech_to_text) void warmVoice(controller.signal);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);
  const [detectable] = useState(canDetectSpeech);
  // Set when a voice route answers that voice is not set up: "Talk to Izwi"
  // then stays away until the chat is opened again.
  const [voiceGone, setVoiceGone] = useState(false);
  const onUnavailable = useCallback(() => setVoiceGone(true), []);
  // Talking needs both halves: hearing the customer and reading the replies.
  const canListen = Boolean(voice?.speech_to_text) && detectable && !voiceGone;
  const canSpeak = Boolean(voice?.text_to_speech) && !voiceGone;

  const maxSeconds = voice?.max_audio_seconds || DEFAULT_MAX_AUDIO_SECONDS;

  // The spoken conversation needs both halves: it hears the customer and
  // reads the replies.
  const canTalk = canListen && canSpeak && state.status === "ready";
  // The reading is set up below and needs the conversation's callback, so the
  // conversation reaches the reading through this.
  const stopReadingRef = useRef<() => void>(() => {});
  const stopReading = useCallback(() => stopReadingRef.current(), []);
  const holdReadingRef = useRef<(on: boolean) => void>(() => {});
  const holdReading = useCallback((on: boolean) => holdReadingRef.current(on), []);
  const sendSpoken = useCallback(
    (text: string) => {
      setStickToBottom(true);
      void send(text);
    },
    [send],
  );
  const conversation = useVoiceConversation({
    available: canTalk,
    sessionId: state.sessionId,
    busy: state.busy,
    messages: state.messages,
    maxSeconds,
    send: sendSpoken,
    stopReading,
    holdReading,
    onUnavailable,
  });

  const readAloud = useReadAloud({
    available: canSpeak,
    sessionId: state.sessionId,
    messages: state.messages,
    maxCharacters: voice?.max_speak_characters || DEFAULT_MAX_SPEAK_CHARACTERS,
    onUnavailable: conversation.unavailable,
    on: conversation.on,
    onPlaying: conversation.onPlaying,
  });
  useEffect(() => {
    stopReadingRef.current = readAloud.stop;
    holdReadingRef.current = readAloud.hold;
  }, [readAloud.stop, readAloud.hold]);
  const { readingChanged } = conversation;
  useEffect(() => {
    readingChanged(readAloud.speaking);
  }, [readingChanged, readAloud.speaking]);
  const talking = conversationState(conversation.step, state.busy, readAloud.speaking);

  // When the voice view gives way to the message box again, the keyboard
  // goes to the box.
  const wasTalking = useRef(false);
  useEffect(() => {
    if (wasTalking.current && !conversation.on) inputRef.current?.focus();
    wasTalking.current = conversation.on;
  }, [conversation.on, inputRef]);

  const submit = (text: string) => {
    setStickToBottom(true);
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
  }, [state.messages, state.phase, conversation.notice, stickToBottom]);

  const notice = conversation.notice;

  // Text for screen readers: whole replies and the current step, not each token.
  const announcement = (() => {
    if (talking === "listening") return "Listening. Speak when you're ready.";
    if (talking === "transcribing") return "Working out what you said.";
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

        {notice && state.status === "ready" && (
          <div
            role={notice.tone === "error" ? "alert" : "status"}
            className={cn(
              "mt-3 flex items-start gap-2 rounded-xl border p-3 text-sm",
              notice.tone === "error"
                ? "border-red-200 bg-red-50 text-red-700"
                : "border-gray-200 bg-gray-50 text-gray-700",
            )}
            data-testid="voice-notice"
            data-tone={notice.tone}
          >
            <AlertIcon className="mt-0.5 size-4 shrink-0" />
            <p className="flex-1">{notice.text}</p>
          </div>
        )}
      </div>

      {conversation.on ? (
        // The voice view: typing is off until the voice chat ends.
        <VoiceView
          state={talking}
          caption={conversation.caption}
          timing={conversation.timing}
          turns={conversation.turns}
          onEnd={conversation.end}
        />
      ) : (
        <>
          {state.status === "ready" && !customerHasSpoken && (
            <QuickReplies options={QUICK_REPLIES} disabled={state.busy} onPick={submit} />
          )}
          <Composer
            inputRef={inputRef}
            disabled={state.status !== "ready" || state.busy}
            value={draft}
            onValueChange={setDraft}
            onSend={submit}
            onTalk={
              canTalk
                ? () => {
                    // From this click, so that the replies can be heard.
                    readAloud.prime();
                    void conversation.start();
                  }
                : undefined
            }
          />
        </>
      )}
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
