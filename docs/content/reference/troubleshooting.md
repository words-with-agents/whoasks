---
title: Troubleshooting
description: "Diagnose five common whoasks issues: unexpected HTML, 404 twin URLs, double app runs, unpicked custom forms, and ignored ask hooks."
navigation:
  order: 2
icon: i-lucide-life-buoy
---

## A request gets HTML and status 200 when it asked for something else

Check five causes:

- No converter (`whoasks/core`, `convert: false`) and no `markdown` renderer.
- Wildcard (`*/*`, `text/*`) or browser-like `Accept` (Codex).
- Unoffered form (`Accept: application/json`, `?format=json`; `handle` never returns `406`, `strict` affects only `respond`).
- Non-GET/HEAD method, or `Content-Type` other than `text/html`.

Check `site.ask(request)`, add a converter, fix `Content-Type`, or use `.md` / `respond` ([Negotiation](/guide/negotiation)).

## `/docs/guide.md` answers 404, or the app's HTML

Either `/docs/guide` missed 2xx HTML so `handle` retried `/docs/guide.md`, conversion is off (`convert: false`, `whoasks/core` without a renderer), or the suffix missed lowercase `.md` (`/docs/guide.MD`, `/docs/guide.md/`, `/docs/.md`).

Return 2xx `text/html`, enable conversion or a renderer, and use lowercase `.md` ([Pages](/guide/pages)).

## The app runs twice for one request

When a twin's canonical URL returns neither 2xx HTML nor a 2xx picked-form response (real `.md`, missing, or error pages), `handle` retries `next` with `.md`. In `whoasks/h3`, rewritten requests re-enter via `event.app.fetch`; others use `next()`.

Use `render.markdown` for known pages to skip the app ([Layers](/guide/layers#render-a-form-from-your-own-source)).

## A form I added is not picked behind `handle`

`handle` offers only `html`, rendered forms, and `markdown` when converting. A form in `forms` alone skips page offers, so `handle` ignores its `ext` and `?format=`.

Add a `render` entry, or use `respond` ([Add a form](/guide/layers#add-a-form)).

## A hook's change is ignored

A change a hook returns is dropped when the request did not allow it. Returned `form` must be offered and permitted (twins and `?format=` offer only that form). Returned `type` must belong to that form without `q=0`.

Return permitted values only ([Layers](/guide/layers#change-the-pick)).
