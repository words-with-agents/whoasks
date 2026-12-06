/** A shape an answer can take. Its key in `forms` is its name: 'html', 'markdown', 'json'. */
export interface Form {
  /** Media types that name this form in `Accept`. A wildcard or a URL override gets the first. */
  types: readonly string[];
  /** Suffix of the twin URL, such as '.md'. Without the dot it is also a `?format=` value. */
  ext?: string;
}

/** The decision for one request. */
export interface Ask {
  /** Name of the picked form. */
  form: string;
  /** Media type to send, without parameters. */
  type: string;
  /** What decided. 'layer' means a layer's `ask` changed the pick. */
  reason: "twin" | "query" | "accept" | "default" | "layer";
  /** False when the request allowed none of the offered types. */
  acceptable: boolean;
  /** The request URL without the twin suffix and without `?format=`. */
  url: URL;
  /** Request headers the pick depended on. Becomes `Vary`. Starts as ['Accept']. */
  vary: string[];
}

export interface RenderContext {
  request: Request;
  ask: Ask;
  /** The app's own response for `ask.url`. Runs the app once; each call returns a fresh clone. */
  next(): Promise<Response>;
}

/** Returns the body for a form, or nothing to let the next renderer try. */
export type Render = (
  ctx: RenderContext,
) => string | Response | null | undefined | Promise<string | Response | null | undefined>;

/** HTML to Markdown. */
export type Convert = (
  html: string,
  ctx: { request: Request; url: URL },
) => string | Promise<string>;

/** Everything a caller or an integration can set. An integration is a function that returns one. */
export interface Layer {
  /** Add a form, or replace a built-in one by name. */
  forms?: Record<string, Form>;
  /** Produce a form for a URL without asking the app. Keyed by form name. */
  render?: Record<string, Render>;
  /** Change the pick. The core drops a change the request did not allow. */
  ask?(ask: Ask, request: Request): Partial<Pick<Ask, "form" | "type" | "vary">> | void;
  /** Replace the HTML to Markdown converter, or turn conversion off. */
  convert?: Convert | false;
  /** In `respond`, send 406 when the request allowed nothing offered. Default false: send the first offer. `handle` never refuses. */
  strict?: boolean;
}

export interface WhoAsks {
  /** The merged forms: html, markdown, json, plus what layers added. */
  readonly forms: Readonly<Record<string, Form>>;
  /** The decision alone. Synchronous, reads the URL and headers. `offers` lists form names, default first. */
  ask(request: Request, offers?: readonly string[]): Ask;
  /** One answer in the form the request picked. The keys are the offers, the first key is the default. */
  respond(
    request: Request,
    renders: Record<string, unknown>, // a value, or a function returning one, per form
    init?: ResponseInit,
  ): Promise<Response>;
  /** The middleware. `next` is the app. It gets the request it should answer. */
  handle(
    request: Request,
    next: (request: Request) => Response | Promise<Response>,
  ): Promise<Response>;
}
