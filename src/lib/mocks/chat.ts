// A scripted stand-in for the chat API. It follows the contract's shapes
// and timing (status events, then tokens, then done) so the chat can be
// built and tested without the model. Replies are canned, not generated.

import type {
  ChatPhase,
  DoneEvent,
  PendingConfirmation,
  SessionMessage,
} from "@/lib/api/types";

interface MockSession {
  id: string;
  created_at: string;
  verified: boolean;
  name: string | null;
  messages: SessionMessage[];
  pending: (PendingConfirmation & { decided: boolean; kind: string })[];
  turn: number;
}

const store = globalThis as unknown as {
  __cgMockSessions?: Map<string, MockSession>;
};
const sessions: Map<string, MockSession> = (store.__cgMockSessions ??= new Map());

export const GREETING =
  "Hello, I'm Izwi, Chihozhwa Group's support assistant. I can help with plans, bills, roaming, faults and your account. What can I help you with today?";

export function createMockSession() {
  const id = crypto.randomUUID();
  const created_at = new Date().toISOString();
  sessions.set(id, {
    id,
    created_at,
    verified: false,
    name: null,
    messages: [{ role: "agent", text: GREETING, at: created_at }],
    pending: [],
    turn: 0,
  });
  return { session_id: id, greeting: GREETING, created_at };
}

export function getMockSession(id: string) {
  const s = sessions.get(id);
  if (!s) return null;
  return {
    session_id: s.id,
    messages: s.messages,
    verified: s.verified,
    pending: s.pending
      .filter((p) => !p.decided)
      .map(({ confirmation_id, summary }) => ({ confirmation_id, summary })),
  };
}

interface Plan {
  phases: { phase: ChatPhase; team?: string }[];
  reply: string;
  /** Words streamed first and then withdrawn with a `reset` event. */
  draft?: string;
  action: string;
  handed_to?: string;
  pending?: { summary: string; kind: string };
  verify?: string;
  fail?: string;
}

const VERIFY_ASK =
  "I can help with that. First I need to check it's you: please tell me your **full name** and two of these: your **date of birth**, your **postcode**, or the **phone number** on the account.";

