"use client";

import { ApiError } from "@/lib/api/http";
import { speak } from "@/lib/api/voice";
import { SentenceFeed, splitLong } from "@/lib/voice/speech-text";
import { useCallback, useEffect, useRef, useState } from "react";
import { SpeechQueue } from "./speech-queue";
import type { ChatMessage } from "./use-chat";

interface Reading {
  feed: SentenceFeed;
  /** Sentences of this reply handed to the queue so far. */
  given: number;
}

/**
 * Reads the assistant's replies aloud while the voice chat is on.
 *
 * Only the reply text is ever spoken, sentence by sentence as it arrives:
 * cards, buttons and status lines are not part of it. A reply is read only
 * if it began while the voice chat was on, so a reply already on the screen
 * is not read back.
 */
export function useReadAloud({
  available,
  sessionId,
  messages,
  maxCharacters,
  onUnavailable,
  on,
  onPlaying,
}: {
  available: boolean;
  sessionId: string | null;
  messages: ChatMessage[];
  maxCharacters: number;
  /** The API said voice is not set up (503). */
  onUnavailable: () => void;
  /** The voice chat is on. */
  on: boolean;
  /** A sentence (`text`, as spoken) of reply `messageId` has started to play. */
  onPlaying?: (messageId: string, index: number, fetchMs: number | null, text: string) => void;
}) {
  const [speaking, setSpeaking] = useState(false);
  const active = on && available;

  const sessionRef = useRef(sessionId);
  const unavailableRef = useRef(onUnavailable);
  const playingRef = useRef(onPlaying);
  useEffect(() => {
    unavailableRef.current = onUnavailable;
    playingRef.current = onPlaying;
  }, [onUnavailable, onPlaying]);
  const queueRef = useRef<SpeechQueue | null>(null);
  const reading = useRef(new Map<string, Reading>());
  const seen = useRef<{ session: string | null; ids: Set<string> }>({
    session: null,
    ids: new Set(),
  });

  const queue = useCallback(
    () =>
      (queueRef.current ??= new SpeechQueue({
        fetchSpeech: (text, signal) => {
          const id = sessionRef.current;
          if (!id) return Promise.reject(new Error("No conversation."));
          return speak(id, text, signal);
        },
        onSpeaking: setSpeaking,
        onPlaying: (key, index, fetchMs, text) =>
          playingRef.current?.(key, index, fetchMs, text),
        // The words are still on the screen; the rest of that reply is not
        // read, and nothing is said about it. The next reply is tried again
        // unless the API says voice is not set up.
        onFailed: (key, error) => {
          reading.current.delete(key);
          queueRef.current?.dropFrom(key, 0);
          if (error instanceof ApiError && error.status === 503)
            unavailableRef.current();
        },
      })),
    [],
  );

  /** Stops at once: what is playing, what is waiting and the rest of any reply being read. */
  const stop = useCallback(() => {
    reading.current.clear();
    queueRef.current?.clear();
  }, []);

  useEffect(() => {
    sessionRef.current = sessionId;
    const known = seen.current;
    const sameConversation = sessionId !== null && known.session === sessionId;
    if (!sameConversation) {
      known.session = sessionId;
      known.ids = new Set();
      stop();
    }

    for (const message of messages) {
      if (known.ids.has(message.id)) continue;
      known.ids.add(message.id);
      if (!active || !sameConversation) continue;
      // The customer has sent a message: whatever was being read gives way.
      if (message.role === "customer") stop();
      else
        reading.current.set(message.id, { feed: new SentenceFeed(), given: 0 });
    }
    if (!active) {
      stop();
      return;
    }

    for (const [id, entry] of reading.current) {
      const message = messages.find((m) => m.id === id);
      if (!message || message.failed) {
        reading.current.delete(id);
        queue().dropFrom(id, 0);
        continue;
      }
      const { keep, fresh } = entry.feed.update(
        message.text,
        !message.streaming,
      );
      // Sentences that were withdrawn or rewritten are not spoken.
      if (keep < entry.given) queue().dropFrom(id, keep);
      fresh.forEach((sentence, i) => {
        for (const part of splitLong(sentence, maxCharacters))
          queue().add(id, keep + i, part);
      });
      if (message.streaming)
        reading.current.set(id, {
          feed: entry.feed,
          given: keep + fresh.length,
        });
      else reading.current.delete(id);
    }
  }, [messages, sessionId, active, maxCharacters, queue, stop]);

  // Closing the chat stops the reading.
  useEffect(() => stop, [stop]);

  /** Keeps the next sentence from starting to play (`true`), or lets it (`false`). */
  const hold = useCallback((on: boolean) => queue().hold(on), [queue]);

  /** Call from the click that starts the voice chat, so that replies can be heard. */
  const prime = useCallback(() => queue().wake(), [queue]);

  return {
    speaking: active && speaking,
    stop,
    hold,
    prime,
  };
}
