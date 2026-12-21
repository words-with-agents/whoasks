/** Stop at the field boundary so missing delimiters never rescan later fields. */
export function scanTo(text: string, start: number, end: number, delimiter: string): number {
  while (start < end && text[start] !== delimiter) start += 1;
  return start;
}
