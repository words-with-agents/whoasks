import { describe, expect, it } from "vite-plus/test";
import { parseAccept, permits } from "../src/accept.ts";
import { whoasks } from "../src/index.ts";
import type { WhoAsks } from "../src/types.ts";
import { clients } from "./clients.ts";
import { agentText, createApp, result } from "./fixtures/h3-app.ts";

const origin = "https://example.com";
const md = "text/markdown; charset=utf-8";
const htmlType = "text/html; charset=utf-8";

/** A cell: status, Content-Type and Vary as literals. `refused` marks an answer the request's Accept does not permit, because the library never refuses in `handle`. */
type Cell = [status: number, contentType: string, vary: string | null, refused?: "refused"];
interface Route {
  name: string;
  path: string;
  /** A twin or ?format= overrides Accept, so the permit check skips it. */
  override?: true;
  cells: Record<string, Cell>;
}

const markdown: Cell = [200, md, "Accept"];
const plain: Cell = [200, "text/plain; charset=utf-8", "Accept"];
const page: Cell = [200, htmlType, "Accept"];
const json: Cell = [200, "application/json", null];
const agentJson: Cell = [200, "application/json", "Accept"];

/** Every client gets Markdown, `text/plain` gets it labelled as plain text. */
const markdownTwin = {
  "claude-code": markdown,
  codex: markdown,
  curl: markdown,
  cursor: markdown,
  "text-plain": plain,
  "application-json": markdown,
  "html-refused": markdown,
  "markdown-and-wildcard": markdown,
};

const routes: Route[] = [
  {
    name: "page",
    path: "/docs/guide",
    cells: {
      "claude-code": markdown,
      codex: page,
      curl: page,
      cursor: markdown,
      "text-plain": plain,
      "application-json": [200, htmlType, "Accept", "refused"],
      "html-refused": markdown,
      "markdown-and-wildcard": markdown,
    },
  },
  { name: "twin", path: "/docs/guide.md", override: true, cells: markdownTwin },
  { name: "?format=md", path: "/docs/guide?format=md", override: true, cells: markdownTwin },
  {
    name: "api with agent text",
    path: "/api/validate",
    cells: {
      "claude-code": markdown,
      codex: agentJson,
      curl: agentJson,
      cursor: markdown,
      "text-plain": plain,
      "application-json": agentJson,
      "html-refused": agentJson,
      "markdown-and-wildcard": markdown,
    },
  },
  {
    name: "api with agent text, twin",
    path: "/api/validate.md",
    override: true,
    cells: markdownTwin,
  },
  {
    name: "api with agent text, ?format=md",
    path: "/api/validate?format=md",
    override: true,
    cells: markdownTwin,
  },
  {
    name: "json-only api",
    path: "/api/data",
    cells: {
      "claude-code": json,
      codex: json,
      curl: json,
      cursor: json,
      "text-plain": [200, "application/json", null, "refused"],
      "application-json": json,
      "html-refused": json,
      "markdown-and-wildcard": json,
    },
  },
];

/** The app behind `handle`, without h3. */
function fakeApp(site: WhoAsks) {
  return (request: Request): Response | Promise<Response> => {
    const { pathname } = new URL(request.url);
    if (pathname === "/docs/guide") {
      return new Response("<main><h1>Guide</h1><p>Hello</p></main>", {
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
    if (pathname === "/api/data") return Response.json({ n: 1 });
    if (pathname === "/api/validate") {
      return site.respond(request, { json: result, markdown: () => agentText(result) });
    }
    return new Response("not found", { status: 404 });
  };
}

const targets: Record<string, (request: Request) => Promise<Response>> = {
  "site.handle with a fake app": (() => {
    const site = whoasks();
    return (request) => site.handle(request, fakeApp(site));
  })(),
  "h3 fixture through app.fetch": (() => {
    const app = createApp(whoasks());
    return (request) => Promise.resolve(app.fetch(request));
  })(),
};

for (const [target, send] of Object.entries(targets)) {
  describe(target, () => {
    it("respects q=0 after a quoted parameter containing a comma", async () => {
      const accept = 'text/markdown;profile="https://example.com/a,b";q=0, text/html;q=0.8';
      const response = await send(new Request(origin + "/docs/guide", { headers: { accept } }));
      expect(response.headers.get("content-type")).toBe(htmlType);
    });

    for (const client of clients) {
      describe(client.id, () => {
        for (const route of routes) {
          it(`${route.name}: ${route.path}`, async () => {
            const headers = new Headers({ accept: client.accept });
            if (client.userAgent) headers.set("user-agent", client.userAgent);
            const response = await send(new Request(origin + route.path, { headers }));
            const [status, contentType, vary, refused] = route.cells[client.id] ?? [];
            expect([
              response.status,
              response.headers.get("content-type"),
              response.headers.get("vary"),
            ]).toEqual([status, contentType, vary]);
            if (!route.override) {
              const type = (response.headers.get("content-type") ?? "").split(";")[0] ?? "";
              expect(permits(parseAccept(client.accept), type)).toBe(refused === undefined);
            }
          });
        }
      });
    }
  });
}
