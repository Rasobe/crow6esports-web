import { describe, expect, it } from "vitest";
import { liveCopyQuery, readLiveCopy, shareLiveCopy } from "./live-copy";

const read = (query: string) => readLiveCopy(new URLSearchParams(query));

describe("readLiveCopy", () => {
  it.each(["", "?tab=stats", "?live=1", "?live=", "?entry=abc"])(
    "keeps the personal page for %s",
    (query) => {
      expect(read(query)).toBeNull();
    },
  );

  it.each([
    { isSignedIn: false, entryId: null },
    { isSignedIn: true, entryId: null },
    { isSignedIn: true, entryId: "entry-1" },
  ])("reads back what the page asked for: %o", (copy) => {
    expect(read(liveCopyQuery(copy, "bracket"))).toEqual(copy);
  });
});

describe("liveCopyQuery", () => {
  it("asks for the same address for everyone who sees the same", () => {
    expect(liveCopyQuery({ isSignedIn: false, entryId: null }, "stats")).toBe(
      "?live=guest&tab=stats",
    );
  });
});

describe("shareLiveCopy", () => {
  it("lets the CDN share it for a few seconds, and the browser never keeps it", () => {
    const headers = new Headers({ "Cache-Control": "private, no-store" });
    shareLiveCopy(headers);
    expect(headers.get("Cache-Control")).toBe("public, max-age=0, must-revalidate");
    expect(headers.get("Vercel-CDN-Cache-Control")).toBe(
      "public, s-maxage=5, stale-while-revalidate=5",
    );
  });
});
