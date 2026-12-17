---
title: Change the HTML to Markdown converter
description: See what mdream keeps and drops, pass options, plug in your own converter, turn conversion off, or drop mdream with whoasks/core.
navigation:
  order: 4
  title: Converter
  group: Guides
icon: i-lucide-file-code
---

Configure [mdream](https://github.com/harlan-zw/mdream), plug in your own converter, turn conversion off, or use `whoasks/core` to omit mdream.

## Before you start

- Install `whoasks` ([Quick start](/guide/installation)).
- A server behind `handle` ([Runtimes](/guide/runtimes)). The first two captures serve `guide.html` at `https://docs.example.com/guide`; the rest use `http://localhost:3000`, where only `/docs/guide` exists.

## What mdream keeps and drops

Importing `whoasks` from `"whoasks"` defaults to `mdream()`, calling `htmlToMarkdown(html, { minimal: true, origin: url.origin, ...options })`. Conversion in `handle` runs only for `markdown`.

<!-- prettier-ignore -->
```html [guide.html]
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Getting started</title>
    <meta name="description" content="Install the package and answer your first request." />
  </head>
  <body>
    <nav>
      <a href="/">Home</a>
      <a href="/docs">Docs</a>
      <a href="/blog">Blog</a>
    </nav>
    <main>
      <h1>Getting started</h1>
      <p>Install <code>whoasks</code> and read <a href="/docs/api">the API reference</a>.</p>
      <h2>Install</h2>
      <pre><code class="language-sh">pnpm add whoasks</code></pre>
      <h2>Next steps</h2>
      <ul>
        <li>Pick a form per request</li>
        <li>Read <a href="https://example.com/changelog?utm_source=newsletter&amp;utm_medium=email&amp;page=2">the changelog</a></li>
      </ul>
    </main>
    <footer>
      <p>Copyright 2026 Example</p>
      <a href="/privacy">Privacy</a>
    </footer>
  </body>
</html>
```

```sh
curl -i -H 'Accept: text/markdown' https://docs.example.com/guide
```

````text
HTTP 200
content-type: text/markdown; charset=utf-8
vary: Accept

---
title: "Getting started"
meta:
  description: "Install the package and answer your first request."
---

# Getting started

Install `whoasks` and read [the API reference](https://docs.example.com/docs/api).

## Install

```sh
pnpm add whoasks
```

## Next steps

- Pick a form per request
- Read [the changelog](https://example.com/changelog?page=2)
````

Relative links become absolute, `<nav>` and `<footer>` are dropped, `utm_source` and `utm_medium` are stripped while `page=2` stays, and `<title>` and the meta description become front matter.

## Change options, swap, or turn off

```ts [convert.ts]
import { whoasks, mdream, type Convert } from "whoasks";

// Drop front matter.
export const noFrontmatter = whoasks({ convert: mdream({ frontmatter: false }) });

// Use your own converter.
const custom: Convert = (html, { url }) =>
  `# From ${url.pathname}\n\n${html.length} characters of HTML\n`;
export const withCustom = whoasks({ convert: custom });

// Turn conversion off.
export const noConvert = whoasks({ convert: false });
```

The last layer that sets `convert` wins. A converter receives `(html, { request, url })` with the canonical `url` and returns a string or a promise. On `guide.html`, `withCustom` returns this response.

```sh
curl -i -H 'Accept: text/markdown' https://docs.example.com/guide
```

```text
HTTP 200
content-type: text/markdown; charset=utf-8
vary: Accept

# From /guide

908 characters of HTML

```

With `convert: false` and no `markdown` renderer, `handle` stops offering Markdown. Requests with `Accept: text/markdown` or `?format=md` get HTML (`200`). Paths like `/docs/guide.md` reach the app unchanged (`404` if unrouted).

```sh
curl -i http://localhost:3000/docs/guide.md
```

```text
HTTP 404
content-type: text/html; charset=utf-8
vary: Accept

<main><h1>Not found</h1></main>
```

## Bundle without mdream

Import from `"whoasks/core"` to omit mdream and its `.wasm` build. Without a converter or renderer, `handle` offers only HTML. With a `markdown` renderer, known pages return source Markdown and unknown pages get HTML.

```ts [core-site.ts]
import { whoasks } from "whoasks/core";

const source = new Map([["/docs/guide", "# Guide\n"]]);

export const site = whoasks({
  render: { markdown: ({ ask }) => source.get(ask.url.pathname) },
});
```

```sh
curl -i http://localhost:3000/docs/guide.md
```

```text
HTTP 200
content-type: text/markdown; charset=utf-8
vary: Accept

# Guide

```

```sh
curl -i -H 'Accept: text/markdown' http://localhost:3000/missing
```

```text
HTTP 404
content-type: text/html; charset=utf-8
vary: Accept

<main><h1>Not found</h1></main>
```

Pass `{ convert: mdream() }` with `mdream` from `"whoasks"` to add mdream back.

## Next

- [Render a form from your own source](/guide/layers#render-a-form-from-your-own-source), serve source Markdown first.
- [Pages and Markdown twins](/guide/pages), headers on converted responses.
- [API](/reference/api#convert), `Convert` and `mdream` signatures.
