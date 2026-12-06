import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vite-plus/test";

const root = join(import.meta.dirname, "..");
const readme = readFileSync(join(root, "README.md"), "utf8");

for (const name of readdirSync(join(root, "examples"))) {
  it(`shows examples/${name} in the README as written`, () => {
    const source = readFileSync(join(root, "examples", name), "utf8");
    expect(readme).toContain("```ts\n" + source + "```");
  });
}
