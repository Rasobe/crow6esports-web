import { describe, expect, it, vi } from "vitest";
import type { AdminMfaState, AdminRole } from "@/domain/admin/admin-access";
import { guardAdminRequest } from "./admin-guard";

const ROLES: Record<string, AdminRole> = {
  "boss@crow6.com": "superadmin",
  "ref@crow6.com": "tournaments",
};
const resolveRole = async (email: string) => ROLES[email] ?? null;

function run(pathname: string, email: string | null, mfa: AdminMfaState = "verified") {
  const getSession = vi.fn().mockResolvedValue(email ? { email, mfa } : null);
  return guardAdminRequest({ pathname, getSession, resolveRole });
}

describe("admin guard", () => {
  it("redirects a page request without session to the login", async () => {
    const result = await run("/admin", null);

    expect(result.allowed).toBe(false);
    if (result.allowed) return;
    expect(result.response.status).toBe(302);
    expect(result.response.headers.get("Location")).toBe("/admin/login");
  });

  it("answers 401 with a generic body to an API call without session", async () => {
    const result = await run("/api/admin/tryouts/1", null);

    expect(result.allowed).toBe(false);
    if (result.allowed) return;
    expect(result.response.status).toBe(401);
    await expect(result.response.json()).resolves.toEqual({ error: "unauthorized" });
  });

  it("blocks a valid session that is not staff", async () => {
    const page = await run("/admin/tryouts", "stranger@example.com");
    const api = await run("/api/admin/tryouts/1", "stranger@example.com");

    expect(page.allowed).toBe(false);
    expect(api.allowed).toBe(false);
    if (page.allowed || api.allowed) return;
    expect(page.response.status).toBe(302);
    expect(api.response.status).toBe(401);
  });

  it("lets staff through and exposes the email and the role", async () => {
    expect(await run("/admin/tryouts", "boss@crow6.com")).toEqual({
      allowed: true,
      adminEmail: "boss@crow6.com",
      adminRole: "superadmin",
      adminMfa: "verified",
    });
    expect(await run("/admin/tournaments", "ref@crow6.com")).toMatchObject({
      allowed: true,
      adminRole: "tournaments",
    });
  });

  it("sends a tournament admin back to the alerts and answers 403 to other APIs", async () => {
    const page = await run("/admin/tryouts", "ref@crow6.com");
    const api = await run("/api/admin/staff", "ref@crow6.com");
    if (page.allowed || api.allowed) throw new Error("should be blocked");
    expect(page.response.headers.get("Location")).toBe("/admin/alerts");
    expect(api.response.status).toBe(403);
  });

  it("fails closed when the role cannot be read", async () => {
    const result = await guardAdminRequest({
      pathname: "/admin",
      getSession: async () => ({ email: "ref@crow6.com", mfa: "verified" }),
      resolveRole: () => Promise.reject(new Error("down")),
    });
    expect(result.allowed).toBe(false);
  });

  it("verifies the session on every request", async () => {
    const getSession = vi.fn().mockResolvedValue({ email: "boss@crow6.com", mfa: "verified" });

    await guardAdminRequest({ pathname: "/admin", getSession, resolveRole });
    await guardAdminRequest({ pathname: "/admin", getSession, resolveRole });

    expect(getSession).toHaveBeenCalledTimes(2);
  });

  it("does not expose an email on the public login page for non admins", async () => {
    expect(await run("/admin/login", "stranger@example.com")).toEqual({
      allowed: true,
      adminEmail: null,
      adminRole: null,
      adminMfa: null,
    });
  });

  it("sends staff without the second step to /admin/2fa, and answers 401 to the API", async () => {
    const page = await run("/admin/alerts", "ref@crow6.com", "challenge");
    const api = await run("/api/admin/tournaments", "ref@crow6.com", "enroll");
    if (page.allowed || api.allowed) throw new Error("should be blocked");
    expect(page.response.headers.get("Location")).toBe("/admin/2fa");
    expect(api.response.status).toBe(401);
    await expect(api.response.json()).resolves.toEqual({ error: "mfa_required" });

    expect(await run("/admin/2fa", "ref@crow6.com", "enroll")).toEqual({
      allowed: true,
      adminEmail: "ref@crow6.com",
      adminRole: "tournaments",
      adminMfa: "enroll",
    });
  });
});
