import { type MediaRange, parseAccept, permits, rangeFor } from "./accept.ts";
import type { Ask, Form } from "./types.ts";

type Forms = Readonly<Record<string, Form>>;
type Choice = Pick<Ask, "form" | "type">;

export interface Negotiation {
  /** The pick after rules 1 to 5. `reason` is never 'layer'. */
  ask: Ask;
  /**
   * Rule 6: what a layer's change leads to, or undefined when the request did not allow it.
   * A form must be offered and permitted, a type must be one of the form's types and permitted.
   */
  allow: (current: Choice, change: Partial<Choice>) => Choice | undefined;
}

/** Rules 1 to 5 of the README's negotiation section. `offers` lists form names, default first. */
export function negotiate(
  url: URL,
  accept: string | null | undefined,
  forms: Forms,
  offers: readonly string[],
): Negotiation {
  const ranges = parseAccept(accept);
  const types = (name: string): readonly string[] => {
    const form = forms[name];
    if (!form) throw new Error(`whoasks: no form named "${name}"`);
    return form.types;
  };

  const override = twin(url, forms, offers) ?? query(url, forms, offers);
  const offered = override ? [override.form] : offers;
  const choice = choose(ranges, offered, types);
  const first = offered[0] ?? "";
  const ask: Ask = {
    form: choice?.form ?? first,
    type: choice?.type ?? types(first)[0] ?? "",
    // 'accept' when the header named the type or refused the default.
    reason:
      override?.reason ??
      (choice && (choice.form !== first || rangeFor(ranges, choice.type)?.type === choice.type)
        ? "accept"
        : "default"),
    acceptable: choice !== undefined,
    url: override?.url ?? new URL(url),
    vary: ["Accept"],
  };

  return {
    ask,
    allow(current, change) {
      const form = change.form ?? current.form;
      if (!offered.includes(form)) return undefined;
      if (change.type === undefined) {
        return form === current.form ? current : choose(ranges, [form], types);
      }
      return types(form).includes(change.type) && permits(ranges, change.type)
        ? { form, type: change.type }
        : undefined;
    },
  };
}

/** Rules 2, 3 and 5: the named type with the highest q, ties by `Accept` order, else the first permitted type. */
function choose(
  ranges: readonly MediaRange[],
  offered: readonly string[],
  types: (name: string) => readonly string[],
): Choice | undefined {
  let named: (Choice & { range: MediaRange }) | undefined;
  for (const form of offered) {
    for (const type of types(form)) {
      const range = rangeFor(ranges, type);
      if (range?.type !== type || range.q === 0) continue;
      if (
        !named ||
        range.q > named.range.q ||
        (range.q === named.range.q && range.order < named.range.order)
      ) {
        named = { form, type, range };
      }
    }
  }
  if (named) return { form: named.form, type: named.type };

  for (const form of offered) {
    const type = types(form).find((candidate) => permits(ranges, candidate));
    if (type) return { form, type };
  }
  return undefined;
}

interface Override {
  form: string;
  reason: "twin" | "query";
  url: URL;
}

/** `/docs/guide.md` is the twin of `/docs/guide`, `/index.md` of `/`. */
function twin(url: URL, forms: Forms, offers: readonly string[]): Override | undefined {
  for (const form of offers) {
    const ext = forms[form]?.ext;
    if (!ext || !url.pathname.endsWith(ext)) continue;
    const path = url.pathname.slice(0, -ext.length);
    if (path.endsWith("/")) continue;
    const canonical = new URL(url);
    canonical.pathname = path.endsWith("/index") ? path.slice(0, -"index".length) : path;
    return { form, reason: "twin", url: canonical };
  }
  return undefined;
}

/** `?format=` takes a form's name or its ext without the dot. Any other value is left for the app. */
function query(url: URL, forms: Forms, offers: readonly string[]): Override | undefined {
  if (!url.search) return undefined;
  const format = url.searchParams.get("format");
  if (format === null) return undefined;
  const form = offers.find((name) => format === name || format === forms[name]?.ext?.slice(1));
  if (!form) return undefined;
  const canonical = new URL(url);
  canonical.searchParams.delete("format");
  return { form, reason: "query", url: canonical };
}
