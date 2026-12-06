import { whoasks as core } from "./site.ts";
import { mdream } from "./mdream.ts";
import type { Layer, WhoAsks } from "./types.ts";

export type { Ask, Convert, Form, Layer, Render, RenderContext, WhoAsks } from "./types.ts";
export { mdream } from "./mdream.ts";

/** `whoasks/core` with mdream as the first layer's converter. */
export function whoasks(...layers: Layer[]): WhoAsks {
  return core({ convert: mdream() }, ...layers);
}
