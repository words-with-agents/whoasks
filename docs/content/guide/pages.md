---
title: Pages and Markdown twins
description: Understand how site.handle processes pages, twin URLs, ?format=, HEAD, real .md files, error pages, non-HTML assets, and caching headers.
navigation:
  order: 7
  title: Pages
  group: Concepts
icon: i-lucide-file-text
---

Wrapping an app with `site.handle(request, next)` serves HTML pages as Markdown for `Accept: text/markdown`, `?format=md`, and twin URLs (a page path plus a form's `ext`, such as `/docs/guide.md` for `/docs/guide`). `handle` can answer a page in these forms, in this order: `html`, each [form a layer renders](/guide/layers#render-a-form-from-your-own-source), then `markdown` when a converter is set. This list is the page offers. When nothing is permitted, `handle` picks the forced form or defaults to HTML.

## What handle does with each request

The canonical URL is the request URL without the twin suffix or `format`. A response counts as HTML only when its `Content-Type` media type is exactly `text/html` (ignoring parameters).

| Request or response                                         | What `handle` does                                                                                                                       | Answer                           |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| Method other than GET or HEAD                               | Calls `next` with original request                                                                                                       | App response, untouched          |
| HEAD                                                        | Applies GET rules                                                                                                                        | Same headers as GET              |
| Picks `html` (including `?format=html`)                     | Calls `next` with original request                                                                                                       | HTML plus `Vary`                 |
| `Accept: text/markdown` on a page                           | Calls `next` with original request, converts HTML                                                                                        | Markdown, same status            |
| `.md` twin or `?format=md`                                  | Calls `next` with canonical URL and rewritten `Accept`, converts HTML (2xx only for twins)                                               | Markdown, same status            |
| Twin of a real `.md` file, a missing page or an error page  | The canonical URL answers neither 2xx HTML, a 304 nor 2xx in the picked form, so `handle` calls `next` again with the original `.md` URL | Second response (`Vary` if HTML) |
| 304 without a type, or for HTML                             | Passes the 304, minus the HTML's `ETag`                                                                                                  | 304 plus `Vary`                  |
| Error HTML (404/500) via `Accept` or `?format=md`           | Converts HTML                                                                                                                            | Markdown, same status            |
| 2xx response whose type is one of the picked form's `types` | Passes response                                                                                                                          | Copy with `Vary` appended        |
| Other non-HTML response (image, JSON)                       | Passes response                                                                                                                          | Same `Response`, untouched       |

### Captured responses

These captures come from an app behind `handle` on `http://localhost:3000` that serves `/docs/guide`, `/logo.svg` and `/notes.md` and answers 404 elsewhere. `Accept: application/json` on a page gets HTML.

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

Request rewriting happens only when the pick is not `html`. Twins (`/docs/guide.md`, `/index.md` for `/`, `/docs/index.md` for `/docs/`) and non-HTML `?format=` send `next` the canonical URL and other query parameters. The rewritten header is `Accept: <picked type>, text/html;q=0.9`, putting the picked type first for `respond` and HTML second for pages. The line under each command below is the request the app received.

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

If a twin's canonical URL does not return 2xx HTML, a 304 or a 2xx picked-form response, `handle` retries `next` with the original request. The app runs twice for real `.md` files and missing or error twins. It runs 0 times when a renderer answers without `next()`, and once otherwise.

```sh
curl -i http://localhost:3000/notes.md
```

```text
GET /notes  accept: text/markdown, text/html;q=0.9
GET /notes.md  accept: */*
```

## Caching and headers

Converted responses keep the status and headers except `content-length`, `content-encoding`, and `etag`. They set `Content-Type` to the picked type (usually `text/markdown; charset=utf-8`) and add `Vary: Accept`. HEAD and bodyless responses get these headers without running the converter. Existing `Vary` names stay unique regardless of case, so `Vary: Cookie, accept` stays as it is. See [Response headers](/reference/api#response-headers).

## Related

- [Change the HTML to Markdown converter](/guide/converter)
- [Negotiation](/guide/negotiation)
- [API](/reference/api#whoasks)
