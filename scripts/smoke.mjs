// Smoke test for an installed whoasks tarball: node smoke.mjs whoasks/core whoasks
// Each argument is an entry point to import. Exits 1 with a message for every failed check.
const entries = process.argv.slice(2);
if (entries.length === 0) {
  console.error("smoke: pass at least one entry point, such as whoasks/core");
  process.exit(1);
}

const guide = () => new Request("https://x.test/guide", { headers: { accept: "text/markdown" } });
const page = () =>
  new Response("<main><h1>Guide</h1></main>", { headers: { "content-type": "text/html" } });

const failures = [];
const expect = (entry, what, actual, expected) => {
  if (actual !== expected) {
    failures.push(
      `${entry}: ${what}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
    );
  }
};

for (const entry of entries) {
  try {
    const { whoasks } = await import(entry);
    const response = await whoasks().handle(guide(), page);
    const body = await response.text();
    if (entry === "whoasks/core") {
      // No converter: the HTML passes through and the pick is announced in Vary.
      expect(entry, "status", response.status, 200);
      expect(entry, "content-type", response.headers.get("content-type"), "text/html");
      expect(entry, "vary", response.headers.get("vary"), "Accept");
      expect(entry, "body", body, "<main><h1>Guide</h1></main>");
    } else {
      expect(entry, "status", response.status, 200);
      expect(
        entry,
        "content-type",
        response.headers.get("content-type")?.split(";")[0],
        "text/markdown",
      );
      expect(entry, "body has the heading", body.includes("# Guide"), true);
    }
  } catch (error) {
    failures.push(
      `${entry}: threw ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`,
    );
  }
}

if (failures.length > 0) {
  console.error(
    `smoke failed on ${process.version ?? "unknown runtime"}:\n- ${failures.join("\n- ")}`,
  );
  process.exit(1);
}
console.log(`smoke ok: ${entries.join(", ")}`);
