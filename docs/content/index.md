---
title: whoasks
description: Answers each request in the form its reader can use. HTML for people, Markdown for agents, JSON for programs.
layout: home
seo.title: whoasks · The form each reader can use
---

::whoasks-hero

# One URL, the form each reader can use

whoasks looks at each request and answers with HTML, Markdown or JSON. People keep their pages, agents get Markdown, and programs get JSON from the same route.

#people

```html
<main>
  <h1>Guide</h1>
  <p>Hello</p>
</main>
```

#agents

```md
# Guide

Hello
```

#programs

```json
{ "title": "Guide", "body": "Hello" }
```

::

## Three functions, seven types

`ask` makes the decision. `respond` answers one route. `handle` wraps a whole app and turns its HTML pages into Markdown. See [the API](/reference/api).

## Built on one header

whoasks reads `Accept`, a `.md` twin URL or `?format=`. Read [how it picks](/guide/negotiation), then [what real agents send](/guide/agents).

## Small to extend

A layer is a plain object. It adds a form, renders a page from your content, changes the pick or swaps the converter. See [layers](/guide/layers).
