---
title: Negotiation
description: How whoasks picks HTML, Markdown or JSON from a twin URL, ?format=, Accept q-values and wildcards, and what Vary and 406 do.
navigation.order: 3
icon: i-lucide-scale
---

whoasks picks one form for each request. The rules run in the same order every time, so the same request always gets the same answer.

## Ranges

For a media type, the range that applies is the most specific one in `Accept`: exact, then `type/*`, then `*/*`.

- A type is **named** when an exact range lists it with q above 0.
- A type is **permitted** when the range that applies has q above 0.
- A missing or empty `Accept` counts as `*/*`.

## The rules

1. A twin URL or `?format=` that names an offered form reduces the offers to that form.
2. Among offered forms with a named type, the highest q wins. On equal q, the type listed first in `Accept` wins.
3. If no offered form is named, the first offered form with a permitted type wins. Wildcards permit and never prefer.
4. If nothing offered is permitted, `acceptable` is false and the pick is the first offer.
5. The picked type is the named type that won, else the form's first permitted type, else its first type.
6. The `ask` hooks of the layers run last, in layer order. See [layers](/guide/layers).
7. Every response whoasks shapes, and every HTML response that passes through `handle`, carries `Vary` with the entries of `ask.vary`.

## The twin URL

`/docs/guide.md` is the Markdown twin of `/docs/guide`. `/index.md` is the twin of `/`. `ask.url` is the URL without the suffix.

## `?format=`

`?format=` takes a form's name or its `ext` without the dot: `md`, `markdown`, `html` or `json`. Any other value is left for your app.

```sh
curl 'https://example.com/docs/guide?format=markdown'
```

## Q-values

`Accept: text/html;q=0.5, text/markdown` names both forms. Markdown has the higher q, so Markdown wins.

On equal q, the type listed first wins. `Accept: text/markdown, text/html` gives Markdown, and `Accept: text/html, text/markdown` gives HTML.

## `*/*` permits and never prefers

`curl` sends `*/*`. No offered type is named, so rule 3 gives the first offer. On a page that is HTML. On an API route whose first key is `json`, that is JSON.

`Accept: text/markdown;q=0.5, */*` names Markdown, so Markdown wins even at q 0.5.

## Refusing a type

`Accept: text/html;q=0, */*` on a page gives Markdown. `html` is not permitted, and `*/*` permits `markdown`.

## `text/plain`

`markdown` lists three types: `text/markdown`, `text/x-markdown` and `text/plain`. `Accept: text/plain` gets Markdown labelled `text/plain`. The [Codex example](/guide/layers#an-ask-hook) uses this to answer a client that rejects `text/markdown`.

## Nothing acceptable

When the request allows none of the offered types, `ask.acceptable` is false and the pick is the first offer.

With `strict: true`, `respond` sends 406 and lists the offered types in the body, one per line. `handle` never sends 406, because a page without a Markdown twin should still reach a person.

```ts
const site = whoasks({ strict: true });
```

## Vary

The answer depends on `Accept`, so every response carries `Vary: Accept`. A layer that reads another header adds it through `vary`, as the [`ask` hook](/guide/layers#an-ask-hook) does for `User-Agent`. A cache then keeps one copy per form.

## Read the decision alone

`site.ask(request)` returns the decision without building a response.

```ts
const ask = site.ask(request);
// { form: "markdown", type: "text/markdown", reason: "accept", acceptable: true, url, vary: ["Accept"] }
```

`reason` is `twin`, `query`, `accept`, `default` or `layer`.
