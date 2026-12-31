<h1><img src=".github/assets/logo.svg" alt="" height="28"> whoasks</h1>

<!-- automd:comark-badges packages=whoasks -->

[![npm version](https://comark-ui.onmax.me/badge.svg?source=npm-version&package=whoasks&label=whoasks&icon=npm)](https://www.npmjs.com/package/whoasks)
[![npm downloads](https://comark-ui.onmax.me/badge.svg?source=npm-downloads&package=whoasks&period=month&icon=npm)](https://www.npmjs.com/package/whoasks)
[![CI](https://comark-ui.onmax.me/badge.svg?source=github-actions&repository=words-with-agents%2Fwhoasks&workflow=pkg-pr-new.yml&icon=github)](https://github.com/words-with-agents/whoasks/actions/workflows/pkg-pr-new.yml)
[![license: MIT AND Apache-2.0](https://comark-ui.onmax.me/badge.svg?label=license&value=MIT%20AND%20Apache-2.0)](./NOTICE)

<!-- /automd -->

[![docs](https://comark-ui.onmax.me/badge.svg?label=docs&value=whoasks.wordswithagents.com)](https://whoasks.wordswithagents.com)

whoasks picks the form of each answer from the request: HTML for people, Markdown for agents, JSON for programs. It reads `Accept`, a `.md` twin URL or `?format=`, and converts HTML to Markdown with [mdream](https://github.com/harlan-zw/mdream) when nothing else makes the Markdown.

The package is small on purpose: four functions and seven types. Other packages build on it through three slots, `forms`, `render` and `ask`, so a content module or a framework can plug in without forking negotiation.

[Docs](https://whoasks.wordswithagents.com) · [Installation](https://whoasks.wordswithagents.com/guide/installation) · [Negotiation](https://whoasks.wordswithagents.com/guide/negotiation) · [Layers](https://whoasks.wordswithagents.com/guide/layers) · [What clients get](https://whoasks.wordswithagents.com/guide/negotiation#what-real-clients-get) · [API](https://whoasks.wordswithagents.com/reference/api)

## Install

```sh
pnpm add whoasks
```

`whoasks` needs Node 22.12 or later. `whoasks/h3` needs h3 2.0.8 or later, an optional peer dependency. mdream is the only runtime dependency.

## Quick start

An h3 app. The middleware serves HTML as before, and Markdown to a request that asks for it.

```ts
import { H3, defineHandler, html } from "h3";
import { whoasks } from "whoasks";
import { middleware } from "whoasks/h3";

const site = whoasks();

export const app: H3 = new H3().use(middleware(site));

app.get(
  "/docs/guide",
  defineHandler(
    () =>
      html`<main>
        <h1>Guide</h1>
        <p>Hello</p>
      </main>`,
  ),
);
```

```sh
curl -H 'Accept: text/markdown' https://example.com/docs/guide
curl https://example.com/docs/guide.md
curl 'https://example.com/docs/guide?format=md'
```

All three print the page as Markdown. A plain `curl` still gets HTML.

## API

```ts
import { whoasks, mdream } from "whoasks"; // core plus mdream
import { whoasks as core } from "whoasks/core"; // no imports at all
import { middleware } from "whoasks/h3";
import { prefersType } from "whoasks/preference"; // one comparison, no imports

const site = whoasks(...layers);

site.ask(request, offers?); // the decision alone: { form, type, reason, acceptable, url, vary }
site.respond(request, { json, markdown }, init?); // one answer in the picked form
site.handle(request, next); // middleware with the shape of fetch
site.forms; // the merged forms
```

- `ask` reads the URL and headers and returns the pick. It is synchronous.
- `respond` is for one route. The keys are the offers and the first key is the default. A function value runs only when its form is picked. A string is the body, a `Response` keeps its status and headers, and anything else goes through `JSON.stringify`. With an `html` key and no `markdown` key, it offers `markdown` made from the HTML.
- `handle` wraps a whole app. A method other than GET or HEAD goes to `next` untouched. A 2xx response already in the picked form passes through with `Vary`. For HEAD or an HTML response with no body, Markdown conversion sets the headers and skips the converter.

The types are `Layer`, `WhoAsks`, `Ask`, `Form`, `Render`, `RenderContext` and `Convert`.

### prefersType

`prefersType(accept, preferred, fallback)` answers one question for code that serves two UTF-8 types from one URL without a `whoasks()` site: does this `Accept` ask for `preferred` before `fallback`? Pass both types in lowercase.

```ts
import { prefersType } from "whoasks/preference";

prefersType("text/markdown, text/html;q=0.5", "text/markdown", "text/html"); // true
prefersType("text/*", "text/markdown", "text/html"); // false: a range never prefers
prefersType("text/html;q=0, */*", "text/markdown", "text/html"); // true: HTML is refused
```

It is not the rule set below. `whoasks()` drops a range with a malformed q and ignores other parameters, including commas and semicolons inside quoted values. `prefersType` reads a q that is not a number as 1, and skips a range with any parameter other than `charset=utf-8`, because both types are sent as UTF-8. `whoasks/preference` has no imports and stays under 2 kB.

Like ViteHub Content, `prefersType` treats commas and semicolons as separators even inside quoted parameter values. A comma inside a quoted value can make part of that value count as a separate media range.

## Negotiation rules

For a media type, the range that applies is the most specific one in `Accept`: exact, then `type/*`, then `*/*`. A type is named when an exact range lists it with q above 0. It is permitted when the range that applies has q above 0. A missing or empty `Accept` counts as `*/*`.

1. A twin URL (`/docs/guide.md`, or `/index.md` for `/`) or `?format=` naming an offered form reduces the offers to that form. `ask.url` is the URL without the override. `?format=` takes a form's name or its `ext` without the dot: `md`, `markdown`, `html`, `json`.
2. Among offered forms with a named type, the highest q wins. On equal q, the type listed first in `Accept` wins.
3. If no offered form is named, the first offered form with a permitted type wins. Wildcards permit and never prefer.
4. If nothing offered is permitted, `acceptable` is false and the pick is the first offer. With `strict`, `respond` sends 406 with the offered types in the body. `handle` never refuses.
5. `ask.type` is the named type that won, else the form's first permitted type, else its first type. So `Accept: text/plain` gets Markdown labelled `text/plain`.
6. The `ask` hooks of the layers run last, in layer order. A returned `form` must be offered and permitted. A returned `type` must be one of that form's types and permitted. Anything else is dropped. `vary` entries are appended.
7. Every response the library shapes, and every HTML response that passes through `handle`, carries `Vary` with the entries of `ask.vary`.

Rule 3 covers a refusal. `Accept: text/html;q=0, */*` on a page gives Markdown, because `html` is not permitted and `*/*` permits `markdown`.

A non-HTML twin or `?format=` reaches the app at the canonical URL with `Accept: <type>, text/html;q=0.9`; `?format=html` sends `next` the original request. Pages answer HTML for `handle` to convert; `respond` answers in the picked type.

What real clients get:

| Client                     | `Accept`                                                                                                     | Page (`html`, `markdown`)                    | API (`json`, `markdown`) |
| -------------------------- | ------------------------------------------------------------------------------------------------------------ | -------------------------------------------- | ------------------------ |
| Claude Code WebFetch       | `text/markdown, text/html, */*`                                                                              | `text/markdown`                              | `text/markdown`          |
| Cursor (unverified)        | `text/markdown,text/html;q=0.9,application/xhtml+xml;q=0.8,application/xml;q=0.7,image/webp;q=0.6,*/*;q=0.5` | `text/markdown`                              | `text/markdown`          |
| Codex                      | `text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8`                                            | `text/html`                                  | `application/json`       |
| curl                       | `*/*`                                                                                                        | `text/html`                                  | `application/json`       |
| `Accept: text/plain`       |                                                                                                              | `text/plain`, Markdown                       | `text/plain`, agent text |
| `Accept: application/json` |                                                                                                              | `text/html`, or 406 in `respond` when strict | `application/json`       |

We captured only the Claude Code and curl headers ourselves. The Codex header comes from [PostHog/posthog.com#21381](https://github.com/PostHog/posthog.com/issues/21381). The Cursor header is a summary of Checkly's February 2026 article and was not captured again. `test/clients.ts` lists each header with its source.

Known gap. Codex asks for a twin URL with a browser-like `Accept`, gets `text/markdown` through `*/*`, and its fetch tool rejects that type. `Accept` alone cannot tell Codex from Chrome, and the User-Agent stays out of the core. The `ask` layer below fixes it.

## Build on it

An integration is a function that returns a `Layer`, a plain object. `whoasks(...layers)` merges them the way an ESLint flat config does. There is no plugin type, no hook registry and no lifecycle.

| Slot      | Answers                                                 | Used by                                                      |
| --------- | ------------------------------------------------------- | ------------------------------------------------------------ |
| `forms`   | What can a request ask for                              | YAML, CSV, RSS, `application/problem+json`                   |
| `render`  | Who makes this form for this URL                        | A content module, prebuilt `.md` assets, an llms.txt route   |
| `ask`     | Should the pick change, within what the request allowed | User-Agent rules, logging, experiments                       |
| `convert` | How HTML becomes Markdown                               | mdream by default, or your own function, or `false` for none |

Merge rules:

- `forms`: a later layer replaces a form with the same name. `{ types, ext? }` adds a form, and the form's name is its key.
- `render`: each form keeps a list in layer order. The first renderer that returns a body wins. A renderer gets `{ request, ask, next }`, where `next()` returns a fresh clone of the app's response for `ask.url`. A streaming response can call `next()` when the client starts reading. Read, return or cancel each clone. Returning nothing lets the next renderer try.
- `ask`: every hook runs, in layer order. It returns the part of the pick it wants to change. The core drops a change the request did not allow, so a hook cannot send a type the client refused.
- `convert` and `strict`: the last layer that sets one wins.

`handle(request, next)` has the shape of `fetch`, so a host adapter is a few lines and a wrapper can add response headers. `respond` is the per-route API. If the request aborts, both stop waiting and reject with `request.signal.reason`. Pass `request.signal` to any work you start in a renderer so it can stop too.

### A content layer

A content source such as ViteHub Content gives the Markdown a page was written in. This layer lives in the content package, not in whoasks. `find` stands for the source's own lookup and is not a real ViteHub Content function.

```ts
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

### An h3 app

The quick start above is all the adapter needs. `middleware(site)` hands `event.req` to `handle`. For a non-HTML twin or `?format=`, `handle` rewrites the request, and the middleware dispatches the new one from the top of the app. The new request keeps `runtime`, `ip`, `waitUntil` and a shallow copy of the server context. Each route gets its own match and parameters, so a 404 on `/page` leaves the parameters for `/page.md` intact. Tests use a simulated request. Nitro v3 runs on h3 v2, so `export default middleware(site)` in `server/middleware/` should work there. We did not try it.

### An API route, and the ask layer

Programs get JSON, agents get text. `respond` takes one value or function per form, and the first key is the default.

```ts
import { H3, defineHandler } from "h3";
import { whoasks, type Layer } from "whoasks";
import { middleware } from "whoasks/h3";

interface Result {
  ok: boolean;
  url: string;
  errors: { code: string; message: string; fix: string }[];
}

// Stands for your own check.
async function validate(url: string | null): Promise<Result> {
  const errors = [{ code: "E1", message: "Missing title", fix: "Add a <title>" }];
  return { ok: false, url: url ?? "", errors };
}

const agentText = (r: Result): string =>
  [
    `${r.ok ? "ok" : "failed"} validate ${r.errors.length} errors, ${r.url}`,
    ...r.errors.map((e) => `error ${e.code} ${e.message}. fix: ${e.fix}`),
  ].join("\n");

// Codex asks for Markdown with a browser-like Accept and rejects text/markdown. Send text/plain to it.
export const codexText: Layer = {
  ask(ask, request) {
    const codex = /ChatGPT-User\//.test(request.headers.get("user-agent") ?? "");
    if (codex && ask.form === "markdown") return { type: "text/plain", vary: ["User-Agent"] };
  },
};

const site = whoasks(codexText);

export const app: H3 = new H3().use(middleware(site));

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

curl and Codex get `application/json`. Claude Code and Cursor get the text as `text/markdown`. `Accept: text/plain` gets it as `text/plain`. `codexText` is an `ask` layer. It runs after the rules, sees the User-Agent, and moves a Markdown pick to `text/plain` for ChatGPT-User. It names `User-Agent` in `vary` so caches keep the two answers apart.

## mdream

`import { whoasks } from "whoasks"` is `whoasks/core` with `{ convert: mdream() }` as the first layer. `mdream(options)` calls `htmlToMarkdown(html, { minimal: true, origin: url.origin, ...options })`, so links become absolute and the page's navigation is dropped.

```ts
import { whoasks, mdream } from "whoasks";

whoasks({ convert: mdream({ frontmatter: false }) }); // change its options
whoasks({ convert: (html) => turndown.turndown(html) }); // swap it
whoasks({ convert: false }); // turn it off
```

To keep mdream out of a bundle, import from `whoasks/core`. That entry has no imports, and `dist/core.mjs` stays under 10 kB. It has no converter until you pass one, so `handle` does not offer Markdown for a page that no layer renders.

mdream loads a native binary on Node. Under the `workerd` and `edge-light` export conditions it uses a wasm build with no Node builtin, and a test bundles it for workerd. The smoke job in CI loads it on Node 22.12, the oldest Node whoasks supports, and reports whether it loads on Bun and Deno.

The HTML to Markdown work is [mdream](https://github.com/harlan-zw/mdream), by Harlan Wilton.

## Not included, and how to build it

| Left out                                                                                           | How to build it on the API                                                                                                                                    |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hono, Next, SvelteKit, Astro and Node `http` adapters                                              | Each is `site.handle(request, next)` with that framework's request and next. Snippets are below.                                                              |
| Nuxt module                                                                                        | A Nitro middleware from `whoasks/h3` plus a `render.markdown` layer from the content module.                                                                  |
| Agent text grammar and budget                                                                      | A `markdown` value passed to `respond`. The core has no budget and no `?full=1`.                                                                              |
| llms.txt, sitemap.md, server cards                                                                 | A generator walks its own page list and calls `site.handle(new Request(origin + path + ".md"), app)`. Serving the file is a `render` entry or a normal route. |
| User-Agent registry and tie-break                                                                  | An `ask` layer, as above. It sets `Vary: User-Agent` itself.                                                                                                  |
| `problem+json` errors                                                                              | A `problem` form added through `forms` with `{ status: 422 }` in `respond`, or return a `Response` directly.                                                  |
| `Link: rel="alternate"` headers                                                                    | Wrap `handle` and append the header. `site.ask(request)` tells the wrapper what was picked.                                                                   |
| Web Bot Auth, Markdown lint, a CLI, build helpers, migrations, redirects, a public conformance kit | Not planned. The conformance matrix is in `test/conformance.test.ts`.                                                                                         |

Hono, from `examples/hono.ts`, which a test runs with and without bindings:

```ts
import { Hono, type ExecutionContext } from "hono";
import { whoasks } from "whoasks";

const site = whoasks();

export const routes: Hono<{ Bindings: { GREETING?: string } }> = new Hono();

routes.get("/docs/guide", (c) => c.html(`<main><h1>${c.env?.GREETING ?? "Guide"}</h1></main>`));

export default {
  // Hono takes the bindings and the execution context as arguments, so pass both on.
  fetch: (request: Request, env?: object, ctx?: ExecutionContext): Promise<Response> =>
    site.handle(request, async (page) => routes.fetch(page, env, ctx)),
};
```

A Cloudflare Worker that serves static assets (no test runs this one):

```ts
import { whoasks } from "whoasks";

const site = whoasks();

export default {
  fetch: (request: Request, env: { ASSETS: Fetcher }) =>
    site.handle(request, (r) => env.ASSETS.fetch(r)),
};
```

## License

MIT AND Apache-2.0. See [NOTICE](./NOTICE).
