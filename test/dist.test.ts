// Needs `pnpm build` first: it checks the package as a user gets it, from dist.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vite-plus/test";

const root = join(import.meta.dirname, "..");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as {
  name: string;
  exports: Record<string, unknown>;
};
const specifiers = Object.keys(pkg.exports)
  .filter((key) => key !== "./package.json")
  .map((key) => pkg.name + key.slice(1));

it("loads every export by self-reference", () => {
  // Node does the loading: Vite may not resolve a package's reference to itself.
  const code = `for (const s of ${JSON.stringify(specifiers)}) await import(s);`;
  execFileSync("node", ["--input-type=module", "-e", code], { cwd: root, stdio: "pipe" });
});

it("resolves the types of every export", () => {
  // The probe sits inside the package so `whoasks/<sub>` resolves through its own exports.
  const dir = mkdtempSync(join(root, ".dist-test-"));
  try {
    const probe = specifiers.map(
      (s, i) => `import type * as M${i} from "${s}";\nexport type T${i} = typeof M${i};`,
    );
    writeFileSync(join(dir, "probe.ts"), probe.join("\n") + "\n");
    writeFileSync(
      join(dir, "tsconfig.json"),
      JSON.stringify({
        compilerOptions: {
          noEmit: true,
          strict: true,
          // h3's own types import the optional peer crossws, which is not installed.
          skipLibCheck: true,
          module: "nodenext",
          moduleResolution: "nodenext",
          target: "esnext",
          types: ["node"],
          typeRoots: [join(root, "node_modules/@types")],
        },
        files: ["probe.ts"],
      }),
    );
    execFileSync(join(root, "node_modules/.bin/tsrs"), ["--noEmit", "-p", dir], { stdio: "pipe" });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 60_000);

// `export ... from` counts too: a shared chunk would make the entry load a second file.
const imports = /^\s*import[\s{*"']|\bimport\s*\(|\bfrom\s*["']/m;

it("keeps dist/core.mjs free of imports and under 10 kB", () => {
  const core = readFileSync(join(root, "dist/core.mjs"), "utf8");
  expect(core).not.toMatch(imports);
  expect(Buffer.byteLength(core)).toBeLessThan(10 * 1024);
});

it("keeps dist/preference.mjs free of imports and under 2 kB", () => {
  const preference = readFileSync(join(root, "dist/preference.mjs"), "utf8");
  expect(preference).toMatch(/^\/\*! Apache-2\.0; modified from ViteHub Content\./);
  expect(preference).not.toMatch(imports);
  expect(Buffer.byteLength(preference)).toBeLessThan(2 * 1024);
});
