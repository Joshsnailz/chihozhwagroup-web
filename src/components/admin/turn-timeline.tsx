"use client";

import { Badge } from "@/components/ui/badge";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  CheckIcon,
  ChevronDownIcon,
  GearIcon,
  SearchIcon,
  SparkIcon,
  UserIcon,
  UsersIcon,
} from "@/icons";
import type { Step, StepKind, Turn } from "@/lib/api/types";
import { cn } from "@/utils";
import { formatMs, formatTime, humanise } from "@/utils/format";
import { JsonViewer } from "./json-viewer";
import { DecisionBadge } from "./page-parts";

const KIND: Record<StepKind, { label: string; icon: React.ReactNode; tone: string }> = {
  model: { label: "Model call", icon: <SparkIcon />, tone: "bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400" },
  search: { label: "Search", icon: <SearchIcon />, tone: "bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400" },
  tool: { label: "Tool call", icon: <GearIcon />, tone: "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400" },
  identity: { label: "Identity check", icon: <UserIcon />, tone: "bg-gray-100 text-gray-700 dark:bg-white/5 dark:text-gray-300" },
  hand_off: { label: "Hand-over", icon: <UsersIcon />, tone: "bg-green-50 text-green-600 dark:bg-green-500/15 dark:text-green-400" },
  check: { label: "Reply check", icon: <CheckIcon />, tone: "bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400" },
};

const asRecord = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

interface RankedDoc {
  rank: number;
  path: string;
  title?: string;
  score?: number;
}

/** Finds the ranked documents in a search step's response, whatever the list is called. */
export function rankedDocuments(response: unknown): RankedDoc[] {
  const r = asRecord(response);
  const list = [r.documents, r.results, r.hits, r.pages, response].find(Array.isArray) as unknown[] | undefined;
  if (!list) return [];
  return list.map((item, i) => {
    const d = asRecord(item);
    return {
      rank: typeof d.rank === "number" ? d.rank : i + 1,
      path: String(d.path ?? d.id ?? d.document ?? d.doc_id ?? "(unknown)"),
      title: typeof d.title === "string" ? d.title : undefined,
      score: typeof d.score === "number" ? d.score : undefined,
    };
  });
}

function summary(step: Step): string {
  const req = asRecord(step.request);
  const res = asRecord(step.response);
  switch (step.kind) {
    case "model": {
      const prompt = res.prompt_eval_count;
      const out = res.eval_count;
      const parts = [String(req.model ?? "")];
      if (typeof prompt === "number") parts.push(`${prompt.toLocaleString("en-GB")} prompt tokens`);
      if (typeof out === "number") parts.push(`${out.toLocaleString("en-GB")} out`);
      return parts.filter(Boolean).join(" · ");
    }
    case "search": {
      const docs = rankedDocuments(step.response);
      const query = req.query ? `“${String(req.query)}”` : "";
      return [query, docs.length ? `${docs.length} documents` : ""].filter(Boolean).join(" · ");
    }
    case "tool": {
      const name = req.tool ?? req.name;
      return name ? String(name) : "";
    }
    case "identity":
      return res.verified === true ? "Matched" : res.verified === false ? "Did not match" : "";
    case "hand_off":
      return String(res.handed_to ?? req.team ?? "");
    case "check":
      return String(res.problem ?? step.status ?? "");
  }
}

function StatusBadge({ status }: { status: string }) {
  const ok = ["ok", "done", "success", "completed"].includes(status);
  const bad = ["error", "failed", "refused", "denied", "timeout"].includes(status);
  return (
    <Badge size="sm" color={ok ? "success" : bad ? "error" : "gray"}>
      {humanise(status) || "–"}
    </Badge>
  );
}

