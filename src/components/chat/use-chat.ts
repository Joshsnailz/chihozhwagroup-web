"use client";

import { ApiError } from "@/lib/api/http";
import {
  createSession,
  decideConfirmation,
  getSession,
  sendMessage,
} from "@/lib/api/chat";
import type { ChatPhase, PendingConfirmation } from "@/lib/api/types";
import { useCallback, useEffect, useReducer, useRef } from "react";

const STORAGE_KEY = "cg_chat_session";

export interface Confirmation extends PendingConfirmation {
  state: "open" | "sending" | "approved" | "declined" | "closed";
  note?: string;
}

export interface ChatMessage {
  id: string;
  role: "customer" | "agent";
  text: string;
  at: string;
  streaming?: boolean;
  failed?: boolean;
  handedTo?: string | null;
  confirmations?: Confirmation[];
}

interface State {
  status: "idle" | "starting" | "ready" | "error";
  sessionId: string | null;
  messages: ChatMessage[];
  busy: boolean;
  phase: ChatPhase | null;
  phaseTeam?: string;
  verified: boolean;
  error: string | null;
  /** The customer text of a turn that failed, kept for "Try again". */
  retryText: string | null;
}

type Action =
  | { type: "starting" }
  | { type: "started"; sessionId: string; messages: ChatMessage[]; verified: boolean }
  | { type: "start_failed"; error: string }
  | { type: "send"; customer: ChatMessage; agent: ChatMessage }
  | { type: "phase"; phase: ChatPhase; team?: string }
  | { type: "token"; id: string; text: string }
  | { type: "withdraw"; id: string }
  | {
      type: "done";
      id: string;
      reply: string;
      handedTo: string | null;
      verified: boolean;
      pending: PendingConfirmation[];
    }
  | { type: "failed"; id: string; customerId: string; error: string; text: string }
  | { type: "drop"; ids: string[] }
  | { type: "confirmation"; cid: string; patch: Partial<Confirmation> }
  | { type: "append"; message: ChatMessage }
  | { type: "reset" };

const initial: State = {
  status: "idle",
  sessionId: null,
  messages: [],
  busy: false,
  phase: null,
  verified: false,
  error: null,
  retryText: null,
};

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "starting":
      return { ...state, status: "starting", error: null };
    case "started":
      return {
        ...state,
        status: "ready",
        sessionId: action.sessionId,
        messages: action.messages,
        verified: action.verified,
        error: null,
      };
    case "start_failed":
      return { ...state, status: "error", error: action.error };
    case "send":
      return {
        ...state,
        busy: true,
        phase: "thinking",
        phaseTeam: undefined,
        error: null,
        retryText: null,
        messages: [...state.messages, action.customer, action.agent],
      };
    case "phase":
      return { ...state, phase: action.phase, phaseTeam: action.team };
    case "token":
      return {
        ...state,
        messages: state.messages.map((m) =>
          m.id === action.id ? { ...m, text: m.text + action.text } : m,
        ),
      };
    case "withdraw":
      return {
        ...state,
        messages: state.messages.map((m) => (m.id === action.id ? { ...m, text: "" } : m)),
      };
    case "done": {
      // `pending` lists every change still waiting in the chat, so a change
      // already shown under an earlier reply is not shown again.
      const shown = new Set(
        state.messages.flatMap((m) => m.confirmations?.map((c) => c.confirmation_id) ?? []),
      );
      const fresh = action.pending.filter((p) => !shown.has(p.confirmation_id));
      return {
        ...state,
        busy: false,
        phase: null,
        verified: action.verified,
        messages: state.messages.map((m) =>
          m.id === action.id
            ? {
                ...m,
                // The done event carries the whole reply; it is the record.
                text: action.reply || m.text,
                streaming: false,
                handedTo: action.handedTo,
                confirmations: fresh.length
                  ? fresh.map((p) => ({ ...p, state: "open" as const }))
                  : undefined,
              }
            : m,
        ),
      };
    }
    case "failed":
      return {
        ...state,
        busy: false,
        phase: null,
        error: action.error,
        retryText: action.text,
        messages: state.messages
          .filter((m) => !(m.id === action.id && !m.text))
          .map((m) =>
            m.id === action.id
              ? { ...m, streaming: false, failed: true }
              : m.id === action.customerId
                ? { ...m, failed: true }
                : m,
          ),
      };
    case "drop":
      return {
        ...state,
        messages: state.messages.filter((m) => !action.ids.includes(m.id)),
      };
    case "confirmation":
      return {
        ...state,
        messages: state.messages.map((m) =>
          m.confirmations?.some((c) => c.confirmation_id === action.cid)
            ? {
                ...m,
                confirmations: m.confirmations.map((c) =>
                  c.confirmation_id === action.cid ? { ...c, ...action.patch } : c,
                ),
              }
            : m,
        ),
      };
    case "append":
      return { ...state, messages: [...state.messages, action.message] };
    case "reset":
      return initial;
  }
}

/** The card's state from the back end's `status` for a decided change. */
function cardState(status: string | undefined): "approved" | "declined" | "closed" {
  if (status === "completed" || status === "done" || status === "confirmed") return "approved";
  if (status === "declined") return "declined";
  return "closed";
}

const NOT_MADE = "This change was not made.";

let counter = 0;
const newId = (prefix: string) => `${prefix}-${Date.now()}-${++counter}`;

function errorText(error: unknown) {
  if (error instanceof ApiError && error.message) return error.message;
  return "We couldn't reach our support service. Please check your connection and try again.";
}

