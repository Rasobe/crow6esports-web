import type { CoachingConfig } from "@config/coaching";
import type { Translate } from "@/ui/i18n";

export const FAQ_KEYS = [
  "payment",
  "commitment",
  "refunds",
  "deliverables",
  "requirements",
  "language",
  "platform",
  "schedule",
  "reschedule",
] as const;

export type FaqKey = (typeof FAQ_KEYS)[number];

export interface FaqEntry {
  key: FaqKey;
  question: string;
  answer: string;
}

/** Huecos de cada respuesta: salen de la config para no repetir horarios ni plazos a mano. */
function answerParams(
  key: FaqKey,
  config: Pick<CoachingConfig, "availability" | "policy">,
): Record<string, string | number> {
  const { availability, policy } = config;
  switch (key) {
    case "commitment":
      return { days: policy.cancelNoticeDays };
    case "schedule":
      return {
        from: availability.hours.from,
        to: availability.hours.to,
        timezone: availability.timezone,
      };
    case "reschedule":
      return { days: policy.postponeMaxDays, times: policy.postponeMaxPerMonth };
    default:
      return {};
  }
}

export function buildCoachingFaq(
  t: Translate,
  config: Pick<CoachingConfig, "availability" | "policy">,
): FaqEntry[] {
  return FAQ_KEYS.map((key) => ({
    key,
    question: t(`items.${key}.question`),
    answer: t(`items.${key}.answer`, answerParams(key, config)),
  }));
}
