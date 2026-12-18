import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import products from "@content/stock.json";
import {
  newsCoverFallback,
  newsCoverSrcset,
  storeImageSrcset,
  storeImageVariants,
} from "./responsive-image";

describe("storeImageSrcset", () => {
  it("lists the width variants of an image", () => {
    expect(storeImageSrcset("/images/store/jersey.webp")).toBe(
      "/images/store/jersey-400.webp 400w, /images/store/jersey-560.webp 560w, /images/store/jersey-720.webp 720w, /images/store/jersey-1000.webp 1000w",
    );
  });

  it("has every variant generated for the store images", () => {
    const images = products.flatMap((product) => product.images);
    for (const variant of images.flatMap(storeImageVariants)) {
      expect(existsSync(`public${variant}`), variant).toBe(true);
    }
  });
});

describe("newsCoverSrcset", () => {
  it("lists the WebP copies of a news cover", () => {
    expect(newsCoverSrcset("/images/news/copa/cover.jpg")).toBe(
      "/images/news/copa/cover-480.webp 480w, /images/news/copa/cover-800.webp 800w, /images/news/copa/cover-1200.webp 1200w",
    );
    expect(newsCoverFallback("/images/news/copa/cover.PNG")).toBe(
      "/images/news/copa/cover-800.webp",
    );
  });
});
