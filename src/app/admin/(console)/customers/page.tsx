"use client";

import { CopyButton } from "@/components/admin/json-viewer";
import {
  EmptyState,
  ErrorState,
  LoadingRows,
  PageHeader,
  Pager,
  Panel,
  SearchBox,
  tableCell,
  tableHead,
} from "@/components/admin/page-parts";
import { Badge } from "@/components/ui/badge";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { adminApi } from "@/lib/api/admin";
import type { CustomerDetail } from "@/lib/api/types";
import { useApi } from "@/lib/api/use-api";
import { useQueryState } from "@/lib/use-query-state";
import { formatDate, humanise } from "@/utils/format";
import { Suspense, useCallback } from "react";

const LIMIT = 20;

function Row({ label, value, copy }: { label: string; value: React.ReactNode; copy?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <dt className="text-sm text-gray-500 dark:text-gray-400">{label}</dt>
      <dd className="flex items-center gap-2 text-end text-sm font-medium text-gray-800 dark:text-white/90">
        {value}
        {copy && <CopyButton text={copy} label="Copy" />}
      </dd>
    </div>
  );
}

function CustomerPanel({ customer }: { customer: CustomerDetail }) {
  const script = [
    `My name is ${customer.full_name}.`,
    `My date of birth is ${formatDate(customer.date_of_birth)} and my postcode is ${customer.postcode}.`,
  ].join(" ");
  return (
    <div className="space-y-6">
      <section aria-labelledby="identity-title">
        <h3 id="identity-title" className="mb-1 text-xs font-medium tracking-wide text-gray-500 uppercase dark:text-gray-400">
          Identity details
        </h3>
        <dl className="divide-y divide-gray-100 dark:divide-gray-800">
          <Row label="Full name" value={customer.full_name} copy={customer.full_name} />
          <Row label="Date of birth" value={formatDate(customer.date_of_birth)} copy={customer.date_of_birth} />
          <Row label="Postcode" value={customer.postcode} copy={customer.postcode} />
          <Row label="Phone" value={customer.phone} copy={customer.phone} />
          {customer.email && <Row label="Email" value={customer.email} />}
          {customer.address && <Row label="Address" value={customer.address} />}
        </dl>
      </section>

      <section className="rounded-xl border border-dashed border-brand-300 bg-brand-50/50 p-4 dark:border-brand-500/40 dark:bg-brand-500/10">
        <h3 className="text-sm font-medium text-gray-800 dark:text-white/90">Play this customer</h3>
        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
          Paste this into the chat on the help page when it asks who you are.
        </p>
        <p className="mt-2 rounded-lg bg-white p-2.5 text-sm text-gray-700 dark:bg-gray-900 dark:text-gray-300">{script}</p>
        <div className="mt-2"><CopyButton text={script} label="Copy text" /></div>
      </section>

      <section aria-labelledby="lines-title">
        <h3 id="lines-title" className="mb-2 text-xs font-medium tracking-wide text-gray-500 uppercase dark:text-gray-400">
          Lines and services
        </h3>
        <ul className="space-y-2">
          {customer.lines.map((line) => (
            <li key={line.id} className="rounded-xl border border-gray-200 p-3 text-sm dark:border-gray-800">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-gray-800 dark:text-white/90">{line.number}</span>
                <Badge size="sm" color={line.status === "active" ? "success" : "warning"}>{humanise(line.status)}</Badge>
              </div>
              <p className="mt-1 text-gray-500 dark:text-gray-400">
                {line.plan}
                {line.roaming !== undefined && ` · roaming ${line.roaming ? "on" : "off"}`}
                <span className="ms-1 font-mono text-xs">{line.id}</span>
              </p>
            </li>
          ))}
          {customer.broadband?.map((b) => (
            <li key={b.id} className="rounded-xl border border-gray-200 p-3 text-sm dark:border-gray-800">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-gray-800 dark:text-white/90">{b.plan}</span>
                <Badge size="sm" color={b.status === "active" ? "success" : "warning"}>{humanise(b.status)}</Badge>
              </div>
              <p className="mt-1 font-mono text-xs text-gray-500">{b.id}</p>
            </li>
          ))}
          {customer.lines.length === 0 && !customer.broadband?.length && (
            <li className="text-sm text-gray-500">No services.</li>
          )}
        </ul>
      </section>

      <section aria-labelledby="bills-title">
        <h3 id="bills-title" className="mb-2 text-xs font-medium tracking-wide text-gray-500 uppercase dark:text-gray-400">
          Recent bills
        </h3>
        {customer.recent_bills.length ? (
          <table className="min-w-full text-sm">
            <caption className="sr-only">Recent bills</caption>
            <thead>
              <tr className="text-xs text-gray-500 dark:text-gray-400">
                <th scope="col" className="py-2 text-start font-medium">Issued</th>
                <th scope="col" className="py-2 text-start font-medium">Status</th>
                <th scope="col" className="py-2 text-end font-medium">Amount</th>
              </tr>
            </thead>
            <tbody>
              {customer.recent_bills.map((b) => (
                <tr key={b.id} className="border-t border-gray-100 dark:border-gray-800">
                  <td className="py-2 text-gray-700 dark:text-gray-300">{formatDate(b.issued_on)}</td>
                  <td className="py-2 text-gray-500 dark:text-gray-400">{b.status ? humanise(b.status) : "–"}</td>
                  <td className="py-2 text-end font-medium text-gray-800 tabular-nums dark:text-white/90">{b.amount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="text-sm text-gray-500">No bills.</p>
        )}
      </section>
    </div>
  );
}

function CustomerDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const { data, error, reload } = useApi(`customer:${id}`, () => adminApi.customer(id));
  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md data-[side=right]:sm:max-w-md data-[side=right]:w-full">
        <SheetHeader>
          <SheetTitle className="text-lg font-semibold text-gray-800 dark:text-white/90">
            {data?.full_name ?? "Customer"}
          </SheetTitle>
          <SheetDescription className="font-mono text-xs">
            {id}
            {data?.plan ? ` · ${data.plan}` : ""}
          </SheetDescription>
        </SheetHeader>
        {error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : data ? (
          <CustomerPanel customer={data} />
        ) : (
          <div className="space-y-3" aria-busy>
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-8 bg-gray-100 dark:bg-gray-800" />
            ))}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

function Customers() {
  const [filters, setFilters] = useQueryState(["q", "offset", "customer"] as const);
  const offset = Number(filters.offset) || 0;
  const params = { limit: LIMIT, offset, q: filters.q };
  const { data, error, loading, reload } = useApi(`customers:${JSON.stringify(params)}`, () => adminApi.customers(params));
  const onSearch = useCallback((q: string) => setFilters({ q, offset: "" }), [setFilters]);

  return (
    <>
      <PageHeader
        title="Customers"
        description="Invented test customers. Open one to see the details the chat will ask for."
        crumbs={[{ label: "Dashboard", href: "/admin" }, { label: "Customers" }]}
      />
      <Panel>
        <div className="border-b border-gray-100 p-4 sm:px-5 dark:border-gray-800">
          <SearchBox label="Search customers" placeholder="Search name, id, postcode or phone…" value={filters.q} onChange={onSearch} />
        </div>
        {error ? (
          <div className="p-5"><ErrorState error={error} onRetry={reload} /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full" aria-busy={loading}>
              <caption className="sr-only">Customers</caption>
              <thead>
                <tr>
                  <th scope="col" className={tableHead}>Name</th>
                  <th scope="col" className={tableHead}>Date of birth</th>
                  <th scope="col" className={tableHead}>Postcode</th>
                  <th scope="col" className={tableHead}>Phone</th>
                  <th scope="col" className={tableHead}>Plan</th>
                  <th scope="col" className={tableHead}><span className="sr-only">Details</span></th>
                </tr>
              </thead>
              <tbody className={loading && data ? "opacity-60" : undefined}>
                {!data && loading && <LoadingRows cols={6} />}
                {data?.items.map((c) => (
                  <tr key={c.id} className="border-t border-gray-100 hover:bg-gray-50 dark:border-gray-800 dark:hover:bg-white/3">
                    <td className={tableCell}>
                      <span className="block font-medium text-gray-800 dark:text-white/90">{c.full_name}</span>
                      <span className="font-mono text-xs text-gray-400">{c.id}</span>
                    </td>
                    <td className={`${tableCell} whitespace-nowrap`}>{formatDate(c.date_of_birth)}</td>
                    <td className={`${tableCell} whitespace-nowrap`}>{c.postcode}</td>
                    <td className={`${tableCell} whitespace-nowrap`}>{c.phone}</td>
                    <td className={tableCell}>{c.plan ?? "–"}</td>
                    <td className={`${tableCell} text-end`}>
                      <button
                        type="button"
                        onClick={() => setFilters({ customer: c.id })}
                        className="rounded-lg px-3 py-1.5 text-sm font-medium text-brand-500 hover:bg-brand-50 dark:hover:bg-brand-500/10"
                      >
                        Details<span className="sr-only"> for {c.full_name}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data && data.items.length === 0 && <EmptyState>No customers match “{filters.q}”.</EmptyState>}
          </div>
        )}
        {data && <Pager total={data.total} offset={offset} limit={LIMIT} onOffset={(o) => setFilters({ offset: o ? String(o) : "" })} />}
      </Panel>
      {filters.customer && <CustomerDrawer key={filters.customer} id={filters.customer} onClose={() => setFilters({ customer: "" })} />}
    </>
  );
}

export default function CustomersPage() {
  return (
    <Suspense>
      <Customers />
    </Suspense>
  );
}
