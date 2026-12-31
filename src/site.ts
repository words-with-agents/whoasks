import { negotiate } from "./negotiate.ts";
import type { Ask, Convert, Form, Layer, Render, RenderContext, WhoAsks } from "./types.ts";

const builtins: Record<string, Form> = {
  html: { types: ["text/html"] },
  markdown: { types: ["text/markdown", "text/x-markdown", "text/plain"], ext: ".md" },
  json: { types: ["application/json"] },
};

/** Merges the layers: later forms replace earlier ones, renderers and `ask` hooks run in layer order, the last `convert` and `strict` win. */
export function whoasks(...layers: Layer[]): WhoAsks {
  const forms: Record<string, Form> = { ...builtins };
  const renderers: Record<string, Render[]> = Object.create(null);
  for (const layer of layers) {
    Object.assign(forms, layer.forms);
    for (const [form, render] of Object.entries(layer.render ?? {})) {
      (renderers[form] ??= []).push(render);
    }
  }
  const convert = layers.findLast((layer) => layer.convert !== undefined)?.convert ?? false;
  const strict = layers.findLast((layer) => layer.strict !== undefined)?.strict ?? false;
  const pageOffers = [
    ...new Set(["html", ...Object.keys(renderers), ...(convert ? ["markdown"] : [])]),
  ];

  function ask(request: Request, offers: readonly string[] = pageOffers): Ask {
    const url = new URL(request.url);
    const { ask: picked, allow } = negotiate(url, request.headers.get("accept"), forms, offers);
    for (const layer of layers) {
      const change = layer.ask?.(picked, request);
      if (!change) continue;
      picked.vary.push(...(change.vary ?? []));
      const choice = allow(picked, change);
      if (choice && (choice.form !== picked.form || choice.type !== picked.type)) {
        Object.assign(picked, choice, { reason: "layer" });
      }
    }
    return picked;
  }

  /** 406 with the offered types, one per line. */
  function refuse(picked: Ask, offers: readonly string[]): Response {
    const types = offers.flatMap((name) => forms[name]?.types ?? []);
    return shape(types.join("\n"), { ...picked, type: "text/plain" }, { status: 406 });
  }

  return {
    forms,
    ask,

    async respond(request, renders, init) {
      request.signal.throwIfAborted();
      const offers = Object.keys(renders);
      const derive = convert !== false && offers.includes("html") && !offers.includes("markdown");
      if (derive) offers.push("markdown");
      const picked = ask(request, offers);
      if (strict && !picked.acceptable) return refuse(picked, offers);

      const value = (form: string): Promise<unknown> => {
        const render = renders[form];
        return run(request, () => (typeof render === "function" ? render() : render));
      };
      if (derive && picked.form === "markdown") {
        const page = shape(
          received(request, await value("html")),
          { ...picked, type: "text/html" },
          init,
        );
        return toMarkdown(page, picked, request, convert);
      }
      return shape(received(request, await value(picked.form)), picked, init);
    },

    async handle(request, next) {
      request.signal.throwIfAborted();
      if (request.method !== "GET" && request.method !== "HEAD")
        return received(request, await run(request, () => next(request)));
      const picked = ask(request);
      // Rule 7: an HTML response that passes through names what its pick depended on.
      const pass = (response: Response) =>
        isHtml(response) ? withVary(response, picked.vary) : response;
      if (picked.form === "html")
        return pass(received(request, await run(request, () => next(request))));

      let canonical = request;
      if (picked.url.href !== request.url) {
        canonical = new Request(picked.url, request);
        // The picked type first, so a route that `respond`s keeps its own body; HTML next, for pages to convert.
        canonical.headers.set("accept", `${picked.type}, text/html;q=0.9`);
      }
      // A part of the page cannot be converted or rendered, and its byte range would not fit the result.
      const reads = renderers[picked.form]?.length || (picked.form === "markdown" && convert);
      if (reads && partial.some((name) => canonical.headers.has(name))) {
        if (canonical === request) canonical = new Request(request.url, request);
        for (const name of partial) canonical.headers.delete(name);
      }
      let app: Promise<Response> | undefined;
      const answer = () => (app ??= run(request, () => next(canonical)));
      let finished = false;
      let clones: WeakSet<ReadableStream> | undefined;
      const assertOpen = () => {
        if (finished) throw new TypeError("The renderer response has closed");
      };
      const ctx: RenderContext = {
        request,
        ask: picked,
        async next() {
          assertOpen();
          const page = received(request, await answer());
          assertOpen();
          const copy = page.clone();
          if (copy.body) (clones ??= new WeakSet()).add(copy.body);
          return copy;
        },
      };
      const discardPage = (kept?: Response) => {
        finished = true;
        // A renderer can recover from a rejected next() or return before it settles.
        void app?.then(
          (page) => discardBody(page, kept),
          () => undefined,
        );
      };
      try {
        for (const render of renderers[picked.form] ?? []) {
          const body = received(request, await run(request, () => render(ctx)));
          if (body != null) {
            const rendered = shape(body, picked);
            // A custom stream can still call next() from pull() after render returns.
            if (body instanceof Response && rendered.body && !clones?.has(rendered.body)) {
              return deferCleanup(rendered, rendered.body, () => discardPage(rendered));
            }
            discardPage(rendered);
            return rendered;
          }
        }
      } catch (error) {
        discardPage();
        throw error;
      }

      const response = received(request, await answer());
      // Already in the picked form, such as a route that `respond`s.
      if (response.ok && forms[picked.form]?.types.includes(mediaType(response))) {
        return withVary(response, picked.vary);
      }
      // A real file such as /README.md: its canonical URL is no HTML page.
      const twin = picked.url.pathname !== new URL(request.url).pathname;
      if (twin && !(isHtml(response) && response.ok)) {
        let file: Response | undefined;
        try {
          file = received(request, await run(request, () => next(request)));
          return pass(file);
        } finally {
          discardBody(response, file);
        }
      }
      if (picked.form === "markdown" && convert && isHtml(response)) {
        return toMarkdown(response, picked, request, convert);
      }
      return pass(response);
    },
  };
}

