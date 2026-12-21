// SPDX-License-Identifier: Apache-2.0
// Modified from ViteHub Content to compare two caller-supplied types. See NOTICE.

// Standalone: no import, so `whoasks/preference` loads as one file. It does not share `accept.ts`, which
// drops a range with a malformed q and ignores parameters; this one reads such a q as 1 and matches `charset`.

function skipWs(text: string, at: number, end: number): number {
  while (at < end && text.charCodeAt(at) <= 32) at += 1;
  return at;
}

function trimEndWs(text: string, start: number, end: number): number {
  while (end > start && text.charCodeAt(end - 1) <= 32) end -= 1;
  return end;
}

function eqLower(text: string, start: number, end: number, target: string): boolean {
  if (end - start !== target.length) return false;
  for (let i = 0; i < target.length; i += 1) {
    let c = text.charCodeAt(start + i);
    if (c >= 65 && c <= 90) c |= 32;
    if (c !== target.charCodeAt(i)) return false;
  }
  return true;
}

function eqWildcard(
  text: string,
  start: number,
  end: number,
  target: string,
  slash: number,
): boolean {
  if (
    end - start !== slash + 2 ||
    text.charCodeAt(start + slash) !== 47 ||
    text.charCodeAt(start + slash + 1) !== 42
  ) {
    return false;
  }
  for (let i = 0; i < slash; i += 1) {
    let c = text.charCodeAt(start + i);
    if (c >= 65 && c <= 90) c |= 32;
    if (c !== target.charCodeAt(i)) return false;
  }
  return true;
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
  if (!accept) return false;
  const len = accept.length;
  const prefSlash = preferred.indexOf("/");
  const fallSlash = fallback.indexOf("/");

  let sawPreferred = false;
  let firstQ = 0;
  let firstRank = 0;
  let firstSpec = 0;
  let firstIndex = Infinity;
  let secondQ = 0;
  let secondRank = 0;
  let secondSpec = 0;
  let secondIndex = Infinity;
  let index = 0;

  for (let pos = 0; pos <= len;) {
    let comma = accept.indexOf(",", pos);
    if (comma === -1) comma = len;
    const semi = accept.indexOf(";", pos);
    const typeLimit = semi !== -1 && semi < comma ? semi : comma;
    const tStart = skipWs(accept, pos, typeLimit);
    const tEnd = trimEndWs(accept, tStart, typeLimit);
    if (tStart < tEnd) {
      const isPref = eqLower(accept, tStart, tEnd, preferred);
      if (isPref) sawPreferred = true;
      const isAny = !isPref && eqLower(accept, tStart, tEnd, "*/*");
      const spec1 = isPref
        ? 3
        : prefSlash > 0 && eqWildcard(accept, tStart, tEnd, preferred, prefSlash)
          ? 2
          : isAny
            ? 1
            : 0;
      const spec2 = eqLower(accept, tStart, tEnd, fallback)
        ? 3
        : fallSlash > 0 && eqWildcard(accept, tStart, tEnd, fallback, fallSlash)
          ? 2
          : isAny
            ? 1
            : 0;

      if (spec1 || spec2) {
        let q = 1;
        let hasParam = 0;
        let incompatible = false;
        if (typeLimit < comma) {
          for (let p = typeLimit + 1; p < comma;) {
            let nextSemi = accept.indexOf(";", p);
            if (nextSemi === -1 || nextSemi > comma) nextSemi = comma;
            const eq = accept.indexOf("=", p);
            const nameLimit = eq !== -1 && eq < nextSemi ? eq : nextSemi;
            const kStart = skipWs(accept, p, nameLimit);
            const kEnd = trimEndWs(accept, kStart, nameLimit);
            if (kStart < kEnd) {
              let vStart = eq !== -1 && eq < nextSemi ? skipWs(accept, eq + 1, nextSemi) : nextSemi;
              let vEnd =
                eq !== -1 && eq < nextSemi ? trimEndWs(accept, vStart, nextSemi) : nextSemi;
              if (
                vEnd - vStart >= 2 &&
                accept.charCodeAt(vStart) === 34 &&
                accept.charCodeAt(vEnd - 1) === 34
              ) {
                vStart += 1;
                vEnd -= 1;
              }
              if (kEnd - kStart === 1 && (accept.charCodeAt(kStart) | 32) === 113) {
                // A q that is not a number leaves q at 1. Parameters after q are accept-ext, not media type parameters.
                const parsed = Number.parseFloat(accept.slice(vStart, vEnd));
                if (!Number.isNaN(parsed)) q = parsed < 0 ? 0 : parsed > 1 ? 1 : parsed;
                break;
              }
              // Both types of a comparison are sent as UTF-8, so any other parameter value does not apply.
              if (
                eqLower(accept, kStart, kEnd, "charset") &&
                eqLower(accept, vStart, vEnd, "utf-8")
              ) {
                hasParam = 1;
              } else {
                incompatible = true;
              }
            }
            p = nextSemi + 1;
          }
        }
        if (!incompatible) {
          if (spec1) {
            const rank = spec1 * 2 + hasParam;
            if (rank > firstRank || (rank === firstRank && q > firstQ)) {
              firstQ = q;
              firstRank = rank;
              firstSpec = spec1;
              firstIndex = index;
            }
          }
          if (spec2) {
            const rank = spec2 * 2 + hasParam;
            if (rank > secondRank || (rank === secondRank && q > secondQ)) {
              secondQ = q;
              secondRank = rank;
              secondSpec = spec2;
              secondIndex = index;
            }
          }
        }
      }
      index += 1;
    }
    if (comma === len) break;
    pos = comma + 1;
  }

  if (!sawPreferred) return secondQ === 0 && firstQ > 0;
  if (firstQ !== secondQ) return firstQ > secondQ;
  return (
    firstQ > 0 && (firstSpec !== secondSpec ? firstSpec > secondSpec : firstIndex < secondIndex)
  );
}
