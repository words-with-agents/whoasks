import { defineMiddleware, toResponse, type Middleware } from "h3";
import type { WhoAsks } from "./types.ts";

export function middleware(site: WhoAsks): Middleware {
  return defineMiddleware((event, next) =>
    site.handle(event.req, async (request) => {
      if (request === event.req) return toResponse(await next(), event);
      // A rewritten request (twin, ?format=) must dispatch from the top of the app.
      // h3 2.0.8 types `event.app` as optional; its own proxy helpers call `event.app.fetch`
      // unguarded and throw a TypeError without one. We throw a named error instead.
      if (!event.app) throw new Error("whoasks/h3: the event has no app to dispatch to");
      return event.app.fetch(request);
    }),
  );
}
