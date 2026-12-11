import type { ChatPhase } from "@/lib/api/types";

export function phaseText(phase: ChatPhase, team?: string) {
  switch (phase) {
    case "thinking":
      return "Thinking…";
    case "searching":
      return "Searching our help pages…";
    case "checking_account":
      return "Checking your account…";
    case "verifying":
      return "Checking your details…";
    case "handing_over":
      return team ? `Connecting you to the ${team}…` : "Connecting you to our team…";
    default:
      return "Working on it…";
  }
}

export function TypingIndicator() {
  return (
    <span aria-hidden className="inline-flex items-center gap-1">
      {[0, 150, 300].map((delay) => (
        <span
          key={delay}
          className="size-1.5 animate-bounce rounded-full bg-gray-400"
          style={{ animationDelay: `${delay}ms` }}
        />
      ))}
    </span>
  );
}

/** Shown under the conversation while a reply is on its way. */
export function StatusLine({ phase, team }: { phase: ChatPhase; team?: string }) {
  return (
    <div
      className="ms-9 inline-flex items-center gap-2.5 rounded-2xl rounded-bl-md bg-gray-100 px-3.5 py-2.5 text-sm text-gray-600"
      data-testid="chat-status"
    >
      <TypingIndicator />
      <span>{phaseText(phase, team)}</span>
    </div>
  );
}
