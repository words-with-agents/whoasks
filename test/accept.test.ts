import { describe, expect, it } from "vite-plus/test";
import { parseAccept, permits, rangeFor } from "../src/accept.ts";

const types = (header: string | null | undefined) =>
  parseAccept(header).map(({ type, q }) => [type, q]);

describe("parseAccept", () => {
  it("reads ranges in header order, lowercase, without parameters other than q", () => {
    expect(parseAccept("Text/HTML;level=1, text/*;q=0.5 , */*;Q=0.1")).toEqual([
      { type: "text/html", q: 1, order: 0 },
      { type: "text/*", q: 0.5, order: 1 },
      { type: "*/*", q: 0.1, order: 2 },
    ]);
  });

  it("ignores a q inside a quoted value even after an escaped quote", () => {
    expect(types(String.raw`text/html;title="a\";q=0;b";q=0.8, text/plain`)).toEqual([
      ["text/html", 0.8],
      ["text/plain", 1],
    ]);
  });

  it("counts a missing, empty or blank header as */*", () => {
    for (const header of [null, undefined, "", "  ", ","]) {
      expect(types(header)).toEqual([["*/*", 1]]);
    }
  });

  it("drops malformed q values and keeps q=0", () => {
    const header = [
      "a/one;q=abc",
      "a/two;q=2",
      "a/three;q=-1",
      "a/four;q=",
      "a/five;q=1.5",
      "a/six;q=0.1234",
      'a/quoted;q="0.5"',
      "a/seven;q=0",
      "a/eight;q=0.125",
      "a/nine;q=1.000",
    ].join(",");
    expect(types(header)).toEqual([
      ["a/seven", 0],
      ["a/eight", 0.125],
      ["a/nine", 1],
    ]);
  });

  it("drops malformed media ranges", () => {
    expect(types("text, */html, a/b/c, /x, x/, té/xt, text/markdown")).toEqual([
      ["text/markdown", 1],
    ]);
  });

  it("counts a header with no readable range as */*", () => {
    expect(types("garbage;q=abc")).toEqual([["*/*", 1]]);
  });

  it("reads a 4 KB header", () => {
    const filler = Array.from({ length: 200 }, (_, i) => `application/x-${i};q=0.1`).join(",");
    const header = `${filler},text/markdown`.padStart(4096, " ");
    expect(header.length).toBeGreaterThanOrEqual(4096);
    const ranges = parseAccept(header);
    expect(ranges).toHaveLength(201);
    expect(ranges.at(-1)).toEqual({ type: "text/markdown", q: 1, order: 200 });
  });
});

describe("rangeFor", () => {
  const ranges = parseAccept("*/*;q=0.1, text/*;q=0.5, text/html;q=0.9");

  it("takes the most specific range: exact, then type/*, then */*", () => {
    expect(rangeFor(ranges, "text/html")?.q).toBe(0.9);
    expect(rangeFor(ranges, "text/markdown")?.q).toBe(0.5);
    expect(rangeFor(ranges, "application/json")?.q).toBe(0.1);
    expect(rangeFor(parseAccept("text/html"), "application/json")).toBeUndefined();
  });

  it("takes the highest q among duplicates", () => {
    expect(rangeFor(parseAccept("text/html;q=0, text/html;q=0.4"), "text/html")).toEqual({
      type: "text/html",
      q: 0.4,
      order: 1,
    });
  });
});

describe("permits", () => {
  it("permits a type whose range has q above 0", () => {
    const ranges = parseAccept("text/html;q=0, text/*;q=0.2");
    expect(permits(ranges, "text/html")).toBe(false);
    expect(permits(ranges, "text/plain")).toBe(true);
    expect(permits(ranges, "application/json")).toBe(false);
  });
});
