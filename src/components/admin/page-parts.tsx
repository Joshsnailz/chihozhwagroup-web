"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { AlertIcon, ChevronLeftIcon, ChevronRightIcon, SearchIcon } from "@/icons";
import { cn } from "@/utils";
import { humanise } from "@/utils/format";
import Link from "next/link";
import { useEffect, useState } from "react";

export function PageHeader({
  title,
  description,
  crumbs,
  actions,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  crumbs?: { label: string; href?: string }[];
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {crumbs && (
          <nav aria-label="Breadcrumb" className="mb-2">
            <ol className="flex flex-wrap items-center gap-1.5 text-sm text-gray-500 dark:text-gray-400">
              {crumbs.map((crumb, i) => (
                <li key={crumb.label} className="flex items-center gap-1.5">
                  {crumb.href ? (
                    <Link href={crumb.href} className="hover:text-brand-500">
                      {crumb.label}
                    </Link>
                  ) : (
                    <span aria-current="page" className="text-gray-800 dark:text-white/90">
                      {crumb.label}
                    </span>
                  )}
                  {i < crumbs.length - 1 && <ChevronRightIcon className="size-4" aria-hidden />}
                </li>
              ))}
            </ol>
          </nav>
        )}
        <h1 className="truncate text-xl font-semibold text-gray-800 dark:text-white/90">{title}</h1>
        {description && (
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{description}</p>
        )}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({
  title,
  description,
  actions,
  className,
  children,
}: {
  title?: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      className={cn(
        "rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/3",
        className,
      )}
    >
      {(title || actions) && (
        <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5 sm:px-6 sm:pt-6">
          <div>
            {title && (
              <h2 className="text-lg font-semibold text-gray-800 dark:text-white/90">{title}</h2>
            )}
            {description && (
              <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{description}</p>
            )}
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function ErrorState({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-3 rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
    >
      <AlertIcon className="size-6" />
      <p>{error.message}</p>
      {onRetry && (
        <Button size="sm" variant="outline" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function EmptyState({ children }: { children: React.ReactNode }) {
  return (
    <div className="px-6 py-12 text-center text-sm text-gray-500 dark:text-gray-400">
      {children}
    </div>
  );
}

export function LoadingRows({ rows = 6, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <>
      {Array.from({ length: rows }, (_, r) => (
        <tr key={r} className="border-t border-gray-100 dark:border-gray-800">
          {Array.from({ length: cols }, (_, c) => (
            <td key={c} className="px-5 py-4">
              <Skeleton className="h-4 w-full max-w-40 bg-gray-100 dark:bg-gray-800" />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

/** A search box that reports its value after the person stops typing. */
export function SearchBox({
  value,
  onChange,
  placeholder,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label: string;
}) {
  const [text, setText] = useState(value);
  useEffect(() => {
    if (text === value) return;
    const timer = setTimeout(() => onChange(text), 300);
    return () => clearTimeout(timer);
  }, [text, value, onChange]);

  return (
    <div className="relative w-full sm:w-80">
      <SearchIcon
        aria-hidden
        className="pointer-events-none absolute start-3.5 top-1/2 size-5 -translate-y-1/2 text-gray-400"
      />
      <input
        type="search"
        aria-label={label}
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder={placeholder}
        className="h-11 w-full rounded-[10px] border border-gray-300 bg-transparent ps-11 pe-4 text-sm text-gray-800 shadow-theme-xs outline-hidden placeholder:text-gray-400 focus:border-brand-300 focus:ring-3 focus:ring-brand-500/20 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90 dark:placeholder:text-white/30"
      />
    </div>
  );
}

export function SelectFilter({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400">
      <span className="sr-only sm:not-sr-only">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-11 rounded-[10px] border border-gray-300 bg-transparent ps-3 pe-9 text-sm text-gray-800 shadow-theme-xs focus:border-brand-300 focus:ring-3 focus:ring-brand-500/20 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Pager({
  total,
  offset,
  limit,
  onOffset,
}: {
  total: number;
  offset: number;
  limit: number;
  onOffset: (offset: number) => void;
}) {
  const from = total === 0 ? 0 : offset + 1;
  const to = Math.min(total, offset + limit);
  const page = Math.floor(offset / limit) + 1;
  const pages = Math.max(1, Math.ceil(total / limit));
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 px-5 py-4 text-sm text-gray-500 dark:border-gray-800 dark:text-gray-400">
      <p aria-live="polite">
        Showing <span className="font-medium text-gray-800 dark:text-white/90">{from}</span>–
        <span className="font-medium text-gray-800 dark:text-white/90">{to}</span> of{" "}
        <span className="font-medium text-gray-800 dark:text-white/90">{total}</span>
      </p>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={offset === 0}
          onClick={() => onOffset(Math.max(0, offset - limit))}
        >
          <ChevronLeftIcon /> Previous
        </Button>
        <span className="px-1">
          Page {page} of {pages}
        </span>
        <Button
          variant="outline"
          size="sm"
          disabled={offset + limit >= total}
          onClick={() => onOffset(offset + limit)}
        >
          Next <ChevronRightIcon />
        </Button>
      </div>
    </div>
  );
}

const DECISION_COLOR: Record<string, "primary" | "success" | "warning" | "info" | "gray" | "error"> = {
  reply: "primary",
  search: "info",
  tool: "info",
  verify_identity: "gray",
  hand_off: "success",
  decline: "warning",
};

export function DecisionBadge({ decision }: { decision: string | null | undefined }) {
  if (!decision) return <span className="text-gray-400">–</span>;
  return (
    <Badge size="sm" color={DECISION_COLOR[decision] ?? "gray"}>
      {humanise(decision)}
    </Badge>
  );
}

export function FlagBadge({ code, explanation }: { code: string; explanation?: string }) {
  const badge = (
    <Badge size="sm" color="error" className="font-mono text-[11px]">
      <AlertIcon />
      {code}
    </Badge>
  );
  if (!explanation) return badge;
  return (
    <Tooltip>
      <TooltipTrigger render={<span tabIndex={0} className="rounded-lg focus-visible:ring-2 focus-visible:ring-red-300 focus-visible:outline-none" />}>
        {badge}
        <span className="sr-only">: {explanation}</span>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs whitespace-normal">{explanation}</TooltipContent>
    </Tooltip>
  );
}

export function YesNo({ value, yes = "Yes", no = "No" }: { value: boolean; yes?: string; no?: string }) {
  return (
    <Badge size="sm" color={value ? "success" : "gray"} variant="light">
      {value ? yes : no}
    </Badge>
  );
}

export const tableHead =
  "px-5 py-3 text-start text-xs font-medium tracking-wide text-gray-500 uppercase dark:text-gray-400";
export const tableCell = "px-5 py-4 text-sm text-gray-700 dark:text-gray-300";
