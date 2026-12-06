// ESM with types, one entry per subpath export, and publint on the result.
import { defineConfig, type UserConfig } from "tsdown";

const config: UserConfig = defineConfig({
  entry: {
    index: "src/index.ts",
    core: "src/core.ts",
    h3: "src/h3.ts",
  },
  format: ["esm"],
  fixedExtension: true,
  // isolatedDeclarations in tsconfig.json selects oxc's declaration emit: fast, and no deprecated tsgo backend.
  dts: true,
  clean: true,
  publint: true,
});

export default config;
