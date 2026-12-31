---
title: Troubleshooting
description: "Diagnose five common whoasks issues: unexpected HTML, 404 twin URLs, double app runs, unpicked custom forms, and ignored ask hooks."
navigation:
  order: 2
icon: i-lucide-life-buoy
---

## A request gets HTML and status 200 when it asked for something else

Check these causes:

- No converter (`whoasks/core`, `convert: false`) and no `markdown` renderer.
- Wildcard (`*/*`, `text/*`) or browser-like `Accept` (Codex).
- Unoffered form (`Accept: application/json`, `?format=json`; `handle` never returns `406`, `strict` affects only `respond`).
- Non-GET/HEAD method, or HTML without `Content-Type: text/html`.

Check `site.ask(request)`, add a converter, fix `Content-Type`, or use `.md` / `respond` ([Negotiation](/guide/negotiation)).

## `/docs/guide.md` answers 404, or the app's HTML

Three causes: `/docs/guide` did not answer 2xx HTML or 304, so `handle` asked the app for `/docs/guide.md` itself. Conversion may be off (`convert: false`, or `whoasks/core` without a `markdown` renderer). Or the path is not a twin (`/docs/guide.MD`, `/docs/guide.md/`, `/docs/.md`).

Return 2xx `text/html`, enable conversion or a renderer, and use lowercase `.md` ([Pages](/guide/pages)).

## The app runs twice for one request

When a twin's canonical URL returns neither 2xx HTML, a 304, nor a 2xx picked-form response, `handle` retries `next` with the `.md` URL. That covers real `.md`, missing, and error pages. In `whoasks/h3`, rewritten requests re-enter via `event.app.fetch`; others use `next()`.

Use `render.markdown` for known pages to skip the app ([Layers](/guide/layers#render-a-form-from-your-own-source)).

## A form I added is not picked behind `handle`

`handle` offers only `html`, rendered forms, and `markdown` when converting. A form that is only in `forms`, with no renderer, is not a page offer, so `handle` ignores its `ext` and its `?format=` value.

Add a `render` entry, or use `respond` ([Add a form](/guide/layers#add-a-form)).

## A hook's change is ignored

A change a hook returns is dropped when the request did not allow it. A returned `form` must be offered and permitted (twins and `?format=` offer only that form). A returned `type` must be one of that form's `types` and permitted by the request.

Return permitted values only ([Layers](/guide/layers#change-the-pick)).
