import { describe, expect, it, vi } from "vite-plus/test";
import { whoasks as core } from "../src/core.ts";
import { whoasks } from "../src/index.ts";
import type { Convert, Layer, RenderContext } from "../src/types.ts";

const origin = "https://example.com";
const get = (path: string, accept?: string, init?: RequestInit) =>
  new Request(origin + path, { ...init, headers: accept ? { accept } : {} });
const html = (
  body = "<h1>Guide</h1>",
  init: { status?: number; headers?: Record<string, string> } = {},
) => new Response(body, { ...init, headers: { "content-type": "text/html", ...init.headers } });
const convert: Convert = (body) => `md:${body}`;
const page = () => html();
const app = () => vi.fn((_request: Request) => page());

describe("cancelled requests", () => {
  it("cancels the HTML stream when conversion is interrupted", async () => {
    const controller = new AbortController();
    const started = Promise.withResolvers<void>();
    const cancel = vi.fn();
    const body = new ReadableStream<Uint8Array>(
      { pull: () => started.resolve(), cancel },
      { highWaterMark: 0 },
    );
    const request = get("/guide.md", undefined, { signal: controller.signal });
    const result = core({ convert }).respond(request, { html: new Response(body) });
    await started.promise;
    controller.abort();
    await expect(result).rejects.toBe(controller.signal.reason);
    expect(cancel).toHaveBeenCalledWith(controller.signal.reason);
    expect(body.locked).toBe(false);
  });

  it("rejects partially consumed HTML instead of converting the remaining bytes", async () => {
    const response = html();
    const reader = response.body!.getReader();
    await reader.read();
    reader.releaseLock();
    await expect(core({ convert }).handle(get("/guide.md"), () => response)).rejects.toThrow(
      TypeError,
    );
  });

  it.each([0, 1])("discards a response on abort after %i extra microtasks", async (delay) => {
    const controller = new AbortController();
    const cancel = vi.fn();
    const request = get("/guide", undefined, { signal: controller.signal });
    const result = core().handle(request, () => new Response(new ReadableStream({ cancel })));
    if (delay) await Promise.resolve();
    queueMicrotask(() => controller.abort());
    await Promise.resolve();
    await expect(result).rejects.toBe(controller.signal.reason);
    expect(cancel).toHaveBeenCalledOnce();
  });

  it("skips the app and route renderer when the request already aborted", async () => {
    const request = get("/guide", undefined, { signal: AbortSignal.abort() });
    const next = app();
    const render = vi.fn(page);
    const site = core();
    await expect(site.handle(request, next)).rejects.toBe(request.signal.reason);
    await expect(site.respond(request, { html: render })).rejects.toBe(request.signal.reason);
    expect(next).not.toHaveBeenCalled();
    expect(render).not.toHaveBeenCalled();
  });

  it("stops waiting for a layer and skips every later layer and the app", async () => {
    const controller = new AbortController();
    const pending = Promise.withResolvers<undefined>();
    const later = vi.fn(page);
    const next = app();
    const site = core(
      { render: { markdown: () => pending.promise } },
      { render: { markdown: later } },
    );
    const result = site.handle(get("/guide.md", undefined, { signal: controller.signal }), next);
    controller.abort(new Error("disconnected"));
    await expect(result).rejects.toBe(controller.signal.reason);
    pending.resolve(undefined);
    await pending.promise;
    expect(later).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });

  it("stops waiting for an active converter in respond", async () => {
    const controller = new AbortController();
    const started = Promise.withResolvers<void>();
    const pending = Promise.withResolvers<string>();
    const site = core({
      convert() {
        started.resolve();
        return pending.promise;
      },
    });
    const result = site.respond(get("/guide.md", undefined, { signal: controller.signal }), {
      html: "<h1>Guide</h1>",
    });
    await started.promise;
    controller.abort();
    await expect(result).rejects.toBe(controller.signal.reason);
    pending.reject(new Error("conversion failed after disconnect"));
  });

  it("cancels a late app response without retrying the twin", async () => {
    const controller = new AbortController();
    const pending = Promise.withResolvers<Response>();
    const next = vi.fn(() => pending.promise);
    const cancel = vi.fn();
    const result = core({ convert }).handle(
      get("/guide.md", undefined, { signal: controller.signal }),
      next,
    );
    controller.abort();
    await expect(result).rejects.toBe(controller.signal.reason);
    pending.resolve(new Response(new ReadableStream({ cancel }), { status: 404 }));
    await pending.promise;
    expect(cancel).toHaveBeenCalledOnce();
    expect(next).toHaveBeenCalledOnce();
  });

  /** An app that sends "<h1>", then waits for `finish` to send "Guide" and close. */
  function slowApp() {
    const { promise: finished, resolve: finish } = Promise.withResolvers<void>();
    const reading = Promise.withResolvers<void>();
    const cancel = vi.fn();
    let sent = false;
    const next = vi.fn(
      () =>
        new Response(
          new ReadableStream<Uint8Array>(
            {
              async pull(controller) {
                if (!sent) {
                  sent = true;
                  return controller.enqueue(new TextEncoder().encode("<h1>"));
                }
                reading.resolve();
                await finished;
                if (cancel.mock.calls.length) return;
                controller.enqueue(new TextEncoder().encode("Guide"));
                controller.close();
              },
              cancel,
            },
            { highWaterMark: 0 },
          ),
        ),
    );
    return { next, cancel, finish, reading: reading.promise };
  }

  // A renderer can start a read and await it later. A read that rejects in between ends a Node process.
  const reads: Record<string, (page: Response) => Promise<string>> = {
    text: (page) => page.text(),
    "text().then()": (page) => page.text().then((text) => text.trim()),
    "clone().text()": (page) => page.clone().text(),
    "an async helper": async (page) => (await page.text()).trim(),
    async getReader(page) {
      const reader = page.body!.getReader();
      let text = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) return text;
        text += new TextDecoder().decode(value);
      }
    },
  };

  it.each(Object.keys(reads))("finishes a page read through %s after an abort", async (name) => {
    const controller = new AbortController();
    const { next, finish, reading } = slowApp();
    let read: Promise<string> | undefined;
    const site = core({
      render: {
        async markdown(ctx) {
          read = reads[name]!(await ctx.next());
          await new Promise(() => {});
          return read;
        },
      },
    });
    const result = site.handle(get("/guide.md", undefined, { signal: controller.signal }), next);
    await reading;
    controller.abort();
    await expect(result).rejects.toBe(controller.signal.reason);
    finish();
    await expect(read).resolves.toBe("<h1>Guide");
  });

  it("finishes a page read started in pull after the client cancels", async () => {
    const { next, finish, reading } = slowApp();
    let read: Promise<string> | undefined;
    const site = core({
      render: {
        markdown: (ctx) =>
          new Response(
            new ReadableStream(
              {
                async pull() {
                  read = (await ctx.next()).text();
                  await new Promise(() => {});
                },
              },
              { highWaterMark: 0 },
            ),
          ),
      },
    });
    const reader = (await site.handle(get("/guide.md"), next)).body!.getReader();
    void reader.read();
    await reading;
    await reader.cancel();
    finish();
    await expect(read).resolves.toBe("<h1>Guide");
  });

  it("answers a second client that shares a read with one that dropped", async () => {
    const controller = new AbortController();
    const { next, finish, reading } = slowApp();
    let shared: Promise<string> | undefined;
    const site = core({
      render: { markdown: (ctx) => (shared ??= ctx.next().then((page) => page.text())) },
    });
    const first = site.handle(get("/guide.md", undefined, { signal: controller.signal }), next);
    const second = site.handle(get("/guide.md"), next);
    await reading;
    controller.abort();
    await expect(first).rejects.toBe(controller.signal.reason);
    finish();
    expect(await (await second).text()).toBe("<h1>Guide");
    expect(next).toHaveBeenCalledOnce();
  });

  it("stops the app when a renderer ties its read to the request signal", async () => {
    const controller = new AbortController();
    const { next, cancel, reading } = slowApp();
    const site = core({
      render: {
        async markdown(ctx) {
          const page = await ctx.next();
          const body = page.body?.pipeThrough(new TransformStream(), {
            signal: ctx.request.signal,
          });
          return await new Response(body).text();
        },
      },
    });
    const result = site.handle(get("/guide.md", undefined, { signal: controller.signal }), next);
    await reading;
    controller.abort();
    await expect(result).rejects.toBe(controller.signal.reason);
    await vi.waitFor(() => expect(cancel).toHaveBeenCalledOnce());
  });

  // Rebuilding the clone would drop its `url` and `redirected`.
  it("gives the renderer the clone itself", async () => {
    const upstream = html();
    const clone = vi.spyOn(upstream, "clone");
    let page: Response | undefined;
    const site = core({
      render: {
        async markdown(ctx) {
          page = await ctx.next();
          return page;
        },
      },
    });
    await site.handle(get("/guide.md"), () => upstream);
    expect(page).toBe(clone.mock.results[0]!.value);
  });

  it("gives every renderer its own byte stream of the page", async () => {
    const seen: string[] = [];
    const read = async (ctx: RenderContext) => {
      const reader = (await ctx.next()).body!.getReader({ mode: "byob" });
      const { value } = await reader.read(new Uint8Array(4));
      seen.push(new TextDecoder().decode(value));
      // A clone's cancel settles only when every clone is done.
      void reader.cancel();
      return undefined;
    };
    const site = core(
      { render: { markdown: read } },
      { render: { markdown: read } },
      { render: { markdown: (ctx) => ctx.next() } },
    );
    const response = await site.handle(get("/guide.md"), page);
    const reader = response.body!.getReader({ mode: "byob" });
    expect(new TextDecoder().decode((await reader.read(new Uint8Array(4))).value)).toBe("<h1>");
    await reader.cancel();
    expect(seen).toEqual(["<h1>", "<h1>"]);
  });
});

