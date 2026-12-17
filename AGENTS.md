# whoasks

whoasks reads each request's `Accept`, `.md` twin or `?format=` to pick the form of the answer: HTML, Markdown, JSON or a form a layer adds. It converts HTML to Markdown with mdream. The public API is `whoasks()` returning `ask`, `respond` and `handle`, plus `mdream()` and `middleware()`. People build on it through the three slots `forms`, `render` and `ask`, plus `convert`.

`docs/` is the docs site (whoasks.wordswithagents.com), a separate Nuxt app on ViteHub Docs. Its pages in `docs/content` quote the README and `test/clients.ts`; change them together. Build it with `fj pnpm --filter whoasks-docs build`.

`docs/STRUCTURE.md` lists every docs page with its kind, its word budget and what it holds. Read it before you add or move a page, and keep a fact on the one page that holds it.

## Rules

- `src/**` takes web-standard APIs only: no `node:*` import, no `process`, no `Buffer`. Lint enforces it. Workers run this code.
- `whoasks/core` (`dist/core.mjs`) has no `import` and stays under 10 kB. `test/dist.test.ts` enforces both. Build first.
- A new entry needs three edits: `exports` in `package.json`, an entry in `tsdown.config.ts`, and a passing `test/dist.test.ts`, which reads `exports` and loads each one. The core entry builds alone so it loads no shared chunk.
- The negotiation rules are in `src/negotiate.ts` and the README. Change them in code, the conformance tests and the README together.
- Tests and the README change together. `test/readme.test.ts` requires each file in `examples/` to appear in the README as written, and `test/examples.test.ts` runs each one. `examples/` imports `whoasks` the way a user does. The `paths` in `tsconfig.json` point it at `src`, and `resolve.tsconfigPaths` in `vite.config.ts` makes the tests follow them.
- `whoasks/preference` (`dist/preference.mjs`) has no `import` and stays under 2 kB, like core, and `test/dist.test.ts` enforces both. `prefersType` has its own `Accept` reading, because it must match ViteHub's rules for a malformed q and for parameters, which `accept.ts` does not. Do not make it import `accept.ts`, and do not change one reading to match the other.
- Do not export `negotiate` or the `Accept` parser. `site.ask(request, offers)` gives the same answer.
- The package is 0.x. Delete a path for an old version of our own tools instead of keeping it.
- Install, build and test through `fj`, the shared queue: `fj pnpm build`, `fj --light pnpm test run <file>`.
- Commit messages and PR titles are conventional commits.

## Easy to break

- `handle` gives a twin or `?format=` request the canonical URL with `Accept: <type>, text/html;q=0.9`. The picked type first keeps a `respond` route's own body; HTML second lets a page route still answer. A 2xx response already in the picked type passes as is, so `respond` routes and a re-entered `handle` work behind `handle`.
- `strict` applies in `respond` only. `handle` never sends 406.
- mdream cannot bundle into `dist`. It loads a native binary on Node and a wasm file under the `workerd` condition. `test/worker.test.ts` bundles for workerd and fails on a Node builtin by bare name as well as `node:`.
- `test/clients.ts` marks which `Accept` headers were captured and which are unverified or synthetic. Keep those marks when you edit the client table in the README.

## Quick checks

| Change                        | Command                                                                                 |
| ----------------------------- | --------------------------------------------------------------------------------------- |
| One module                    | `fj --light pnpm test run test/<module>.test.ts`                                        |
| Negotiation rules             | `fj --light pnpm test run test/negotiate.test.ts test/conformance.test.ts`              |
| README or an example          | `fj --light pnpm test run test/readme.test.ts test/examples.test.ts && pnpm lint:words` |
| Lint and format changed files | `fj --light pnpm exec vp check --fix <files>`                                           |
| Lint, format and types        | `fj pnpm check`                                                                         |
| Unused files and exports      | `fj pnpm knip`                                                                          |
| Package exports, core budget  | `fj pnpm build && fj --light pnpm test run test/dist.test.ts`                           |
| Worker bundle                 | `fj pnpm build && fj --light pnpm test run test/worker.test.ts`                         |
| The library before a PR       | `fj pnpm ready`                                                                         |

## Conventions

- Comments say why, never what.
- A fallback needs a caller that produces that input.
- If a change contradicts a statement in a doc, fix that statement in the same commit. Docs describe the current state.
