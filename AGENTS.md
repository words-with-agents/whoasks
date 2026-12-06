# whoasks

Picks the form of an answer from each request's `Accept`, `.md` twin or `?format=`, and converts HTML to Markdown with mdream.

- Entries: `whoasks` (core plus mdream), `whoasks/core` (no dependencies), `whoasks/h3`.
- `src/**` takes web-standard APIs only: no `node:*` imports, no `process` or `Buffer`. Lint enforces it.
- `dist/core.mjs` has no `import` and stays under 8 kB; `test/dist.test.ts` enforces both. Build first.
- Check: `pnpm build && pnpm check && pnpm knip && pnpm test`.
- Commit messages and PR titles are conventional commits.
