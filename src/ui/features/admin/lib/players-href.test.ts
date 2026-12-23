import { describe, expect, it } from "vitest";
import { toPlayerSearch } from "@/application/players/player-admin";
import { playersHref } from "./players-href";

describe("playersHref", () => {
  it("leaves the defaults out", () => {
    expect(playersHref(toPlayerSearch({}))).toBe("/admin/players");
  });

  it("keeps every filter, and reads back the same search", () => {
    const search = toPlayerSearch({
      q: "ana",
      status: "verified",
      playlist: "2v2",
      min: "1900",
      max: "2200",
      sort: "mmr",
      page: "2",
    });
    const href = playersHref(search);
    expect(href).toBe(
      "/admin/players?q=ana&status=verified&playlist=2v2&min=1900&max=2200&sort=mmr&page=2",
    );
    const params = new URL(href, "https://crow6esports.com").searchParams;
    expect(toPlayerSearch({ ...Object.fromEntries(params) })).toEqual(search);
  });
});
