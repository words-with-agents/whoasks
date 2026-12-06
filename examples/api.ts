import { H3, defineHandler } from "h3";
import { whoasks, type Layer } from "whoasks";
import { middleware } from "whoasks/h3";

interface Result {
  ok: boolean;
  url: string;
  errors: { code: string; message: string; fix: string }[];
}

// Stands for your own check.
async function validate(url: string | null): Promise<Result> {
  const errors = [{ code: "E1", message: "Missing title", fix: "Add a <title>" }];
  return { ok: false, url: url ?? "", errors };
}

const agentText = (r: Result): string =>
  [
    `${r.ok ? "ok" : "failed"} validate ${r.errors.length} errors, ${r.url}`,
    ...r.errors.map((e) => `error ${e.code} ${e.message}. fix: ${e.fix}`),
  ].join("\n");

// Codex asks for Markdown with a browser-like Accept and rejects text/markdown. Send text/plain to it.
export const codexText: Layer = {
  ask(ask, request) {
    const codex = /ChatGPT-User\//.test(request.headers.get("user-agent") ?? "");
    if (codex && ask.form === "markdown") return { type: "text/plain", vary: ["User-Agent"] };
  },
};

const site = whoasks(codexText);

export const app: H3 = new H3().use(middleware(site));

app.get(
  "/api/validate",
  defineHandler(async (event) => {
    const result = await validate(event.url.searchParams.get("url"));
    return site.respond(event.req, {
      json: result,
      markdown: () => agentText(result),
    });
  }),
);
