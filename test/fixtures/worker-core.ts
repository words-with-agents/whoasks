import { whoasks } from "whoasks/core";

const site = whoasks();

const worker: { fetch: (request: Request) => Promise<Response> } = {
  fetch: (request) =>
    site.handle(request, () => new Response("<h1>Guide</h1>", { headers: { "content-type": "text/html" } })),
};

export default worker;
