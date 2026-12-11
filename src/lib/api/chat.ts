import { ApiError, apiFetch } from "./http";
import { readEvents } from "./sse";
import type {
  ConfirmationResponse,
  CreateSessionResponse,
  DoneEvent,
  SessionResponse,
  StatusEvent,
  TokenEvent,
} from "./types";

const base = "/api/chat/sessions";

export function createSession() {
  return apiFetch<CreateSessionResponse>(base, { method: "POST" });
}

export function getSession(id: string) {
  return apiFetch<SessionResponse>(`${base}/${encodeURIComponent(id)}`);
}

export function decideConfirmation(
  sessionId: string,
  confirmationId: string,
  approve: boolean,
) {
  return apiFetch<ConfirmationResponse>(
    `${base}/${encodeURIComponent(sessionId)}/confirmations/${encodeURIComponent(confirmationId)}`,
    { method: "POST", json: { approve } },
  );
}

export interface StreamHandlers {
  onStatus: (event: StatusEvent) => void;
  onToken: (event: TokenEvent) => void;
  /** The words streamed so far are withdrawn; the agent is answering again. */
  onReset?: () => void;
  onDone: (event: DoneEvent) => void;
}

function parse<T>(data: string): T {
  try {
    return JSON.parse(data) as T;
  } catch {
    throw new ApiError(0, "The reply could not be read.");
  }
}

/**
 * Sends one customer message and reads the streamed reply. Resolves after
 * the `done` event; rejects on an `error` event, a failed request, or a
 * stream that ends without `done`.
 */
export async function sendMessage(
  sessionId: string,
  text: string,
  handlers: StreamHandlers,
  signal?: AbortSignal,
): Promise<void> {
  const response = await fetch(
    `${base}/${encodeURIComponent(sessionId)}/messages`,
    {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
      },
      body: JSON.stringify({ text }),
      signal,
    },
  );

  if (!response.ok || !response.body) {
    let message = `The message could not be sent (${response.status}).`;
    try {
      const body = (await response.json()) as { message?: string; detail?: string };
      message = body.message ?? body.detail ?? message;
    } catch {
      // keep the default message
    }
    throw new ApiError(response.status, message);
  }

  for await (const event of readEvents(response.body, signal)) {
    switch (event.event) {
      case "status":
        handlers.onStatus(parse<StatusEvent>(event.data));
        break;
      case "token":
        handlers.onToken(parse<TokenEvent>(event.data));
        break;
      case "reset":
        handlers.onReset?.();
        break;
      case "done":
        handlers.onDone(parse<DoneEvent>(event.data));
        return;
      case "error":
        throw new ApiError(
          0,
          parse<{ message?: string }>(event.data).message ??
            "Something went wrong.",
        );
      default:
        break;
    }
  }
  if (signal?.aborted) return;
  throw new ApiError(0, "The connection closed before the reply finished.");
}
