import { join } from "node:path";
import { defineConfig, type UserConfig } from "vite-plus";

// The core runs on Workers, Deno, Bun and Node, so src/** takes only web-standard APIs.
const runtimeMessage = "src/** runs on Workers too; use web-standard APIs, not Node's.";

const config: UserConfig = defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    // The examples import "whoasks" as a user does. The tests run them against src, so no build is needed.
    alias: [
      { find: /^whoasks$/, replacement: join(import.meta.dirname, "src/index.ts") },
      { find: /^whoasks\/core$/, replacement: join(import.meta.dirname, "src/core.ts") },
      { find: /^whoasks\/h3$/, replacement: join(import.meta.dirname, "src/h3.ts") },
    ],
  },
  staged: {
    "*": "vp check --fix",
  },
  // Fixtures and golden files are byte-exact inputs and outputs of the converter.
  fmt: { ignorePatterns: ["**/dist/**", "test/fixtures/**", "test/golden/**"] },
  lint: {
    ignorePatterns: ["**/dist/**"],
    options: { typeAware: true, typeCheck: false },
    overrides: [
      {
        files: ["src/**"],
        rules: {
          "typescript/no-explicit-any": "error",
          "typescript/no-unnecessary-condition": "error",
          "typescript/no-unnecessary-type-assertion": "error",
          "no-restricted-globals": [
            "error",
            ...["process", "Buffer"].map((name) => ({ name, message: runtimeMessage })),
          ],
          "no-restricted-imports": [
            "error",
            { patterns: [{ group: ["node:*"], message: runtimeMessage }] },
          ],
        },
      },
    ],
  },
});

export default config;
