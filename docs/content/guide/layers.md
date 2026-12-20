---
title: Extend whoasks with layers
description: Write plain layer objects to add a form, render Markdown from your own content source, or adjust the pick with an ask hook.
navigation:
  order: 5
  title: Layers
  group: Guides
icon: i-lucide-layers
---

A layer is a plain object passed to `whoasks(...layers)`. Integrations are functions returning a layer, and every slot is optional (`{}` is valid). See [`Layer`](/reference/api#layer) for all five slots and merge rules.

## Before you start

- Install `whoasks` ([Quick start](/guide/installation)).
- A server that runs the code below on `http://localhost:3000` ([Runtimes](/guide/runtimes)). Replace the address with yours.

## Add a form

```ts [yaml.ts]
import { whoasks, type Layer } from "whoasks";

export const yaml: Layer = {
  forms: { yaml: { types: ["application/yaml"], ext: ".yaml" } },
};

const site = whoasks(yaml);

export function route(request: Request): Promise<Response> {
  return site.respond(request, {
    json: { n: 1 },
    yaml: () => "n: 1\n",
  });
}
```

Each key in `forms` is the form name. `types` lists the form’s media types for `Accept`. Without a named match, the first permitted type wins, else the first. An optional `ext` adds a twin suffix and a dotless `?format=` value. Pass a string or `Response` for YAML; other values go through `JSON.stringify`.

Both `Accept: application/yaml` and `?format=yaml` return this:

```sh
curl -i -H 'Accept: application/yaml' http://localhost:3000/data
```

```text
HTTP 200
content-type: application/yaml
vary: Accept

n: 1

```

```sh
curl -i http://localhost:3000/data
```

```text
HTTP 200
content-type: application/json
vary: Accept

{"n":1}
```

Behind `handle`, twins and `?format=` resolve only for page offers (`html`, rendered forms, and `markdown` when converting). Without a renderer, `/data.yaml` reaches the app as `/data.yaml`, while `?format=yaml` reaches `respond`.

For error responses, add a `problem` form whose object goes through `JSON.stringify`.

```ts [problem.ts]
import { whoasks, type Layer } from "whoasks";

const problem: Layer = {
  forms: { problem: { types: ["application/problem+json"] } },
};
const site = whoasks(problem);
const body = { type: "https://example.com/problems/invalid", title: "Missing title", status: 422 };

export function route(request: Request): Promise<Response> {
  return site.respond(
    request,
    { problem: body, markdown: () => `failed validate. ${body.title}` },
    { status: 422 },
  );
}
```

```sh
curl -i http://localhost:3000/api/validate
```

```text
HTTP 422
content-type: application/problem+json
vary: Accept

{"type":"https://example.com/problems/invalid","title":"Missing title","status":422}
```

```sh
curl -i -H 'Accept: text/markdown' http://localhost:3000/api/validate
```

```text
HTTP 422
content-type: text/markdown; charset=utf-8
vary: Accept

failed validate. Missing title
```

## Render a form from your own source

A renderer returns source Markdown before conversion runs. Here `find` stands for your content source's own lookup.

```ts [content-layer.ts]
import { whoasks, type Layer, type WhoAsks } from "whoasks";

type Find = (path: string) => Promise<{ markdown: string } | undefined>;

// A content source answers for the pages it knows. Returning nothing lets the next renderer try.
export function contentMarkdown(find: Find): Layer {
  return {
    render: {
      markdown: async ({ ask }) => (await find(ask.url.pathname))?.markdown,
    },
  };
}

export function createSite(find: Find): WhoAsks {
  return whoasks(contentMarkdown(find));
}
```

When `find` knows `/docs/guide`, `site.handle` answers `Accept: text/markdown` and calls the app 0 times.

```sh
curl -i -H 'Accept: text/markdown' http://localhost:3000/docs/guide
```

```text
HTTP 200
content-type: text/markdown; charset=utf-8
vary: Accept

# Guide

From the source file.

```

Renderers run only in `handle` for GET and HEAD (never in `respond`, and never under `html`). Rendered forms join the page offers after `html` in layer order. Returning a string sends status `200` with the picked type and `Vary`. Returning `null` or `undefined` tries the next renderer, then the app (and the converter for `markdown`). See [`RenderContext`](/reference/api#render-and-rendercontext).

To check the app's status first, call `next()` and return `undefined` when `!page.ok`.

```ts [content-next.ts]
import type { Layer } from "whoasks";

type Find = (path: string) => Promise<{ markdown: string } | undefined>;

export function contentMarkdown(find: Find): Layer {
  return {
    render: {
      markdown: async ({ ask, next }) => {
        const page = await next();
        // Only the status matters here. Waiting for cancellation can block the other copy.
        void page.body?.cancel().catch(() => undefined);
        if (!page.ok) return undefined;
        return (await find(ask.url.pathname))?.markdown;
      },
    },
  };
}
```

For `/missing` with `Accept: text/markdown` or `?format=md`, the app runs once and its 404 page is converted.

```sh
curl -i -H 'Accept: text/markdown' http://localhost:3000/missing
```

```text
HTTP 404
content-type: text/markdown; charset=utf-8
vary: Accept

# Not found
```

To set headers, return a `Response` with `Content-Type` from `ask.type` (whoasks appends `Vary`).

```ts [cached-layer.ts]
import type { Layer } from "whoasks";

type Find = (path: string) => Promise<{ markdown: string } | undefined>;

export function cachedMarkdown(find: Find): Layer {
  return {
    render: {
      markdown: async ({ ask }) => {
        const source = await find(ask.url.pathname);
        if (!source) return undefined;
        return new Response(source.markdown, {
          headers: { "content-type": `${ask.type}; charset=utf-8`, "cache-control": "max-age=300" },
        });
      },
    },
  };
}
```

```sh
curl -i -H 'Accept: text/markdown' http://localhost:3000/docs/guide
```

```text
HTTP 200
cache-control: max-age=300
content-type: text/markdown; charset=utf-8
vary: Accept

# Guide

From the source file.

```

## Change the pick

An `ask` hook runs in `handle` and `respond` after the negotiation rules and returns `{ form?, type?, vary? }` or nothing.

```ts [codex.ts]
import { whoasks, type Layer } from "whoasks";

// Codex asks for Markdown with a browser-like Accept and rejects text/markdown. Send text/plain to it.
export const codexText: Layer = {
  ask(ask, request) {
    const codex = /ChatGPT-User\//.test(request.headers.get("user-agent") ?? "");
    if (codex && ask.form === "markdown") return { type: "text/plain", vary: ["User-Agent"] };
  },
};

export const site = whoasks(codexText);
```

For `/docs/guide.md` with Codex's headers (`ChatGPT-User`), `site.ask(request)` and `site.handle` return these answers ([What real clients get](/guide/negotiation#what-real-clients-get)).

<!-- prettier-ignore -->
```json
{
  "form": "markdown",
  "type": "text/plain",
  "reason": "layer",
  "acceptable": true,
  "url": "http://localhost:3000/docs/guide",
  "vary": [
    "Accept",
    "User-Agent"
  ]
}
```

```sh
curl -i \
  -H 'Accept: text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' \
  -A 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot' \
  http://localhost:3000/docs/guide.md
```

```text
HTTP 200
content-type: text/plain; charset=utf-8
vary: Accept, User-Agent

# Guide

Hello
```

A change a hook returns is dropped when the request did not allow it. For example, `{ form: "markdown" }` is dropped for `Accept: text/html, text/markdown;q=0`, and `{ form: "html" }` is dropped on a `.md` twin. Name every header the hook reads in `vary`, as `codexText` names `User-Agent`, so caches keep the answers apart; `vary` entries are appended even when the change is dropped. Returning the current pick leaves `reason` alone, and returning nothing lets you log picks.

```ts [log.ts]
import type { Layer } from "whoasks";

export const log: Layer = {
  ask(ask, request) {
    console.log(ask.reason, ask.form, new URL(request.url).pathname);
  },
};
```

Output for `Accept: text/markdown`, `/docs/guide.md`, `?format=md`, a browser, `*/*`, and `Accept: application/json`:

```text
accept markdown /docs/guide
twin markdown /docs/guide.md
query markdown /docs/guide
accept html /docs/guide
default html /docs/guide
default html /docs/guide
```

## Next

- [Build what whoasks leaves out](/guide/recipes), `Link` headers and full-text generation.
- [API](/reference/api#layer), every `Layer` slot and merge rule.
