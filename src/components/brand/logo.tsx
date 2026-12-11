import { cn } from "@/utils";

/** The Chihozhwa Group mark: a monogram tile, with the name beside it when wanted. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-500 text-sm font-semibold tracking-tight text-white",
        className,
      )}
    >
      CG
    </span>
  );
}

export function Logo({
  className,
  subtitle,
  compact = false,
}: {
  className?: string;
  subtitle?: string;
  compact?: boolean;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      {!compact && (
        <span className="flex flex-col leading-tight">
          <span className="text-base font-semibold text-gray-900 dark:text-white">
            Chihozhwa Group
          </span>
          {subtitle && (
            <span className="text-xs text-gray-500 dark:text-gray-400">{subtitle}</span>
          )}
        </span>
      )}
    </span>
  );
}
