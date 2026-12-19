import { getRecruitment } from "@/application/tryouts/recruitment";
import {
  recruitmentStatuses,
  type RecruitmentPath,
  type RecruitmentStatus,
} from "@/domain/tryouts/recruitment-path";
import { container } from "@/infrastructure/container";
import type { IconName } from "@/ui/shared/components/icons/icon-paths";
import type { Locale } from "@/ui/i18n";

/** Las cuatro vías de hoy. Si la base de datos no contesta, todas se ven cerradas. */
export async function loadRecruitment(now = new Date()): Promise<RecruitmentStatus[]> {
  try {
    return await getRecruitment(container.recruitmentRepository, now);
  } catch (error) {
    console.error("Recruitment paths could not be loaded", error);
    return recruitmentStatuses([], now);
  }
}

export async function loadRecruitmentPath(path: RecruitmentPath): Promise<RecruitmentStatus> {
  const status = (await loadRecruitment()).find((item) => item.path === path);
  if (!status) throw new Error(`Unknown recruitment path: ${path}`);
  return status;
}

/** El último día abierto, como lo lee la persona. */
export const formatClosesOn = (locale: Locale, closesOn: string) =>
  new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", timeZone: "UTC" }).format(
    new Date(`${closesOn}T00:00:00Z`),
  );

/** El icono que representa cada vía. */
export const PATH_ICONS: Record<RecruitmentPath, IconName> = {
  player: "trophy",
  staff: "headset",
  creator: "video",
  game: "gamepad",
};
