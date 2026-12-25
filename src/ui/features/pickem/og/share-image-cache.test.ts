import { ImageResponse } from "@vercel/og";
import { describe, expect, it } from "vitest";
import { shareImageCache } from "./share-image-cache";

describe("shareImageCache", () => {
  it("replaces the one-year cache that @vercel/og sets by default", async () => {
    const image = new ImageResponse(
      { type: "div", key: null, props: {} },
      { width: 1, height: 1, headers: shareImageCache(60, 300) },
    );
    await image.arrayBuffer();

    expect(image.headers.get("cache-control")).toBe("public, max-age=60, s-maxage=300");
  });
});
