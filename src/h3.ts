import type { Middleware } from "h3";
import type { WhoAsks } from "./types.ts";

export function middleware(_site: WhoAsks): Middleware {
  throw new Error("not implemented");
}
