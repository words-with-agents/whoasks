---
title: Answer an API route in several forms
description: Use site.respond to answer one API route as JSON, Markdown, or HTML, set status and headers, derive Markdown, and return 406 on strict sites.
navigation:
  order: 3
  title: API routes
  group: Guides
icon: i-lucide-braces
---

Call `site.respond(request, renders, init?)` on a route that answers programs and agents differently. It takes any Web `Request` and returns `Promise<Response>`.

## Before you start

- Install `whoasks` ([Quick start](/guide/installation)).

## Answer one route

```ts [validate.ts]
import { whoasks } from "whoasks";

interface Result {
  ok: boolean;
  url: string;
  errors: { code: string; message: string; fix: string }[];
}

// Stands for your own check.
async function validate(url: string | null): Promise<Result> {
  const errors = [{ code: "E1", message: "Missing title", fix: "Add a <title>" }];
  return { ok: false, url: url ?? "", errors };
}

const agentText = (r: Result): string =>
  [
    `${r.ok ? "ok" : "failed"} validate ${r.errors.length} errors, ${r.url}`,
    ...r.errors.map((e) => `error ${e.code} ${e.message}. fix: ${e.fix}`),
  ].join("\n");

const site = whoasks();

export async function route(request: Request): Promise<Response> {
  const result = await validate(new URL(request.url).searchParams.get("url"));
  return site.respond(request, {
    json: result,
    markdown: () => agentText(result),
  });
}
```

In h3, pass `event.req`. Plain `curl` and Codex get `application/json`, Claude Code and Cursor get `text/markdown; charset=utf-8`, and `Accept: text/plain` gets the same text as `text/plain; charset=utf-8`.

```sh
curl -i 'http://localhost:3000/api/validate?url=https://a.dev'
```

```text
HTTP 200
content-type: application/json
vary: Accept

{"ok":false,"url":"https://a.dev","errors":[{"code":"E1","message":"Missing title","fix":"Add a <title>"}]}
```

```sh
curl -i -H 'Accept: text/markdown' 'http://localhost:3000/api/validate?url=https://a.dev'
```

```text
HTTP 200
content-type: text/markdown; charset=utf-8
vary: Accept

failed validate 1 errors, https://a.dev
error E1 Missing title. fix: Add a <title>
```

```sh
curl -i -H 'Accept: text/plain' 'http://localhost:3000/api/validate?url=https://a.dev'
```

```text
HTTP 200
content-type: text/plain; charset=utf-8
vary: Accept

failed validate 1 errors, https://a.dev
error E1 Missing title. fix: Add a <title>
```

```sh
curl -i -H 'Accept: text/html' 'http://localhost:3000/api/validate?url=https://a.dev'
```

```text
HTTP 200
content-type: application/json
vary: Accept

{"ok":false,"url":"https://a.dev","errors":[{"code":"E1","message":"Missing title","fix":"Add a <title>"}]}
```

```sh
curl -i -H 'Accept: application/xml' 'http://localhost:3000/api/validate?url=https://a.dev'
```

```text
HTTP 200
content-type: application/json
vary: Accept

{"ok":false,"url":"https://a.dev","errors":[{"code":"E1","message":"Missing title","fix":"Add a <title>"}]}
```

```sh
curl -i 'http://localhost:3000/api/validate?url=https://a.dev&format=md'
```

```text
HTTP 200
content-type: text/markdown; charset=utf-8
vary: Accept

failed validate 1 errors, https://a.dev
error E1 Missing title. fix: Add a <title>
```

## Key order and defaults

The keys of `renders` are form names (`html`, `markdown`, `json`, or custom forms) in offer order. The first key is the default for `*/*`. Putting `markdown` first answers `*/*` with Markdown.

```sh
curl -i 'http://localhost:3000/api/validate?url=https://a.dev'
```

```text
HTTP 200
content-type: text/markdown; charset=utf-8
vary: Accept

failed validate 1 errors, https://a.dev
error E1 Missing title. fix: Add a <title>
```

