export interface Client {
  id: string;
  accept: string;
  /** Left out when no source gives it. */
  userAgent?: string;
  /** When the header was captured, or what it was summarized from. */
  seen: string;
  source: string;
}

/** Accept headers of real clients, then headers from the plan's section 2.4 that no client is known to send. Only Claude Code and curl were captured by us. */
export const clients: readonly Client[] = [
  {
    id: "claude-code",
    accept: "text/markdown, text/html, */*",
    seen: "2026-12-06",
    source: "captured from Claude Code's WebFetch in the earlier design of this library",
  },
  {
    id: "codex",
    accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    userAgent:
      "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot",
    seen: "2026",
    source: "PostHog/posthog.com#21381, not captured again",
  },
  {
    id: "curl",
    accept: "*/*",
    seen: "2026-12-06",
    source: "curl's default, captured in the earlier design of this library",
  },
  {
    id: "cursor",
    accept:
      "text/markdown,text/html;q=0.9,application/xhtml+xml;q=0.8,application/xml;q=0.7,image/webp;q=0.6,*/*;q=0.5",
    seen: "2026-02",
    source: "UNVERIFIED: a summary of Checkly's February 2026 article, not captured again",
  },
  {
    id: "text-plain",
    accept: "text/plain",
    seen: "never",
    source: "SYNTHETIC: the plan's section 2.4 table, no client is known to send it",
  },
  {
    id: "application-json",
    accept: "application/json",
    seen: "never",
    source: "SYNTHETIC: the plan's section 2.4 table, no client is known to send it",
  },
  {
    id: "html-refused",
    accept: "text/html;q=0, */*",
    seen: "never",
    source: "SYNTHETIC: the refusal example under the plan's rule 3, to exercise q=0",
  },
  {
    id: "markdown-and-wildcard",
    accept: "text/markdown;q=0.5, */*",
    seen: "never",
    source: "SYNTHETIC: a wildcard must permit, not prefer; no client is known to send it",
  },
];