describe("layers merge", () => {
  it("lets a later layer replace a form with the same name", () => {
    const site = core(
      { forms: { yaml: { types: ["application/yaml"] } } },
      { forms: { yaml: { types: ["text/yaml"] }, markdown: { types: ["text/markdown"] } } },
    );
    expect(site.forms.yaml?.types).toEqual(["text/yaml"]);
    expect(site.forms.markdown).toEqual({ types: ["text/markdown"] });
    expect(site.forms.html?.types).toEqual(["text/html"]);
  });

  it("calls renderers in layer order and the first with a body wins", async () => {
    const site = core(
      { render: { markdown: () => undefined } },
      { render: { markdown: () => "first" } },
      { render: { markdown: () => "second" } },
    );
    const response = await site.handle(get("/guide", "text/markdown"), page);
    expect(await response.text()).toBe("first");
    expect(response.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
  });

  it("runs every ask hook in layer order, each seeing the last change", () => {
    const seen: string[] = [];
    const site = core(
      { convert },
      {
        ask(ask) {
          seen.push(`a:${ask.form}`);
          return { form: "markdown" };
        },
      },
      {
        ask(ask) {
          seen.push(`b:${ask.form}`);
          return { type: "text/plain", vary: ["User-Agent"] };
        },
      },
    );
    const ask = site.ask(get("/guide", "*/*"));
    expect(seen).toEqual(["a:html", "b:markdown"]);
    expect(ask).toMatchObject({ form: "markdown", type: "text/plain", reason: "layer" });
    expect(ask.vary).toEqual(["Accept", "User-Agent"]);
  });

  it("keeps the reason when a hook returns the pick it already has", () => {
    const site = core({ convert }, { ask: (ask) => ({ form: ask.form, type: ask.type }) });
    expect(site.ask(get("/guide", "text/markdown")).reason).toBe("accept");
  });

  it("takes convert and strict from the last layer that sets them", async () => {
    const site = core(
      { convert: () => "a", strict: true },
      { convert: () => "b", strict: false },
      {},
    );
    expect(await (await site.handle(get("/guide", "text/markdown"), page)).text()).toBe("b");
    expect((await site.respond(get("/api", "image/png"), { json: {} })).status).toBe(200);
  });
});

describe("handle", () => {
  it("passes a method other than GET or HEAD to next untouched", async () => {
    const request = get("/form", "text/markdown", { method: "POST", body: "x" });
    const response = html("ok");
    const next = vi.fn(() => response);
    expect(await core({ convert }).handle(request, next)).toBe(response);
    expect(next).toHaveBeenCalledWith(request);
  });

  it("offers html, then the rendered forms, then markdown with a converter", () => {
    const site = core({ render: { json: () => "{}" } }, { convert });
    expect(site.ask(get("/", "application/json")).form).toBe("json");
    expect(site.ask(get("/", "text/markdown")).form).toBe("markdown");
    expect(site.ask(get("/", "*/*")).form).toBe("html");
    expect(site.ask(get("/", "text/html;q=0, */*")).form).toBe("json");
  });

  it("gives the original request to the app when html is picked", async () => {
    const request = get("/guide", "text/html");
    const next = app();
    const response = await core({ convert }).handle(request, next);
    expect(next).toHaveBeenCalledWith(request);
    expect(await response.text()).toBe("<h1>Guide</h1>");
    expect(response.headers.get("vary")).toBe("Accept");
  });

  it("falls through to the converter when a renderer returns nothing", async () => {
    const site = core({ convert, render: { markdown: () => null } });
    const response = await site.handle(get("/guide", "text/markdown"), page);
    expect(await response.text()).toBe("md:<h1>Guide</h1>");
  });

  it("runs the app once across two renderers", async () => {
    const next = app();
    const peek = async (ctx: RenderContext) => void (await ctx.next()).text();
    const site = core({ convert, render: { markdown: peek } }, { render: { markdown: peek } });
    const response = await site.handle(get("/guide", "text/markdown"), next);
    expect(await response.text()).toBe("md:<h1>Guide</h1>");
    expect(next).toHaveBeenCalledOnce();
  });

  it("lets a client cancel the stream returned by a renderer", async () => {
    const cancel = vi.fn();
    const site = core({ render: { markdown: (ctx) => ctx.next() } });
    const response = await site.handle(
      get("/guide.md"),
      () => new Response(new ReadableStream({ cancel })),
    );
    await response.body!.cancel();
    expect(cancel).toHaveBeenCalledOnce();
  });

  it.each(["complete", "cancel", "error"])("releases the cached page on %s", async (end) => {
    const cancel = vi.fn();
    const pull = vi.fn();
    const site = core({
      render: {
        async markdown(ctx) {
          const peek = async () => {
            const page = await ctx.next();
            void page.body?.cancel();
          };
          if (end !== "error") await peek();
          if (end === "complete") return new Response("replacement");
          return new Response(
            new ReadableStream(
              {
                async pull() {
                  pull();
                  await peek();
                  throw new Error("render failed");
                },
              },
              { highWaterMark: 0 },
            ),
          );
        },
      },
    });
    const response = await site.handle(
      get("/guide.md"),
      () => new Response(new ReadableStream({ cancel })),
    );
    if (end === "complete") expect(await response.text()).toBe("replacement");
    else if (end === "error") await expect(response.text()).rejects.toThrow("render failed");
    else {
      await response.body!.cancel();
      expect(pull).not.toHaveBeenCalled();
    }
    expect(cancel).toHaveBeenCalledOnce();
  });

  it("lets a renderer call next again when its stream is read", async () => {
    const next = app();
    const site = core({
      render: {
        async markdown(ctx) {
          const page = await ctx.next();
          void page.body?.cancel();
          return new Response(
            new ReadableStream(
              {
                async pull(controller) {
                  const copy = await ctx.next();
                  controller.enqueue(new Uint8Array(await copy.arrayBuffer()));
                  controller.close();
                },
              },
              { highWaterMark: 0 },
            ),
          );
        },
      },
    });
    const response = await site.handle(get("/guide.md"), next);
    expect(await response.text()).toBe("<h1>Guide</h1>");
    expect(next).toHaveBeenCalledOnce();
  });

  it("keeps byte reads on a renderer's response", async () => {
    const site = core({ render: { markdown: () => new Response("hello") } });
    const response = await site.handle(get("/guide.md"), app());
    const reader = response.body!.getReader({ mode: "byob" });
    const chunk = await reader.read(new Uint8Array(8));
    expect(new TextDecoder().decode(chunk.value)).toBe("hello");
    expect((await reader.read(new Uint8Array(8))).done).toBe(true);
  });

  it("forwards a byte read to a renderer that fills the requested view", async () => {
    const body = new ReadableStream({
      type: "bytes",
      pull(controller) {
        const request = controller.byobRequest!;
        const view = request.view!;
        expect(view.byteLength).toBe(8);
        new Uint8Array(view.buffer, view.byteOffset, 1)[0] = 42;
        request.respond(1);
        controller.close();
      },
    });
    const site = core({ render: { markdown: () => new Response(body) } });
    const response = await site.handle(get("/guide.md"), app());
    const reader = response.body!.getReader({ mode: "byob" });
    expect((await reader.read(new Uint8Array(8))).value).toEqual(Uint8Array.of(42));
    expect((await reader.read(new Uint8Array(8))).done).toBe(true);
  });

  it("does not start the app from a pull that resumes after cancellation", async () => {
    const started = Promise.withResolvers<void>();
    const resume = Promise.withResolvers<void>();
    const finished = Promise.withResolvers<void>();
    const next = app();
    const site = core({
      render: {
        markdown(ctx) {
          return new Response(
            new ReadableStream(
              {
                async pull() {
                  started.resolve();
                  await resume.promise;
                  try {
                    const page = await ctx.next();
                    void page.body?.cancel();
                  } finally {
                    finished.resolve();
                  }
                },
              },
              { highWaterMark: 0 },
            ),
          );
        },
      },
    });
    const response = await site.handle(get("/guide.md"), next);
    const reader = response.body!.getReader();
    const read = reader.read();
    await started.promise;
    await reader.cancel();
    resume.resolve();
    await finished.promise;
    expect((await read).done).toBe(true);
    expect(next).not.toHaveBeenCalled();
  });

  it("cancels the app stream and rejects an in-flight next() when a renderer finishes first", async () => {
    const cancel = vi.fn();
    const upstream = Promise.withResolvers<Response>();
    let pending: Promise<Response> | undefined;
    const site = core({
      render: {
        markdown(ctx) {
          pending = ctx.next();
          return new Response("fallback", { headers: { "content-type": "text/markdown" } });
        },
      },
    });
    const response = await site.handle(get("/guide.md"), () => upstream.promise);
    expect(await response.text()).toBe("fallback");
    upstream.resolve(new Response(new ReadableStream({ cancel })));
    await expect(pending).rejects.toThrow("The renderer response has closed");
    expect(cancel).toHaveBeenCalledOnce();
  });

  it("releases the app stream when a renderer fails after checking the page", async () => {
    const cancel = vi.fn();
    const site = core({
      render: {
        async markdown(ctx) {
          const page = await ctx.next();
          void page.body?.cancel();
          throw new Error("render failed");
        },
      },
    });
    const result = site.handle(
      get("/guide.md"),
      () => new Response(new ReadableStream({ cancel })),
    );
    await expect(result).rejects.toThrow("render failed");
    expect(cancel).toHaveBeenCalledOnce();
  });

  it("gives the renderers the original request when the URL needed no rewrite", async () => {
    const request = get("/guide", "text/markdown");
    const next = app();
    await core({ convert }).handle(request, next);
    expect(next).toHaveBeenCalledWith(request);
  });

  it("keeps the app's status on a converted 404 and drops the HTML byte headers", async () => {
    const missing = () =>
      html("<h1>Missing</h1>", {
        status: 404,
        headers: { "content-length": "16", "content-encoding": "gzip", etag: '"x"', "x-app": "1" },
      });
    const response = await core({ convert }).handle(get("/nope", "text/markdown"), missing);
    expect(response.status).toBe(404);
    expect(await response.text()).toBe("md:<h1>Missing</h1>");
    expect(response.headers.get("etag")).toBeNull();
    expect(response.headers.get("content-length")).toBeNull();
    expect(response.headers.get("content-encoding")).toBeNull();
    expect(response.headers.get("x-app")).toBe("1");
  });

  it.each([
    ["GET", 204],
    ["GET", 205],
    ["GET", 304],
    ["HEAD", 200],
  ] as const)("keeps %s %i bodyless when Markdown is picked", async (method, status) => {
    const converter = vi.fn(convert);
    const request = get("/guide", "text/markdown", { method });
    const upstream = new Response(method === "HEAD" ? "<h1>Guide</h1>" : null, {
      status,
      headers: { "content-type": "text/html", vary: "Cookie" },
    });
    const response = await core({ convert: converter }).handle(request, () => upstream);
    if (method === "HEAD") expect(upstream.bodyUsed).toBe(true);
    expect(response.status).toBe(status);
    expect(response.body).toBeNull();
    expect(response.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    expect(response.headers.get("vary")).toBe("Cookie, Accept");
    expect(converter).not.toHaveBeenCalled();
  });

  it("returns HEAD before the cached HTML is read", async () => {
    const cached = html();
    const request = get("/guide", "text/markdown", { method: "HEAD" });
    const response = await core({ convert }).handle(request, () => cached.clone());
    expect(response.body).toBeNull();
    expect(await cached.text()).toBe("<h1>Guide</h1>");
  });

  it("passes HTML through with convert: false", async () => {
    const site = whoasks({ convert: false });
    const response = await site.handle(get("/guide.md"), page);
    expect(response.headers.get("content-type")).toBe("text/html");
    expect(await response.text()).toBe("<h1>Guide</h1>");
  });

  it("asks the app for a twin's canonical URL, the picked type first in Accept", async () => {
    const next = app();
    const request = get("/docs/guide.md?x=1", "text/markdown, text/html, */*");
    const response = await core({ convert }).handle(request, next);
    const canonical = next.mock.calls[0]?.[0];
    expect(canonical?.url).toBe(`${origin}/docs/guide?x=1`);
    expect(canonical?.headers.get("accept")).toBe("text/markdown, text/html;q=0.9");
    expect(await response.text()).toBe("md:<h1>Guide</h1>");
  });

  it("cancels the unused page stream when serving a real .md file", async () => {
    const cancel = vi.fn();
    const request = get("/notes.md");
    const response = await core({ convert }).handle(request, (req) =>
      req === request
        ? new Response("# Notes")
        : new Response(new ReadableStream({ cancel }), { status: 404 }),
    );
    expect(await response.text()).toBe("# Notes");
    expect(cancel).toHaveBeenCalledOnce();
  });

  it("cancels the unused page even if the file lookup fails", async () => {
    const cancel = vi.fn();
    const request = get("/notes.md");
    const result = core({ convert }).handle(request, (req) => {
      if (req === request) throw new Error("file lookup failed");
      return new Response(new ReadableStream({ cancel }), { status: 404 });
    });
    await expect(result).rejects.toThrow("file lookup failed");
    expect(cancel).toHaveBeenCalledOnce();
  });

  it("keeps a shared error body readable when both URLs return it", async () => {
    const missing = html("missing", { status: 404 });
    const response = await core({ convert }).handle(get("/missing.md"), () => missing);
    expect(await response.text()).toBe("missing");
  });

  it("still serves a real .md file", async () => {
    const files = (request: Request) =>
      new URL(request.url).pathname === "/README.md"
        ? new Response("# Readme", { headers: { "content-type": "text/markdown" } })
        : html("<h1>Not found</h1>", { status: 404 });
    const response = await core({ convert }).handle(get("/README.md"), files);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("# Readme");
  });

  it("appends Vary: Accept once and keeps an existing Vary", async () => {
    const varied = () => html("<p>x</p>", { headers: { vary: "Cookie, accept" } });
    const site = core({ convert });
    for (const accept of ["text/html", "text/markdown"]) {
      const response = await site.handle(get("/guide", accept), varied);
      expect(response.headers.get("vary")).toBe("Cookie, accept");
    }
    const fresh = await site.handle(get("/guide", "text/markdown"), page);
    expect(fresh.headers.get("vary")).toBe("Accept");
  });

  it("leaves strict to respond, so assets and JSON routes pass", async () => {
    const site = core({ convert, strict: true });
    const logo = new Response("png", { headers: { "content-type": "image/png" } });
    expect(await site.handle(get("/logo.png", "image/png"), () => logo)).toBe(logo);
    const data = Response.json({ ok: true });
    expect(await site.handle(get("/data", "application/json"), () => data)).toBe(data);
  });

  it("reads a passing response without cloning it", async () => {
    const logo = new Response("png", { headers: { "content-type": "image/png" } });
    const response = await core({ convert }).handle(
      get("/logo.png", "text/markdown, text/html, */*"),
      () => logo,
    );
    expect(response).toBe(logo);
  });

  it("lets a respond route behind handle answer ?format=md and its twin", async () => {
    const site = core({ convert });
    const route = (request: Request) =>
      new URL(request.url).pathname === "/api/x"
        ? site.respond(request, { json: { ok: true }, markdown: () => "ok" })
        : html("<h1>Not found</h1>", { status: 404 });
    for (const path of ["/api/x?format=md", "/api/x.md"]) {
      const response = await site.handle(get(path, "*/*"), route);
      expect(response.status, path).toBe(200);
      expect(await response.text(), path).toBe("ok");
      expect(response.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
      expect(response.headers.get("vary")).toBe("Accept");
    }
  });

  it("keeps a respond route's own markdown on its twin when it also offers html", async () => {
    const site = core({ convert });
    const route = (request: Request) =>
      site.respond(request, { html: "<h1>Page</h1>", markdown: "# Own" });
    for (const path of ["/page.md", "/page?format=md"]) {
      const response = await site.handle(get(path, "*/*"), route);
      expect(await response.text(), path).toBe("# Own");
    }
  });

  it("still serves a real .md file when a layer changes the type", async () => {
    const codex: Layer = {
      ask: (ask) =>
        ask.form === "markdown" ? { type: "text/plain", vary: ["User-Agent"] } : undefined,
    };
    const files = (request: Request) =>
      new URL(request.url).pathname === "/notes.md"
        ? new Response("# Notes", { headers: { "content-type": "text/markdown" } })
        : html("<h1>Not found</h1>", { status: 404 });
    const browser = "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8";
    const response = await core({ convert }, codex).handle(get("/notes.md", browser), files);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("# Notes");
  });

  it("drops an ask hook's change to a form the request refused", async () => {
    const site = core({ convert }, { ask: () => ({ form: "markdown" }) });
    const ask = site.ask(get("/guide", "text/html, text/markdown;q=0"));
    expect(ask).toMatchObject({ form: "html", reason: "accept" });
    const response = await site.handle(get("/guide", "text/html, text/markdown;q=0"), page);
    expect(await response.text()).toBe("<h1>Guide</h1>");
  });
});

describe("respond", () => {
  const result = { ok: true, errors: [] };

  it("sends 406 with the offered types when strict and nothing offered is allowed", async () => {
    const markdown = vi.fn(() => "ok");
    const response = await core({ strict: true }).respond(get("/api", "image/png"), {
      json: result,
      markdown,
    });
    expect(response.status).toBe(406);
    expect(await response.text()).toBe(
      "application/json\ntext/markdown\ntext/x-markdown\ntext/plain",
    );
    expect(markdown).not.toHaveBeenCalled();
  });

  it("takes the offers from key order, the first key as default", async () => {
    const site = core();
    const json = await site.respond(get("/api", "*/*"), { json: result, markdown: "ok" });
    expect(json.headers.get("content-type")).toBe("application/json");
    const md = await site.respond(get("/api", "*/*"), { markdown: "ok", json: result });
    expect(md.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    expect(md.headers.get("vary")).toBe("Accept");
  });

  it("runs only the picked function", async () => {
    const json = vi.fn(() => result);
    const markdown = vi.fn(() => "ok 0 errors");
    const response = await core().respond(get("/api", "text/plain"), { json, markdown });
    expect(await response.text()).toBe("ok 0 errors");
    expect(response.headers.get("content-type")).toBe("text/plain; charset=utf-8");
    expect(json).not.toHaveBeenCalled();
  });

  it("stringifies objects and applies init", async () => {
    const response = await core().respond(get("/api"), { json: result }, { status: 201 });
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual(result);
  });

  it("keeps a Response's status and headers", async () => {
    const problem = new Response("{}", { status: 422, headers: { "x-id": "1" } });
    const response = await core().respond(get("/api"), { json: () => problem });
    expect(response.status).toBe(422);
    expect(response.headers.get("x-id")).toBe("1");
    expect(response.headers.get("vary")).toBe("Accept");
  });

  it("derives markdown from html when the site has a converter", async () => {
    const site = core({ convert });
    const response = await site.respond(
      get("/p", "text/markdown"),
      { html: "<p>x</p>" },
      { status: 202 },
    );
    expect(response.status).toBe(202);
    expect(response.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    expect(await response.text()).toBe("md:<p>x</p>");
  });
});

describe("entries", () => {
  it("never converts from whoasks/core with no layer", async () => {
    const site = core();
    const response = await site.handle(get("/guide.md", "text/markdown"), page);
    expect(response.headers.get("content-type")).toBe("text/html");
    expect(await response.text()).toBe("<h1>Guide</h1>");
    const answer = await site.respond(get("/p", "text/markdown"), { html: "<p>x</p>" });
    expect(answer.headers.get("content-type")).toBe("text/html; charset=utf-8");
  });

  it("converts with mdream from whoasks", async () => {
    const response = await whoasks().handle(get("/guide", "text/markdown"), page);
    expect(response.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    expect(await response.text()).toContain("# Guide");
  });

  it("lets a caller layer replace the mdream default", async () => {
    const site = whoasks({ convert: () => "custom" } satisfies Layer);
    expect(await (await site.handle(get("/guide.md"), page)).text()).toBe("custom");
  });
});
