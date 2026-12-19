import { describe, expect, it, vi } from "vitest";
import type { RecruitmentRepository, RecruitmentSettings } from "@/domain/tryouts/recruitment-path";
import { getRecruitment, isRecruitmentPathOpen, updateRecruitmentPath } from "./recruitment";

const staff: RecruitmentSettings = {
  path: "staff",
  isOpen: true,
  closesOn: "2027-01-10",
  summary: { es: null, en: null },
};

const repository = (settings: RecruitmentSettings[] = [staff]): RecruitmentRepository => ({
  list: vi.fn().mockResolvedValue(settings),
  update: vi.fn().mockResolvedValue(undefined),
});

describe("recruitment", () => {
  it("cierra una vía cuando pasa su fecha", async () => {
    const repo = repository();
    expect(await isRecruitmentPathOpen(repo, "staff", new Date("2027-01-09T12:00:00Z"))).toBe(true);
    expect(await isRecruitmentPathOpen(repo, "staff", new Date("2027-01-12T12:00:00Z"))).toBe(
      false,
    );
    expect(await isRecruitmentPathOpen(repo, "player", new Date("2027-01-09T12:00:00Z"))).toBe(
      false,
    );
  });

  it("da siempre las cuatro vías", async () => {
    const statuses = await getRecruitment(repository([]), new Date());
    expect(statuses.map(({ path }) => path)).toEqual(["player", "staff", "creator", "game"]);
  });

  it("valida la fecha y la longitud del texto antes de guardar", async () => {
    const repo = repository();
    expect(await updateRecruitmentPath(repo, { ...staff, closesOn: "10/01/2027" })).toEqual({
      ok: false,
      error: "invalid_date",
    });
    expect(
      await updateRecruitmentPath(repo, { ...staff, summary: { es: "x".repeat(301), en: null } }),
    ).toEqual({ ok: false, error: "summary_too_long" });
    expect(repo.update).not.toHaveBeenCalled();
    expect(await updateRecruitmentPath(repo, staff)).toEqual({ ok: true });
    expect(repo.update).toHaveBeenCalledWith(staff);
  });
});
