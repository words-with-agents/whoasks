import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";
import { mdream } from "../src/mdream.ts";

const html = readFileSync(new URL("fixtures/guide.html", import.meta.url), "utf8");
const golden = readFileSync(new URL("golden/guide.md", import.meta.url), "utf8");
const url = new URL("https://docs.example.com/guide");
const ctx = { request: new Request(url), url };

describe("mdream", () => {
  it("converts the fixture to the golden file", async () => {
    expect(await mdream()(html, ctx)).toBe(golden);
  });

  it("lets caller options override the defaults", async () => {
    const out = await mdream({ frontmatter: false })(html, ctx);
    expect(out).not.toContain("---");
    expect(out).toContain("# Getting started");
  });
});
