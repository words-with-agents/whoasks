---
title: API
description: Every export of whoasks, whoasks/core and whoasks/h3, with its signature and the seven types.
navigation.order: 1
icon: i-lucide-braces
---

```ts
import { whoasks, mdream } from "whoasks"; // core plus mdream
import { whoasks as core } from "whoasks/core"; // no imports at all
import { middleware } from "whoasks/h3";
```

## Functions

### `whoasks(...layers)`

Merges the layers and returns a `WhoAsks`. From `whoasks` it puts `{ convert: mdream() }` first. From `whoasks/core` there is no converter until a layer sets one.

```ts
function whoasks(...layers: Layer[]): WhoAsks;
```

Later forms replace earlier ones. Renderers and `ask` hooks run in layer order. The last `convert` and the last `strict` win.

### `mdream(options?)`

HTML to Markdown with mdream. Options override the defaults, and `origin` follows the request.

```ts
function mdream(options?: Partial<MdreamOptions>): Convert;
```

### `middleware(site)`

An h3 middleware for `whoasks/h3`. It needs h3 2.0.8 or later.

```ts
function middleware(site: WhoAsks): Middleware;
```

## `WhoAsks`

```ts
interface WhoAsks {
  readonly forms: Readonly<Record<string, Form>>;
  ask(request: Request, offers?: readonly string[]): Ask;
  respond(
    request: Request,
    renders: Record<string, unknown>,
    init?: ResponseInit,
  ): Promise<Response>;
  handle(
    request: Request,
    next: (request: Request) => Response | Promise<Response>,
  ): Promise<Response>;
}
```

| Member    | What it does                                                                                     |
| --------- | ------------------------------------------------------------------------------------------------ |
| `forms`   | The merged forms: `html`, `markdown`, `json`, plus what layers added                             |
| `ask`     | The decision alone. Synchronous. `offers` lists form names, default first                        |
| `respond` | One answer in the form the request picked. The keys are the offers, the first key is the default |
| `handle`  | The middleware. `next` is the app and gets the request it should answer                          |

## `Ask`

The decision for one request.

```ts
interface Ask {
  form: string;
  type: string;
  reason: "twin" | "query" | "accept" | "default" | "layer";
  acceptable: boolean;
  url: URL;
  vary: string[];
}
```

| Field        | Meaning                                                                      |
| ------------ | ---------------------------------------------------------------------------- |
| `form`       | Name of the picked form                                                      |
| `type`       | Media type to send, without parameters                                       |
| `reason`     | What decided. `layer` means a layer's `ask` changed the pick                 |
| `acceptable` | False when the request allowed none of the offered types                     |
| `url`        | The request URL without the twin suffix and without `?format=`               |
| `vary`       | Request headers the pick depended on. Becomes `Vary`. Starts as `["Accept"]` |

## `Form`

A shape an answer can take. Its key in `forms` is its name.

```ts
interface Form {
  types: readonly string[];
  ext?: string;
}
```

| Field   | Meaning                                                                                  |
| ------- | ---------------------------------------------------------------------------------------- |
| `types` | Media types that name this form in `Accept`. A wildcard or a URL override gets the first |
| `ext`   | Suffix of the twin URL, such as `.md`. Without the dot it is also a `?format=` value     |

The built-in forms:

| Name       | `types`                                          | `ext` |
| ---------- | ------------------------------------------------ | ----- |
| `html`     | `text/html`                                      |       |
| `markdown` | `text/markdown`, `text/x-markdown`, `text/plain` | `.md` |
| `json`     | `application/json`                               |       |

## `Layer`

Everything a caller or an integration can set.

```ts
interface Layer {
  forms?: Record<string, Form>;
  render?: Record<string, Render>;
  ask?(ask: Ask, request: Request): Partial<Pick<Ask, "form" | "type" | "vary">> | void;
  convert?: Convert | false;
  strict?: boolean;
}
```

| Field     | Meaning                                                                                                |
| --------- | ------------------------------------------------------------------------------------------------------ |
| `forms`   | Add a form, or replace a built-in one by name                                                          |
| `render`  | Produce a form for a URL without asking the app. Keyed by form name                                    |
| `ask`     | Change the pick. The core drops a change the request did not allow                                     |
| `convert` | Replace the HTML to Markdown converter, or turn conversion off                                         |
| `strict`  | In `respond`, send 406 when the request allowed nothing offered. Default false. `handle` never refuses |

## `Render` and `RenderContext`

Returns the body for a form, or nothing to let the next renderer try.

```ts
type Render = (
  ctx: RenderContext,
) => string | Response | null | undefined | Promise<string | Response | null | undefined>;

interface RenderContext {
  request: Request;
  ask: Ask;
  next(): Promise<Response>;
}
```

`next()` is the app's own response for `ask.url`. It runs the app once, and each call returns a fresh clone.

## `Convert`

HTML to Markdown.

```ts
type Convert = (html: string, ctx: { request: Request; url: URL }) => string | Promise<string>;
```

## Types

`Ask`, `Convert`, `Form`, `Layer`, `Render`, `RenderContext` and `WhoAsks` are exported from `whoasks` and `whoasks/core`.
