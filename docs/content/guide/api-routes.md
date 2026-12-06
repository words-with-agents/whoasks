---
title: API routes
description: respond answers one route in the form the request picked, with a html, markdown or json value per form.
navigation.order: 5
icon: i-lucide-braces
---

`respond(request, renders, init?)` is for one route. Each key of `renders` is an offered form, and the first key is the default.

```ts
app.get(
  "/api/validate",
  defineHandler(async (event) => {
    const result = await validate(event.url.searchParams.get("url"));
    return site.respond(event.req, {
      json: result,
      markdown: () => agentText(result),
    });
  }),
);
```

curl and Codex get `application/json`. Claude Code and Cursor get the text as `text/markdown`. `Accept: text/plain` gets it as `text/plain`.

## Values

A value is a string, a `Response` or anything else. A function runs only when its form is picked.

| Value         | Body                            |
| ------------- | ------------------------------- |
| A string      | The body as is                  |
| A `Response`  | It keeps its status and headers |
| Anything else | `JSON.stringify`                |

`init` sets the status and headers of every answer: `respond(request, { json: problem, markdown: text }, { status: 422 })`.

## Keys

The keys are form names: `html`, `markdown`, `json` and the names your layers add.

With an `html` key and no `markdown` key, `respond` offers `markdown` made from the HTML, if a converter is set.

```ts
site.respond(request, { html: () => page(), json: data });
```

## Refusing

By default, a request that allows none of the keys gets the first key. With `strict: true`, `respond` sends 406 and lists the offered types in the body.

```ts
const site = whoasks({ strict: true });
```

## Behind `handle`

A route that calls `respond` can sit behind `handle`. A twin or `?format=` request reaches it as the canonical URL with `Accept: <type>, text/html;q=0.9`. The route answers in the picked type, and `handle` passes a 2xx response in that type as is.
