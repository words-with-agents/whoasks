---
title: API
description: Look up all four whoasks import paths, functions, site methods, layer and form types, merge rules, response headers, and thrown errors.
navigation:
  order: 1
  title: API
icon: i-lucide-code
---

whoasks reads no config file and no environment variable.

```ts
import { whoasks, mdream } from "whoasks";
import { whoasks as core } from "whoasks/core";
import { middleware } from "whoasks/h3";
import { prefersType } from "whoasks/preference";
```

| Import               | Exports                      | Notes                                                 |
| -------------------- | ---------------------------- | ----------------------------------------------------- |
| `whoasks`            | `whoasks`, `mdream`, 7 types | Default `{ convert: mdream() }` first layer           |
| `whoasks/core`       | `whoasks`, 7 types           | No converter, no imports, `dist/core.mjs` under 10 kB |
| `whoasks/h3`         | `middleware`                 | Optional peer `h3` `^2.0.8`                           |
| `whoasks/preference` | `prefersType`                | No imports, `dist/preference.mjs` under 2 kB          |

Types exported from `whoasks` and `whoasks/core`: `Ask`, `Convert`, `Form`, `Layer`, `Render`, `RenderContext`, `WhoAsks`.

## Functions

### whoasks(...layers)

```ts
function whoasks(...layers: Layer[]): WhoAsks;
```

