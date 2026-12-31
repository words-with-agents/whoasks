import { IncomingMessage } from "node:http";
import { createRequire } from "node:module";
import { Socket } from "node:net";
import { describe, expect, it, vi } from "vite-plus/test";
import { whoasks } from "../src/index.ts";
import type { Convert } from "../src/types.ts";
import { H3, defineHandler, html, type H3Event } from "h3";
import { middleware } from "../src/h3.ts";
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

  it.each(["/bound", "/bound.md", "/bound?format=md", "/bound/x.md"])(
    "gives the route for %s what the server attached to the request",
    async (path) => {
      const bound = new H3().use(middleware(whoasks()));
      const seen = defineHandler(({ req, context }) => {
        const server = req.runtime?.name;
        const id = context.params?.id ?? "-";
        const line = [server, req.ip, typeof req.waitUntil, context.server, id, "end"].join(" ");
        return html`<h1>${line}</h1>`;
      });
      bound.get("/bound", seen);
      bound.get("/bound/:id", seen);
      const attached: Partial<H3Event["req"]> = {
        runtime: { name: "cloudflare" },
        ip: "203.0.113.7",
        waitUntil: () => {},
        context: { server: "yes" },
      };
      const request = Object.assign(get(path, "*/*"), attached);
      const id = path.startsWith("/bound/") ? "x" : "-";
      expect(await (await bound.fetch(request)).text()).toContain(
        `cloudflare 203.0.113.7 function yes ${id} end`,
      );
    },
  );

  it("keeps the original route parameters when the canonical page returns 404", async () => {
    const bound = new H3().use(middleware(whoasks()));
    bound.get(
      "/bound/:id",
      defineHandler(({ context }) => {
        const id = context.params?.id;
        return id === "x" ? new Response(null, { status: 404 }) : new Response(id);
      }),
    );
    const response = await bound.fetch(get("/bound/x.md", "*/*"));
    expect(await response.text()).toBe("x.md");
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

  it("dispatches a ranged srvx request without patching the global Request", async () => {
    const { NodeRequest } = createRequire(import.meta.resolve("h3"))("srvx/node");
    const req = Object.assign(new IncomingMessage(new Socket()), {
      method: "GET",
      url: "/docs/guide",
      headers: { host: "example.com", accept: "text/markdown", range: "bytes=0-5" },
    });
    const response = await app.fetch(new NodeRequest({ req }));
    expect(await response.text()).toContain("# Guide");
  });

  it("runs a wrapping renderer once for a ranged page", async () => {
    const site = whoasks({
      render: {
        markdown: async (ctx) => `wrap:${await (await ctx.next()).text()}`,
      },
    });
    const request = get("/docs/guide", "text/markdown");
    request.headers.set("range", "bytes=0-5");
    const response = await createApp(site).fetch(request);
    expect(await response.text()).toMatch(/^wrap:<main>/);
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
});
