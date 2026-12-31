---
title: Use whoasks on h3, Nitro, Hono or Workers
description: Wire site.handle into h3, Nitro, Hono, Cloudflare Workers, or any fetch handler, and check runtime support across Node, Bun, Deno, and workerd.
navigation:
  order: 2
  title: Runtimes
  group: Guides
icon: i-lucide-server
---

`site.handle(request, next)` has the shape of `fetch`, so every runtime uses one call.

## Before you start

- Install `whoasks` ([Quick start](/guide/installation)).
- For `whoasks/h3`, install the optional peer dependency `h3` `^2.0.8`.

## h3

`whoasks/h3` is the only framework adapter in the package. `middleware(site)` passes `event.req` to `handle`, and dispatches rewritten twin or `?format=` requests from the top via `event.app.fetch`. The new request keeps `runtime`, `ip`, `waitUntil` and a shallow copy of the server context. Each route gets its own match and parameters, so a 404 on `/page` leaves the parameters for `/page.md` intact. Tests use a simulated request.

```js [app.mjs]
import { H3, defineHandler, html, serve } from "h3";
import { whoasks } from "whoasks";
import { middleware } from "whoasks/h3";

const site = whoasks();

export const app = new H3().use(middleware(site));

app.get(
  "/docs/guide",
  defineHandler(
    () =>
      html`<main>
        <h1>Guide</h1>
        <p>Hello</p>
      </main>`,
  ),
);

serve(app, { port: 38417 });
```

Start the server (`➜ Listening on: http://localhost:38417/ (all interfaces)`):

```sh
node app.mjs
```

```text
$ curl -i -H 'Accept: text/markdown' http://localhost:38417/docs/guide
HTTP/1.1 200
content-type: text/markdown; charset=utf-8
vary: Accept
Date: Thu, 17 Dec 2026 09:44:53 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

# Guide

Hello

$ curl -i http://localhost:38417/docs/guide.md
HTTP/1.1 200
content-type: text/markdown; charset=utf-8
vary: Accept
Date: Thu, 17 Dec 2026 09:44:53 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

# Guide

Hello

$ curl -i http://localhost:38417/docs/guide
HTTP/1.1 200
content-type: text/html; charset=utf-8
vary: Accept
Date: Thu, 17 Dec 2026 09:44:53 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

<main>
        <h1>Guide</h1>
        <p>Hello</p>
      </main>

$ curl -i 'http://localhost:38417/docs/guide?format=md'
HTTP/1.1 200
content-type: text/markdown; charset=utf-8
vary: Accept
Date: Thu, 17 Dec 2026 09:44:53 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

# Guide

Hello

$ curl -i -H 'Accept: text/markdown' http://localhost:38417/missing
HTTP/1.1 404
content-type: application/json;charset=UTF-8
content-length: 94
Date: Thu, 17 Dec 2026 09:44:53 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"status":404,"message":"Cannot find any route matching [GET] http://localhost:38417/missing"}
```

`/docs/guide.md` works with no extra route, real `.md` routes keep their own response, and h3's JSON 404 passes through untouched.

## Nitro

Needs Nitro 3, which runs on h3 2.

```ts [server/middleware/whoasks.ts]
import { whoasks } from "whoasks";
import { middleware } from "whoasks/h3";

export default middleware(whoasks());
```

## Hono

```ts [app.ts]
import { Hono, type ExecutionContext } from "hono";
import { whoasks } from "whoasks";

const site = whoasks();

export const routes: Hono<{ Bindings: { GREETING?: string } }> = new Hono();

routes.get("/docs/guide", (c) => c.html(`<main><h1>${c.env?.GREETING ?? "Guide"}</h1></main>`));

export default {
  // Hono takes the bindings and the execution context as arguments, so pass both on.
  fetch: (request: Request, env?: object, ctx?: ExecutionContext): Promise<Response> =>
    site.handle(request, async (page) => routes.fetch(page, env, ctx)),
};
```

On Workers the route gets its bindings and `c.executionCtx`. On Node both arguments are absent and the same code runs.

## Cloudflare Workers

```ts [worker.ts]
import { whoasks } from "whoasks";

const site = whoasks();
const page = "<!doctype html><title>Guide</title><h1>Guide</h1><p>Hello from a Worker.</p>";
const html = { headers: { "content-type": "text/html; charset=utf-8" } };

const worker: { fetch: (request: Request) => Promise<Response> } = {
  fetch: (request) => site.handle(request, () => new Response(page, html)),
};

export default worker;
```

For static assets, pass `(r) => env.ASSETS.fetch(r)` as `next`. Under `workerd` and `edge-light`, `whoasks` bundles with no Node builtin and ships mdream's `.wasm` build. See [Converter](/guide/converter) to omit it.

## Any fetch handler

```ts [server.ts]
import { whoasks } from "whoasks";

const site = whoasks();
const app = (_request: Request): Response =>
  new Response("<main><h1>Guide</h1><p>Hello</p></main>", {
    headers: { "content-type": "text/html; charset=utf-8" },
  });

export default {
  fetch: (request: Request): Promise<Response> => site.handle(request, app),
};
```

## Runtime support

The repository's tests call the h3 app, the Hono app and a plain fetch handler in Node, and run the Worker above in Miniflare. A test runs the Hono snippet with and without bindings. No test runs the Nitro snippet.

| Runtime     | `whoasks/core` | `whoasks` (with mdream)      |
| ----------- | -------------- | ---------------------------- |
| Node 22.12+ | Supported      | Supported (native binary)    |
| Bun         | Supported      | Reported in CI, not required |
| Deno 2      | Supported      | Reported in CI, not required |
| `workerd`   | Supported      | Supported (`.wasm` build)    |

## Next

- [Pages and Markdown twins](/guide/pages), how `handle` treats every request and response.
- [Answer an API route in several forms](/guide/api-routes), serve JSON, Markdown, or HTML with `respond`.
- [Change the HTML to Markdown converter](/guide/converter), tune mdream or bundle without it.
