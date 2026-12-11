const timeFormat = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
});

const dateTimeFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

function parse(value: string | null | undefined) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatTime(value: string | null | undefined) {
  const date = parse(value);
  return date ? timeFormat.format(date) : "";
}

export function formatDateTime(value: string | null | undefined) {
  const date = parse(value);
  return date ? dateTimeFormat.format(date) : "–";
}

export function formatDate(value: string | null | undefined) {
  const date = parse(value);
  return date ? dateFormat.format(date) : "–";
}

export function formatMs(ms: number | null | undefined) {
  if (ms === null || ms === undefined) return "–";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(ms < 10_000 ? 2 : 1)} s`;
}

export function formatNumber(value: number | null | undefined) {
  return value === null || value === undefined
    ? "–"
    : new Intl.NumberFormat("en-GB").format(value);
}

/** "customer care team" -> "Customer care team"; "hand_off" -> "Hand off". */
export function humanise(value: string | null | undefined) {
  if (!value) return "";
  const text = value.replace(/_/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}
