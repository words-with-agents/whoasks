// SPDX-License-Identifier: Apache-2.0
// Modified from ViteHub Content to compare two caller-supplied types. See NOTICE.

// Standalone: no import, so `whoasks/preference` loads as one file. It does not share `accept.ts`, which
// drops a range with a malformed q and ignores parameters; this one reads such a q as 1 and matches `charset`.

interface Entry {
  type: string;
  params: Record<string, string>;
  q: number;
}

interface Match {
  q: number;
  specificity: number;
  index: number;
}

// Both types of a comparison are sent as UTF-8, so a range with any other parameter value does not apply.
const served: Readonly<Record<string, string>> = { charset: "utf-8" };

function parse(accept: string | null): Entry[] {
  if (!accept) return [];
  const entries: Entry[] = [];
  for (const part of accept.split(",")) {
    const [range, ...rest] = part.trim().split(";");
    const type = range?.trim().toLowerCase();
    if (!type) continue;
    let q = 1;
    const params: Record<string, string> = {};
    for (const param of rest) {
      const [rawKey, ...value] = param.split("=");
      const key = rawKey?.trim().toLowerCase();
      const text = value
        .join("=")
        .trim()
        .replace(/^"(.*)"$/, "$1");
      if (!key) continue;
      if (key === "q") {
        // A q that is not a number leaves q at 1. Parameters after q are accept-ext, not media type parameters.
        const parsed = Number.parseFloat(text);
        if (!Number.isNaN(parsed)) q = Math.min(Math.max(parsed, 0), 1);
        break;
      }
      params[key] = key === "charset" ? text.toLowerCase() : text;
    }
    entries.push({ type, params, q });
  }
  return entries;
}

/** The best range for `target`: a parameter-free range ranks below one with a parameter, then q breaks ties, then the first listed. */
function match(entries: readonly Entry[], target: string): Match {
  const group = target.split("/")[0];
  let best = { q: 0, rank: 0, specificity: 0, index: Infinity };
  for (const [index, entry] of entries.entries()) {
    const keys = Object.keys(entry.params);
    if (keys.some((key) => served[key] !== entry.params[key])) continue;
    const specificity =
      entry.type === target ? 3 : entry.type === `${group}/*` ? 2 : entry.type === "*/*" ? 1 : 0;
    if (!specificity) continue;
    const rank = specificity * 2 + (keys.length ? 1 : 0);
    if (rank > best.rank || (rank === best.rank && entry.q > best.q)) {
      best = { q: entry.q, rank, specificity, index };
    }
  }
  return { q: best.q, specificity: best.specificity, index: best.index };
}

/**
 * Whether an `Accept` header asks for `preferred` before `fallback`, two types you send as UTF-8: `preferred`
 * needs a higher quality. At the same quality, a type named exactly beats a range such as `text/*`, and else the
 * type listed first wins. When `accept` does not name `preferred`, a range such as `text/*` gives it only when
 * `fallback` is refused. A range whose `charset` is not UTF-8 refuses both, and a q that is not a number counts as 1.
 *
 * `whoasks()` does not use this: its rules treat a malformed q differently. Use it for a choice between two
 * representations outside a `whoasks` route, such as a page that serves HTML or Markdown from one URL.
 */
export function prefersType(accept: string | null, preferred: string, fallback: string): boolean {
  const entries = parse(accept);
  const first = match(entries, preferred);
  const second = match(entries, fallback);
  if (!entries.some((entry) => entry.type === preferred)) return second.q === 0 && first.q > 0;
  if (first.q !== second.q) return first.q > second.q;
  return (
    first.q > 0 &&
    (first.specificity !== second.specificity
      ? first.specificity > second.specificity
      : first.index < second.index)
  );
}
