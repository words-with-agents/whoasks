import { whoasks } from "whoasks";

const site = whoasks();
const page = "<!doctype html><title>Guide</title><h1>Guide</h1><p>Hello from a Worker.</p>";
const html = { headers: { "content-type": "text/html; charset=utf-8" } };

const worker: { fetch: (request: Request) => Promise<Response> } = {
  fetch: (request) => site.handle(request, () => new Response(page, html)),
};

export default worker;
