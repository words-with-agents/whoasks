import { defineMiddleware, toResponse, type Middleware } from "h3";
import type { WhoAsks } from "./types.ts";

export function middleware(site: WhoAsks): Middleware {
  const dispatched = new WeakSet<Request>();
  return defineMiddleware((event, next) => {
    if (dispatched.delete(event.req)) return next();
    return site.handle(event.req, async (request) => {
      if (request === event.req) return toResponse(await next(), event);
      // A rewritten request (twin, ?format=) dispatches from the top of the app.
      // A new Request has none of what the server attached to the original, such as Cloudflare bindings.
      const { runtime, ip, waitUntil } = event.req;
      // h3 writes the match into context. A 404 must leave the original route intact for next().
      const context = { ...event.context };
      delete context.params;
      delete context.matchedRoute;
      // The outer middleware owns rendering, including for header-only rewrites.
      dispatched.add(request);
      return event.app!.fetch(Object.assign(request, { runtime, ip, waitUntil, context }));
    });
  });
}
