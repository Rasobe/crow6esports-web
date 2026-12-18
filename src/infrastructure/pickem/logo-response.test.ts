import { describe, expect, it, vi } from "vitest";
import { logoResponse } from "./logo-response";

const ID = "0647c4bf-75c6-4e20-bb83-7135562aa65e";
const WEBP = new Uint8Array(
  [..."RIFF\0\0\0\0WEBPVP8 "].map((c) => c.charCodeAt(0)).concat(Array(20).fill(0)),
);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...Array(24).fill(0)]);

const storeWith = (files: Record<string, Uint8Array<ArrayBuffer>>) =>
  vi.fn(async (name: string) => (files[name] ? new Blob([files[name]]) : null));

describe("logoResponse", () => {
  it("serves the small copy for a year, as WebP", async () => {
    const response = await logoResponse(
      `${ID}-1-96.webp`,
      storeWith({ [`${ID}-1-96.webp`]: WEBP }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/webp");
    expect(response.headers.get("Cache-Control")).toContain("immutable");
  });

  it("serves the whole logo, for a few minutes, when an older logo has no small copy", async () => {
    const read = storeWith({ [`${ID}-1.png`]: PNG });
    const response = await logoResponse(`${ID}-1-96.webp`, read);

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/png");
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=600");
    expect(read).toHaveBeenLastCalledWith(`${ID}-1.png`);
  });

  it("answers 404 for unknown names and missing logos, and 503 when storage fails", async () => {
    expect((await logoResponse("../secret.png", storeWith({}))).status).toBe(404);
    expect((await logoResponse(undefined, storeWith({}))).status).toBe(404);
    expect((await logoResponse(`${ID}-1.png`, storeWith({}))).status).toBe(404);
    const failing = vi.fn().mockRejectedValue(new Error("down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await logoResponse(`${ID}-1.png`, failing)).status).toBe(503);
  });
});
