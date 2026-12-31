import { describe, expect, it } from "vite-plus/test";
import { createSite } from "../examples/content-layer.ts";
import { app as guide } from "../examples/h3.ts";
import worker from "../examples/hono.ts";
import { app as api } from "../examples/api.ts";

const origin = "https://example.com";
const get = (path: string, headers: Record<string, string>) =>
  new Request(origin + path, { headers });
const page = () =>
  new Response("<main><h1>Converted</h1></main>", { headers: { "content-type": "text/html" } });

describe("examples/content-layer.ts", () => {
  const site = createSite(async (path) =>
    path === "/docs/guide" ? { markdown: "# Source\n" } : undefined,
  );

  it("answers a known page with its source Markdown", async () => {
    const response = await site.handle(get("/docs/guide", { accept: "text/markdown" }), page);
    expect(await response.text()).toBe("# Source\n");
  });

  it("converts a page it does not know", async () => {
    const response = await site.handle(get("/docs/other", { accept: "text/markdown" }), page);
    expect(await response.text()).toContain("# Converted");
  });
});

describe("examples/h3.ts", () => {
  it("serves HTML, negotiated Markdown and the .md twin", async () => {
    const html = await guide.fetch(get("/docs/guide", { accept: "text/html" }));
    expect(await html.text()).toContain("<h1>Guide</h1>");
    for (const [path, accept] of [
      ["/docs/guide", "text/markdown"],
      ["/docs/guide.md", "*/*"],
    ] as const) {
      const response = await guide.fetch(get(path, { accept }));
      expect(response.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
      expect(await response.text()).toContain("# Guide");
    }
  });
});

describe("examples/hono.ts", () => {
  it.each(["/docs/guide", "/docs/guide.md"])(
    "gives the route for %s its bindings and execution context on Workers",
    async (path) => {
      const ctx = { waitUntil: () => {}, passThroughOnException: () => {}, props: {} };
      const response = await worker.fetch(get(path, { accept: "*/*" }), { GREETING: "Hi" }, ctx);
      expect(await response.text()).toContain(path.endsWith(".md") ? "# Hi" : "<h1>Hi</h1>");
    },
  );

  it.each(["/docs/guide", "/docs/guide.md"])(
    "answers %s on Node, with no bindings and no execution context",
    async (path) => {
      const response = await worker.fetch(get(path, { accept: "*/*" }));
      expect(response.status).toBe(200);
      expect(await response.text()).toContain(path.endsWith(".md") ? "# Guide" : "<h1>Guide</h1>");
    },
  );
});

describe("examples/api.ts", () => {
  it("sends JSON to a program and text to an agent", async () => {
    const json = await api.fetch(get("/api/validate?url=https://a.dev", { accept: "*/*" }));
    expect(json.headers.get("content-type")).toBe("application/json");
    expect(await json.json()).toMatchObject({ ok: false, url: "https://a.dev" });

    const text = await api.fetch(
      get("/api/validate?url=https://a.dev", { accept: "text/markdown" }),
    );
    expect(text.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    expect(await text.text()).toBe(
      "failed validate 1 errors, https://a.dev\nerror E1 Missing title. fix: Add a <title>",
    );
  });

  it("sends text/plain to Codex's fetch tool", async () => {
    const response = await api.fetch(
      get("/api/validate", {
        accept: "text/markdown, */*",
        "user-agent": "Mozilla/5.0; compatible; ChatGPT-User/1.0; +https://openai.com/bot",
      }),
    );
    expect(response.headers.get("content-type")).toBe("text/plain; charset=utf-8");
    expect(response.headers.get("vary")).toContain("User-Agent");
  });
});
