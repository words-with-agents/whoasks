---
title: Adapters
description: Plug whoasks into h3 with its middleware, or into Hono, a Cloudflare Worker or any runtime that has a Web Request, through handle.
navigation.order: 7
icon: i-lucide-plug
---

`handle(request, next)` has the shape of `fetch`, so an adapter is a few lines.

## h3

```ts
import { H3 } from "h3";
import { whoasks } from "whoasks";
import { middleware } from "whoasks/h3";

const site = whoasks();

export const app: H3 = new H3().use(middleware(site));
```

`middleware(site)` hands `event.req` to `handle`. For a twin or `?format=`, `handle` rewrites the request, and the middleware dispatches the new one from the top of the app.

`whoasks/h3` needs h3 2.0.8 or later. Nitro v3 runs on h3 v2, so `export default middleware(site)` in `server/middleware/` should work there. We did not try it.

## Hono

No test runs this snippet.

```ts
import { Hono } from "hono";
import { whoasks } from "whoasks";

const site = whoasks();
const routes = new Hono(); // your routes
const app = new Hono();
app.all("*", (c) => site.handle(c.req.raw, (request) => routes.fetch(request)));
```

## Cloudflare Workers

A Worker that serves static assets. No test runs this snippet either.

```ts
import { whoasks } from "whoasks";

const site = whoasks();

export default {
  fetch: (request: Request, env: { ASSETS: Fetcher }) =>
    site.handle(request, (r) => env.ASSETS.fetch(r)),
};
```

mdream uses a wasm build under the `workerd` condition, and a test bundles it for workerd.

## Any Web Request runtime

Call `site.handle(request, next)` with a `Request` and a function that returns the app's `Response`. A server that hands you a Web `Request` can call it this way. The smoke job in CI loads mdream on Node 22.12, the oldest Node whoasks supports, and reports whether it loads on Bun and Deno.

## Wrap the response

`handle` returns a `Response`, so a wrapper can add headers. `site.ask(request)` tells the wrapper what was picked, for example to append a `Link: rel="alternate"` header.

## Not included

There is no Nuxt module, no agent text grammar and no llms.txt generator. Each is a layer or a wrapper on the same API. A generator walks its own page list and calls `site.handle(new Request(origin + path + ".md"), app)`.