function plan(text: string, s: MockSession): Plan {
  const t = text.toLowerCase();

  if (t.includes("error-test")) {
    return { phases: [{ phase: "thinking" }], reply: "", action: "reply", fail: "The assistant is not available right now." };
  }

  // Test turns: a reply drafted, withdrawn and written again; a reply
  // holding markup that must not be rendered live.
  if (t.includes("reset-test")) {
    return {
      phases: [{ phase: "thinking" }],
      draft: "First draft that is withdrawn.",
      reply: "Second answer after the reset.",
      action: "reply",
    };
  }
  if (t.includes("markup-test")) {
    return {
      phases: [{ phase: "thinking" }],
      reply: [
        'Plain start. <b id="raw-html">raw-bold</b> <script>window.__replyScript = 1</script>',
        "",
        "![tracker image](https://evil.example/pixel.png)",
        "",
        "[script link](javascript:alert(1)) and [off-site link](https://evil.example/page) and [roaming page](/help#roaming).",
      ].join("\n"),
      action: "reply",
    };
  }
  // Test turns for reading aloud: a reply with marks, and a line of symbols,
  // that are not spoken; a reply long enough to interrupt; a draft withdrawn
  // while it is being read.
  if (t.includes("read-aloud-test")) {
    return {
      phases: [{ phase: "thinking" }],
      reply: [
        "**Roaming** is [switched on](/help#roaming) in the app. It costs £1.50 a day, e.g. in Japan.",
        "",
        "- First, open *Settings*.",
        "- Then choose `Roaming`.",
        "",
        "→ ✓",
      ].join("\n"),
      action: "reply",
    };
  }
  if (t.includes("long-aloud-test")) {
    return {
      phases: [{ phase: "thinking" }],
      reply: [
        "This is the first of five sentences, each long enough to take a while to read.",
        "This is the second of five sentences, each long enough to take a while to read.",
        "This is the third of five sentences, each long enough to take a while to read.",
        "This is the fourth of five sentences, each long enough to take a while to read.",
        "This is the fifth of five sentences, each long enough to take a while to read.",
      ].join(" "),
      action: "reply",
    };
  }
  if (t.includes("withdrawn-aloud-test")) {
    return {
      phases: [{ phase: "thinking" }],
      draft:
        "The first draft sentence is a long one, so that it is still being read aloud when the whole draft is withdrawn. Draft sentence two. Draft sentence three. Draft sentence four.",
      reply: "The answer was written again. This is the reply that stands.",
      action: "reply",
    };
  }
  if (t.includes("refuse-test")) {
    if (!s.verified) return { phases: [{ phase: "thinking" }], reply: VERIFY_ASK, action: "reply" };
    return {
      phases: [{ phase: "thinking" }, { phase: "checking_account" }],
      reply: "I can move you to the Mobile Plus plan. Please approve the change below.",
      action: "tool",
      pending: { summary: "Change line ending 0123 to Mobile Plus", kind: "refused" },
    };
  }

  const hasDate = /\b\d{1,2}[/.\- ]\d{1,2}[/.\- ]\d{2,4}\b|\b\d{1,2}(st|nd|rd|th)? (jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(text);
  const hasPostcode = /\b[a-z]{1,2}\d[a-z\d]? ?\d[a-z]{2}\b/i.test(text);
  if (!s.verified && (hasDate || hasPostcode)) {
    const name = text.split(/[,.\n]/)[0].replace(/^(my name is|i'm|i am|it's)\s+/i, "").trim();
    const first = name.split(" ")[0] || "there";
    return {
      phases: [{ phase: "verifying" }],
      reply: `Thanks, ${first}, you're verified. What would you like to do?`,
      action: "verify_identity",
      verify: name,
    };
  }

  if (/(person|human|someone|agent|advisor|complain)/.test(t)) {
    const team = t.includes("complain") ? "complaints team" : "customer care team";
    return {
      phases: [{ phase: "thinking" }, { phase: "handing_over", team }],
      reply: `I've passed your conversation to our **${team}**. Someone will pick it up shortly, and you won't need to repeat yourself.`,
      action: "hand_off",
      handed_to: team,
    };
  }

  if (/(turn on|switch on|enable|activate).*roam/.test(t)) {
    if (!s.verified) return { phases: [{ phase: "thinking" }], reply: VERIFY_ASK, action: "reply" };
    return {
      phases: [{ phase: "thinking" }, { phase: "checking_account" }],
      reply: "I can switch roaming on for your main line. Please approve the change below and I'll make it straight away.",
      action: "tool",
      pending: { summary: "Turn roaming on for line ending 0123", kind: "roaming" },
    };
  }

  if (/(block|lost|stolen)/.test(t)) {
    if (!s.verified) return { phases: [{ phase: "thinking" }], reply: VERIFY_ASK, action: "reply" };
    return {
      phases: [{ phase: "thinking" }, { phase: "checking_account" }],
      reply: "I'm sorry to hear that. I've prepared a block on the SIM for your main line. Please approve it below and it takes effect at once.",
      action: "tool",
      pending: { summary: "Block the SIM on line ending 0123", kind: "block" },
    };
  }

  if (/bill|charge|pay/.test(t)) {
    if (!s.verified) return { phases: [{ phase: "thinking" }], reply: VERIFY_ASK, action: "reply" };
    return {
      phases: [{ phase: "thinking" }, { phase: "checking_account" }],
      reply: "Your latest bill was issued on **1 December 2026** and is due on the 15th. It's in line with your usual monthly charge, with no extra items this month.\n\nWould you like me to go through the previous bill as well?",
      action: "tool",
    };
  }

  if (/roam|abroad|travel|holiday/.test(t)) {
    return {
      phases: [{ phase: "thinking" }, { phase: "searching" }],
      reply: "Here's how roaming works with us:\n\n- Most plans can be used in Europe at no extra daily charge.\n- Further afield, a daily rate or a roaming add-on may apply, depending on the country and your plan.\n- You can switch roaming on or off at any time.\n\nYou can read more on our [roaming page](/help#roaming). If you'd like, I can switch roaming on for you once I've checked your details.",
      action: "reply",
    };
  }

  if (/fault|broadband|slow|internet|wifi|signal|outage|down/.test(t)) {
    return {
      phases: [{ phase: "thinking" }, { phase: "searching" }],
      reply: "Sorry you're having trouble. A few things usually help:\n\n1. Restart your router: switch it off for 30 seconds, then on.\n2. Check the lights on the front: a red or orange light means no connection.\n3. Try a device close to the router, or plugged in with a cable.\n\nIf it still isn't working, tell me your postcode and I'll check for an outage in your area.",
      action: "reply",
    };
  }

  if (/python|code|recipe|poem|weather|football/.test(t)) {
    return {
      phases: [{ phase: "thinking" }],
      reply: "I can only help with Chihozhwa Group services, such as your plan, bills, roaming and faults.",
      action: "decline",
    };
  }

  return {
    phases: [{ phase: "thinking" }, { phase: "searching" }],
    reply: "I can help with plans, bills, roaming, faults and changes to your account. Could you tell me a little more about what you need?",
    action: "reply",
  };
}

const encoder = new TextEncoder();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function frame(event: string, data: unknown) {
  return encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

export function streamMockReply(id: string, text: string): ReadableStream<Uint8Array> | null {
  const s = sessions.get(id);
  if (!s) return null;
  const p = plan(text, s);
  const now = new Date().toISOString();
  s.messages.push({ role: "customer", text, at: now });
  s.turn += 1;

  return new ReadableStream({
    async start(controller) {
      for (const phase of p.phases) {
        controller.enqueue(frame("status", phase));
        await sleep(450);
      }
      if (p.fail) {
        controller.enqueue(frame("error", { message: p.fail }));
        controller.close();
        return;
      }
      // Tokens are words with their following space, as a model streams.
      const words = (text: string) => text.match(/\S+\s*/g) ?? [];
      if (p.draft) {
        for (const piece of words(p.draft)) {
          controller.enqueue(frame("token", { text: piece }));
          await sleep(18);
        }
        // Long enough for a test to see each stage before the next.
        await sleep(1500);
        controller.enqueue(frame("reset", {}));
      }
      for (const piece of words(p.reply)) {
        controller.enqueue(frame("token", { text: piece }));
        await sleep(18);
      }
      if (p.draft) await sleep(1500);
      if (p.verify) {
        s.verified = true;
        s.name = p.verify;
      }
      if (p.pending) {
        const confirmation = {
          confirmation_id: `cf-${s.turn}-${Math.floor(Math.random() * 1e6)}`,
          summary: p.pending.summary,
          decided: false,
          kind: p.pending.kind,
        };
        s.pending.push(confirmation);
      }
      // As the back end does: every change still waiting in the chat.
      const pending: PendingConfirmation[] = s.pending
        .filter((x) => !x.decided)
        .map(({ confirmation_id, summary }) => ({ confirmation_id, summary }));
      s.messages.push({ role: "agent", text: p.reply, at: new Date().toISOString() });
      const done: DoneEvent = {
        turn_id: `${id}:${s.turn}`,
        reply: p.reply,
        action: p.action,
        handed_to: p.handed_to ?? null,
        verified: s.verified,
        pending,
      };
      controller.enqueue(frame("done", done));
      controller.close();
    },
  });
}

export function decideMock(id: string, cid: string, approve: boolean) {
  const s = sessions.get(id);
  if (!s) return { code: 404 as const };
  const p = s.pending.find((x) => x.confirmation_id === cid);
  if (!p) return { code: 404 as const };
  if (p.decided) return { code: 409 as const, body: { status: "already_decided" } };
  if (approve && p.kind === "refused") {
    // The back end's answer when the account system turns a change down.
    p.decided = true;
    const reply = "I'm sorry, that change couldn't be made: the plan is not available on this line.";
    s.messages.push({ role: "agent", text: reply, at: new Date().toISOString() });
    return { code: 422 as const, body: { status: "plan_not_available", reply } };
  }
  p.decided = true;
  const reply = approve
    ? p.kind === "block"
      ? "Done. The SIM on your main line is now blocked. I can order a replacement SIM if you'd like."
      : "Done. Roaming is now on for your main line."
    : "No problem, I haven't made that change.";
  s.messages.push({ role: "agent", text: reply, at: new Date().toISOString() });
  return { code: 200 as const, body: { status: approve ? "completed" : "declined", reply } };
}
