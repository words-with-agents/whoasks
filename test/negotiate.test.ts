import { describe, expect, it } from "vite-plus/test";
import { negotiate } from "../src/negotiate.ts";
import type { Form } from "../src/types.ts";

// The built-in forms of the README.
const forms: Record<string, Form> = {
  html: { types: ["text/html"] },
  markdown: { types: ["text/markdown", "text/x-markdown", "text/plain"], ext: ".md" },
  json: { types: ["application/json"] },
};
const page = ["html", "markdown"];
const api = ["json", "markdown"];

const ask = (accept: string | null, offers = page, url = "https://example.com/docs/guide") =>
  negotiate(new URL(url), accept, forms, offers).ask;
const pick = (accept: string | null, offers = page, url?: string) => {
  const { form, type, reason, acceptable } = ask(accept, offers, url);
  return { form, type, reason, acceptable };
};

describe("real clients", () => {
  const clients = [
    {
      client: "Claude Code WebFetch",
      accept: "text/markdown, text/html, */*",
      page: ["markdown", "text/markdown"],
      api: ["markdown", "text/markdown"],
    },
    {
      client: "Cursor",
      accept:
        "text/markdown,text/html;q=0.9,application/xhtml+xml;q=0.8,application/xml;q=0.7,image/webp;q=0.6,*/*;q=0.5",
      page: ["markdown", "text/markdown"],
      api: ["markdown", "text/markdown"],
    },
    {
      client: "Codex",
      accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      page: ["html", "text/html"],
      api: ["json", "application/json"],
    },
    {
      client: "curl",
      accept: "*/*",
      page: ["html", "text/html"],
      api: ["json", "application/json"],
    },
    {
      client: "Accept: text/plain",
      accept: "text/plain",
      page: ["markdown", "text/plain"],
      api: ["markdown", "text/plain"],
    },
    {
      client: "Accept: application/json",
      accept: "application/json",
      page: ["html", "text/html"],
      api: ["json", "application/json"],
    },
  ];

  for (const row of clients) {
    it(`${row.client} gets ${row.page[1]} on a page and ${row.api[1]} on an API`, () => {
      const onPage = ask(row.accept, page);
      const onApi = ask(row.accept, api);
      expect([onPage.form, onPage.type]).toEqual(row.page);
      expect([onApi.form, onApi.type]).toEqual(row.api);
      expect(onApi.acceptable).toBe(true);
    });
  }

  it("Accept: application/json on a page allows nothing offered", () => {
    expect(ask("application/json").acceptable).toBe(false);
  });
});

describe("rule 1: a twin or ?format= reduces the offers to one form", () => {
  it("serves /docs/guide.md as the Markdown of /docs/guide", () => {
    const result = ask("text/html,*/*;q=0.8", page, "https://example.com/docs/guide.md?x=1");
    expect(result).toMatchObject({ form: "markdown", type: "text/markdown", reason: "twin" });
    expect(result.url.href).toBe("https://example.com/docs/guide?x=1");
  });

  it("serves /index.md as the Markdown of /", () => {
    expect(ask(null, page, "https://example.com/index.md").url.href).toBe("https://example.com/");
    expect(ask(null, page, "https://example.com/docs/index.md").url.href).toBe(
      "https://example.com/docs/",
    );
  });

  it("leaves a path that is only the suffix alone", () => {
    expect(pick(null, page, "https://example.com/docs/.md")).toMatchObject({
      form: "html",
      reason: "default",
    });
  });

  it("ignores a twin of a form that is not offered", () => {
    const result = ask(null, ["html", "json"], "https://example.com/README.md");
    expect(result).toMatchObject({ form: "html", reason: "default" });
    expect(result.url.pathname).toBe("/README.md");
  });

  it("takes ?format= by ext without the dot or by name, and drops it from the URL", () => {
    for (const format of ["md", "markdown"]) {
      const result = ask("text/html", page, `https://example.com/docs/guide?a=1&format=${format}`);
      expect(result).toMatchObject({ form: "markdown", reason: "query" });
      expect(result.url.href).toBe("https://example.com/docs/guide?a=1");
    }
    expect(pick("text/markdown", api, "https://example.com/api?format=json")).toMatchObject({
      form: "json",
      reason: "query",
    });
  });

  it("ignores an unknown ?format= value and leaves it in the URL", () => {
    for (const format of ["csv", "", "MD", "json"]) {
      const result = ask("*/*", page, `https://example.com/docs/guide?format=${format}`);
      expect(result).toMatchObject({ form: "html", reason: "default" });
      expect(result.url.search).toBe(`?format=${format}`);
    }
  });

  it("still checks the forced form against Accept", () => {
    expect(pick("text/html", page, "https://example.com/guide.md")).toEqual({
      form: "markdown",
      type: "text/markdown",
      reason: "twin",
      acceptable: false,
    });
  });
});

