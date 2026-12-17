---
title: Quick start
description: Install whoasks, put site.handle in front of an app, and run check.mjs to verify HTML, Markdown, and twin URL responses.
navigation:
  order: 1
icon: i-lucide-download
---

Put `site.handle` in front of a fetch handler, then check three answers: HTML, Markdown, and the page's twin, the same URL with `.md` added.

::callout{title="Ask your coding agent to add it"}

```text
Add whoasks to this app, following https://whoasks.wordswithagents.com/guide/installation.
Put site.handle in front of the app so its HTML pages also answer as Markdown, and call site.respond in routes that return data.
Then run curl three times against one page: with -H 'Accept: text/markdown', with the .md twin URL, and with no header. Check the Content-Type and Vary of each.
```

::

## Before you start

- Node 22.12 or later.
- ES modules: whoasks has no CommonJS build, so load it with `import`.

::steps

### Install whoasks

```sh pm
pnpm add whoasks
```

### Write check.mjs

`site.handle(request, next)` wraps any function that takes a Web `Request` and returns a `Response` or a promise of one.

```js [check.mjs]
import { whoasks } from "whoasks";

const site = whoasks();

// Stands for your app: any function from a Request to a Response.
const app = () =>
  new Response("<main><h1>Guide</h1><p>Hello</p></main>", {
    headers: { "content-type": "text/html; charset=utf-8" },
  });

const requests = [
  ["/docs/guide", { accept: "text/html" }],
  ["/docs/guide", { accept: "text/markdown" }],
  ["/docs/guide.md", {}],
];

for (const [path, headers] of requests) {
  const request = new Request(`http://localhost${path}`, { headers });
  const response = await site.handle(request, app);
  console.log("GET", path, headers.accept ? `Accept: ${headers.accept}` : "");
  console.log(response.status, response.headers.get("content-type"));
  console.log(`vary: ${response.headers.get("vary")}`);
  console.log(`${await response.text()}\n`);
}
```

### Run it and check the output

```sh
node check.mjs
```

Compare the status, `content-type`, and `vary` against this output:

```text
GET /docs/guide Accept: text/html
200 text/html; charset=utf-8
vary: Accept
<main><h1>Guide</h1><p>Hello</p></main>

GET /docs/guide Accept: text/markdown
200 text/markdown; charset=utf-8
vary: Accept
# Guide

Hello

GET /docs/guide.md
200 text/markdown; charset=utf-8
vary: Accept
# Guide

Hello

```

The first request keeps HTML (`200`, `text/html; charset=utf-8`). Both `Accept: text/markdown` and `/docs/guide.md` return Markdown (`200`, `text/markdown; charset=utf-8`), and all three carry `vary: Accept`.

::

## Next

- [Use whoasks on h3, Nitro, Hono or Workers](/guide/runtimes), wire `handle` into your server.
- [Answer an API route in several forms](/guide/api-routes), serve JSON, Markdown, or HTML with `respond`.
- [Pages and Markdown twins](/guide/pages), see how `handle` treats twins, `?format=`, assets, and errors.
- [API](/reference/api), every import path, method, and type.
