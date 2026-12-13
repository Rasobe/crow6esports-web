import { describe, expect, it } from "vitest";
import { providerSignInHref, signInHref } from "./sign-in";

describe("signInHref", () => {
  it("va directo a Discord mientras Google no está activado", () => {
    expect(signInHref("es", "/es/community/me", false)).toBe(
      "/api/pickem/auth/discord?next=%2Fes%2Fcommunity%2Fme",
    );
  });

  it("lleva a la página de elegir cuando Google está activado", () => {
    expect(signInHref("en", "/en/community/teams", true)).toBe(
      "/en/sign-in?next=%2Fen%2Fcommunity%2Fteams",
    );
  });
});

it("providerSignInHref apunta al proveedor elegido", () => {
  expect(providerSignInHref("google", "/es")).toBe("/api/pickem/auth/google?next=%2Fes");
});
