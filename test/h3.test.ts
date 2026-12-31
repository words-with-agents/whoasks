import { H3, serve } from "h3";
import { describe, expect, it, vi } from "vite-plus/test";
import { middleware } from "../src/h3.ts";
import { whoasks } from "../src/index.ts";
import type { Convert } from "../src/types.ts";
import { agentText, createApp, result } from "./fixtures/h3-app.ts";

const origin = "https://example.com";
const get = (path: string, accept?: string, init?: RequestInit) =>
  new Request(origin + path, { ...init, headers: accept ? { accept } : {} });

describe("whoasks/h3", () => {
  const app = createApp(whoasks());

  it("passes HTML through with Vary", async () => {
    const response = await app.fetch(get("/docs/guide", "text/html"));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
    expect(response.headers.get("vary")).toBe("Accept");
    expect(await response.text()).toContain("<h1>Guide</h1>");
  });

  it("converts the page to Markdown when the request asks for it", async () => {
    const response = await app.fetch(get("/docs/guide", "text/markdown"));
    expect(response.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    expect(response.headers.get("vary")).toBe("Accept");
    expect(await response.text()).toContain("# Guide");
  });

  it("answers the .md twin through the whole app", async () => {
    const response = await app.fetch(get("/docs/guide.md", "*/*"));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    expect(await response.text()).toContain("# Guide");
  });

  it("converts a twin with Accept text/markdown once, not twice", async () => {
    const convert = vi.fn<Convert>((body) => `md:${body}`);
    const counted = createApp(whoasks({ convert }));
    const response = await counted.fetch(get("/docs/guide.md", "text/markdown"));
    expect(response.status).toBe(200);
    expect(convert).toHaveBeenCalledTimes(1);
    expect(await response.text()).toMatch(/^md:<main>/);
  });

  it("leaves a POST alone", async () => {
    const response = await app.fetch(get("/docs/guide", "text/markdown", { method: "POST" }));
    expect(await response.text()).toBe("posted");
    expect(response.headers.get("vary")).toBeNull();
  });

  it("lets a route's own respond answer", async () => {
    const markdown = await app.fetch(get("/api/validate", "text/markdown"));
    expect(markdown.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    expect(await markdown.text()).toBe(agentText(result));
    const json = await app.fetch(get("/api/validate", "*/*"));
    expect(json.headers.get("content-type")).toBe("application/json");
    expect(await json.json()).toEqual(result);
    const twin = await app.fetch(get("/api/validate.md", "*/*"));
    expect(await twin.text()).toBe(agentText(result));
  });

  it("serves a real .md route as the app sends it", async () => {
    const response = await app.fetch(get("/notes.md", "*/*"));
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("# Notes\n");
  });

  it("keeps Content-Length on HTML over a socket", async () => {
    const body = "<h1>Guía</h1>";
    const bytes = new TextEncoder().encode(body);
    const server = serve(
      new H3()
        .use(middleware(whoasks()))
        .use(({ res }) => res.headers.set("content-type", "text/html"))
        .get("/string", () => body)
        .get("/bytes", () => bytes),
      { port: 0, hostname: "127.0.0.1", silent: true },
    );
    try {
      await server.ready();
      for (const path of ["/string", "/bytes"]) {
        const response = await fetch(new URL(path, server.url), {
          headers: { accept: "text/html" },
        });
        expect(response.headers.get("content-length"), path).toBe(String(bytes.length));
        expect(response.headers.get("vary"), path).toBe("Accept");
        expect(await response.text(), path).toBe(body);
      }
    } finally {
      await server.close(true);
    }
  });
});
