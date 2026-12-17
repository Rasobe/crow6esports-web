import { describe, expect, it } from "vitest";
import {
  adminHomeFor,
  canUseAdminPath,
  decideAdminAccess,
  isAdminPath,
  isAllowedAdminEmail,
  parseAllowedEmails,
  type AdminMfaState,
} from "./admin-access";

const allowedEmails = ["boss@crow6.com", "coach@crow6.com"];

describe("parseAllowedEmails", () => {
  it("splits, trims and lowercases the list", () => {
    expect(parseAllowedEmails(" Boss@Crow6.com , coach@crow6.com,, ")).toEqual(allowedEmails);
  });

  it("allows nobody when the list is missing or empty", () => {
    expect(parseAllowedEmails(undefined)).toEqual([]);
    expect(parseAllowedEmails("")).toEqual([]);
    expect(isAllowedAdminEmail("boss@crow6.com", [])).toBe(false);
  });
});

describe("isAdminPath", () => {
  it("covers the panel, its API and path variants", () => {
    for (const path of [
      "/admin",
      "/admin/",
      "/admin/tryouts/1",
      "/api/admin/login",
      "/ADMIN",
      "//admin",
    ]) {
      expect(isAdminPath(path)).toBe(true);
    }
  });

  it("ignores public paths and look-alikes", () => {
    for (const path of [
      "/",
      "/es/tryouts",
      "/api/contact",
      "/administrator",
      "/api/administrator",
    ]) {
      expect(isAdminPath(path)).toBe(false);
    }
  });
});

describe("decideAdminAccess", () => {
  const decide = (
    pathname: string,
    role: "superadmin" | "tournaments" | null,
    mfa: AdminMfaState = "verified",
  ) => decideAdminAccess({ pathname, role, mfa });

  it("sends visitors without a session to the login (pages) or answers 401 (API)", () => {
    expect(decide("/admin", null).kind).toBe("login_redirect");
    expect(decide("/admin/tryouts/abc", null).kind).toBe("login_redirect");
    expect(decide("/api/admin/tryouts/abc", null).kind).toBe("unauthorized");
    expect(decide("/api/admin/logout", null).kind).toBe("unauthorized");
  });

  it("lets a superadmin in everywhere", () => {
    expect(decide("/admin", "superadmin").kind).toBe("allow");
    expect(decide("/api/admin/tryouts/abc", "superadmin").kind).toBe("allow");
    expect(decide("/admin/staff", "superadmin").kind).toBe("allow");
  });

  it("keeps a tournament admin in the tournaments", () => {
    expect(decide("/admin/tournaments/copa", "tournaments").kind).toBe("allow");
    expect(decide("/api/admin/tournaments/chat", "tournaments").kind).toBe("allow");
    expect(decide("/api/admin/logout", "tournaments").kind).toBe("allow");
    // Verificar rangos también es suyo: sin verificar no se inscribe nadie
    expect(decide("/admin/reviews", "tournaments").kind).toBe("allow");
    expect(decide("/api/admin/reviews", "tournaments").kind).toBe("allow");
    // Los avisos son su portada; lanzar las tareas automáticas es solo del superadmin
    expect(decide("/admin/alerts", "tournaments").kind).toBe("allow");
    expect(decide("/api/admin/alerts", "tournaments").kind).toBe("allow");
    expect(decide("/api/admin/jobs", "tournaments").kind).toBe("forbidden");
    expect(decide("/admin", "tournaments")).toEqual({
      kind: "home_redirect",
      path: "/admin/alerts",
    });
    expect(decide("/admin/staff", "tournaments").kind).toBe("home_redirect");
    expect(decide("/api/admin/staff", "tournaments").kind).toBe("forbidden");
    // La tabla de cortes de MMR es solo del superadmin
    expect(decide("/admin/ranks", "tournaments").kind).toBe("home_redirect");
    expect(decide("/api/admin/ranks", "tournaments").kind).toBe("forbidden");
    expect(decide("/api/admin/tryouts/abc", "tournaments").kind).toBe("forbidden");
    expect(decide("/admin/tournamentsx", "tournaments").kind).toBe("home_redirect");
    expect(decide("/ADMIN//Tryouts", "tournaments").kind).toBe("home_redirect");
  });

  it("keeps only the login page and endpoint public", () => {
    expect(decide("/admin/login", null).kind).toBe("allow");
    expect(decide("/admin/login/", null).kind).toBe("allow");
    expect(decide("/api/admin/login", null).kind).toBe("allow");
    expect(decide("/admin/login/extra", null).kind).toBe("login_redirect");
  });

  it("blocks path variants that try to dodge the guard", () => {
    expect(decide("//admin/tryouts", null).kind).toBe("login_redirect");
    expect(decide("/ADMIN/tryouts", null).kind).toBe("login_redirect");
  });

  it("keeps staff without the code of their app (2FA) in the second step", () => {
    for (const mfa of ["challenge", "enroll"] as const) {
      expect(decide("/admin", "superadmin", mfa).kind).toBe("mfa_redirect");
      expect(decide("/admin/alerts", "tournaments", mfa).kind).toBe("mfa_redirect");
      expect(decide("/api/admin/staff", "superadmin", mfa).kind).toBe("mfa_required");
      expect(decide("/admin/2fa", "tournaments", mfa).kind).toBe("allow");
      expect(decide("/api/admin/2fa", "tournaments", mfa).kind).toBe("allow");
      expect(decide("/api/admin/logout", "tournaments", mfa).kind).toBe("allow");
      expect(decide("/admin/login", "tournaments", mfa).kind).toBe("allow");
    }
  });

  it("never opens the second step without a password session", () => {
    expect(decide("/admin/2fa", null, "enroll").kind).toBe("login_redirect");
    expect(decide("/api/admin/2fa", null, "challenge").kind).toBe("unauthorized");
  });

  it("sends staff that already passed the second step to their home", () => {
    expect(decide("/admin/2fa", "superadmin")).toEqual({ kind: "home_redirect", path: "/admin" });
    expect(decide("/admin/2fa", "tournaments")).toEqual({
      kind: "home_redirect",
      path: "/admin/alerts",
    });
  });
});

describe("rol admin", () => {
  it("lleva jugadores y competición, pero no las solicitudes, el resumen ni el staff", () => {
    expect(adminHomeFor("admin")).toBe("/admin/alerts");
    for (const path of [
      "/admin/players",
      "/admin/players/abc123",
      "/api/admin/players",
      "/admin/tournaments",
      "/admin/reviews",
      "/admin/ranks",
      "/admin/pickem",
    ]) {
      expect(canUseAdminPath("admin", path)).toBe(true);
    }
    for (const path of [
      "/admin",
      "/admin/tryouts",
      "/admin/coaching",
      "/admin/staff",
      "/api/admin/staff",
      "/api/admin/jobs",
    ]) {
      expect(canUseAdminPath("admin", path)).toBe(false);
    }
    expect(canUseAdminPath("tournaments", "/admin/players")).toBe(false);
  });
});

describe("canUseAdminPath y adminHomeFor", () => {
  it("cada rol empieza en lo suyo y solo abre eso", () => {
    expect(adminHomeFor("superadmin")).toBe("/admin");
    expect(adminHomeFor("tournaments")).toBe("/admin/alerts");
    expect(canUseAdminPath("tournaments", "/admin/pickem")).toBe(false);
    expect(canUseAdminPath("superadmin", "/admin/pickem")).toBe(true);
  });
});
