"use client";

import { CheckIcon, ChevronRightIcon, CopyIcon } from "@/icons";
import { cn } from "@/utils";
import { useState } from "react";

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          // Clipboard access refused; nothing to do.
        }
      }}
      className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs font-medium text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
    >
      {copied ? <CheckIcon className="size-3.5 text-green-600" /> : <CopyIcon className="size-3.5" />}
      <span aria-live="polite">{copied ? "Copied" : label}</span>
    </button>
  );
}

type Json = unknown;

function isObject(value: Json): value is Record<string, Json> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function Leaf({ value }: { value: Json }) {
  if (value === null) return <span className="text-gray-400">null</span>;
  if (typeof value === "string") {
    return (
      <span className="break-words whitespace-pre-wrap text-green-700 dark:text-green-400">
        &quot;{value}&quot;
      </span>
    );
  }
  if (typeof value === "number") return <span className="text-blue-600 dark:text-blue-400">{value}</span>;
  if (typeof value === "boolean") return <span className="text-purple-600 dark:text-purple-400">{String(value)}</span>;
  return <span className="text-gray-500">{String(value)}</span>;
}

function Node({ name, value, depth }: { name?: string; value: Json; depth: number }) {
  const branch = Array.isArray(value) || isObject(value);
  const [open, setOpen] = useState(depth < 2);
  const label = name !== undefined && (
    <span className="text-gray-700 dark:text-gray-300">{name}: </span>
  );

  if (!branch) {
    return (
      <div className="ps-5">
        {label}
        <Leaf value={value} />
      </div>
    );
  }

  const entries: [string, Json][] = Array.isArray(value)
    ? value.map((v, i) => [String(i), v])
    : Object.entries(value as Record<string, Json>);
  const [openBrace, closeBrace] = Array.isArray(value) ? ["[", "]"] : ["{", "}"];

  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-0.5 rounded text-start hover:bg-gray-100 dark:hover:bg-white/5"
      >
        <ChevronRightIcon className={cn("size-4 text-gray-400 transition-transform", open && "rotate-90")} />
        {label}
        <span className="text-gray-500">
          {openBrace}
          {!open && (
            <span className="px-1 text-xs text-gray-400">
              {entries.length} {Array.isArray(value) ? (entries.length === 1 ? "item" : "items") : entries.length === 1 ? "key" : "keys"}
            </span>
          )}
          {!open && closeBrace}
        </span>
      </button>
      {open && (
        <div className="ms-2 border-s border-gray-200 ps-2 dark:border-gray-700">
          {entries.map(([key, child]) => (
            <Node key={key} name={key} value={child} depth={depth + 1} />
          ))}
        </div>
      )}
      {open && <div className="ps-5 text-gray-500">{closeBrace}</div>}
    </div>
  );
}

/** A collapsible view of a JSON value, with a copy button and a raw view. */
export function JsonViewer({ value, title }: { value: Json; title: string }) {
  const [raw, setRaw] = useState(false);
  const text = JSON.stringify(value, null, 2) ?? "undefined";
  return (
    <div className="overflow-hidden rounded-xl border border-gray-200 dark:border-gray-800">
      <div className="flex items-center justify-between gap-2 border-b border-gray-200 bg-gray-50 px-3 py-2 dark:border-gray-800 dark:bg-white/3">
        <span className="text-xs font-medium tracking-wide text-gray-500 uppercase dark:text-gray-400">
          {title}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setRaw((r) => !r)}
            aria-pressed={raw}
            className="rounded-lg px-2.5 py-1 text-xs font-medium text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-white/5"
          >
            {raw ? "Tree" : "Raw"}
          </button>
          <CopyButton text={text} />
        </div>
      </div>
      <div className="max-h-[28rem] overflow-auto bg-white p-3 font-mono text-xs leading-relaxed dark:bg-gray-900">
        {raw ? (
          <pre className="whitespace-pre-wrap break-words text-gray-800 dark:text-gray-200">{text}</pre>
        ) : (
          <div className="-ms-5">
            <Node value={value} depth={0} />
          </div>
        )}
      </div>
    </div>
  );
}
