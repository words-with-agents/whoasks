import { cp, glob, mkdir, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { detectHost } from "vite-hub";

// Local builds and CI run on Node with SQLite. A Cloudflare build (Workers Builds sets WORKERS_CI, `vitehub deploy
// --host cloudflare` sets VITEHUB_HOST) targets D1 and KV, and `pnpm run deploy` applies D1 migrations and uploads the
// Worker.
const host = detectHost() ?? "node";

const root = new URL("./", import.meta.url);
const repo = new URL("../", root);
const generated = new URL(".generated/public/", root);

// The brand files, from where the README shows them, so the site and the README can't drift apart.
const brand = ["logo.svg", "favicon.svg"];

// The `.md` twin of every page, such as `/guide/installation.md`. ViteHub Docs prerenders `/raw/**` only, so without
// this list each twin runs the Worker.
const twins = (await Array.fromAsync(glob("**/*.md", { cwd: new URL("content/", root) }))).map(
  (file) => `/${file}`,
);

export default defineNuxtConfig({
  modules: [
    "vite-hub/nuxt",
    "vite-hub/docs/nuxt",
    "vite-doctor/nuxt",
    async (_, nuxt) => {
      await rm(generated, { recursive: true, force: true });
      await mkdir(generated, { recursive: true });
      for (const file of brand)
        await cp(new URL(`.github/assets/${file}`, repo), new URL(file, generated));
      nuxt.options.nitro.publicAssets ??= [];
      nuxt.options.nitro.publicAssets.push({ dir: fileURLToPath(generated), maxAge: 60 * 60 * 24 });
    },
  ],
  app: {
    head: {
      link: [{ rel: "icon", href: "/favicon.svg", type: "image/svg+xml" }],
    },
  },
  css: ["~/assets/docs.css"],
  docs: {
    site: {
      name: "whoasks",
      url: "https://whoasks.wordswithagents.com",
      description:
        "Answers each request in the form its reader can use: HTML for people, Markdown for agents, JSON for programs.",
      logo: { light: "/logo.svg" },
    },
    // The header links beside the logo. ViteHub Docs names the first one "Docs" and the rest by their labels.
    start: {
      section: "guide",
      links: [
        { label: "Guide", to: "/guide/installation" },
        { label: "Reference", to: "/reference/api" },
      ],
    },
    github: { repo: "words-with-agents/whoasks", dir: "docs/content" },
    socials: [
      {
        label: "whoasks on npmx",
        icon: "i-lucide-package",
        to: "https://npmx.dev/package/whoasks",
      },
      { label: "@_onmax on X", icon: "i-simple-icons-x", to: "https://x.com/_onmax" },
    ],
    seoAudit: "error",
    // The install tabs' order and logos.
    parser: "parser.ts",
  },
  vitehub: {
    name: "whoasks-docs",
    database:
      host === "cloudflare"
        ? {
            driver: "cloudflare",
            databaseName: "whoasks-docs",
            databaseId: "ca1196cf-b724-4b5e-93d5-e368e4aac1a5",
            migrateOnDeploy: true,
          }
        : true,
    kv:
      host === "cloudflare"
        ? {
            driver: "cloudflare",
            namespaceName: "whoasks-docs",
            namespaceId: "6ae1bdb9d5664148a62d1319b663aed2",
          }
        : true,
    console: true,
  },
  nitro: {
    prerender: { routes: twins },
    cloudflare: {
      wrangler: {
        routes: [
          { pattern: "whoasks.wordswithagents.com", custom_domain: true },
          { pattern: "whoasks.loadsheet.dev", custom_domain: true },
        ],
        workers_dev: false,
        // The public key of the ViteHub Console link, so the Console's signed requests verify: app da982b87 is
        // whoasks.loadsheet.dev.
        vars: {
          VITEHUB_CONSOLE_KEY_CONSOLE_DA982B87: "zxZKL71ff02GsJllONgWFrwJHUEzW25W6fXqWXMv4NU",
        },
      },
    },
  },
  fonts: {
    // The ViteHub theme names Geist only in --font-sans and --font-mono, which @nuxt/fonts 1.x doesn't scan.
    families: ["Geist", "Geist Mono"].map((name) => ({
      name,
      provider: "google",
      weights: ["400 700"],
      styles: ["normal"],
      subsets: ["latin", "latin-ext"],
      global: true,
    })),
  },
  // A build loads the sidebar's page icons on demand. On a busy machine that takes longer than the default 1.5 s, and
  // the static HTML ships without them.
  icon: { fetchTimeout: 60_000 },
  routeRules: {
    "/guide": { redirect: "/guide/installation" },
  },
  compatibilityDate: "2026-11-01",
});
