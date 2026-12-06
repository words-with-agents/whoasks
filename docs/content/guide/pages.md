---
title: Pages
description: handle wraps an app, converts its HTML pages to Markdown with mdream and lets real .md files and assets pass through.
navigation.order: 4
icon: i-lucide-file-text
---

`handle(request, next)` wraps a whole app. `next` is your app, with the shape of `fetch`.

```ts
const site = whoasks();

export default {
  fetch: (request: Request) => site.handle(request, (r) => app.fetch(r)),
};
```

## What it does

- A method other than GET or HEAD goes to `next` untouched.
- A request that picks HTML goes to `next`. The HTML response gets `Vary: Accept`.
- A request that picks Markdown goes to `next` as the canonical URL, and `handle` converts the HTML page it gets back.
- A 2xx response already in the picked type passes as is. A route that calls [`respond`](/guide/api-routes) works behind `handle` this way.

## Twins and `?format=`

For `/docs/guide.md` or `/docs/guide?format=md`, your app sees `/docs/guide` with `Accept: text/html, text/markdown;q=0.9`. HTML comes first, so a `handle` further down passes it through. Your app answers with its HTML page, and `handle` converts it.

## Real files and assets

A file such as `/README.md` is no HTML page. When the canonical URL does not answer with HTML, `handle` sends the original request to `next`, so the file is served as it is. Images, scripts and other assets pick HTML on `*/*`, so they pass through too.

## Conversion

`import { whoasks } from "whoasks"` is `whoasks/core` with `{ convert: mdream() }` as the first layer. `mdream(options)` calls `htmlToMarkdown(html, { minimal: true, origin: url.origin, ...options })`. Links become absolute and the page's navigation is dropped.

```ts
import { whoasks, mdream } from "whoasks";

whoasks({ convert: mdream({ frontmatter: false }) }); // change its options
whoasks({ convert: (html) => turndown.turndown(html) }); // swap it
whoasks({ convert: false }); // turn it off
```

The response keeps its status. `content-length`, `content-encoding` and `etag` are dropped, because they described the HTML bytes.

## Without mdream

Import from `whoasks/core` to keep mdream out of a bundle. It has no converter until you pass one, so `handle` does not offer Markdown for a page that no layer renders.

mdream loads a native binary on Node. Under the `workerd` and `edge-light` export conditions it uses a wasm build that has no Node builtin. A test bundles it for workerd.

## Pages that already have Markdown

A page written in Markdown does not need conversion. A [`render` layer](/guide/layers#a-content-layer) returns the source Markdown, and mdream converts the pages it does not know.
