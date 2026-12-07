import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { COMEBACK } from "@config/history";

describe("COMEBACK", () => {
  it.each(Object.entries(COMEBACK.articleSlug))(
    "links to an existing %s news article",
    (_locale, slug) => {
      expect(existsSync(`content/news/${slug}.mdx`)).toBe(true);
    },
  );
});
