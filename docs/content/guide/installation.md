---
title: Installation
description: Install whoasks, add the h3 middleware and check that a request for Markdown gets Markdown.
navigation.order: 2
icon: i-lucide-download
---

```sh pm
pnpm add whoasks
```

whoasks needs Node 22.12 or later. `whoasks/h3` needs h3 2.0.8 or later, an optional peer dependency. mdream is the only runtime dependency.

## First run

::steps

### Add the middleware

```ts [app.ts]
import { H3, defineHandler, html } from "h3";
import { whoasks } from "whoasks";
import { middleware } from "whoasks/h3";

const site = whoasks();

export const app: H3 = new H3().use(middleware(site));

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
```

### Ask for Markdown

```sh
curl -H 'Accept: text/markdown' https://example.com/docs/guide
curl https://example.com/docs/guide.md
curl 'https://example.com/docs/guide?format=md'
```

All three print the page as Markdown.

### Check that people still get HTML

```sh
curl https://example.com/docs/guide
```

A plain `curl` still gets HTML.
::

## Entries

| Import         | Holds                                                            |
| -------------- | ---------------------------------------------------------------- |
| `whoasks`      | `whoasks` with mdream as its converter, `mdream`, and the types  |
| `whoasks/core` | `whoasks` with no converter and no imports. It stays under 10 kB |
| `whoasks/h3`   | `middleware`                                                     |

## Next

Read [how a request picks its form](/guide/negotiation), or go straight to [adapters](/guide/adapters) if you do not use h3.
