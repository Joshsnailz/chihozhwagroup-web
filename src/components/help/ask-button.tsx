"use client";

import { openChat } from "@/components/chat/open-chat";
import { ChatIcon } from "@/icons";
import { cn } from "@/utils";

export function AskButton({
  prompt,
  variant,
  className,
  children,
}: {
  prompt?: string;
  variant?: "primary";
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={() => openChat(prompt)}
      className={cn(
        variant === "primary" &&
          "inline-flex h-11 items-center gap-2 rounded-xl bg-brand-500 px-5 text-sm font-medium text-white hover:bg-brand-600",
        className,
      )}
    >
      {variant === "primary" && <ChatIcon className="size-5" />}
      {children}
    </button>
  );
}
