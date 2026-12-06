import type { Convert } from "./types.ts";
import type { MdreamOptions } from "mdream";
import { htmlToMarkdown } from "mdream";

/** HTML to Markdown with mdream. Options override the defaults; `origin` follows the request. */
export function mdream(options?: Partial<MdreamOptions>): Convert {
  return (html, { url }) => htmlToMarkdown(html, { minimal: true, origin: url.origin, ...options });
}
