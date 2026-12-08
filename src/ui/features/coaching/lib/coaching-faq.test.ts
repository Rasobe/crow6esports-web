import { describe, expect, it } from "vitest";
import { COACHING, LAUNCH_PRICE_ENDS } from "@config/coaching";
import { getCoachingPricing } from "@/application/coaching/get-coaching-pricing";
import { createTranslator, type Locale } from "@/ui/i18n";
import { FAQ_KEYS, buildCoachingFaq, faqPricingFor } from "./coaching-faq";

const buildFaq = (locale: Locale, now: Date = new Date("2026-12-08T12:00:00+01:00")) => {
  const { startingPrice } = getCoachingPricing(COACHING.plans, LAUNCH_PRICE_ENDS, now);
  return buildCoachingFaq(
    createTranslator(locale, "coaching.faq"),
    COACHING,
    faqPricingFor(locale, startingPrice, COACHING.currency),
  );
};

const answerOf = (faq: ReturnType<typeof buildFaq>, key: string) =>
  faq.find((entry) => entry.key === key)?.answer ?? "";

describe("buildCoachingFaq", () => {
  it.each(["es", "en"] as const)("returns every %s question with a filled answer", (locale) => {
    const faq = buildFaq(locale);

    expect(faq.map(({ key }) => key)).toEqual([...FAQ_KEYS]);
    for (const { question, answer } of faq) {
      expect(question.trim()).not.toBe("");
      expect(answer).not.toMatch(/[{}]/);
    }
  });

  it("takes the schedule and the notice days from the config", () => {
    const faq = buildFaq("es");

    expect(answerOf(faq, "schedule")).toContain(COACHING.availability.hours.from);
    expect(answerOf(faq, "commitment")).toContain(String(COACHING.policy.cancelNoticeDays));
    expect(answerOf(faq, "reschedule")).toContain(String(COACHING.policy.postponeMaxPerMonth));
  });

  it("quotes the prices in force on each date", () => {
    const during = answerOf(buildFaq("es"), "price");
    const after = answerOf(buildFaq("es", new Date("2027-02-01T12:00:00+01:00")), "price");

    expect(during).toContain("25");
    expect(during).toContain("49");
    expect(after).toContain("29");
    expect(after).toContain("59");
    expect(after).not.toContain("25");
  });
});
