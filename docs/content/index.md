---
title: whoasks
description: Answer each request with HTML for people, Markdown for agents, or JSON for programs from Accept, a .md twin, or ?format=.
layout: home
seo:
  title: whoasks · The form each reader can use
---

::whoasks-hero

# One URL, the form each reader can use

whoasks reads each request and answers with HTML for people, Markdown for agents, or JSON for programs from the same URL.

#people

<!-- prettier-ignore -->
```html
<main><h1>Guide</h1><p>Hello</p></main>
```

#agents

```md
# Guide

Hello
```

#programs

<!-- prettier-ignore -->
```json
{"title":"Guide","body":"Hello"}
```

::

## The route behind those answers

This route returns all three answers above.

```ts [route.ts]
import { whoasks } from "whoasks";

const site = whoasks();
const guide = { title: "Guide", body: "Hello" };

export function route(request: Request): Promise<Response> {
  return site.respond(request, {
    html: () => `<main><h1>${guide.title}</h1><p>${guide.body}</p></main>`,
    json: guide,
  });
}
```

The first key is the default, so plain `curl` (`Accept: */*`) gets HTML. With no `markdown` key, whoasks converts the HTML to Markdown with [mdream](https://github.com/harlan-zw/mdream).

::card-group

:::card{title="Whole site with handle" icon="i-lucide-file-text" to="/guide/pages"}
You have HTML pages and want Markdown at the same URLs.
:::

:::card{title="API routes with respond" icon="i-lucide-braces" to="/guide/api-routes"}
You have a data route that answers in several forms.
:::

:::card{title="Custom setups with layers" icon="i-lucide-layers" to="/guide/layers"}
You want another form, Markdown from your own source, or to change which form a request gets.
:::

:::card{title="Negotiation rules" icon="i-lucide-scale" to="/guide/negotiation"}
You want to see what `Accept`, twins, and real clients get.
:::

::

## Use something else when

- You want a framework plugin that discovers routes and generates `llms.txt` for you.
- You want built-in `User-Agent` routing, bot auth, or redirects instead of `Accept` negotiation.
