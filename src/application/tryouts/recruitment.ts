import {
  recruitmentStatuses,
  SUMMARY_MAX,
  type RecruitmentPath,
  type RecruitmentRepository,
  type RecruitmentSettings,
  type RecruitmentStatus,
} from "@/domain/tryouts/recruitment-path";

/** Las cuatro vías con su estado de hoy. */
export async function getRecruitment(
  repository: RecruitmentRepository,
  now: Date,
): Promise<RecruitmentStatus[]> {
  return recruitmentStatuses(await repository.list(), now);
}

/** Si una vía acepta solicitudes ahora mismo. */
export async function isRecruitmentPathOpen(
  repository: RecruitmentRepository,
  path: RecruitmentPath,
  now: Date,
): Promise<boolean> {
  const statuses = await getRecruitment(repository, now);
  return statuses.some((status) => status.path === path && status.open);
}

export type RecruitmentUpdateError = "invalid_date" | "summary_too_long";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const isValidDate = (value: string) =>
  ISO_DATE.test(value) && !Number.isNaN(new Date(`${value}T00:00:00Z`).getTime());

/** Guarda lo que el staff cambia de una vía desde el panel. */
export async function updateRecruitmentPath(
  repository: RecruitmentRepository,
  settings: RecruitmentSettings,
): Promise<{ ok: true } | { ok: false; error: RecruitmentUpdateError }> {
  if (settings.closesOn !== null && !isValidDate(settings.closesOn)) {
    return { ok: false, error: "invalid_date" };
  }
  const summaries = Object.values(settings.summary);
  if (summaries.some((summary) => summary !== null && summary.length > SUMMARY_MAX)) {
    return { ok: false, error: "summary_too_long" };
  }
  await repository.update(settings);
  return { ok: true };
}
