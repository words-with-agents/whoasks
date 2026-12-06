import type { Convert } from "./types.ts";
import type { MdreamOptions } from "mdream";

export { whoasks } from "./core.ts";
export type { Ask, Convert, Form, Layer, Render, RenderContext, WhoAsks } from "./types.ts";

export function mdream(_options?: Partial<MdreamOptions>): Convert {
  throw new Error("not implemented");
}
