"use client";

import { LogoMark } from "@/components/brand/logo";
import { UserIcon } from "@/icons";
import { cn } from "@/utils";
import { formatTime } from "@/utils/format";
import { SafeMarkdown } from "./safe-markdown";
import type { ChatMessage } from "./use-chat";

export function MessageBubble({ message }: { message: ChatMessage }) {
  const mine = message.role === "customer";
  return (
    <li
      className={cn("flex items-end gap-2", mine ? "flex-row-reverse" : "flex-row")}
      data-role={message.role}
      data-streaming={message.streaming ? "true" : undefined}
    >
      {mine ? (
        <span
          aria-hidden
          className="mb-5 inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-gray-200 text-gray-600"
        >
          <UserIcon className="size-4" />
        </span>
      ) : (
        <LogoMark className="mb-5 size-7 rounded-full text-[10px]" />
      )}
      <div className={cn("flex max-w-[80%] flex-col", mine ? "items-end" : "items-start")}>
        <span className="sr-only">{mine ? "You said:" : "Support said:"}</span>
        <div
          className={cn(
            "rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed break-words",
            mine
              ? "rounded-br-md bg-brand-500 text-white"
              : "rounded-bl-md bg-gray-100 text-gray-800",
            message.failed && "opacity-70",
          )}
        >
          {mine ? (
            <p className="whitespace-pre-wrap">{message.text}</p>
          ) : (
            <SafeMarkdown>{message.text}</SafeMarkdown>
          )}
          {message.streaming && message.text && (
            <span aria-hidden className="ms-0.5 inline-block h-3.5 w-1.5 translate-y-0.5 animate-pulse rounded-sm bg-gray-400" />
          )}
        </div>
        <time
          dateTime={message.at}
          className="mt-1 px-1 text-[11px] text-gray-400"
        >
          {message.failed ? "Not sent" : formatTime(message.at)}
        </time>
      </div>
    </li>
  );
}