Merges `layers` into a site (`{ convert: mdream() }` sits first in `"whoasks"`, none in `"whoasks/core"`). See [Layer](#layer).

### mdream(options?)

```ts
function mdream(options?: Partial<MdreamOptions>): Convert;
```

From `"whoasks"` only. Calls `htmlToMarkdown(html, { minimal: true, origin: url.origin, ...options })` (`MdreamOptions` is mdream's type). See [Converter](/guide/converter).

### middleware(site)

```ts
function middleware(site: WhoAsks): Middleware;
```

From `"whoasks/h3"` (`Middleware` is h3's type; needs h3 `^2.0.8`). Use with `new H3().use(middleware(site))` ([Runtimes](/guide/runtimes)).

### prefersType(accept, preferred, fallback)

```ts
function prefersType(accept: string | null, preferred: string, fallback: string): boolean;
```

Returns `true` when `accept` asks for `preferred` before `fallback`. It needs no site. Pass both types in lowercase; they are types you send as UTF-8. `null` or `""` returns `false`. The higher `q` wins; on a tie an exact type beats a range, then the type listed first wins. When `accept` does not name `preferred`, a range gives it only if `fallback` has `q=0` or no range covers it. Alone, `text/*` or `*/*` returns `false`. A `q` that is not a number counts as `1`. A range with a parameter other than `charset=utf-8` applies to neither type. Parameters after `q` are ignored, and a comma or semicolon inside quotes still splits the header. Instead, `whoasks()` drops a range with a malformed `q` and ignores parameters other than `q` ([Negotiation](/guide/negotiation)).

```text
prefersType("application/*", "application/json", "text/html") -> true
prefersType("text/*", "application/json", "text/html") -> false
prefersType("*/*", "application/json", "text/html") -> false
prefersType("application/json, text/html", "application/json", "text/html") -> true
prefersType("text/html, application/json;q=0.5", "application/json", "text/html") -> false
prefersType("text/html;q=0.5, application/json;q=0.9", "application/json", "text/html") -> true
prefersType("text/html;q=0, */*", "text/markdown", "text/html") -> true
prefersType("text/markdown;q=0.5, */*", "text/markdown", "text/html") -> false
prefersType(null, "text/markdown", "text/html") -> false
```

## WhoAsks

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

| Member                             | Behavior                                                                                                                                                                                        |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `forms`                            | Merged `html`, `markdown`, `json`, and layer forms                                                                                                                                              |
| `ask(request, offers?)`            | Synchronous; `offers` lists form names, default first (defaults to page offers: `html`, rendered forms, `markdown` if converting). See [Negotiation](/guide/negotiation)                        |
| `respond(request, renders, init?)` | Keys are offers (first is default); derives `markdown` last from `html` when converting; `406` when `strict: true` and the request permits nothing offered. See [API routes](/guide/api-routes) |
| `handle(request, next)`            | Rewrites to canonical URL only for non-HTML picks (`?format=html` reaches `next` unchanged); non-GET/HEAD untouched; never `406`. See [Pages](/guide/pages)                                     |

| `renders` value          | Sent as                                                  |
| ------------------------ | -------------------------------------------------------- |
| `string`                 | Body with picked `Content-Type`                          |
| `Response`               | Kept as is (`init` ignored), plus `Vary`                 |
| Anything else            | `JSON.stringify(value)` with picked `Content-Type`       |
| Function (sync or async) | Called only when picked; return value follows rows above |

## Layer

```ts
interface Layer {
  forms?: Record<string, Form>;
  render?: Record<string, Render>;
  ask?(ask: Ask, request: Request): Partial<Pick<Ask, "form" | "type" | "vary">> | void;
  convert?: Convert | false;
  strict?: boolean;
}
```

| Slot      | Default           | Merge rule                                        | Meaning                    |
| --------- | ----------------- | ------------------------------------------------- | -------------------------- |
| `forms`   | Built-ins         | Later replaces same name                          | Add or replace forms       |
| `render`  | None              | Appended per form; first non-nullish wins         | Produce form in `handle`   |
| `ask`     | None              | All run in layer order; each sees earlier changes | Adjust pick or log         |
| `convert` | `mdream()` / none | Last defined wins (`undefined` ignored)           | HTML to Markdown converter |
| `strict`  | `false`           | Last defined wins (`undefined` ignored)           | Enable `406` in `respond`  |

A change a hook returns is dropped when the request did not allow it ([Layers](/guide/layers)):

| Hook return  | Kept when                                                               |
| ------------ | ----------------------------------------------------------------------- |
| `form`       | Offered and permitted (twins and `?format=` offer only the forced form) |
| `type`       | Listed in form's `types` and permitted                                  |
| `form` alone | Type chosen by rule 5                                                   |
| `vary`       | Always appended, even if `form` or `type` is dropped                    |

## Form

A form is a shape an answer can take: a name (its key in `forms`), its media types, and an optional `ext`.

```ts
interface Form {
  types: readonly string[];
  ext?: string;
}
```

| Built-in form | `types`                                          | `ext` |
| ------------- | ------------------------------------------------ | ----- |
| `html`        | `text/html`                                      | none  |
| `markdown`    | `text/markdown`, `text/x-markdown`, `text/plain` | `.md` |
| `json`        | `application/json`                               | none  |

## Ask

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

| Field        | Meaning                                          |
| ------------ | ------------------------------------------------ |
| `form`       | Picked form name                                 |
| `type`       | Media type without parameters                    |
| `reason`     | Decision source (table below)                    |
| `acceptable` | `false` when nothing offered was permitted       |
| `url`        | URL without twin `ext` or `format`               |
| `vary`       | Headers pick depended on; starts as `["Accept"]` |

| `reason`  | When                                              |
| --------- | ------------------------------------------------- |
| `twin`    | Path ended with offered form's `ext`              |
| `query`   | `?format=` named an offered form                  |
| `accept`  | `Accept` named picked type or refused first offer |
| `default` | First offer picked unnamed, or nothing acceptable |
| `layer`   | A hook changed `form` or `type`                   |

## Render and RenderContext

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

| Field     | Meaning                                                |
| --------- | ------------------------------------------------------ |
| `request` | Original request as arrived (twin URL included)        |
| `ask`     | Pick (`ask.url` canonical, `ask.type` media type)      |
| `next()`  | App response for `ask.url`; runs once, clones per call |

## Convert

```ts
type Convert = (html: string, ctx: { request: Request; url: URL }) => string | Promise<string>;
```

The `url` is canonical and `request` is the original request ([Converter](/guide/converter)).

## Response headers

| Header                                       | Behavior                                                                                               |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `Content-Type`                               | Picked type (`; charset=utf-8` for `text/*`, not `application/json`); untouched on returned `Response` |
| `Vary`                                       | Appends each `ask.vary` entry once (case-insensitive); preserves existing `Vary`                       |
| `Content-Length`, `Content-Encoding`, `ETag` | Removed on converted HTML                                                                              |
| Status                                       | Kept from app, `init`, or returned `Response`; `406` only from strict `respond`                        |

## Errors

The only error whoasks throws is `whoasks: no form named "<name>"` (or `""` for empty `renders`). Calling `ask` throws synchronously; `respond` rejects its promise.