const partial = ["range", "if-range"];

// An abort can land between the task settling and its caller resuming.
function received<T>({ signal }: Request, value: T): T {
  if (signal.aborted && value instanceof Response) discardBody(value);
  signal.throwIfAborted();
  return value;
}

async function run<T>({ signal }: Request, start: () => T | Promise<T>): Promise<T> {
  signal.throwIfAborted();
  const task = Promise.resolve(start());
  const { promise, resolve, reject } = Promise.withResolvers<T>();
  const abort = () => reject(signal.reason);
  if (signal.aborted) abort();
  else signal.addEventListener("abort", abort, { once: true });
  try {
    void task.then((value) => {
      // The app or renderer may ignore the signal and still return a stream.
      if (signal.aborted && value instanceof Response) discardBody(value);
      resolve(value);
    }, reject);
    return await promise;
  } finally {
    signal.removeEventListener("abort", abort);
  }
}

/** A body in the picked form: a string as is, a Response with its status and headers, anything else as JSON. */
function shape(value: unknown, picked: Ask, init?: ResponseInit): Response {
  if (value instanceof Response) return withVary(value, picked.vary);
  const headers = new Headers(init?.headers);
  headers.set("content-type", contentType(picked.type));
  const body = typeof value === "string" ? value : JSON.stringify(value);
  return withVary(new Response(body, { ...init, headers }), picked.vary);
}

