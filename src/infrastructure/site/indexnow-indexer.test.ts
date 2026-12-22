import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { INDEXNOW_KEY } from "@config/indexnow";
import { createIndexNowIndexer } from "./indexnow-indexer";

const SITE = "https://crow6esports.com";

afterEach(() => vi.unstubAllGlobals());

describe("createIndexNowIndexer", () => {
  it("submits the urls with the key and where to check it", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 202 }));
    vi.stubGlobal("fetch", fetchMock);
    await createIndexNowIndexer(SITE, INDEXNOW_KEY).submit([`${SITE}/es/team`]);

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.indexnow.org/indexnow");
    expect(JSON.parse(String(init.body))).toEqual({
      host: "crow6esports.com",
      key: INDEXNOW_KEY,
      keyLocation: `${SITE}/${INDEXNOW_KEY}.txt`,
      urlList: [`${SITE}/es/team`],
    });
  });

  it("fails when IndexNow rejects the submission", async () => {
    vi.stubGlobal("fetch", async () => new Response(null, { status: 403 }));
    await expect(createIndexNowIndexer(SITE, INDEXNOW_KEY).submit([SITE])).rejects.toThrow("403");
  });

  it("publishes the key file the search engines check", () => {
    expect(readFileSync(`public/${INDEXNOW_KEY}.txt`, "utf8")).toBe(INDEXNOW_KEY);
  });
});
