import { describe, expect, it } from "vitest";
import type { PageDefinition } from "@/domain/site/page-status";
import { resolveLocale, resolveRequest } from "./resolve-request";

const pages: PageDefinition<"home" | "team" | "store">[] = [
  { key: "home", route: "/", status: "live" },
  { key: "team", route: "/team", status: "live" },
  { key: "store", route: "/store", status: "soon" },
];

const route = (
  pathname: string,
  overrides: { localeParam?: string; locale?: "es" | "en"; maintenance?: boolean } = {},
) =>
  resolveRequest({
    pathname,
    localeParam: overrides.localeParam,
    locale: overrides.locale ?? "es",
    maintenance: overrides.maintenance ?? false,
    pages,
  });

describe("resolveLocale", () => {
  it("takes the locale from the URL when it has one", () => {
    expect(resolveLocale("/en/team", "es-ES")).toBe("en");
  });

  it("falls back to the browser language, and to Spanish without it", () => {
    expect(resolveLocale("/", "en-GB")).toBe("en");
    expect(resolveLocale("/", null)).toBe("es");
  });
});

describe("resolveRequest", () => {
  it("serves live pages as requested", () => {
    expect(route("/es/team")).toEqual({ kind: "next" });
  });

  it("redirects the old pickem addresses to predictions", () => {
    expect(route("/es/pickem")).toEqual({ kind: "redirect", path: "/es/predictions" });
    expect(route("/en/pickem/ranking")).toEqual({
      kind: "redirect",
      path: "/en/predictions/ranking",
    });
    expect(route("/pickem/play")).toEqual({ kind: "redirect", path: "/es/predictions/play" });
    expect(route("/es/pickemx")).toEqual({ kind: "next" });
    expect(route("/admin/pickem")).toEqual({ kind: "next" });
  });

  it("redirects the old tryouts address to the player path", () => {
    expect(route("/es/tryouts")).toEqual({ kind: "redirect", path: "/es/join/player" });
    expect(route("/tryouts")).toEqual({ kind: "redirect", path: "/es/join/player" });
    expect(route("/tryouts", { locale: "en" })).toEqual({
      kind: "redirect",
      path: "/en/join/player",
    });
    expect(route("/es/tryouts-extra")).not.toEqual({
      kind: "redirect",
      path: "/es/join/player-extra",
    });
  });

  it("redirects the old guides list to the join page and keeps each guide", () => {
    expect(route("/es/guides")).toEqual({ kind: "redirect", path: "/es/join" });
    expect(route("/guides", { locale: "en" })).toEqual({ kind: "redirect", path: "/en/join" });
    expect(route("/es/guides/tryouts-rocket-league")).toEqual({ kind: "next" });
  });

  it("redirects a trailing slash to the same page without it", () => {
    expect(route("/es/team/")).toEqual({ kind: "redirect", path: "/es/team" });
    expect(route("/es/")).toEqual({ kind: "redirect", path: "/es" });
    expect(route("/es//")).toEqual({ kind: "redirect", path: "/es" });
  });

  it("leaves the site root alone", () => {
    expect(route("/")).toEqual({ kind: "next" });
  });

  it("never touches files or API calls", () => {
    expect(route("/images/hero.webp", { maintenance: true })).toEqual({ kind: "next" });
    expect(route("/api/contact", { maintenance: true })).toEqual({ kind: "next" });
  });

  it("shows the coming soon page on every route in maintenance mode", () => {
    expect(route("/es/team", { maintenance: true })).toEqual({
      kind: "rewrite",
      path: "/coming-soon",
    });
    expect(route("/coming-soon", { maintenance: true })).toEqual({ kind: "next" });
  });

  it("sends unknown locales to the not found page", () => {
    expect(route("/fr/team", { localeParam: "fr" })).toEqual({ kind: "rewrite", path: "/404" });
  });

  it("shows the under construction notice on soon pages and their subroutes", () => {
    const expected = {
      kind: "rewrite",
      path: "/es/under-construction",
      underConstruction: "store",
    };
    expect(route("/es/store")).toEqual(expected);
    expect(route("/es/store/jersey")).toEqual(expected);
  });
});

describe("resolveRequest for the admin panel", () => {
  it("serves /admin outside i18n and maintenance mode", () => {
    expect(route("/admin", { maintenance: true })).toEqual({ kind: "next" });
    expect(route("/admin/tryouts/abc", { maintenance: true })).toEqual({ kind: "next" });
  });

  it("still normalizes a trailing slash", () => {
    expect(route("/admin/tryouts/")).toEqual({ kind: "redirect", path: "/admin/tryouts" });
  });
});

describe("resolveRequest for Keystatic", () => {
  it("serves /keystatic outside i18n and maintenance mode", () => {
    expect(route("/keystatic", { maintenance: true })).toEqual({ kind: "next" });
    expect(route("/keystatic/collection/news", { maintenance: true })).toEqual({ kind: "next" });
  });
});