export function useChat() {
  const [state, dispatch] = useReducer(reducer, initial);
  const abortRef = useRef<AbortController | null>(null);
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const start = useCallback(async (forceNew = false) => {
    const current = stateRef.current;
    if (current.status === "starting" || (current.status === "ready" && !forceNew)) return;
    dispatch({ type: "starting" });

    const saved = forceNew ? null : sessionStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        const s = await getSession(saved);
        const messages: ChatMessage[] = s.messages.map((m, i) => ({
          id: `restored-${i}`,
          role: m.role === "customer" || m.role === "user" ? "customer" : "agent",
          text: m.text,
          at: m.at,
        }));
        const lastAgent = [...messages].reverse().find((m) => m.role === "agent");
        if (lastAgent && s.pending.length) {
          lastAgent.confirmations = s.pending.map((p) => ({ ...p, state: "open" }));
        }
        dispatch({ type: "started", sessionId: s.session_id, messages, verified: s.verified });
        return;
      } catch {
        // Expired or unknown: start a new conversation below.
        sessionStorage.removeItem(STORAGE_KEY);
      }
    }

    try {
      const s = await createSession();
      sessionStorage.setItem(STORAGE_KEY, s.session_id);
      dispatch({
        type: "started",
        sessionId: s.session_id,
        verified: false,
        messages: [
          { id: newId("greeting"), role: "agent", text: s.greeting, at: s.created_at },
        ],
      });
    } catch (error) {
      dispatch({ type: "start_failed", error: errorText(error) });
    }
  }, []);

  const send = useCallback(async (raw: string) => {
    const text = raw.trim();
    const { sessionId, busy } = stateRef.current;
    if (!text || !sessionId || busy) return;

    const now = new Date().toISOString();
    const customer: ChatMessage = { id: newId("c"), role: "customer", text, at: now };
    const agent: ChatMessage = { id: newId("a"), role: "agent", text: "", at: now, streaming: true };
    dispatch({ type: "send", customer, agent });

    const controller = new AbortController();
    abortRef.current = controller;
    try {
      await sendMessage(
        sessionId,
        text,
        {
          onStatus: (e) => dispatch({ type: "phase", phase: e.phase, team: e.team }),
          onToken: (e) => dispatch({ type: "token", id: agent.id, text: e.text }),
          onReset: () => dispatch({ type: "withdraw", id: agent.id }),
          onDone: (e) =>
            dispatch({
              type: "done",
              id: agent.id,
              reply: e.reply,
              handedTo: e.handed_to,
              verified: e.verified,
              pending: e.pending ?? [],
            }),
        },
        controller.signal,
      );
    } catch (error) {
      if (controller.signal.aborted) return;
      dispatch({ type: "failed", id: agent.id, customerId: customer.id, error: errorText(error), text });
    }
  }, []);

  const retry = useCallback(() => {
    const { retryText, messages } = stateRef.current;
    if (!retryText) return;
    const failedIds = messages.filter((m) => m.failed).map((m) => m.id);
    dispatch({ type: "drop", ids: failedIds });
    void send(retryText);
  }, [send]);

  const decide = useCallback(async (cid: string, approve: boolean) => {
    const { sessionId } = stateRef.current;
    if (!sessionId) return;
    // A result that comes back after "Start a new conversation" belongs to
    // the old conversation and is dropped.
    const stale = () => stateRef.current.sessionId !== sessionId;
    dispatch({ type: "confirmation", cid, patch: { state: "sending" } });
    try {
      const result = await decideConfirmation(sessionId, cid, approve);
      if (stale()) return;
      // The card follows what the back end did, not the button pressed.
      const outcome = cardState(result.status);
      dispatch({
        type: "confirmation",
        cid,
        patch: outcome === "closed" ? { state: "closed", note: NOT_MADE } : { state: outcome },
      });
      if (result.reply) {
        dispatch({
          type: "append",
          message: { id: newId("a"), role: "agent", text: result.reply, at: new Date().toISOString() },
        });
      }
    } catch (error) {
      if (stale()) return;
      const body = (error instanceof ApiError ? error.body : undefined) as
        | { status?: string; decided?: string; reply?: string; message?: string }
        | undefined;
      // A 409 means decided only when the back end says so; a turn still running
      // (turn_in_progress) leaves the change waiting, so the card stays open.
      const decided = body?.status === "already_decided" || Boolean(body?.decided);
      if (error instanceof ApiError && error.status === 409 && decided) {
        dispatch({
          type: "confirmation",
          cid,
          patch: {
            state: "closed",
            note: body?.decided ? `This change was already ${body.decided}.` : "This was already decided.",
          },
        });
        return;
      }
      if (body?.reply) {
        // The back end answered: the change was not made, and it says why.
        dispatch({ type: "confirmation", cid, patch: { state: "closed", note: NOT_MADE } });
        dispatch({
          type: "append",
          message: { id: newId("a"), role: "agent", text: body.reply, at: new Date().toISOString() },
        });
        return;
      }
      dispatch({
        type: "confirmation",
        cid,
        patch: { state: "open", note: body?.message ?? errorText(error) },
      });
    }
  }, []);

  const restart = useCallback(() => {
    abortRef.current?.abort();
    sessionStorage.removeItem(STORAGE_KEY);
    dispatch({ type: "reset" });
    void start(true);
  }, [start]);

  return { state, start, send, retry, decide, restart };
}

export type ChatController = ReturnType<typeof useChat>;
