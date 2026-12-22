import { describe, expect, it } from "vitest";
import type { IndexingLog } from "@/domain/site/search-indexing";
import { notifySearchEngines } from "./notify-search-engines";

const memoryLog = (): IndexingLog => {
  const known = new Set<string>();
  return {
    claimNew: async (keys) => {
      const fresh = keys.filter((key) => !known.has(key));
      for (const key of fresh) known.add(key);
      return fresh;
    },
    release: async (keys) => {
      for (const key of keys) known.delete(key);
    },
  };
};

const team = { url: "https://crow6esports.com/es/team" };
const article = (day: string) => ({
  url: "https://crow6esports.com/es/news/nueva",
  lastmod: new Date(`${day}T10:00:00.000Z`),
});

const recorder = () => {
  const sent: string[][] = [];
  return {
    sent,
    indexer: { submit: async (urls: readonly string[]) => void sent.push([...urls]) },
  };
};

describe("notifySearchEngines", () => {
  it("submits each page once, however often it runs", async () => {
    const { sent, indexer } = recorder();
    const deps = { log: memoryLog(), indexer };
    await notifySearchEngines(deps, [team, article("2027-01-10")]);
    const second = await notifySearchEngines(deps, [team, article("2027-01-10")]);

    expect(sent).toEqual([[team.url, article("2027-01-10").url]]);
    expect(second.submitted).toEqual([]);
  });

  it("submits a page again when its date changes", async () => {
    const { sent, indexer } = recorder();
    const deps = { log: memoryLog(), indexer };
    await notifySearchEngines(deps, [team, article("2027-01-10")]);
    await notifySearchEngines(deps, [team, article("2027-01-12")]);

    expect(sent[1]).toEqual([article("2027-01-12").url]);
  });

  it("retries on the next run when the submission fails", async () => {
    const log = memoryLog();
    const failing = { submit: () => Promise.reject(new Error("IndexNow answered 429")) };
    await expect(notifySearchEngines({ log, indexer: failing }, [team])).rejects.toThrow("429");

    const { sent, indexer } = recorder();
    await notifySearchEngines({ log, indexer }, [team]);
    expect(sent).toEqual([[team.url]]);
  });
});
