"use client";

import { CopyButton } from "@/components/admin/json-viewer";
import { ErrorState, FlagBadge, PageHeader, YesNo } from "@/components/admin/page-parts";
import { TurnCard } from "@/components/admin/turn-timeline";
import { SafeMarkdown } from "@/components/chat/safe-markdown";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { adminApi } from "@/lib/api/admin";
import type { ConversationDetail } from "@/lib/api/types";
import { useApi } from "@/lib/api/use-api";
import { cn } from "@/utils";
import { formatDateTime, formatTime } from "@/utils/format";
import Link from "next/link";
import { useParams } from "next/navigation";

function Bubble({ mine, text, at, href }: { mine: boolean; text: string; at: string; href: string }) {
  return (
    <li className={cn("flex", mine ? "justify-start" : "justify-end")}>
      <div
        className={cn(
          "max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm",
          mine
            ? "rounded-bl-md bg-gray-100 whitespace-pre-wrap text-gray-800 dark:bg-gray-800 dark:text-white/90"
            : "rounded-br-md bg-brand-500 text-white [&_a]:text-white [&_a]:underline",
        )}
      >
        <span className="sr-only">{mine ? "Customer:" : "Assistant:"} </span>
        {mine ? text : <SafeMarkdown>{text}</SafeMarkdown>}
        <span className={cn("mt-1 flex items-center gap-2 text-[11px]", mine ? "text-gray-400" : "text-white/70")}>
          {formatTime(at)}
          <a href={href} className="underline-offset-2 hover:underline">
            Audit<span className="sr-only"> of this turn</span>
          </a>
        </span>
      </div>
    </li>
  );
}

function Transcript({ conversation }: { conversation: ConversationDetail }) {
  return (
    <section
      aria-labelledby="transcript-title"
      className="rounded-2xl border border-gray-200 bg-white xl:sticky xl:top-24 xl:max-h-[calc(100dvh-8rem)] xl:overflow-y-auto dark:border-gray-800 dark:bg-white/3"
    >
      <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4 dark:border-gray-800">
        <h2 id="transcript-title" className="font-semibold text-gray-800 dark:text-white/90">Conversation</h2>
        <span className="text-xs text-gray-500 dark:text-gray-400">Customer left · assistant right</span>
      </div>
      <ol className="space-y-3 p-5" data-testid="transcript">
        {conversation.turns.map((t) => (
          <li key={t.turn}>
            <ol className="space-y-3">
              <Bubble mine text={t.customer_text} at={t.at} href={`#turn-${t.turn}`} />
              {t.reply && <Bubble mine={false} text={t.reply} at={t.at} href={`#turn-${t.turn}`} />}
            </ol>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Summary({ conversation }: { conversation: ConversationDetail }) {
  const flags = [...new Map(conversation.turns.flatMap((t) => t.flags).map((f) => [f.code, f])).values()];
  const handedTo = conversation.handed_to ?? null;
  return (
    <div className="mb-6 grid gap-4 rounded-2xl border border-gray-200 bg-white p-5 sm:grid-cols-2 xl:grid-cols-4 dark:border-gray-800 dark:bg-white/3">
      <div>
        <p className="text-xs text-gray-500 dark:text-gray-400">Customer</p>
        {conversation.customer ? (
          <p className="mt-1 font-medium text-gray-800 dark:text-white/90">
            {conversation.customer.name}{" "}
            <Link href={`/admin/customers?q=${encodeURIComponent(conversation.customer.id)}&customer=${encodeURIComponent(conversation.customer.id)}`} className="font-mono text-xs text-brand-500 hover:underline">
              {conversation.customer.id}
            </Link>
          </p>
        ) : (
          <p className="mt-1 text-gray-500">Anonymous</p>
        )}
      </div>
      <div>
        <p className="text-xs text-gray-500 dark:text-gray-400">Status</p>
        <div className="mt-1 flex flex-wrap gap-1.5">
          <YesNo value={conversation.verified} yes="Verified" no="Not verified" />
          {handedTo ? (
            <Badge size="sm" color="success">Handed to {handedTo}</Badge>
          ) : (
            <Badge size="sm" color="gray">Not handed over</Badge>
          )}
        </div>
      </div>
      <div>
        <p className="text-xs text-gray-500 dark:text-gray-400">Started</p>
        <p className="mt-1 text-sm text-gray-800 dark:text-white/90">
          {formatDateTime(conversation.started_at)} · {conversation.turns.length} turn{conversation.turns.length === 1 ? "" : "s"}
        </p>
      </div>
      <div>
        <p className="text-xs text-gray-500 dark:text-gray-400">Flags</p>
        <div className="mt-1 flex flex-wrap gap-1">
          {flags.length ? flags.map((f) => <FlagBadge key={f.code} code={f.code} explanation={f.explanation} />) : <span className="text-sm text-gray-400">None</span>}
        </div>
      </div>
    </div>
  );
}

export default function ConversationPage() {
  const { id } = useParams<{ id: string }>();
  const { data, error, reload } = useApi(`conversation:${id}`, () => adminApi.conversation(id));

  return (
    <>
      <PageHeader
        title={<span className="font-mono text-lg">{id}</span>}
        crumbs={[
          { label: "Dashboard", href: "/admin" },
          { label: "Conversations", href: "/admin/conversations" },
          { label: "Detail" },
        ]}
        actions={data ? <CopyButton text={JSON.stringify(data, null, 2)} label="Copy all as JSON" /> : undefined}
      />
      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !data ? (
        <div className="space-y-4" aria-busy>
          <Skeleton className="h-24 rounded-2xl bg-gray-200/70 dark:bg-gray-800" />
          <Skeleton className="h-96 rounded-2xl bg-gray-200/70 dark:bg-gray-800" />
        </div>
      ) : (
        <>
          <Summary conversation={data} />
          <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <div><Transcript conversation={data} /></div>
            <section aria-labelledby="audit-title">
              <h2 id="audit-title" className="mb-3 font-semibold text-gray-800 dark:text-white/90">
                Audit, turn by turn
              </h2>
              <div className="space-y-4">
                {data.turns.map((t) => (
                  <TurnCard key={t.turn} turn={t} />
                ))}
                {data.turns.length === 0 && (
                  <p className="text-sm text-gray-500">This conversation has no turns yet.</p>
                )}
              </div>
            </section>
          </div>
        </>
      )}
    </>
  );
}

