import type { Layer, WhoAsks } from "./types.ts";

export type { Ask, Convert, Form, Layer, Render, RenderContext, WhoAsks } from "./types.ts";

export function whoasks(..._layers: Layer[]): WhoAsks {
  throw new Error("not implemented");
}