describe("rule 2: among named types the highest q wins, then Accept order", () => {
  it("takes the highest q", () => {
    expect(pick("text/html;q=0.5, text/markdown;q=0.8")).toMatchObject({
      form: "markdown",
      reason: "accept",
    });
    expect(pick("text/markdown;q=0.5, text/html;q=0.8")).toMatchObject({
      form: "html",
      reason: "accept",
    });
  });

  it("breaks a tie by Accept order, not by offer order", () => {
    expect(pick("text/markdown, text/html").form).toBe("markdown");
    expect(pick("text/html, text/markdown").form).toBe("html");
    expect(pick("text/html, text/markdown", ["markdown", "html"]).form).toBe("html");
  });

  it("lets a named type beat a wildcard listed before it", () => {
    expect(pick("*/*, text/markdown").form).toBe("markdown");
    expect(pick("*/*;q=1, text/markdown;q=0.5").form).toBe("markdown");
  });

  it("reads duplicates as their highest q", () => {
    expect(pick("text/html;q=0.1, text/markdown;q=0.5, text/html;q=0.9").form).toBe("html");
  });
});

describe("rule 3: with nothing named, the first offer with a permitted type wins", () => {
  it("lets wildcards permit, never prefer", () => {
    expect(pick("text/*")).toMatchObject({ form: "html", reason: "default" });
    expect(pick("*/*", ["markdown", "html"])).toMatchObject({
      form: "markdown",
      reason: "default",
    });
  });

  it("gives Markdown to text/html;q=0, */*", () => {
    expect(pick("text/html;q=0, */*")).toEqual({
      form: "markdown",
      type: "text/markdown",
      reason: "accept",
      acceptable: true,
    });
  });
});

describe("rule 4: nothing offered permitted", () => {
  it("picks the first offer and marks it unacceptable", () => {
    for (const accept of ["image/png", "text/html;q=0, text/markdown;q=0, text/*;q=0", "*/*;q=0"]) {
      expect(pick(accept)).toEqual({
        form: "html",
        type: "text/html",
        reason: "default",
        acceptable: false,
      });
    }
  });

  it("does not let q=0 name or permit a type", () => {
    expect(pick("text/markdown;q=0", ["markdown"])).toMatchObject({ acceptable: false });
    expect(pick("text/markdown;q=0, text/html;q=0.1").form).toBe("html");
  });
});

describe("rule 5: the type sent", () => {
  it("is the named type that won", () => {
    expect(pick("text/x-markdown").type).toBe("text/x-markdown");
    expect(pick("text/plain").type).toBe("text/plain");
  });

  it("is otherwise the form's first permitted type", () => {
    expect(pick("text/markdown;q=0, text/*", ["markdown"]).type).toBe("text/x-markdown");
  });

  it("is otherwise the form's first type", () => {
    expect(pick("image/png", ["markdown"]).type).toBe("text/markdown");
  });
});

describe("rule 6: allow checks a layer's change", () => {
  const negotiation = (accept: string, offers = page, url = "https://example.com/guide") =>
    negotiate(new URL(url), accept, forms, offers);

  it("keeps the pick when the change names neither form nor type", () => {
    const { ask, allow } = negotiation("*/*");
    expect(allow(ask, {})).toBe(ask);
  });

  it("takes a permitted type of the current form", () => {
    const { ask, allow } = negotiation(
      "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      page,
      "https://example.com/guide.md",
    );
    expect(allow(ask, { type: "text/plain" })).toEqual({ form: "markdown", type: "text/plain" });
  });

  it("takes an offered, permitted form and gives it the rule 5 type", () => {
    const { ask, allow } = negotiation("text/html, text/plain;q=0.5");
    expect(allow(ask, { form: "markdown" })).toEqual({ form: "markdown", type: "text/plain" });
  });

  it("drops what the request did not allow", () => {
    const { ask, allow } = negotiation("text/html, text/markdown;q=0.5");
    expect(allow(ask, { form: "json" })).toBeUndefined();
    expect(allow(ask, { type: "text/markdown" })).toBeUndefined();
    expect(allow(ask, { form: "markdown", type: "text/plain" })).toBeUndefined();
    expect(allow(ask, { form: "markdown", type: "application/json" })).toBeUndefined();
    expect(negotiation("text/html").allow(ask, { form: "markdown" })).toBeUndefined();
  });

  it("only offers the forced form after a twin", () => {
    const { ask, allow } = negotiation("*/*", page, "https://example.com/guide.md");
    expect(allow(ask, { form: "html" })).toBeUndefined();
  });
});

