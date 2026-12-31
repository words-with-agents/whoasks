import { Hono, type ExecutionContext } from "hono";
import { whoasks } from "whoasks";

const site = whoasks();

export const routes: Hono<{ Bindings: { GREETING?: string } }> = new Hono();

routes.get("/docs/guide", (c) => c.html(`<main><h1>${c.env?.GREETING ?? "Guide"}</h1></main>`));

export default {
  // Hono takes the bindings and the execution context as arguments, so pass both on.
  fetch: (request: Request, env?: object, ctx?: ExecutionContext): Promise<Response> =>
    site.handle(request, async (page) => routes.fetch(page, env, ctx)),
};
