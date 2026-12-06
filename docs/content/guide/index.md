---
title: Introduction to whoasks
description: whoasks picks the form of each answer from the request and converts HTML pages to Markdown for agents.
navigation.order: 1
navigation.title: Introduction
icon: i-lucide-book-open
---

A page is written for people. An agent that fetches it gets markup it must strip, and a program that calls your API gets whatever the route returns. whoasks answers each request in the form its reader can use.

```ts [app.ts]
import { H3 } from "h3";
import { whoasks } from "whoasks";
import { middleware } from "whoasks/h3";

const site = whoasks();

export const app: H3 = new H3().use(middleware(site));
```

The middleware serves HTML as before. A request that asks for Markdown gets the same page converted to Markdown with [mdream](https://github.com/harlan-zw/mdream).

## The pieces

| Piece          | What it does                                                    |
| -------------- | --------------------------------------------------------------- |
| `whoasks()`    | Merges layers and returns `ask`, `respond` and `handle`         |
| `ask`          | Makes the decision and returns it. It does not build a response |
| `respond`      | Answers one route in the picked form                            |
| `handle`       | Wraps an app like middleware and converts its HTML pages        |
| `whoasks/h3`   | The `middleware` that plugs `handle` into an h3 app             |
| `whoasks/core` | The same package without mdream. It has no imports              |

## How a request picks a form

The form comes from one of three places, in this order: a `.md` twin URL or `?format=`, then the `Accept` header, then the default. See [how it picks](/guide/negotiation) for the rules.

## Next

Start with [Installation](/guide/installation). Then read [Pages](/guide/pages) for a site and [API routes](/guide/api-routes) for JSON endpoints. The [API reference](/reference/api) lists every export and type.
