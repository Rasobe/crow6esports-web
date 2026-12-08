import type { CoachingConfig } from "@config/coaching";
import type { CoachingMode } from "@/domain/coaching/coaching-plan";
import { formatCurrency, type Locale, type Translate } from "@/ui/i18n";

export const FAQ_KEYS = [
  "price",
  "requirements",
  "payment",
  "commitment",
  "refunds",
  "deliverables",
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

type FaqConfig = Pick<CoachingConfig, "availability" | "policy" | "singleSessions">;

export interface FaqPricing {
  /** Precio mensual más bajo vigente por modalidad: cambia al acabar el lanzamiento. */
  startingPrice: Record<CoachingMode, number>;
  formatPrice: (amount: number) => string;
}

/** Los precios de hoy en el formato del idioma, para la FAQ visible y su JSON-LD. */
export function faqPricingFor(
  locale: Locale,
  startingPrice: Record<CoachingMode, number>,
  currency: string,
): FaqPricing {
  return {
    startingPrice,
    formatPrice: (amount) => formatCurrency(locale, amount, currency),
  };
}

function singleSessionPrice(config: FaqConfig, key: string): number {
  return config.singleSessions.find((session) => session.key === key)?.price ?? 0;
}

/** Huecos de cada respuesta: salen de la config para no repetir precios, horarios ni plazos a mano. */
function answerParams(
  key: FaqKey,
  config: FaqConfig,
  pricing: FaqPricing,
): Record<string, string | number> {
  const { availability, policy } = config;
  switch (key) {
    case "price":
      return {
        individual: pricing.formatPrice(pricing.startingPrice.individual),
        teams: pricing.formatPrice(pricing.startingPrice.teams),
        live: pricing.formatPrice(singleSessionPrice(config, "live")),
        replay: pricing.formatPrice(singleSessionPrice(config, "replay_review")),
      };
    case "commitment":
      return { days: policy.cancelNoticeDays };
    case "schedule":
      return { from: availability.hours.from, to: availability.hours.to };
    case "reschedule":
      return { days: policy.postponeMaxDays, times: policy.postponeMaxPerMonth };
    default:
      return {};
  }
}

export function buildCoachingFaq(t: Translate, config: FaqConfig, pricing: FaqPricing): FaqEntry[] {
  return FAQ_KEYS.map((key) => ({
    key,
    question: t(`items.${key}.question`),
    answer: t(`items.${key}.answer`, answerParams(key, config, pricing)),
  }));
}
