---
title: For agents
description: The Accept headers real agent clients send, what each gets from a page and an API route, and which headers we captured.
navigation.order: 8
icon: i-lucide-bot
---

This is what real clients get from a page (`html` and `markdown`) and from an API route (`json` and `markdown`).

| Client                     | `Accept`                                                                                                     | Page                                         | API                      |
| -------------------------- | ------------------------------------------------------------------------------------------------------------ | -------------------------------------------- | ------------------------ |
| Claude Code WebFetch       | `text/markdown, text/html, */*`                                                                              | `text/markdown`                              | `text/markdown`          |
| Cursor (unverified)        | `text/markdown,text/html;q=0.9,application/xhtml+xml;q=0.8,application/xml;q=0.7,image/webp;q=0.6,*/*;q=0.5` | `text/markdown`                              | `text/markdown`          |
| Codex                      | `text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8`                                            | `text/html`                                  | `application/json`       |
| curl                       | `*/*`                                                                                                        | `text/html`                                  | `application/json`       |
| `Accept: text/plain`       |                                                                                                              | `text/plain`, Markdown                       | `text/plain`, agent text |
| `Accept: application/json` |                                                                                                              | `text/html`, or 406 in `respond` when strict | `application/json`       |

## Where the headers come from

We captured only the Claude Code and curl headers ourselves. The Codex header comes from [PostHog/posthog.com#21381](https://github.com/PostHog/posthog.com/issues/21381). The Cursor header is a summary of Checkly's February 2026 article and was not captured again. The last two rows are synthetic: no client is known to send them. `test/clients.ts` in the repository lists each header with its source.

## Codex

Codex asks for a twin URL with a browser-like `Accept`, gets `text/markdown` through `*/*`, and its fetch tool rejects that type. `Accept` alone cannot tell Codex from Chrome, and the User-Agent stays out of the core. An [`ask` hook](/guide/layers#an-ask-hook) that reads the User-Agent sends `text/plain` to ChatGPT-User instead.

## What an agent can do

- Ask for Markdown with `Accept: text/markdown`.
- Fetch the `.md` twin of a page, such as `/docs/guide.md`.
- Add `?format=md` when it cannot set headers.

The [negotiation rules](/guide/negotiation) explain each answer.
