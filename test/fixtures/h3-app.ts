import { H3, defineHandler, html } from "h3";
import { middleware } from "../../src/h3.ts";
import type { WhoAsks } from "../../src/types.ts";

export const result: Result = { ok: false, url: "https://example.com", errors: [{ code: "E1" }] };
export const agentText = (r: Result): string =>
  `${r.ok ? "ok" : "failed"} validate ${r.errors.length} errors, ${r.url}`;

interface Result {
  ok: boolean;
  url: string;
  errors: { code: string }[];
}

/** An h3 app behind `middleware(site)`: a page, a JSON-only route, a route that `respond`s, a real .md file. */
export function createApp(site: WhoAsks): H3 {
  const app = new H3().use(middleware(site));
  app.get(
    "/docs/guide",
    defineHandler(() => html`<main><h1>Guide</h1><p>Hello</p></main>`),
  );
  app.get(
    "/api/data",
    defineHandler(() => Response.json({ n: 1 })),
  );
  app.get(
    "/api/validate",
    defineHandler((event) =>
      site.respond(event.req, { json: result, markdown: () => agentText(result) }),
    ),
  );
  app.get(
    "/notes.md",
    defineHandler(
      () =>
        new Response("# Notes\n", { headers: { "content-type": "text/markdown; charset=utf-8" } }),
    ),
  );
  app.post(
    "/docs/guide",
    defineHandler(() => "posted"),
  );
  return app;
}