Functions may be async and run only when picked. See [WhoAsks](/reference/api#whoasks) for value rules and [Errors](/reference/api#errors) for unknown keys.

## Set status and headers

```ts [status.ts]
import { whoasks } from "whoasks";

const site = whoasks();
const result = {
  ok: false,
  url: "https://a.dev",
  errors: [{ code: "E1", message: "Missing title", fix: "Add a <title>" }],
};
const agentText = () =>
  `failed validate 1 errors, ${result.url}\nerror E1 Missing title. fix: Add a <title>`;

export function route(request: Request): Promise<Response> {
  return site.respond(
    request,
    { json: result, markdown: () => agentText() },
    { status: 422, headers: { "x-check": "v1" } },
  );
}
```

```sh
curl -i -H 'Accept: text/markdown' 'http://localhost:3000/api/validate?url=https://a.dev'
```

```text
HTTP 422
content-type: text/markdown; charset=utf-8
vary: Accept
x-check: v1

failed validate 1 errors, https://a.dev
error E1 Missing title. fix: Add a <title>
```

The `init` argument (`ResponseInit`) applies to whichever form is picked, keeping `init.headers`, setting `Content-Type` to the picked type, and adding `Vary: Accept`. It does not apply to a `Response` value.

## Derive Markdown from HTML

```ts [guide.ts]
import { whoasks } from "whoasks";

const site = whoasks();

export function route(request: Request): Promise<Response> {
  return site.respond(
    request,
    { html: "<main><h1>Guide</h1><p>Hello</p></main>" },
    {
      status: 201,
      headers: {
        "x-app": "1",
        etag: '"abc"',
        "content-length": "39",
        "cache-control": "max-age=60",
      },
    },
  );
}
```

```sh
curl -i -H 'Accept: text/markdown' http://localhost:3000/docs/guide
```

```text
HTTP 201
cache-control: max-age=60
content-type: text/markdown; charset=utf-8
vary: Accept
x-app: 1

# Guide

Hello
```

With `html` and no `markdown`, `respond` offers derived `markdown` last. It keeps status and headers from `init` or an `html` `Response`, dropping `content-length`, `content-encoding`, and `etag`. Without a converter (`whoasks/core` or `convert: false`), nothing is derived and `Accept: text/markdown` gets HTML. Adding a `markdown` key wins over conversion.

## Refuse with 406

```ts [strict.ts]
import { whoasks } from "whoasks";

const site = whoasks({ strict: true });
const result = {
  ok: false,
  url: "https://a.dev",
  errors: [{ code: "E1", message: "Missing title", fix: "Add a <title>" }],
};
const agentText = () =>
  `failed validate 1 errors, ${result.url}\nerror E1 Missing title. fix: Add a <title>`;

export function route(request: Request): Promise<Response> {
  return site.respond(request, { json: result, markdown: () => agentText() });
}
```

```sh
curl -i -H 'Accept: image/png' 'http://localhost:3000/api/validate?url=https://a.dev'
```

```text
HTTP 406
content-type: text/plain; charset=utf-8
vary: Accept

application/json
text/markdown
text/x-markdown
text/plain
```

By default, an unallowed `Accept` gets the first key (`200`). With `strict: true`, `respond` returns `406` (`text/plain; charset=utf-8`, `Vary: Accept`, ignoring `init`), listing offered types without running `renders`. `strict` applies only to `respond`; `handle` never refuses.

Calling strict `respond` directly with `/api/validate.md` and `Accept: text/html` returns `406`. Behind `handle` (or `whoasks/h3`), `handle` rewrites `Accept` to `text/markdown, text/html;q=0.9`, so `respond` returns `200`.

```sh
curl -i -H 'Accept: text/html' 'http://localhost:3000/api/validate.md?url=https://a.dev'
```

```text
HTTP 200
content-type: text/markdown; charset=utf-8
vary: Accept

failed validate 1 errors, https://a.dev
error E1 Missing title. fix: Add a <title>
```

## Behind handle

A `respond` route works behind `handle`. Twins (`/api/validate.md`) and `?format=md` reach `/api/validate`, and routes with both `html` and `markdown` keep their own Markdown. `?format=json` works in `respond`; plain JSON routes pass through `handle` untouched with no `Vary`.

## Next

- [Add a form](/guide/layers#add-a-form), offer YAML or `application/problem+json`.
- [Negotiation](/guide/negotiation), the seven pick rules.
- [API](/reference/api#whoasks), value rules and signatures.
