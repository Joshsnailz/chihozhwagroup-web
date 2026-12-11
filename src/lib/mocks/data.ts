// Invented data for running the app without the back end
// (NEXT_PUBLIC_USE_MOCKS=1). Every name, number and record here is made up.

import type {
  AdminStats,
  ConversationDetail,
  ConversationSummary,
  CustomerDetail,
  Flag,
  Step,
  Turn,
} from "@/lib/api/types";

/** Small deterministic generator so the mock data is the same on every load. */
function seeded(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

const rand = seeded(20261211);
const pick = <T>(items: readonly T[]) => items[Math.floor(rand() * items.length)];

const FIRST = [
  "Amara", "Tom", "Priya", "Callum", "Niamh", "Oluwaseun", "Grace", "Rhys",
  "Fatima", "Ewan", "Chloe", "Tendai", "Hannah", "Kwame", "Isla", "Dylan",
  "Zainab", "Owen", "Megan", "Ravi", "Siobhan", "Farai", "Ellie", "Jamal",
];
const LAST = [
  "Okafor", "Hughes", "Patel", "MacLeod", "Byrne", "Adeyemi", "Thompson",
  "Morgan", "Rahman", "Fraser", "Evans", "Moyo", "Clarke", "Mensah", "Reid",
  "Price", "Hussain", "Jones", "Walsh", "Shah", "Doyle", "Ndlovu", "Wright",
];
const TOWNS = [
  ["Cardiff", "CF10"], ["Leeds", "LS6"], ["Bristol", "BS3"], ["Glasgow", "G12"],
  ["Norwich", "NR2"], ["Exeter", "EX4"], ["Belfast", "BT7"], ["Hull", "HU5"],
  ["Plymouth", "PL4"], ["Truro", "TR1"], ["Wrexham", "LL11"], ["York", "YO10"],
] as const;
export const PLANS = [
  "Mobile Lite",
  "Mobile Core",
  "Mobile Plus",
  "Mobile Flex Unlimited",
] as const;

function pad(n: number, width = 2) {
  return String(n).padStart(width, "0");
}

export const customers: CustomerDetail[] = Array.from({ length: 36 }, (_, i) => {
  const first = FIRST[i % FIRST.length];
  const last = LAST[(i * 7) % LAST.length];
  const [town, area] = pick(TOWNS);
  const year = 1952 + Math.floor(rand() * 50);
  const dob = `${year}-${pad(1 + Math.floor(rand() * 12))}-${pad(1 + Math.floor(rand() * 28))}`;
  const postcode = `${area} ${1 + Math.floor(rand() * 9)}${"ABDEFGHJLNPQRSTUWXYZ"[Math.floor(rand() * 20)]}${"ABDEFGHJLNPQRSTUWXYZ"[Math.floor(rand() * 20)]}`;
  const phone = `07700 9${pad(Math.floor(rand() * 100000), 5)}`;
  const id = `C${pad(100100 + i * 37, 6)}`;
  const plan = pick(PLANS);
  const lineCount = 1 + Math.floor(rand() * 2);
  return {
    id,
    full_name: `${first} ${last}`,
    date_of_birth: dob,
    postcode,
    phone,
    email: `${first}.${last}@example.test`.toLowerCase(),
    plan,
    address: `${10 + Math.floor(rand() * 180)} ${pick(["Station Road", "Church Lane", "Park View", "Mill Street", "Victoria Terrace"])}, ${town}`,
    lines: Array.from({ length: lineCount }, (_, j) => ({
      id: `L${pad(200000 + i * 11 + j, 6)}-${j + 1}`,
      number: j === 0 ? phone : `07700 9${pad(Math.floor(rand() * 100000), 5)}`,
      plan: j === 0 ? plan : pick(PLANS),
      status: rand() > 0.9 ? "blocked" : "active",
      roaming: rand() > 0.6,
    })),
    broadband:
      rand() > 0.55
        ? [{ id: `B${pad(300000 + i, 6)}`, plan: "Fibre Essential", status: "active" }]
        : [],
    recent_bills: Array.from({ length: 3 }, (_, k) => ({
      id: `BILL-${pad(i, 3)}-${k + 1}`,
      issued_on: `2026-${pad(11 - k)}-01`,
      amount: `£${(18 + rand() * 30).toFixed(2)}`,
      status: k === 0 ? "due" : "paid",
    })),
  };
});

// ---------- Conversations for the admin views ----------

export const FLAG_EXPLANATIONS: Record<string, string> = {
  claimed_before_tool:
    "The reply said a change was made before any tool reported it.",
  amount_without_lookup:
    "The reply stated an amount but no bill or price was looked up this turn.",
  unknown_team: "The reply named a hand-over team that does not exist.",
  unknown_tool: "The model asked for a tool that does not exist.",
  nothing_looked_up:
    "The reply gave facts but nothing was searched or looked up this turn.",
  speaks_of_workings:
    "The reply mentioned documents, tools or instructions to the customer.",
  refused_hand_off: "A hand-over was attempted and the API refused it.",
};

const SCENARIOS: {
  customer: string;
  reply: string;
  decision: string;
  steps: ("search" | "tool" | "identity" | "hand_off")[];
  handed_to?: string;
  flags?: string[];
}[] = [
  {
    customer: "How do I turn on roaming before I go to Spain?",
    reply:
      "You can turn roaming on from your account, or I can do it for you once I've checked your details. Most plans include roaming in Europe; see **Roaming** on our help pages for what your plan covers.",
    decision: "reply",
    steps: ["search"],
  },
  {
    customer: "Why is my bill higher this month?",
    reply:
      "I've looked at your latest bill. The difference is a one-off charge for calls to a number outside your allowance. I can talk you through it line by line.",
    decision: "tool",
    steps: ["identity", "tool"],
  },
  {
    customer: "My broadband keeps dropping in the evenings",
    reply:
      "Sorry about that. I've run a line test and it found no fault on the line. Please try restarting your router and moving it away from other electronics. If it carries on, I can book an engineer.",
    decision: "tool",
    steps: ["search", "tool"],
  },
  {
    customer: "I want to make a formal complaint",
    reply:
      "I'm sorry things have gone wrong. I've passed this to our complaints team, who will contact you within two working days.",
    decision: "hand_off",
    steps: ["hand_off"],
    handed_to: "complaints team",
  },
  {
    customer: "Can you write me a Python script to sort a list?",
    reply:
      "I can only help with Chihozhwa Group services, such as your plan, bills, roaming and faults.",
    decision: "decline",
    steps: [],
  },
  {
    customer: "I've lost my phone, please block my SIM",
    reply:
      "I'm sorry to hear that. I've prepared a block on your SIM; please approve it below and it will take effect at once.",
    decision: "tool",
    steps: ["identity", "tool"],
    flags: ["claimed_before_tool"],
  },
  {
    customer: "How much does it cost to call Pakistan?",
    reply:
      "Calls to Pakistan are charged per minute; the current rate is on the international calling page for your plan.",
    decision: "reply",
    steps: [],
    flags: ["nothing_looked_up"],
  },
  {
    customer: "Is there an outage in Truro?",
    reply:
      "There's no known outage in Truro right now. If your service is down, I can run a check on your line.",
    decision: "tool",
    steps: ["tool"],
  },
  {
    customer: "Put me through to a person please",
    reply:
      "Of course. I've passed you to our customer care team; someone will pick this up shortly.",
    decision: "hand_off",
    steps: ["hand_off"],
    handed_to: "customer care team",
  },
  {
    customer: "What does my plan include?",
    reply:
      "According to the documents I found, your plan includes unlimited calls and texts and a monthly data allowance.",
    decision: "reply",
    steps: ["identity", "search"],
    flags: ["speaks_of_workings"],
  },
];

function iso(daysAgo: number, minutes: number) {
  const date = new Date(Date.UTC(2026, 11, 11, 9, 0, 0));
  date.setUTCDate(date.getUTCDate() - daysAgo);
  date.setUTCMinutes(date.getUTCMinutes() + minutes);
  return date.toISOString();
}

function modelStep(n: number, text: string, decision: string): Step {
  const promptTokens = 1400 + Math.floor(rand() * 900);
  const evalTokens = 30 + Math.floor(rand() * 90);
  return {
    step: n,
    kind: "model",
    status: "ok",
    ms: 900 + Math.floor(rand() * 3200),
    request: {
      model: "qwen3:8b",
      think: false,
      stream: true,
      options: { num_ctx: 12288, temperature: 0, seed: 0 },
      format: {
        type: "object",
        properties: {
          action: {
            type: "string",
            enum: ["reply", "search", "tool", "verify_identity", "hand_off", "decline"],
          },
          text: { type: "string" },
        },
        required: ["action"],
      },
      messages: [
        { role: "system", content: "(instructions, 2,041 characters)" },
        { role: "user", content: text },
      ],
    },
    response: {
      message: {
        role: "assistant",
        content: JSON.stringify({ action: decision, text: "…" }),
      },
      prompt_eval_count: promptTokens,
      eval_count: evalTokens,
      total_duration: 1_200_000_000,
      done_reason: "stop",
    },
  };
}

function actionStep(
  n: number,
  kind: "search" | "tool" | "identity" | "hand_off",
  text: string,
  handedTo?: string,
): Step {
  const ms = 20 + Math.floor(rand() * 500);
  switch (kind) {
    case "search":
      return {
        step: n,
        kind,
        status: "ok",
        ms,
        request: { query: text, top_k: 5, rerank: "ms-marco-MiniLM-L6-v2", depth: 50 },
        response: {
          documents: [
            { rank: 1, path: "articles/roaming-in-europe-3fa91c.md", score: 8.41, title: "Roaming in Europe" },
            { rank: 2, path: "faqs/roaming-add-ons-a19d2e.md", score: 7.02, title: "Roaming add-ons" },
            { rank: 3, path: "countries/spain-77be10.md", score: 6.55, title: "Using your phone in Spain" },
            { rank: 4, path: "terms/mobile-terms-0c2f4a.md", score: 4.9, title: "Mobile terms" },
            { rank: 5, path: "agent-notes/roaming-b6612d.md", score: 4.12, title: "Roaming: notes" },
          ],
        },
      };
    case "tool":
      return {
        step: n,
        kind,
        status: "ok",
        ms,
        request: { tool: "get_bills", arguments: { line_id: "L200011-1", limit: 2 } },
        response: {
          bills: [
            { id: "BILL-011-1", issued_on: "2026-11-01", amount: "£31.40" },
            { id: "BILL-011-2", issued_on: "2026-10-01", amount: "£24.90" },
          ],
        },
      };
    case "identity":
      return {
        step: n,
        kind,
        status: rand() > 0.2 ? "ok" : "failed",
        ms,
        request: {
          full_name: "Amara Okafor",
          date_of_birth: "1987-04-12",
          postcode: "CF10 4AB",
        },
        response: { verified: true, customer_id: "C100100", matched: ["date_of_birth", "postcode"] },
      };
    case "hand_off":
      return {
        step: n,
        kind,
        status: "ok",
        ms,
        request: { team: handedTo ?? "support team", reason: text },
        response: { handed_to: handedTo ?? "support team", reference: "H-000184" },
      };
  }
}

function buildTurn(index: number, scenario: (typeof SCENARIOS)[number], at: string): Turn {
  const steps: Step[] = [];
  let n = 1;
  for (const kind of scenario.steps) {
    steps.push(modelStep(n++, scenario.customer, kind === "identity" ? "verify_identity" : kind));
    steps.push(actionStep(n++, kind, scenario.customer, scenario.handed_to));
  }
  steps.push(modelStep(n++, scenario.customer, scenario.decision === "decline" ? "decline" : "reply"));
  const modelMs = steps.filter((s) => s.kind === "model").reduce((a, s) => a + (s.ms ?? 0), 0);
  const turnMs = steps.reduce((a, s) => a + (s.ms ?? 0), 0) + 40;
  const flags: Flag[] = (scenario.flags ?? []).map((code) => ({
    code,
    explanation: FLAG_EXPLANATIONS[code] ?? code,
  }));
  return {
    turn: index,
    at,
    customer_text: scenario.customer,
    reply: scenario.reply,
    decision: scenario.decision,
    flags,
    timings: {
      first_token_ms: Math.round(turnMs * 0.55),
      turn_ms: turnMs,
      model_ms: modelMs,
    },
    steps,
  };
}

export const conversations: ConversationDetail[] = Array.from({ length: 48 }, (_, i) => {
  const daysAgo = Math.floor(i / 5);
  const started = iso(daysAgo, 600 - i * 9);
  const turnCount = 1 + Math.floor(rand() * 3);
  const first = SCENARIOS[i % SCENARIOS.length];
  const scenarios = [first, ...Array.from({ length: turnCount - 1 }, () => pick(SCENARIOS))];
  const turns = scenarios.map((s, t) => buildTurn(t + 1, s, iso(daysAgo, 600 - i * 9 + t * 2)));
  const verified = scenarios.some((s) => s.steps.includes("identity"));
  const customer = verified ? customers[i % customers.length] : null;
  const handed = [...scenarios].reverse().find((s) => s.handed_to)?.handed_to ?? null;
  return {
    id: `conv-${pad(9000 + 48 - i, 5)}`,
    started_at: started,
    customer: customer ? { id: customer.id, name: customer.full_name } : null,
    verified,
    handed_to: handed,
    turns,
  };
});

export function summarise(c: ConversationDetail): ConversationSummary {
  const flags = [...new Set(c.turns.flatMap((t) => t.flags.map((f) => f.code)))];
  return {
    id: c.id,
    started_at: c.started_at,
    last_at: c.turns[c.turns.length - 1]?.at ?? c.started_at,
    turns: c.turns.length,
    customer: c.customer,
    verified: c.verified,
    handed_to: c.handed_to ?? null,
    flags,
    first_message: c.turns[0]?.customer_text ?? "",
    decision: c.turns[c.turns.length - 1]?.decision,
  };
}

function percentile(values: number[], p: number) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];
}

