import { describe, expect, it, vi } from "vitest";
import type { StaffAccounts, StaffRepository } from "@/domain/admin/staff";
import { addStaffMember, removeStaffMember, resetStaffTwoFactor, resolveAdminRole } from "./staff";

const repository = (role: "tournaments" | null = null) =>
  ({
    roleOf: vi.fn().mockResolvedValue(role),
    list: vi.fn(),
    save: vi.fn().mockResolvedValue(undefined),
    remove: vi.fn().mockResolvedValue(undefined),
  }) satisfies StaffRepository;
const accounts = (exists = false) =>
  ({
    exists: vi.fn().mockResolvedValue(exists),
    setPassword: vi.fn().mockResolvedValue(undefined),
    resetTwoFactor: vi.fn().mockResolvedValue(exists),
  }) satisfies StaffAccounts;
const SUPER = ["boss@crow6.com"];

describe("resolveAdminRole", () => {
  it("ADMIN_EMAILS manda: es superadmin sin mirar la tabla", async () => {
    const staff = repository("tournaments");
    expect(await resolveAdminRole(staff, SUPER, "Boss@crow6.com")).toBe("superadmin");
    expect(staff.roleOf).not.toHaveBeenCalled();
  });

  it("el resto, con el rol que tenga en minúsculas", async () => {
    const staff = repository("tournaments");
    expect(await resolveAdminRole(staff, SUPER, " Ref@Crow6.com")).toBe("tournaments");
    expect(staff.roleOf).toHaveBeenCalledWith("ref@crow6.com");
  });
});

describe("addStaffMember", () => {
  const member = { email: "Ref@crow6.com", role: "tournaments" as const, password: "" };

  it("da el rol a una cuenta que ya existe sin tocar su contraseña", async () => {
    const staff = repository();
    const logins = accounts(true);
    expect(await addStaffMember(staff, logins, SUPER, member)).toEqual({ ok: true });
    expect(staff.save).toHaveBeenCalledWith("ref@crow6.com", "tournaments");
    expect(logins.setPassword).not.toHaveBeenCalled();
  });

  it("crea la cuenta con la contraseña que le pasan", async () => {
    const logins = accounts();
    const password = "una-clave-larga";
    expect(await addStaffMember(repository(), logins, SUPER, { ...member, password })).toEqual({
      ok: true,
    });
    expect(logins.setPassword).toHaveBeenCalledWith("ref@crow6.com", password);
  });

  it("explica por qué no puede", async () => {
    const staff = repository();
    expect(await addStaffMember(staff, accounts(), SUPER, member)).toEqual({
      ok: false,
      error: "password_required",
    });
    expect(
      await addStaffMember(staff, accounts(), SUPER, { ...member, password: "corta" }),
    ).toEqual({ ok: false, error: "weak_password" });
    expect(
      await addStaffMember(staff, accounts(), SUPER, { ...member, email: "BOSS@crow6.com" }),
    ).toEqual({ ok: false, error: "is_superadmin" });
    expect(staff.save).not.toHaveBeenCalled();
  });
});

describe("removeStaffMember", () => {
  it("quita el rol por email en minúsculas", async () => {
    const staff = repository();
    await removeStaffMember(staff, " Ref@crow6.com ");
    expect(staff.remove).toHaveBeenCalledWith("ref@crow6.com");
  });
});

describe("resetStaffTwoFactor", () => {
  it("borra la app de alguien del staff", async () => {
    const logins = accounts(true);
    expect(await resetStaffTwoFactor(repository("tournaments"), logins, " Ref@Crow6.com")).toEqual({
      ok: true,
    });
    expect(logins.resetTwoFactor).toHaveBeenCalledWith("ref@crow6.com");
  });

  it("no toca a quien no está en el staff", async () => {
    const logins = accounts(true);
    expect(await resetStaffTwoFactor(repository(null), logins, "boss@crow6.com")).toEqual({
      ok: false,
      error: "not_staff",
    });
    expect(logins.resetTwoFactor).not.toHaveBeenCalled();
  });

  it("avisa si el email del staff no tiene cuenta", async () => {
    expect(
      await resetStaffTwoFactor(repository("tournaments"), accounts(false), "x@crow6.com"),
    ).toEqual({
      ok: false,
      error: "not_staff",
    });
  });
});
