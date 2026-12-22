/** About 240 characters of `text` around the first match of `q` (case-insensitive). */
export function snippet(text: string, q: string, width = 240): string {
  const flat = text.replace(/\s+/g, " ").trim();
  const i = flat.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return flat.slice(0, width) + (flat.length > width ? "…" : "");
  const start = Math.max(0, i - Math.floor((width - q.length) / 2));
  const end = Math.min(flat.length, start + width);
  return `${start > 0 ? "…" : ""}${flat.slice(start, end)}${end < flat.length ? "…" : ""}`;
}
