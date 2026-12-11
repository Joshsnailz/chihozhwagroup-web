"use client";

import { BarChart } from "@/components/admin/bar-chart";
import { ErrorState, PageHeader, Panel } from "@/components/admin/page-parts";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertIcon, ChatIcon, TimeIcon, UsersIcon } from "@/icons";
import { adminApi } from "@/lib/api/admin";
import type { AdminStats } from "@/lib/api/types";
import { useApi } from "@/lib/api/use-api";
import { formatDate, formatMs, formatNumber, humanise } from "@/utils/format";
import Link from "next/link";

function StatCard({
  icon,
  label,
  value,
  note,
}: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  note?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5 md:p-6 dark:border-gray-800 dark:bg-white/3">
      <div className="flex size-12 items-center justify-center rounded-xl bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-white/90 [&>svg]:size-6">
        {icon}
      </div>
      <p className="mt-5 text-sm text-gray-500 dark:text-gray-400">{label}</p>
      <p className="mt-2 text-title-sm font-bold text-gray-800 dark:text-white/90">{value}</p>
      {note && <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{note}</p>}
    </div>
  );
}

function sorted(record: Record<string, number>) {
  return Object.entries(record).sort((a, b) => b[1] - a[1]);
}

function CountList({
  entries,
  empty,
  link,
}: {
  entries: [string, number][];
  empty: string;
  link?: (key: string) => string;
}) {
  if (!entries.length) return <p className="px-6 pb-6 text-sm text-gray-500 dark:text-gray-400">{empty}</p>;
  return (
    <ul className="divide-y divide-gray-100 px-6 pb-4 dark:divide-gray-800">
      {entries.map(([key, count]) => (
        <li key={key} className="flex items-center justify-between gap-3 py-3 text-sm">
          {link ? (
            <Link href={link(key)} className="font-mono text-xs text-gray-700 hover:text-brand-500 dark:text-gray-300">
              {key}
            </Link>
          ) : (
            <span className="text-gray-700 dark:text-gray-300">{humanise(key)}</span>
          )}
          <span className="font-medium text-gray-800 tabular-nums dark:text-white/90">{formatNumber(count)}</span>
        </li>
      ))}
    </ul>
  );
}

function Dashboard({ stats }: { stats: AdminStats }) {
  const flagTotal = Object.values(stats.flags).reduce((a, b) => a + b, 0);
  const decisions = sorted(stats.decisions);
  const handOvers = Object.values(stats.hand_overs).reduce((a, b) => a + b, 0);
  return (
    <div className="grid grid-cols-12 gap-4 md:gap-6">
      <div className="col-span-12 grid grid-cols-1 gap-4 sm:grid-cols-2 md:gap-6 xl:grid-cols-4">
        <StatCard icon={<ChatIcon />} label="Conversations" value={formatNumber(stats.conversations)} note={`${formatNumber(stats.turns)} turns`} />
        <StatCard icon={<UsersIcon />} label="Handed to a person" value={formatNumber(handOvers)} note="Conversations with a hand-over" />
        <StatCard icon={<AlertIcon />} label="Flags raised" value={formatNumber(flagTotal)} note={`${Object.keys(stats.flags).length} kinds`} />
        <StatCard
          icon={<TimeIcon />}
          label="Wait for first word"
          value={formatMs(stats.wait_ms.first_token.p50)}
          note={`Median · 95th percentile ${formatMs(stats.wait_ms.first_token.p95)} · whole turn ${formatMs(stats.wait_ms.turn.p50)} median, ${formatMs(stats.wait_ms.turn.p95)} p95`}
        />
      </div>

      <Panel className="col-span-12 xl:col-span-7" title="Conversations per day" description="Conversations started each day.">
        <div className="px-3 pb-3 sm:px-4">
          {stats.per_day.length ? (
            <BarChart
              name="Conversations"
              categories={stats.per_day.map((d) => formatDate(d.day).replace(/ \d{4}$/, ""))}
              values={stats.per_day.map((d) => d.conversations)}
            />
          ) : (
            <p className="px-3 pb-4 text-sm text-gray-500">No conversations yet.</p>
          )}
        </div>
      </Panel>

      <Panel className="col-span-12 xl:col-span-5" title="Decisions by kind" description="What the assistant decided, per turn.">
        <div className="px-3 pb-3 sm:px-4">
          {decisions.length ? (
            <BarChart
              horizontal
              name="Turns"
              categories={decisions.map(([k]) => humanise(k))}
              values={decisions.map(([, v]) => v)}
            />
          ) : (
            <p className="px-3 pb-4 text-sm text-gray-500">No turns yet.</p>
          )}
        </div>
      </Panel>

      <Panel className="col-span-12 md:col-span-6" title="Flags by code" description="Rule checks that fired. Select one to see its conversations.">
        <CountList
          entries={sorted(stats.flags)}
          empty="No flags raised."
          link={(code) => `/admin/conversations?flag=${encodeURIComponent(code)}`}
        />
      </Panel>

      <Panel className="col-span-12 md:col-span-6" title="Hand-overs by team">
        <CountList entries={sorted(stats.hand_overs)} empty="No hand-overs." />
      </Panel>
    </div>
  );
}

export default function DashboardPage() {
  const { data, error, loading, reload } = useApi("stats", adminApi.stats);
  return (
    <>
      <PageHeader title="Dashboard" description="How the support assistant is doing across all conversations." />
      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : data ? (
        <Dashboard stats={data} />
      ) : loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:gap-6 xl:grid-cols-4" aria-busy>
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-44 rounded-2xl bg-gray-200/70 dark:bg-gray-800" />
          ))}
        </div>
      ) : null}
    </>
  );
}
