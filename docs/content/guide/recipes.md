---
title: Build what whoasks leaves out
description: Add Link rel="alternate" headers around handle, generate a full-text Markdown file from twins, and build other features whoasks leaves out.
navigation:
  order: 6
  title: Recipes
  group: Guides
icon: i-lucide-wrench
---

whoasks uses web APIs only, has no page list, and writes no files.

## Link alternate headers

Wrap `handle` and check `site.ask(request)` to add `Link` on HTML.

```ts [alternate.ts]
import { whoasks } from "whoasks";

const site = whoasks();

// Tell people's browsers and crawlers where the Markdown twin is.
export async function withAlternate(
  request: Request,
  app: (request: Request) => Response | Promise<Response>,
): Promise<Response> {
  const response = await site.handle(request, app);
  const ask = site.ask(request);
  if (ask.form !== "html") return response;
  const path = ask.url.pathname;
  const twin = path.endsWith("/") ? `${path}index.md` : `${path}.md`;
  const copy = new Response(response.body, response);
  copy.headers.append("link", `<${twin}>; rel="alternate"; type="text/markdown"`);
  return copy;
}
```

With a server on `http://localhost:3000` that calls `withAlternate`, a browser's requests for `/docs/guide` and `/` get the header, and `Accept: text/markdown` does not:

```sh
curl -i -H 'Accept: text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' http://localhost:3000/docs/guide
```

```text
HTTP 200
content-type: text/html; charset=utf-8
link: </docs/guide.md>; rel="alternate"; type="text/markdown"
vary: Accept

<main><h1>Guide</h1><p>Hello</p></main>
```

```sh
curl -i -H 'Accept: text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' http://localhost:3000/
```

```text
HTTP 200
content-type: text/html; charset=utf-8
link: </index.md>; rel="alternate"; type="text/markdown"
vary: Accept

<main><h1>Home</h1></main>
```

```sh
curl -i -H 'Accept: text/markdown' http://localhost:3000/docs/guide
```

```text
HTTP 200
content-type: text/markdown; charset=utf-8
vary: Accept

# Guide

Hello
```

> [!NOTE]
> `withAlternate` also adds `Link` to images and 404 pages. To skip them, add it only when `response.ok` is true and `Content-Type` is `text/html`.

## Full-text file from twins

Walk your page list through `handle` and serve the file from a normal route.

```js [build-full.mjs]
import { writeFile } from "node:fs/promises";
import { whoasks } from "whoasks";

const site = whoasks();

// Your app: any function that answers a Request with HTML.
const html = {
  "/docs/guide": "<main><h1>Guide</h1><p>Hello</p></main>",
  "/docs/api": "<main><h1>API</h1><p>Four functions.</p></main>",
};
const app = (request) => {
  const page = html[new URL(request.url).pathname];
  return new Response(page ?? "<h1>Not found</h1>", {
    status: page ? 200 : 404,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
};

const origin = "https://example.com";
const pages = ["/docs/guide", "/docs/api"]; // your own page list
const parts = [];
for (const path of pages) {
  const response = await site.handle(new Request(origin + path + ".md"), app);
  parts.push(await response.text());
}
await writeFile("llms-full.txt", parts.join("\n\n"));
```

```sh
node build-full.mjs && cat llms-full.txt
```

```md
# Guide

Hello

# API

Four functions.
```

## More to build

- **Other frameworks** (Hono, Next, SvelteKit, Astro, Node `http`): call `site.handle` ([Runtimes](/guide/runtimes)).
- **Nuxt module**: `whoasks/h3` Nitro middleware plus a `render.markdown` layer.
- **Agent text format and budget**: return it in `markdown` via [`respond`](/guide/api-routes).
- **`llms.txt` and `sitemap.md`**: generate like `build-full.mjs`.
- **`User-Agent` rules**: an `ask` hook with `vary: ["User-Agent"]` ([Layers](/guide/layers#change-the-pick)).
- **`problem+json` errors**: a `problem` form with `status` in `respond`, or return a `Response` ([Add a form](/guide/layers#add-a-form)).

## Next

- [Layers](/guide/layers), forms, renderers, and hooks.
- [API](/reference/api), functions and types.
