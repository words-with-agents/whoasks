import { defineMiddleware, toResponse, type Middleware } from "h3";
import type { WhoAsks } from "./types.ts";

export function middleware(site: WhoAsks): Middleware {
  const dispatched = new WeakSet<Request>();
  return defineMiddleware((event, next) => {
    if (dispatched.delete(event.req)) return next();
    return site.handle(event.req, async (request) => {
      if (request === event.req) return toResponse(await next(), event);
      // A rewritten request (twin, ?format=) dispatches from the top of the app.
      // The outer middleware owns rendering, including for header-only rewrites.
      dispatched.add(request);
      return event.app!.fetch(request);
    });
  });
}
