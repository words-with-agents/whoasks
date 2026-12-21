// The first 18 assertions were adapted from Apache-2.0-licensed ViteHub Content
// to exercise prefersType instead of acceptsMarkdown. See NOTICE.

import { describe, expect, it } from "vite-plus/test";
import { prefersType } from "../src/preference.ts";

const markdown = (accept: string | null) => prefersType(accept, "text/markdown", "text/html");

describe("prefersType", () => {
  it("uses the last charset before q without clearing unsupported parameters", () => {
    expect(markdown("text/markdown;charset=latin1;charset=utf-8,text/html")).toBe(true);
    expect(markdown("text/markdown;charset=utf-8;charset=latin1,text/html")).toBe(false);
    expect(markdown("text/markdown;level=1;charset=utf-8,text/html")).toBe(false);
    expect(markdown("text/markdown;charset=latin1;q=1;charset=utf-8,text/html")).toBe(false);
  });

  describe("parity with ViteHub's acceptsMarkdown", () => {
    it("reads Accept quality values", () => {
      expect(markdown("text/markdown")).toBe(true);
      expect(markdown("text/markdown;q=0.5, text/html")).toBe(false);
      expect(markdown("text/html;q=0.5, text/markdown")).toBe(true);
      expect(markdown("text/*")).toBe(false);
      expect(markdown("text/plain, text/markdown;q=0.1")).toBe(true);
      expect(markdown("*/*")).toBe(false);
      expect(markdown(null)).toBe(false);
    });

    it("lets the first listed type win when both have the same quality", () => {
      expect(markdown("text/html, text/markdown")).toBe(false);
      expect(markdown("text/html;q=0.8, text/markdown;q=0.8")).toBe(false);
      expect(markdown("text/markdown;q=0.8, text/html;q=0.8")).toBe(true);
      expect(markdown("text/*, text/markdown")).toBe(true);
      expect(markdown("text/html, text/*, text/markdown")).toBe(false);
      expect(markdown("text/html;q=0, text/markdown;q=0, text/*")).toBe(false);
    });

    it("skips a range whose parameters the UTF-8 types do not have", () => {
      expect(markdown("text/html; charset=iso-8859-1, text/markdown")).toBe(true);
      expect(markdown("text/html; charset=utf-8;q=0, text/html, text/markdown")).toBe(true);
      expect(markdown("text/html; charset=UTF-8, text/markdown")).toBe(false);
      expect(markdown("text/markdown; charset=iso-8859-1, text/html")).toBe(false);
      expect(markdown("text/markdown, text/html; charset=utf-8")).toBe(true);
    });
  });

  describe("quality values", () => {
    it("reads a q that is not a number as 1", () => {
      expect(markdown("text/markdown;q=abc, text/html;q=0.5")).toBe(true);
      expect(markdown("text/html;q=abc, text/markdown;q=0.5")).toBe(false);
      expect(markdown("text/markdown;q=, text/html;q=0.5")).toBe(true);
    });

    it("clamps q to the range 0 to 1", () => {
      expect(markdown("text/markdown;q=5, text/html")).toBe(true);
      expect(markdown("text/html, text/markdown;q=5")).toBe(false);
      expect(markdown("text/markdown;q=-1, text/html")).toBe(false);
      expect(markdown("text/markdown;q=-1, text/*")).toBe(false);
    });

    it("compares q as a number, not as written", () => {
      expect(markdown("text/html;q=0.1, text/markdown;q=0.10")).toBe(false);
      expect(markdown("text/markdown;q=0.10, text/html;q=0.1")).toBe(true);
      expect(markdown("text/markdown;q=0.123, text/html;q=0.12")).toBe(true);
    });

    it("ignores the parameters after q", () => {
      expect(markdown("text/markdown;q=0.5;charset=iso-8859-1, text/html;q=0.4")).toBe(true);
    });

    it("never prefers a type with q 0", () => {
      expect(markdown("text/markdown;q=0")).toBe(false);
      expect(markdown("text/markdown;q=0, text/html;q=0")).toBe(false);
    });
  });

  describe("no explicit preferred type", () => {
    it("prefers it through a range only when the fallback is refused", () => {
      expect(markdown("text/html;q=0, */*")).toBe(true);
      expect(markdown("text/html;q=0, text/*;q=0.5")).toBe(true);
      expect(markdown("text/html;q=0, text/plain")).toBe(false);
      expect(markdown("text/html;q=0")).toBe(false);
      expect(markdown("*/*;q=0.5, text/html")).toBe(false);
      expect(markdown("text/*;q=0.5, text/html;q=0.1")).toBe(false);
    });

    it("keeps the fallback when it is named with a higher q than a wildcard", () => {
      expect(markdown("*/*;q=1, text/html;q=0.1")).toBe(false);
    });
  });

  describe("specificity", () => {
    it("lets the type named exactly beat a range at the same q, whatever the order", () => {
      expect(markdown("text/*, text/markdown")).toBe(true);
      expect(markdown("text/markdown, text/*")).toBe(true);
      expect(markdown("*/*, text/markdown, text/html;q=0.5")).toBe(true);
    });

    it("lets a refusing exact range beat a permitting wildcard", () => {
      expect(markdown("text/markdown;q=0, text/*")).toBe(false);
      expect(markdown("text/*;q=0, text/markdown")).toBe(true);
      expect(markdown("text/html;q=0, text/*, text/markdown")).toBe(true);
    });

    it("takes the highest q among repeated ranges of one type", () => {
      expect(markdown("text/markdown;q=0.2, text/markdown;q=0.9, text/html;q=0.5")).toBe(true);
      expect(markdown("text/markdown;q=0.9, text/markdown;q=0.2, text/html;q=0.5")).toBe(true);
    });

    it("ranks a range with a parameter above the same range without one", () => {
      expect(markdown("text/html, text/html; charset=utf-8;q=0, text/markdown")).toBe(true);
      expect(markdown("text/markdown, text/markdown; charset=utf-8;q=0, text/html")).toBe(false);
    });
  });

  describe("order", () => {
    it("breaks a tie by the position of the best range of each type", () => {
      expect(markdown("text/html;q=0.5, text/markdown;q=0.5")).toBe(false);
      expect(markdown("text/markdown;q=0.5, text/html;q=0.5")).toBe(true);
      expect(markdown("text/html;q=0.2, text/markdown;q=0.5, text/html;q=0.5")).toBe(true);
      expect(markdown("text/markdown;q=0.2, text/html;q=0.5, text/markdown;q=0.5")).toBe(false);
    });

    it("skips empty elements without moving the order", () => {
      expect(markdown(",, text/markdown")).toBe(true);
      expect(markdown("text/html,, ,text/markdown")).toBe(false);
    });
  });

  describe("charset and quoted parameters", () => {
    it("reads a quoted charset", () => {
      expect(markdown('text/html; charset="UTF-8", text/markdown')).toBe(false);
      expect(markdown('text/html; charset="iso-8859-1", text/markdown')).toBe(true);
      expect(markdown('text/markdown; charset="utf-8", text/html')).toBe(true);
    });

    it("skips a range with a parameter other than charset", () => {
      expect(markdown("text/html; level=1, text/markdown")).toBe(true);
      expect(markdown("text/markdown; profile=x, text/html")).toBe(false);
      expect(markdown("text/html; charset=utf-8; level=1, text/markdown")).toBe(true);
    });

    it("ignores a parameter with no name", () => {
      expect(markdown("text/html; =x, text/markdown")).toBe(false);
    });

    it("compares the type and the parameter names without case", () => {
      expect(markdown("Text/Markdown, TEXT/HTML")).toBe(true);
      expect(markdown("TEXT/HTML, Text/Markdown")).toBe(false);
      expect(markdown("text/html; CHARSET=utf-8, text/markdown")).toBe(false);
    });
  });

  describe("other types", () => {
    const json = (accept: string | null) => prefersType(accept, "application/json", "text/html");

    it("compares any two types", () => {
      expect(json("application/json, text/html")).toBe(true);
      expect(json("text/html, application/json;q=0.5")).toBe(false);
      expect(json("text/html;q=0.5, application/json;q=0.9")).toBe(true);
      expect(json("application/*")).toBe(true);
      expect(json("text/*")).toBe(false);
      expect(json("*/*")).toBe(false);
      expect(json(null)).toBe(false);
    });

    it("leaves the order of the arguments to the caller", () => {
      expect(prefersType("text/html, text/markdown", "text/html", "text/markdown")).toBe(true);
      expect(prefersType("text/markdown, text/html", "text/html", "text/markdown")).toBe(false);
    });
  });
});
