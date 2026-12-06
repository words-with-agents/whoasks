# Deploy the docs site

In [Cloudflare Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/), connect the repository to the `whoasks-docs` Worker. Use the repository root as the root directory so the build can use the workspace lockfile. Use Node.js 24 or later and the pnpm version pinned in the root `package.json`.

| Setting        | Command                                 |
| -------------- | --------------------------------------- |
| Build command  | `pnpm --filter whoasks-docs build`      |
| Deploy command | `pnpm --filter whoasks-docs run deploy` |

Before the first build, create or locate the `whoasks-docs` D1 database and KV namespace. Set their IDs in the Workers Builds environment as `WHOASKS_DOCS_D1_ID` and `WHOASKS_DOCS_KV_ID`. The build detects Workers Builds and writes the `DB` and `KV` bindings to `docs/.output/server/wrangler.json`.

Configure a Workers Builds API token scoped to the target account with the permissions required to deploy the Worker **and** D1 Write (shown as **D1: Edit** when creating the token). The default build token does not have D1 Write. Use the workspace deploy command instead of the default `wrangler deploy`: the workspace script applies pending D1 migrations without prompting and uploads the Worker only if the migration command succeeds.