function deferCleanup(
  response: Response,
  body: ReadableStream<Uint8Array<ArrayBuffer>>,
  cleanup: () => void,
) {
  let type: "bytes" | undefined;
  try {
    body.getReader({ mode: "byob" }).releaseLock();
    type = "bytes";
  } catch {
    // Default streams reject byte readers and keep ownership of their chunks.
  }
  type Reader = ReadableStreamDefaultReader<Uint8Array<ArrayBuffer>> | ReadableStreamBYOBReader;
  let reader: Reader = watch(body.getReader());
  function watch<T extends Reader>(current: T): T {
    // Switching reader modes rejects the old reader's closed promise.
    void current.closed.then(cleanup, () => {
      if (reader === current) cleanup();
    });
    return current;
  }
  function read(view?: ArrayBufferView | null) {
    if (view) {
      if (!(reader instanceof ReadableStreamBYOBReader)) {
        reader.releaseLock();
        reader = watch(body.getReader({ mode: "byob" }));
      }
      return reader.read(new Uint8Array(view.byteLength));
    }
    if (reader instanceof ReadableStreamBYOBReader) {
      reader.releaseLock();
      reader = watch(body.getReader());
    }
    return reader.read();
  }
  const stream = new ReadableStream<Uint8Array>(
    {
      type,
      async pull(controller) {
        const chunk = await read("byobRequest" in controller ? controller.byobRequest?.view : null);
        if (chunk.done) {
          controller.close();
          if ("byobRequest" in controller) controller.byobRequest?.respond(0);
        } else controller.enqueue(chunk.value);
      },
      cancel: (reason) => reader.cancel(reason),
    },
    { highWaterMark: 0 },
  );
  return new Response(stream, response);
}

function discardBody(response: Response, kept?: Response) {
  // Cancelling a clone can wait until the other branch is read.
  if (response.body !== kept?.body) void response.body?.cancel().catch(() => undefined);
}

// Response.text() hides the reader we need to cancel on disconnect.
async function readHtml(
  body: ReadableStream<Uint8Array>,
  signal: AbortSignal,
  gzip: boolean,
): Promise<string> {
  const reader = body.getReader();
  const abort = () => void reader.cancel(signal.reason).catch(() => undefined);
  if (signal.aborted) abort();
  else signal.addEventListener("abort", abort, { once: true });
  try {
    const decoder = new TextDecoder();
    let html = "";
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    for (;;) {
      const { done, value } = await reader.read();
      signal.throwIfAborted();
      if (done) break;
      if (gzip) chunks.push(new Uint8Array(value));
      else html += decoder.decode(value, { stream: true });
    }
    if (!gzip) return html + decoder.decode();
    const bytes = new Blob(chunks);
    const [first, second] = new Uint8Array(await bytes.slice(0, 2).arrayBuffer());
    // An app that fetched the page keeps the header on a body fetch already inflated, so check the bytes.
    const decoded =
      first === 0x1f && second === 0x8b
        ? bytes.stream().pipeThrough(new DecompressionStream("gzip"))
        : bytes.stream();
    return readHtml(decoded, signal, false);
  } finally {
    signal.removeEventListener("abort", abort);
    reader.releaseLock();
  }
}

/** Converts an HTML response, keeping its status and dropping the headers that described the HTML bytes. */
async function toMarkdown(response: Response, picked: Ask, request: Request, convert: Convert) {
  if (response.status === 206) return withVary(response, picked.vary);
  const headers = new Headers(response.headers);
  const gzip = headers.get("content-encoding")?.toLowerCase() === "gzip";
  for (const name of ["content-length", "content-encoding", "etag"]) headers.delete(name);
  let markdown: string | undefined;
  if (request.method === "HEAD") {
    discardBody(response);
  } else if (response.body) {
    if (response.bodyUsed) throw new TypeError("HTML response body already used");
    const html = await readHtml(response.body, request.signal, gzip);
    markdown = received(
      request,
      await run(request, () => convert(html, { request, url: picked.url })),
    );
  }
  return shape(markdown, picked, { status: response.status, headers });
}

/** A copy of the response with each name in `Vary` once. */
function withVary(response: Response, names: readonly string[]): Response {
  const copy = new Response(response.body, response);
  for (const name of names) {
    const vary = copy.headers
      .get("vary")
      ?.toLowerCase()
      .split(/\s*,\s*/);
    if (!vary?.includes(name.toLowerCase())) copy.headers.append("vary", name);
  }
  return copy;
}

function mediaType(response: Response): string {
  return (response.headers.get("content-type") ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
}

function isHtml(response: Response): boolean {
  return mediaType(response) === "text/html";
}

function contentType(type: string): string {
  return type.startsWith("text/") ? `${type}; charset=utf-8` : type;
}