it("returns a fresh URL and vary list", () => {
  const url = new URL("https://example.com/guide");
  const result = negotiate(url, "*/*", forms, page).ask;
  expect(result.url).not.toBe(url);
  expect(result.vary).toEqual(["Accept"]);
});

it("names an unknown offer", () => {
  expect(() => ask("*/*", ["html", "yaml"])).toThrow('no form named "yaml"');
});

it("picks from a 4 KB header", () => {
  const filler = Array.from({ length: 200 }, (_, i) => `application/x-${i};q=0.1`).join(",");
  const header = `${filler},text/markdown;q=0.2,text/html;q=0.15`;
  expect(header.length).toBeGreaterThan(4000);
  expect(pick(header)).toMatchObject({ form: "markdown", type: "text/markdown" });
});

describe("generated Accept headers", () => {
  // mulberry32: a seeded generator, so a failure replays.
  function random(seed: number) {
    return () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const next = random(20261206);
  const one = <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)] as T;

  const ranges = [
    "text/html",
    "TEXT/Markdown",
    "text/x-markdown",
    "text/plain",
    "application/json",
    "application/xml",
    "application/xhtml+xml",
    "image/webp",
    "text/*",
    "application/*",
    "*/*",
    "bogus",
    "*/html",
  ];
  const params = [
    "",
    "",
    ";q=0",
    ";q=0.5",
    ";q=1",
    ";q=0.8",
    ";Q=0.3",
    ";q=abc",
    ";q=2",
    ";level=1",
  ];

  // An independent reading of section 2.4, to check the implementation against.
  function permitted(header: string, type: string): boolean {
    const entries = header
      .split(",")
      .map((entry) => entry.split(";").map((part) => part.trim().toLowerCase()))
      .map(([range = "", ...rest]) => ({
        range,
        q: rest.find((p) => p.startsWith("q="))?.slice(2) ?? "1",
      }))
      .filter(
        ({ range, q }) =>
          /^(0(\.\d{0,3})?|1(\.0{0,3})?)$/.test(q) && /^([a-z]+\/[a-z+*.-]+|\*\/\*)$/.test(range),
      );
    if (entries.length === 0) return true;
    for (const range of [type, `${type.split("/")[0]}/*`, "*/*"]) {
      const qs = entries.filter((entry) => entry.range === range).map(({ q }) => Number(q));
      if (qs.length > 0) return Math.max(...qs) > 0;
    }
    return false;
  }

  it("sends a permitted type whenever the pick is acceptable", () => {
    let acceptable = 0;
    for (let i = 0; i < 500; i++) {
      const header = Array.from(
        { length: Math.floor(next() * 6) },
        () => one(ranges) + one(params),
      ).join(one([",", ", "]));
      const offers = one([page, api, ["markdown"], ["html", "markdown", "json"]]);
      const url = one([
        "https://example.com/a",
        "https://example.com/a.md",
        "https://example.com/a?format=json",
      ]);
      const result = ask(header, offers, url);
      const context = { header, offers, url, result };

      expect(forms[result.form]?.types, JSON.stringify(context)).toContain(result.type);
      if (result.acceptable) {
        acceptable++;
        expect(permitted(header, result.type), JSON.stringify(context)).toBe(true);
      } else if (result.reason !== "twin" && result.reason !== "query") {
        const types = offers.flatMap((name) => forms[name]?.types ?? []);
        expect(
          types.some((type) => permitted(header, type)),
          JSON.stringify(context),
        ).toBe(false);
      }
    }
    expect(acceptable).toBeGreaterThan(100);
    expect(acceptable).toBeLessThan(500);
  });
});
