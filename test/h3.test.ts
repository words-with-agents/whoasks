import { describe, expect, it, vi } from "vite-plus/test";
import { H3 } from "h3";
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

  it("answers an unchanged twin with the app's 304", async () => {
    const lastModified = "Tue, 01 Dec 2026 00:00:00 GMT";
    const paths: string[] = [];
    const dated = new H3().use(middleware(whoasks()));
    dated.get("/guide", (event) => {
      paths.push(event.url.pathname);
      return event.req.headers.get("if-modified-since") === lastModified
        ? new Response(null, { status: 304, headers: { "last-modified": lastModified } })
        : new Response("<h1>Guide</h1>", { headers: { "content-type": "text/html" } });
    });
    const request = new Request(`${origin}/guide.md`, {
      headers: { "if-modified-since": lastModified },
    });
    const response = await dated.fetch(request);
    expect(response.status).toBe(304);
    expect(response.headers.get("vary")).toBe("Accept");
    expect(paths).toEqual(["/guide"]);
  });
});
