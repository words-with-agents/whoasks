/** One media range from `Accept`, such as `text/*;q=0.5`. Parameters other than q are dropped. */
export interface MediaRange {
  /** Lowercase: 'text/html', 'text/*' or '*\/*'. */
  type: string;
  q: number;
  /** Position in the header. Breaks ties between equal q. */
  order: number;
}

const quoted = /=\s*"(?:[^"\\]|\\.)*"/g;

// RFC 9110 tchar: !#$%&'*+-.^_`|~0-9A-Za-z
const tchar = new Uint8Array(128);
for (let c = 48; c <= 57; c += 1) tchar[c] = 1;
for (let c = 65; c <= 90; c += 1) tchar[c] = 1;
for (let c = 97; c <= 122; c += 1) tchar[c] = 1;
for (const ch of "!#$%&'*+-.^_`|~") tchar[ch.charCodeAt(0)] = 1;

function isToken(text: string, start: number, end: number): boolean {
  if (start >= end) return false;
  for (let i = start; i < end; i += 1) {
    const code = text.charCodeAt(i);
    if (code >= 128 || !tchar[code]) return false;
  }
  return true;
}

function skipWs(text: string, at: number, end: number): number {
  while (at < end && text.charCodeAt(at) <= 32) at += 1;
  return at;
}

function trimEndWs(text: string, start: number, end: number): number {
  while (end > start && text.charCodeAt(end - 1) <= 32) end -= 1;
  return end;
}

// RFC 9110 qvalue: 0 to 1 with at most three decimals. Returns -1 when invalid.
function parseQ(text: string, start: number, end: number): number {
  const len = end - start;
  if (len < 1 || len > 5) return -1;
  const first = text.charCodeAt(start);
  if (first === 49) {
    if (len === 1) return 1;
    if (text.charCodeAt(start + 1) !== 46) return -1;
    for (let i = start + 2; i < end; i += 1) {
      if (text.charCodeAt(i) !== 48) return -1;
    }
    return 1;
  }
  if (first !== 48) return -1;
  if (len === 1) return 0;
  if (text.charCodeAt(start + 1) !== 46) return -1;
  for (let i = start + 2; i < end; i += 1) {
    const c = text.charCodeAt(i);
    if (c < 48 || c > 57) return -1;
  }
  return len === 2 ? 0 : Number(text.slice(start, end));
}

/** The ranges in header order. A range with a malformed type or q is dropped. A header with no range left counts as `*\/*`. */
export function parseAccept(header: string | null | undefined): MediaRange[] {
  if (!header) return [{ type: "*/*", q: 1, order: 0 }];
  // Discard quoted parameter values before splitting on commas and semicolons.
  // Keep the quotes so a quoted q still fails the qvalue check.
  const masked = header.indexOf('"') === -1 ? header : header.replace(quoted, '=""');
  const len = masked.length;
  const ranges: MediaRange[] = [];

  for (let pos = 0; pos <= len;) {
    let comma = masked.indexOf(",", pos);
    if (comma === -1) comma = len;
    const semi = masked.indexOf(";", pos);
    const typeLimit = semi !== -1 && semi < comma ? semi : comma;

    const tStart = skipWs(masked, pos, typeLimit);
    const tEnd = trimEndWs(masked, tStart, typeLimit);
    if (tStart < tEnd) {
      const slash = masked.indexOf("/", tStart);
      if (slash > tStart && slash + 1 < tEnd) {
        const nextSlash = masked.indexOf("/", slash + 1);
        if (
          (nextSlash === -1 || nextSlash >= tEnd) &&
          isToken(masked, tStart, slash) &&
          isToken(masked, slash + 1, tEnd)
        ) {
          const isWildMain = slash - tStart === 1 && masked.charCodeAt(tStart) === 42;
          const isWildSub = tEnd - (slash + 1) === 1 && masked.charCodeAt(slash + 1) === 42;
          if (!isWildMain || isWildSub) {
            let q = 1;
            if (typeLimit < comma) {
              for (let p = typeLimit + 1; p < comma;) {
                let nextSemi = masked.indexOf(";", p);
                if (nextSemi === -1 || nextSemi > comma) nextSemi = comma;
                const eq = masked.indexOf("=", p);
                const nameLimit = eq !== -1 && eq < nextSemi ? eq : nextSemi;
                const nStart = skipWs(masked, p, nameLimit);
                const nEnd = trimEndWs(masked, nStart, nameLimit);
                if (nEnd - nStart === 1 && (masked.charCodeAt(nStart) | 32) === 113) {
                  q =
                    eq === -1 || eq >= nextSemi
                      ? -1
                      : parseQ(
                          masked,
                          skipWs(masked, eq + 1, nextSemi),
                          trimEndWs(masked, eq + 1, nextSemi),
                        );
                  break;
                }
                p = nextSemi + 1;
              }
            }
            if (q >= 0) {
              ranges.push({
                type: masked.slice(tStart, tEnd).toLowerCase(),
                q,
                order: ranges.length,
              });
            }
          }
        }
      }
    }
    if (comma === len) break;
    pos = comma + 1;
  }
  return ranges.length > 0 ? ranges : [{ type: "*/*", q: 1, order: 0 }];
}

function matchesGroup(rangeType: string, type: string, slash: number): boolean {
  if (
    rangeType.length !== slash + 2 ||
    rangeType.charCodeAt(slash) !== 47 ||
    rangeType.charCodeAt(slash + 1) !== 42
  ) {
    return false;
  }
  for (let i = 0; i < slash; i += 1) {
    if (rangeType.charCodeAt(i) !== type.charCodeAt(i)) return false;
  }
  return true;
}

/** The range that applies to a media type: exact, then `type/*`, then `*\/*`. Among duplicates the highest q. */
export function rangeFor(ranges: readonly MediaRange[], type: string): MediaRange | undefined {
  let exact: MediaRange | undefined;
  let group: MediaRange | undefined;
  let any: MediaRange | undefined;
  const slash = type.indexOf("/");
  for (let i = 0; i < ranges.length; i += 1) {
    const range = ranges[i]!;
    const rt = range.type;
    if (rt === type) {
      if (!exact || range.q > exact.q) exact = range;
    } else if (!exact) {
      if (rt === "*/*") {
        if (!any || range.q > any.q) any = range;
      } else if (slash > 0 && matchesGroup(rt, type, slash)) {
        if (!group || range.q > group.q) group = range;
      }
    }
  }
  return exact ?? group ?? any;
}

/** True when the range that applies to `type` has q above 0. */
export function permits(ranges: readonly MediaRange[], type: string): boolean {
  return (rangeFor(ranges, type)?.q ?? 0) > 0;
}
