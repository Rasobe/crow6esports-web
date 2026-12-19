import type { SubmissionLocale } from "./tryout-application";

/** Las formas de entrar en el club. `player` son los tryouts de siempre. */
export const RECRUITMENT_PATHS = ["player", "staff", "creator", "game"] as const;
export type RecruitmentPath = (typeof RECRUITMENT_PATHS)[number];

export const isRecruitmentPath = (value: unknown): value is RecruitmentPath =>
  RECRUITMENT_PATHS.includes(value as RecruitmentPath);

export const SUMMARY_MAX = 300;

/** Cómo está cada vía según el panel. */
export interface RecruitmentSettings {
  path: RecruitmentPath;
  isOpen: boolean;
  /** YYYY-MM-DD: último día abierto, en hora de España. Null si no hay fecha de cierre. */
  closesOn: string | null;
  /** Qué se busca ahora, en cada idioma; null si no hay texto. */
  summary: Record<SubmissionLocale, string | null>;
}

/** El estado que ve el público: una vía marcada como abierta se cierra sola al pasar su fecha. */
export interface RecruitmentStatus extends RecruitmentSettings {
  open: boolean;
}

const MADRID_DATE = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Madrid",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** El día de hoy en España, como YYYY-MM-DD. */
export const madridDate = (now: Date): string => MADRID_DATE.format(now);

export function isPathOpen(
  settings: Pick<RecruitmentSettings, "isOpen" | "closesOn">,
  now: Date,
): boolean {
  if (!settings.isOpen) return false;
  return settings.closesOn === null || madridDate(now) <= settings.closesOn;
}

/** Las cuatro vías en su orden, cerradas las que falten en el panel. */
export function recruitmentStatuses(
  settings: readonly RecruitmentSettings[],
  now: Date,
): RecruitmentStatus[] {
  return RECRUITMENT_PATHS.map((path) => {
    const found = settings.find((item) => item.path === path) ?? {
      path,
      isOpen: false,
      closesOn: null,
      summary: { es: null, en: null },
    };
    return { ...found, open: isPathOpen(found, now) };
  });
}

export interface RecruitmentRepository {
  list(): Promise<RecruitmentSettings[]>;
  update(settings: RecruitmentSettings): Promise<void>;
}