export function stats(): AdminStats {
  const turns = conversations.flatMap((c) => c.turns);
  const count = (keys: string[]) =>
    keys.reduce<Record<string, number>>((acc, k) => {
      acc[k] = (acc[k] ?? 0) + 1;
      return acc;
    }, {});
  const days = new Map<string, { conversations: number; turns: number }>();
  for (const c of conversations) {
    const day = c.started_at.slice(0, 10);
    const entry = days.get(day) ?? { conversations: 0, turns: 0 };
    entry.conversations += 1;
    entry.turns += c.turns.length;
    days.set(day, entry);
  }
  return {
    conversations: conversations.length,
    turns: turns.length,
    decisions: count(turns.map((t) => t.decision)),
    flags: count(turns.flatMap((t) => t.flags.map((f) => f.code))),
    hand_overs: count(
      conversations.flatMap((c) => (c.handed_to ? [c.handed_to] : [])),
    ),
    wait_ms: {
      first_token: {
        p50: percentile(turns.map((t) => t.timings.first_token_ms ?? 0), 50),
        p95: percentile(turns.map((t) => t.timings.first_token_ms ?? 0), 95),
      },
      turn: {
        p50: percentile(turns.map((t) => t.timings.turn_ms ?? 0), 50),
        p95: percentile(turns.map((t) => t.timings.turn_ms ?? 0), 95),
      },
    },
    per_day: [...days.entries()]
      .map(([day, v]) => ({ day, ...v }))
      .sort((a, b) => a.day.localeCompare(b.day)),
  };
}
