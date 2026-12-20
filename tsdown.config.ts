// ESM with types, one entry per subpath export, and publint on the result.
import { defineConfig, type UserConfig } from "tsdown";

const shared: UserConfig = {
  format: ["esm"],
  fixedExtension: true,
  // isolatedDeclarations in tsconfig.json selects oxc's declaration emit: fast, and no deprecated tsgo backend.
  dts: true,
  // The types carry the docs; dist/core.mjs has a size budget.
  outputOptions: { comments: false },
};

// whoasks/core and whoasks/preference build alone, so they get no shared chunk to import and stay single files.
const config: UserConfig[] = defineConfig([
  { ...shared, entry: { core: "src/core.ts" }, clean: true, minify: true },
  {
    ...shared,
    entry: { preference: "src/preference.ts" },
    clean: false,
    minify: true,
    outputOptions: {
      comments: { legal: true, annotation: false, jsdoc: false },
      banner: "/*! Apache-2.0; modified from ViteHub Content. See NOTICE. */",
    },
  },
  { ...shared, entry: { index: "src/index.ts", h3: "src/h3.ts" }, clean: false, publint: true },
]);

export default config;
