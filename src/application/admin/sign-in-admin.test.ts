import { describe, expect, it, vi } from "vitest";
import type { AdminAuth } from "@/domain/admin/admin-auth";
import { signInAdmin } from "./sign-in-admin";

const auth = (signIn = vi.fn().mockResolvedValue(true)): AdminAuth => ({
  getSession: vi.fn(),
  startTotpEnrollment: vi.fn(),
  verifyTotp: vi.fn(),
  signIn,
  signOut: vi.fn(),
});
const roleOf = async (email: string) => (email === "boss@crow6.com" ? "superadmin" : null);

describe("signInAdmin", () => {
  it("signs in staff emails", async () => {
    const admin = auth();

    await expect(signInAdmin(admin, roleOf, " Boss@crow6.com ", "pw")).resolves.toBe(true);
    expect(admin.signIn).toHaveBeenCalledWith("Boss@crow6.com", "pw");
  });

  it("never reaches the auth server for emails outside the staff", async () => {
    const admin = auth();

    await expect(signInAdmin(admin, roleOf, "fan@example.com", "pw")).resolves.toBe(false);
    const broken = () => Promise.reject(new Error("down"));
    await expect(signInAdmin(admin, broken, "boss@crow6.com", "pw")).resolves.toBe(false);
    expect(admin.signIn).not.toHaveBeenCalled();
  });
});
