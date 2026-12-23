import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TRYOUTS_GUIDE } from "@config/guides";

describe("TRYOUTS_GUIDE", () => {
  it.each(Object.values(TRYOUTS_GUIDE))("links to a guide that exists: %s", (slug) => {
    expect(existsSync(`content/guides/${slug}.mdx`)).toBe(true);
  });
});
