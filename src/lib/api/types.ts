// Types for the API the app calls. They follow the contract in the
// back end's architecture note; fields the contract leaves open are marked
// optional so the pages cope with either shape.

// ---------- Customer chat ----------

export type ChatPhase =
  | "thinking"
  | "searching"
  | "checking_account"
  | "verifying"
  | "handing_over";

export type Decision =
  | "reply"
  | "search"
  | "tool"
  | "verify_identity"
  | "hand_off"
  | "decline";

export interface PendingConfirmation {
  confirmation_id: string;
  summary: string;
}

export interface CreateSessionResponse {
  session_id: string;
  greeting: string;
  created_at: string;
}

export interface StatusEvent {
  phase: ChatPhase;
  /** Not in the contract: the team, when the phase is handing_over. */
  team?: string;
}

export interface TokenEvent {
  text: string;
}

export interface DoneEvent {
  turn_id: string | number;
  reply: string;
  action: Decision | string;
  handed_to: string | null;
  verified: boolean;
  pending: PendingConfirmation[];
}

export interface ErrorEvent {
  message: string;
}

export interface ConfirmationResponse {
  status: string;
  reply: string;
}

export type SessionRole = "customer" | "agent" | "user" | "assistant";

export interface SessionMessage {
  role: SessionRole;
  text: string;
  at: string;
}

export interface SessionResponse {
  session_id: string;
  messages: SessionMessage[];
  verified: boolean;
  pending: PendingConfirmation[];
}

// ---------- Voice ----------

/** What `GET /api/voice` says the API can do. */
export interface VoiceStatus {
  available: boolean;
  speech_to_text: boolean;
  text_to_speech: boolean;
  max_audio_seconds: number;
  max_speak_characters: number;
}

export interface Transcript {
  /** Empty when nothing was heard. */
  text: string;
  seconds: number;
}

// ---------- Admin ----------

export interface AdminUser {
  email: string;
}

export interface Percentiles {
  p50: number | null;
  p95: number | null;
}

export interface AdminStats {
  conversations: number;
  turns: number;
  decisions: Record<string, number>;
  flags: Record<string, number>;
  hand_overs: Record<string, number>;
  wait_ms: {
    first_token: Percentiles;
    turn: Percentiles;
  };
  per_day: { day: string; conversations: number; turns: number }[];
}

export interface CustomerRef {
  id: string;
  name: string;
}

export interface ConversationSummary {
  id: string;
  started_at: string;
  last_at: string;
  turns: number;
  customer: CustomerRef | null;
  verified: boolean;
  handed_to: string | null;
  flags: string[];
  first_message: string;
  /** Not in the contract: the last turn's decision, shown when present. */
  decision?: string;
}

export interface Page<T> {
  total: number;
  items: T[];
}

export interface Flag {
  code: string;
  explanation: string;
}

export type StepKind = "model" | "search" | "tool" | "identity" | "hand_off" | "check";

export interface Step {
  step: number;
  kind: StepKind;
  request: unknown;
  response: unknown;
  ms: number | null;
  status: string;
}

export interface Turn {
  turn: number;
  at: string;
  customer_text: string;
  reply: string;
  decision: string;
  flags: Flag[];
  timings: {
    first_token_ms: number | null;
    turn_ms: number | null;
    model_ms: number | null;
  };
  steps: Step[];
}

export interface ConversationDetail {
  id: string;
  started_at: string;
  customer: CustomerRef | null;
  verified: boolean;
  handed_to?: string | null;
  turns: Turn[];
}

export interface CustomerSummary {
  id: string;
  full_name: string;
  date_of_birth: string;
  postcode: string;
  phone: string;
  plan: string | null;
  email?: string;
}

export interface CustomerLine {
  id: string;
  number: string;
  plan: string;
  status: string;
  roaming?: boolean;
}

export interface CustomerBill {
  id: string;
  issued_on: string;
  amount: string;
  status?: string;
}

export interface CustomerDetail extends CustomerSummary {
  address?: string;
  lines: CustomerLine[];
  broadband?: { id: string; plan: string; status: string }[];
  recent_bills: CustomerBill[];
}
