"use client";

import Link from "next/link";
import Markdown, { type Components } from "react-markdown";

/**
 * Returns a same-site path for an href, or null when the link points
 * anywhere else (another site, mailto:, javascript:, a protocol-relative
 * URL). Only same-site links are rendered as links.
 */
export function sameSitePath(href: string | undefined): string | null {
  if (!href) return null;
  const value = href.trim();
  if (value.startsWith("#")) return value;
  if (value.startsWith("//") || value.startsWith("/\\")) return null;
  if (value.startsWith("/")) return value;
  if (typeof window === "undefined") return null;
  try {
    const url = new URL(value, window.location.origin);
    if (url.origin !== window.location.origin) return null;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}

const components: Components = {
  a({ href, children }) {
    const path = sameSitePath(href);
    if (!path) return <span>{children}</span>;
    return (
      <Link href={path} className="font-medium text-brand-600 underline underline-offset-2 hover:text-brand-700">
        {children}
      </Link>
    );
  },
  // Images are never loaded from a reply; the alt text is shown instead.
  img({ alt }) {
    return alt ? <span>{alt}</span> : null;
  },
  p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
  ul: ({ children }) => <ul className="mb-2 list-disc space-y-1 ps-5 last:mb-0">{children}</ul>,
  ol: ({ children }) => <ol className="mb-2 list-decimal space-y-1 ps-5 last:mb-0">{children}</ol>,
  strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
  code: ({ children }) => (
    <code className="rounded bg-gray-100 px-1 py-0.5 text-[0.85em]">{children}</code>
  ),
  pre: ({ children }) => (
    <pre className="mb-2 overflow-x-auto rounded-lg bg-gray-100 p-2 text-xs">{children}</pre>
  ),
  h1: ({ children }) => <p className="mb-1 font-semibold">{children}</p>,
  h2: ({ children }) => <p className="mb-1 font-semibold">{children}</p>,
  h3: ({ children }) => <p className="mb-1 font-semibold">{children}</p>,
  table: ({ children }) => (
    <div className="mb-2 overflow-x-auto">
      <table className="text-xs">{children}</table>
    </div>
  ),
};

/** Renders reply text as Markdown with raw HTML off, no images and same-site links only. */
export function SafeMarkdown({ children }: { children: string }) {
  return (
    <Markdown
      skipHtml
      components={components}
      disallowedElements={["script", "iframe", "object", "embed", "style"]}
      unwrapDisallowed
    >
      {children}
    </Markdown>
  );
}