function DocumentTable({ docs }: { docs: RankedDoc[] }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-800">
      <table className="min-w-full text-xs">
        <caption className="sr-only">Documents returned, by rank</caption>
        <thead className="bg-gray-50 dark:bg-white/3">
          <tr className="text-start text-gray-500 dark:text-gray-400">
            <th scope="col" className="px-3 py-2 text-start font-medium">Rank</th>
            <th scope="col" className="px-3 py-2 text-start font-medium">Document</th>
            <th scope="col" className="px-3 py-2 text-end font-medium">Score</th>
          </tr>
        </thead>
        <tbody>
          {docs.map((d) => (
            <tr key={`${d.rank}-${d.path}`} className="border-t border-gray-100 dark:border-gray-800">
              <td className="px-3 py-2 font-medium text-gray-800 tabular-nums dark:text-white/90">{d.rank}</td>
              <td className="px-3 py-2">
                {d.title && <span className="block text-gray-800 dark:text-white/90">{d.title}</span>}
                <span className="font-mono break-all text-gray-500 dark:text-gray-400">{d.path}</span>
              </td>
              <td className="px-3 py-2 text-end text-gray-600 tabular-nums dark:text-gray-300">
                {d.score !== undefined ? d.score.toFixed(3) : "–"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StepItem({ step }: { step: Step }) {
  const kind = KIND[step.kind] ?? KIND.tool;
  const docs = step.kind === "search" ? rankedDocuments(step.response) : [];
  return (
    <li>
      <Collapsible className="rounded-xl border border-gray-200 dark:border-gray-800">
        <CollapsibleTrigger className="group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-start hover:bg-gray-50 dark:hover:bg-white/3">
          <span className={cn("inline-flex size-8 shrink-0 items-center justify-center rounded-lg [&>svg]:size-4", kind.tone)}>
            {kind.icon}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium text-gray-800 dark:text-white/90">
              {step.step}. {kind.label}
            </span>
            <span className="block truncate text-xs text-gray-500 dark:text-gray-400">{summary(step)}</span>
          </span>
          <StatusBadge status={step.status} />
          <span className="w-16 text-end text-xs text-gray-500 tabular-nums dark:text-gray-400">{formatMs(step.ms)}</span>
          <ChevronDownIcon className="size-4 text-gray-400 transition-transform group-data-[panel-open]:rotate-180" />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="space-y-3 border-t border-gray-100 p-3 dark:border-gray-800">
            {docs.length > 0 && <DocumentTable docs={docs} />}
            <div className="grid gap-3 2xl:grid-cols-2">
              <JsonViewer title="Request" value={step.request} />
              <JsonViewer title="Response" value={step.response} />
            </div>
          </div>
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}

function Timing({ label, ms }: { label: string; ms: number | null }) {
  return (
    <div className="rounded-lg bg-gray-50 px-3 py-2 dark:bg-white/3">
      <dt className="text-[11px] text-gray-500 dark:text-gray-400">{label}</dt>
      <dd className="text-sm font-medium text-gray-800 tabular-nums dark:text-white/90">{formatMs(ms)}</dd>
    </div>
  );
}

export function TurnCard({ turn }: { turn: Turn }) {
  return (
    <article
      id={`turn-${turn.turn}`}
      aria-labelledby={`turn-${turn.turn}-title`}
      className="scroll-mt-24 rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/3"
      data-testid="turn-card"
    >
      <header className="flex flex-wrap items-center gap-2">
        <h3 id={`turn-${turn.turn}-title`} className="text-base font-semibold text-gray-800 dark:text-white/90">
          Turn {turn.turn}
        </h3>
        <time dateTime={turn.at} className="text-sm text-gray-500 dark:text-gray-400">
          {formatTime(turn.at)}
        </time>
        <span className="ms-auto"><DecisionBadge decision={turn.decision} /></span>
      </header>

      <dl className="mt-4 grid grid-cols-3 gap-2">
        <Timing label="First word" ms={turn.timings.first_token_ms} />
        <Timing label="Whole turn" ms={turn.timings.turn_ms} />
        <Timing label="In the model" ms={turn.timings.model_ms} />
      </dl>

      {turn.flags.length > 0 && (
        <ul className="mt-4 space-y-2" aria-label="Flags">
          {turn.flags.map((f) => (
            <li key={f.code} className="flex gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm dark:border-red-500/30 dark:bg-red-500/10">
              <code className="shrink-0 font-mono text-xs font-semibold text-red-700 dark:text-red-300">{f.code}</code>
              <span className="text-red-700/90 dark:text-red-200/90">{f.explanation}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4">
        <h4 className="mb-2 text-xs font-medium tracking-wide text-gray-500 uppercase dark:text-gray-400">
          Steps ({turn.steps.length})
        </h4>
        {turn.steps.length ? (
          <ol className="space-y-2">
            {turn.steps.map((s) => (
              <StepItem key={s.step} step={s} />
            ))}
          </ol>
        ) : (
          <p className="text-sm text-gray-500">No steps were recorded for this turn.</p>
        )}
      </div>
    </article>
  );
}

