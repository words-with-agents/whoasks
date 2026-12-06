// Needs `pnpm build` first: it bundles the package as a user gets it, from dist.
import { build, type Metafile } from "esbuild";
import { builtinModules } from "node:module";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { Miniflare } from "miniflare";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";

const root = join(import.meta.dirname, "..");
const out = mkdtempSync(join(tmpdir(), "whoasks-worker-"));
afterAll(() => rmSync(out, { recursive: true, force: true }));

const nodeBuiltins = new Set(builtinModules.map((name) => name.replace(/^node:/, "")));
const isBuiltin = (path: string) => nodeBuiltins.has(path.replace(/^node:/, ""));

async function bundle(name: string) {
  const result = await build({
    entryPoints: [join(import.meta.dirname, "fixtures", `${name}.ts`)],
    outfile: join(out, name, "index.mjs"),
    bundle: true,
    format: "esm",
    platform: "neutral",
    conditions: ["workerd", "worker", "browser"],
    // Platform neutral resolves no builtin; naming them keeps them in the metafile as external imports.
    external: ["node:*", ...builtinModules],
    loader: { ".wasm": "copy" },
    assetNames: "[name]",
    metafile: true,
    logLevel: "silent",
    absWorkingDir: root,
  });
  return result.metafile;
}

/** Every import the bundle makes that is a Node builtin, bare or `node:`-prefixed. */
function nodeImports(metafile: Metafile): string[] {
  return Object.values(metafile.outputs)
    .flatMap((output) => output.imports)
    .map((entry) => entry.path)
    .filter(isBuiltin);
}

/** Imports the bundle leaves for the runtime to resolve. */
const externalImports = (metafile: Metafile) =>
  Object.values(metafile.outputs)
    .flatMap((output) => output.imports)
    .filter((entry) => entry.external)
    .map((entry) => entry.path);

function expectNoNodeBuiltins(metafile: Metafile) {
  expect(nodeImports(metafile)).toEqual([]);
}

const wasmFiles = (metafile: Metafile) =>
  Object.keys(metafile.outputs).filter((path) => path.endsWith(".wasm"));

describe("whoasks", () => {
  it("bundles for workerd without Node builtins", async () => {
    const metafile = await bundle("worker");
    expectNoNodeBuiltins(metafile);
    expect(wasmFiles(metafile)).not.toEqual([]);
  });
});

describe("whoasks/core", () => {
  it("bundles with no builtin, no external import and no wasm", async () => {
    const metafile = await bundle("worker-core");
    expectNoNodeBuiltins(metafile);
    expect(externalImports(metafile)).toEqual([]);
    expect(wasmFiles(metafile)).toEqual([]);
  });
});

describe("the detector", () => {
  it("fails on a bundle that imports node:fs", async () => {
    const metafile = await bundle("worker-bad");
    expect(nodeImports(metafile)).toEqual(["node:fs"]);
    expect(() => expectNoNodeBuiltins(metafile)).toThrow();
  });
});

describe("workerd", () => {
  let mf: Miniflare;
  beforeAll(async () => {
    const metafile = await bundle("worker");
    const dir = join(out, "worker");
    // The wasm sits beside the entry; workerd takes it as a compiled module.
    mf = new Miniflare({
      modulesRoot: dir,
      modules: [
        { type: "ESModule", path: join(dir, "index.mjs") },
        ...wasmFiles(metafile).map((file) => ({
          type: "CompiledWasm" as const,
          path: join(dir, basename(file)),
        })),
      ],
      compatibilityDate: "2026-01-01",
    });
  });
  afterAll(() => mf.dispose());

  it("serves Markdown to Accept: text/markdown", async () => {
    const response = await mf.dispatchFetch("http://example.com/guide", {
      headers: { accept: "text/markdown" },
    });
    expect(response.headers.get("content-type")).toContain("text/markdown");
    expect(await response.text()).toMatch(/^# Guide/);
  }, 30_000);
});
