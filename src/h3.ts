import { defineMiddleware, toResponse, type Middleware } from "h3";
import type { WhoAsks } from "./types.ts";

export function middleware(site: WhoAsks): Middleware {
  return defineMiddleware((event, next) =>
    site.handle(event.req, async (request) => {
      if (request === event.req) return toResponse(await next(), event);
      // A rewritten request (twin, ?format=) dispatches from the top of the app.
      // A new Request has none of what the server attached to the original, such as Cloudflare bindings.
      const { runtime, ip, waitUntil, context } = event.req;
      return event.app!.fetch(Object.assign(request, { runtime, ip, waitUntil, context }));
    }),
  );
}
