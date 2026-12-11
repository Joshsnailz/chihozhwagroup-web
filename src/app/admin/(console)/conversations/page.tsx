"use client";

import {
  DecisionBadge,
  EmptyState,
  ErrorState,
  FlagBadge,
  LoadingRows,
  PageHeader,
  Pager,
  Panel,
  SearchBox,
  SelectFilter,
  YesNo,
  tableCell,
  tableHead,
} from "@/components/admin/page-parts";
import { adminApi } from "@/lib/api/admin";
import { useApi } from "@/lib/api/use-api";
import { useQueryState } from "@/lib/use-query-state";
import { formatDateTime, humanise } from "@/utils/format";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Suspense, useCallback } from "react";

const LIMIT = 20;

function Conversations() {
  const router = useRouter();
  const [filters, setFilters] = useQueryState(["q", "flag", "decision", "offset"] as const);
  const offset = Number(filters.offset) || 0;
  const params = { limit: LIMIT, offset, q: filters.q, flag: filters.flag, decision: filters.decision };

  const { data, error, loading, reload } = useApi(
    `conversations:${JSON.stringify(params)}`,
    () => adminApi.conversations(params),
  );
  // The filter choices come from what the stats have seen.
  const stats = useApi("stats", adminApi.stats);
  const flagOptions = Object.keys(stats.data?.flags ?? {}).sort();
  if (filters.flag && !flagOptions.includes(filters.flag)) flagOptions.unshift(filters.flag);
  const decisionOptions = Object.keys(stats.data?.decisions ?? {}).sort();

  const onSearch = useCallback((q: string) => setFilters({ q, offset: "" }), [setFilters]);

  return (
    <>
      <PageHeader
        title="Conversations"
        description="Every customer conversation, newest first. Open one to audit each turn."
        crumbs={[{ label: "Dashboard", href: "/admin" }, { label: "Conversations" }]}
      />
      <Panel>
        <div className="flex flex-col gap-3 border-b border-gray-100 p-4 sm:flex-row sm:flex-wrap sm:items-center sm:px-5 dark:border-gray-800">
          <SearchBox
            label="Search conversations"
            placeholder="Search messages, customers or ids…"
            value={filters.q}
            onChange={onSearch}
          />
          <div className="flex flex-wrap items-center gap-3 sm:ms-auto">
            <SelectFilter
              label="Flag"
              value={filters.flag}
              onChange={(flag) => setFilters({ flag, offset: "" })}
              options={[{ value: "", label: "Any flag" }, ...flagOptions.map((f) => ({ value: f, label: f }))]}
            />
            <SelectFilter
              label="Decision"
              value={filters.decision}
              onChange={(decision) => setFilters({ decision, offset: "" })}
              options={[{ value: "", label: "Any decision" }, ...decisionOptions.map((d) => ({ value: d, label: humanise(d) }))]}
            />
          </div>
        </div>

        {error ? (
          <div className="p-5">
            <ErrorState error={error} onRetry={reload} />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full" aria-busy={loading}>
              <caption className="sr-only">Conversations</caption>
              <thead>
                <tr>
                  <th scope="col" className={tableHead}>Started</th>
                  <th scope="col" className={tableHead}>First message</th>
                  <th scope="col" className={tableHead}>Customer</th>
                  <th scope="col" className={tableHead}>Turns</th>
                  <th scope="col" className={tableHead}>Last decision</th>
                  <th scope="col" className={tableHead}>Handed to</th>
                  <th scope="col" className={tableHead}>Flags</th>
                </tr>
              </thead>
              <tbody className={loading && data ? "opacity-60" : undefined}>
                {!data && loading && <LoadingRows cols={7} />}
                {data?.items.map((c) => {
                  const href = `/admin/conversations/${encodeURIComponent(c.id)}`;
                  return (
                    <tr
                      key={c.id}
                      onClick={(event) => {
                        if ((event.target as HTMLElement).closest("a,button")) return;
                        router.push(href);
                      }}
                      className="cursor-pointer border-t border-gray-100 hover:bg-gray-50 dark:border-gray-800 dark:hover:bg-white/3"
                    >
                      <td className={`${tableCell} whitespace-nowrap`}>{formatDateTime(c.started_at)}</td>
                      <td className={`${tableCell} max-w-xs`}>
                        <Link href={href} className="line-clamp-2 font-medium text-gray-800 hover:text-brand-500 dark:text-white/90">
                          {c.first_message || <span className="text-gray-400">(no message)</span>}
                        </Link>
                        <span className="font-mono text-xs text-gray-400">{c.id}</span>
                      </td>
                      <td className={`${tableCell} whitespace-nowrap`}>
                        {c.customer ? (
                          <span className="flex flex-col">
                            <span>{c.customer.name}</span>
                            <span className="flex items-center gap-1.5 text-xs text-gray-400">
                              {c.customer.id} <YesNo value={c.verified} yes="Verified" no="Not verified" />
                            </span>
                          </span>
                        ) : (
                          <span className="text-gray-400">Anonymous</span>
                        )}
                      </td>
                      <td className={`${tableCell} tabular-nums`}>{c.turns}</td>
                      <td className={tableCell}><DecisionBadge decision={c.decision} /></td>
                      <td className={`${tableCell} whitespace-nowrap`}>
                        {c.handed_to ? humanise(c.handed_to) : <span className="text-gray-400">–</span>}
                      </td>
                      <td className={tableCell}>
                        <div className="flex flex-wrap gap-1">
                          {c.flags.length ? c.flags.map((f) => <FlagBadge key={f} code={f} />) : <span className="text-gray-400">–</span>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {data && data.items.length === 0 && <EmptyState>No conversations match these filters.</EmptyState>}
          </div>
        )}
        {data && (
          <Pager total={data.total} offset={offset} limit={LIMIT} onOffset={(o) => setFilters({ offset: o ? String(o) : "" })} />
        )}
      </Panel>
    </>
  );
}

export default function ConversationsPage() {
  return (
    <Suspense>
      <Conversations />
    </Suspense>
  );
}
