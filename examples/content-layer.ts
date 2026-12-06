import { whoasks, type Layer, type WhoAsks } from "whoasks";

type Find = (path: string) => Promise<{ markdown: string } | undefined>;

// A content source answers for the pages it knows. Returning nothing lets the next renderer try.
export function contentMarkdown(find: Find): Layer {
  return {
    render: {
      markdown: async ({ ask }) => (await find(ask.url.pathname))?.markdown,
    },
  };
}

export function createSite(find: Find): WhoAsks {
  return whoasks(contentMarkdown(find));
}
