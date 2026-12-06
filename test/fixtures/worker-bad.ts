import { readFileSync } from "node:fs";

const worker: { fetch: () => Response } = {
  fetch: () => new Response(readFileSync.name),
};

export default worker;
