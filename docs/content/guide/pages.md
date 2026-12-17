---
title: Pages and Markdown twins
description: Understand how site.handle processes pages, twin URLs, ?format=, HEAD, real .md files, error pages, non-HTML assets, and caching headers.
navigation:
  order: 7
  title: Pages
  group: Concepts
icon: i-lucide-file-text
---

Wrapping an app with `site.handle(request, next)` serves HTML pages as Markdown for `Accept: text/markdown`, `.md` twins, and `?format=md`. Page offers are `html`, rendered forms in layer order, then `markdown` when converting. Requests allowing nothing offered still get HTML, because `handle` never answers `406`.

## What handle does with each request

A response counts as HTML only when its `Content-Type` media type is exact `text/html` (ignoring parameters).

| Request or response                               | What `handle` does                                                             | Answer                           |
| ------------------------------------------------- | ------------------------------------------------------------------------------ | -------------------------------- |
| Method other than GET or HEAD                     | Calls `next` with original request                                             | App response, untouched          |
| HEAD                                              | Applies GET rules                                                              | Same headers as GET              |
| Picks `html` (including `?format=html`)           | Calls `next` with original request                                             | HTML plus `Vary`                 |
| `Accept: text/markdown` on a page                 | Calls `next` with original request, converts HTML                              | Markdown, same status            |
| Twin or non-HTML `?format=`                       | Calls `next` with canonical URL and rewritten `Accept`, converts 2xx HTML      | Markdown, same status            |
| Real `.md` file, missing or error twin            | Canonical answer is not 2xx HTML or picked form; retries `next` with `.md` URL | Second response (`Vary` if HTML) |
| Error HTML (404/500) via `Accept` or `?format=md` | Converts HTML                                                                  | Markdown, same status            |
| 2xx (`response.ok`) in any type of picked form    | Passes response                                                                | Copy with `Vary` appended        |
| Other non-HTML response (image, JSON)             | Passes response                                                                | Same `Response`, untouched       |

### Captured responses

Sending `Accept: application/json` to a page gets HTML.

```sh
curl -i -H 'Accept: application/json' http://localhost:3000/docs/guide
```

```text
HTTP 200
content-type: text/html; charset=utf-8
vary: Accept

<main><h1>Guide</h1><p>Hello</p></main>
```

A 404 page converts for `Accept: text/markdown`. Its twin `/missing.md` falls back to the app's answer for `/missing.md`.

```sh
curl -i -H 'Accept: text/markdown' http://localhost:3000/missing
```

```text
HTTP 404
content-type: text/markdown; charset=utf-8
vary: Accept

# Not found
```

```sh
curl -i http://localhost:3000/missing.md
```

```text
HTTP 404
content-type: text/html; charset=utf-8
vary: Accept

<main><h1>Not found</h1></main>
```

Non-HTML assets pass through untouched with no `Vary`.

```sh
curl -i -H 'Accept: text/markdown' http://localhost:3000/logo.svg
```

```text
HTTP 200
content-type: image/svg+xml

<svg/>
```

## What your app receives

Request rewriting happens only when the pick is not `html`. Twins (`/docs/guide.md`, `/index.md` for `/`, `/docs/index.md` for `/docs/`) and non-HTML `?format=` send `next` the canonical URL and other query parameters. The rewritten header is `Accept: <picked type>, text/html;q=0.9`, putting the picked type first for `respond` and HTML second for pages.

```sh
curl -i 'http://localhost:3000/docs/guide.md?x=1'
```

```text
GET /docs/guide?x=1  accept: text/markdown, text/html;q=0.9
```

For `?format=html`, `ask.url` drops `format`, while `handle` sends `next` the original request unchanged.

```sh
curl -i -H 'Accept: text/markdown' 'http://localhost:3000/docs/guide?format=html'
```

```text
GET /docs/guide?format=html  accept: text/markdown
```

If a twin's canonical URL does not return 2xx HTML or a 2xx picked-form response, `handle` retries `next` with the original request. The app runs twice for real `.md` files and missing or error twins. It runs 0 times when a renderer answers without `next()`, and once otherwise.

```sh
curl -i http://localhost:3000/notes.md
```

```text
GET /notes  accept: text/markdown, text/html;q=0.9
GET /notes.md  accept: */*
```

## Caching and headers

Converted responses keep status and headers except `content-length`, `content-encoding`, and `etag`. They set `Content-Type` to the picked type (`text/markdown; charset=utf-8`) and add `Vary: Accept`. Passing HTML and 2xx picked-form responses keep existing `Vary` values without case-insensitive duplicates (`Vary: Cookie, accept` stays unchanged). See [Response headers](/reference/api#response-headers).

## Related

- [Change the HTML to Markdown converter](/guide/converter)
- [Negotiation](/guide/negotiation)
- [API](/reference/api#whoasks)
