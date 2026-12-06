---
title: Layers
description: Extend whoasks with a layer, a plain object that adds forms, renders a form, changes the pick or sets the converter.
navigation.order: 6
icon: i-lucide-layers
---

An integration is a function that returns a `Layer`, a plain object. `whoasks(...layers)` merges them the way an ESLint flat config does. There is no plugin type, no hook registry and no lifecycle.

| Slot      | Answers                                                 | Used by                                                    |
| --------- | ------------------------------------------------------- | ---------------------------------------------------------- |
| `forms`   | What can a request ask for                              | YAML, CSV, RSS, `application/problem+json`                 |
| `render`  | Who makes this form for this URL                        | A content module, prebuilt `.md` assets, an llms.txt route |
| `ask`     | Should the pick change, within what the request allowed | User-Agent rules, logging, experiments                     |
| `convert` | How HTML becomes Markdown                               | mdream by default, your own function, or `false` for none  |
| `strict`  | Whether `respond` sends 406                             | A route that must not guess                                |

## Merge rules

- `forms`: a later layer replaces a form with the same name. `{ types, ext? }` adds a form, and the form's name is its key.
- `render`: each form keeps a list in layer order. The first renderer that returns a body wins. A renderer gets `{ request, ask, next }`, where `next()` returns the app's own response for `ask.url`. Returning nothing lets the next renderer try.
- `ask`: every hook runs, in layer order. It returns the part of the pick it wants to change.
- `convert` and `strict`: the last layer that sets one wins.

## Forms

```ts
const yaml: Layer = {
  forms: { yaml: { types: ["application/yaml"], ext: ".yaml" } },
};
```

`types` are the media types that name the form in `Accept`. A wildcard or a URL override gets the first. `ext` makes a twin URL, and without its dot it is also a `?format=` value.

## A content layer

A content source such as ViteHub Content gives the Markdown a page was written in. This layer lives in the content package, not in whoasks. `find` stands for the source's own lookup and is not a real ViteHub Content function.

```ts [content-layer.ts]
import { whoasks, type Layer, type WhoAsks } from "whoasks";

type Find = (path: string) => Promise<{ markdown: string } | undefined>;

// A content source answers for the pages it knows. Returning nothing lets the next renderer try.
export function contentMarkdown(find: Find): Layer {
  return {
    render: {
      markdown: async ({ ask }) => (await find(ask.url.pathname))?.markdown,
    },
  };
}

export function createSite(find: Find): WhoAsks {
  return whoasks(contentMarkdown(find));
}
```

Pages that `find` knows keep their source Markdown. Every other page still gets a twin through mdream.

## An `ask` hook

The core drops a change the request did not allow, so a hook cannot send a type the client refused. A returned `form` must be offered and permitted. A returned `type` must be one of that form's types and permitted. `vary` entries are appended.

Codex asks for Markdown with a browser-like `Accept` and its fetch tool rejects `text/markdown`. `Accept` alone cannot tell Codex from Chrome, so this layer reads the User-Agent:

```ts [codex.ts]
export const codexText: Layer = {
  ask(ask, request) {
    const codex = /ChatGPT-User\//.test(request.headers.get("user-agent") ?? "");
    if (codex && ask.form === "markdown") return { type: "text/plain", vary: ["User-Agent"] };
  },
};

const site = whoasks(codexText);
```

It runs after the rules and moves a Markdown pick to `text/plain` for ChatGPT-User. It names `User-Agent` in `vary` so caches keep the two answers apart.

## `convert` and `strict`

```ts
whoasks({ convert: false }); // no conversion
whoasks({ strict: true }); // 406 from respond
```

`convert` is a function `(html, { request, url })` that returns Markdown, or `false`. The last layer that sets `strict` or `convert` wins.

## Order

`whoasks` from `"whoasks"` puts `{ convert: mdream() }` first, so a layer you pass replaces it. With `whoasks/core`, nothing is first.
