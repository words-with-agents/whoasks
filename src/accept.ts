/** One media range from `Accept`, such as `text/*;q=0.5`. Parameters other than q are dropped. */
export interface MediaRange {
  /** Lowercase: 'text/html', 'text/*' or '*\/*'. */
  type: string;
  q: number;
  /** Position in the header. Breaks ties between equal q. */
  order: number;
}

const token = /^[\w!#$%&'*+.^`|~-]+$/;
// RFC 9110 qvalue: 0 to 1 with at most three decimals.
const qvalue = /^(?:0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/;

/** The ranges in header order. A range with a malformed type or q is dropped. A header with no range left counts as `*\/*`. */
export function parseAccept(header: string | null | undefined): MediaRange[] {
  const ranges: MediaRange[] = [];
  // Discard quoted parameter values before splitting on commas and semicolons.
  // Keep the quotes so a quoted q still fails the qvalue check.
  const masked = (header ?? "").replace(/=\s*"(?:[^"\\]|\\.)*"/g, '=""');
  for (const part of masked.split(",")) {
    const [range = "", ...params] = part.split(";");
    const type = range.trim().toLowerCase();
    const [main = "", sub = "", ...rest] = type.split("/");
    if (!token.test(main) || !token.test(sub) || rest.length > 0) continue;
    if (main === "*" && sub !== "*") continue;
    const q = params
      .map((param) => param.split("="))
      .find(([name]) => name?.trim().toLowerCase() === "q");
    const value = q ? (q[1] ?? "").trim() : "1";
    if (!qvalue.test(value)) continue;
    ranges.push({ type, q: Number(value), order: ranges.length });
  }
  return ranges.length > 0 ? ranges : [{ type: "*/*", q: 1, order: 0 }];
}

/** The range that applies to a media type: exact, then `type/*`, then `*\/*`. Among duplicates the highest q. */
export function rangeFor(ranges: readonly MediaRange[], type: string): MediaRange | undefined {
  for (const name of [type, `${type.slice(0, type.indexOf("/"))}/*`, "*/*"]) {
    let best: MediaRange | undefined;
    for (const range of ranges) {
      if (range.type === name && (!best || range.q > best.q)) best = range;
    }
    if (best) return best;
  }
  return undefined;
}

/** True when the range that applies to `type` has q above 0. */
export function permits(ranges: readonly MediaRange[], type: string): boolean {
  return (rangeFor(ranges, type)?.q ?? 0) > 0;
}
