---
title: Negotiation
description: Understand the seven rules whoasks uses to pick a form from twins, ?format=, and Accept, and what Claude Code, Cursor, Codex, and curl get.
navigation:
  order: 8
  title: Negotiation
  group: Concepts
icon: i-lucide-scale
---

Each request gets one synchronous pick: a form and a media type. The rules read only the URL and `Accept`, never `User-Agent`. Two requests with the same URL and `Accept` get the same pick unless a [hook](/guide/layers#change-the-pick) changes it. Call `site.ask(request, offers?)` for the pick alone, passing offered form names (`["json", "markdown"]`).

```ts [ask.ts]
import { whoasks } from "whoasks";

const site = whoasks();
const request = new Request("http://localhost:3000/docs/guide.md", {
  headers: { accept: "*/*" },
});
console.log(JSON.stringify(site.ask(request), null, 2));
```

<!-- prettier-ignore -->
```json
{
  "form": "markdown",
  "type": "text/markdown",
  "reason": "twin",
  "acceptable": true,
  "url": "http://localhost:3000/docs/guide",
  "vary": [
    "Accept"
  ]
}
```

## Terms

- Applying range: the most specific match in `Accept`: exact type, `type/*`, then `*/*`.
- **Named**: an exact range lists the type with `q > 0`.
- **Permitted**: the applying range has `q > 0`. Missing, empty, or unreadable `Accept` counts as `*/*`; malformed ranges or `q` are dropped.
- **Offers**: a route's forms in order: `html`, rendered forms, then `markdown` when converting on pages; in `respond`, the `renders` keys, plus derived `markdown` last when `html` is set without `markdown` and converting.

## The seven rules

```mermaid
flowchart TD
  A["Request URL and Accept"] --> B{"Twin URL or ?format= matches?"}
  B -- Yes --> C["Reduce offers to that form"]
  B -- No --> D{"Any offered type named?"}
  C --> D
  D -- Yes --> E["Highest q, then Accept order"]
  D -- No --> F["First permitted offer, else first offer"]
  E --> G["Run layer ask hooks"]
  F --> G
```

1. A twin URL (checked first), or `?format=` naming an offered form, reduces the offers to that form (`?format=` serves clients that cannot set headers).
2. Among offered forms with a named type, the highest `q` wins; ties follow `Accept` order, not offer order.
3. If no offered form is named, the first offered form with a permitted type wins. Wildcards permit and never prefer.
4. If nothing offered is permitted, pick the first offer with `acceptable: false`. Pages send HTML; `respond` sends the first offer unless `strict: true` ([Refuse with 406](/guide/api-routes#refuse-with-406)).
5. The media type sent is the winning named type, else the form's first permitted type, else its first type.
6. Layer `ask` hooks run last in order; a change a hook returns is dropped when the request did not allow it ([Layers](/guide/layers#change-the-pick)).
7. Every response whoasks builds, and every HTML response that passes through `handle`, carries `Vary` with the entries of `ask.vary` ([Response headers](/reference/api#response-headers)).

## Accept examples

For a page offering `html`, then `markdown`:

| `Accept`                               | Pick                            | Rule                           |
| -------------------------------------- | ------------------------------- | ------------------------------ |
| `*/*`                                  | `html`                          | 3: first permitted             |
| `text/*`                               | `html`                          | 3: wildcard never prefers      |
| `text/markdown, text/html`             | `markdown`                      | 2: equal `q`, listed first     |
| `text/html, text/markdown`             | `html`                          | 2: equal `q`, listed first     |
| `text/html;q=0.5, text/markdown;q=0.8` | `markdown`                      | 2: highest `q`                 |
| `*/*;q=1, text/markdown;q=0.5`         | `markdown`                      | 2: named beats wildcard        |
| `text/html;q=0, */*`                   | `markdown`                      | 3: HTML refused, `*/*` permits |
| `text/plain`                           | `markdown` as `text/plain`      | 5: named type sent             |
| `text/x-markdown`                      | `markdown` as `text/x-markdown` | 5: named type sent             |
| `image/png`                            | `html`, `acceptable: false`     | 4: nothing permitted           |
| `application/json`                     | `html`, `acceptable: false`     | 4: JSON not offered            |

## Twins and ?format=

Only `markdown` has a built-in `ext` (`.md`). A path that is only the suffix (`/docs/.md`) is not a twin, and neither is `/README.md` on a route that offers only `html` and `json`. For `?format=`, pass an offered form's name or its `ext` without the dot, matched exactly: `md`, `markdown`, `html`, or `json`. Unknown values or `?format=MD` stay in the URL; `ask.url` drops the suffix or `format` and keeps other parameters.

A twin or `?format=` still checks `Accept`. Requesting `/docs/guide.md` with `Accept: text/html` picks `markdown` (`text/markdown`, `reason: "twin"`, `acceptable: false`). `handle` still answers with Markdown. See [Refuse with 406](/guide/api-routes#refuse-with-406) for strict `respond` and [`Ask`](/reference/api#ask) for `reason` values.

## What real clients get

Rows come from `test/conformance.test.ts` on `site.handle` and h3 ("Page" is `/docs/guide`; "API" calls `respond` with `json` and `markdown`).

| Client      | Source     | `Accept`                                                                                                     | Page                    | Twin / `?format=md`     | API                       |
| ----------- | ---------- | ------------------------------------------------------------------------------------------------------------ | ----------------------- | ----------------------- | ------------------------- |
| Claude Code | captured   | `text/markdown, text/html, */*`                                                                              | `text/markdown`         | `text/markdown`         | `text/markdown`           |
| Cursor      | unverified | `text/markdown,text/html;q=0.9,application/xhtml+xml;q=0.8,application/xml;q=0.7,image/webp;q=0.6,*/*;q=0.5` | `text/markdown`         | `text/markdown`         | `text/markdown`           |
| Codex       | reported   | `text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8`                                            | `text/html`             | `text/markdown`         | `application/json`        |
| `curl`      | captured   | `*/*`                                                                                                        | `text/html`             | `text/markdown`         | `application/json`        |
| Synthetic   | synthetic  | `text/plain`                                                                                                 | `text/plain` (Markdown) | `text/plain` (Markdown) | `text/plain` (agent text) |
| Synthetic   | synthetic  | `application/json`                                                                                           | `text/html`             | `text/markdown`         | `application/json`        |

Codex sends a browser-like `Accept`, getting HTML on a page and `text/markdown` on a twin via `*/*`. Because `Accept` cannot separate Codex from a browser, add a `User-Agent` hook to serve `text/plain` to `ChatGPT-User` ([Change the pick](/guide/layers#change-the-pick)).

## Related

- [Pages and Markdown twins](/guide/pages)
- [Extend whoasks with layers](/guide/layers#change-the-pick)
- [API](/reference/api#ask)
