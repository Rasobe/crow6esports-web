import { describe, expect, it } from "vitest";
import { COACHING } from "@config/coaching";
import { createTranslator } from "@/ui/i18n";
import { FAQ_KEYS, buildCoachingFaq } from "./coaching-faq";

describe("buildCoachingFaq", () => {
  it.each(["es", "en"] as const)("returns every %s question with a filled answer", (locale) => {
    const faq = buildCoachingFaq(createTranslator(locale, "coaching.faq"), COACHING);

    expect(faq.map(({ key }) => key)).toEqual([...FAQ_KEYS]);
    for (const { question, answer } of faq) {
      expect(question.trim()).not.toBe("");
      expect(answer).not.toMatch(/[{}]/);
    }
  });

  it("takes the schedule and the notice days from the config", () => {
    const faq = buildCoachingFaq(createTranslator("es", "coaching.faq"), COACHING);
    const answer = (key: string) => faq.find((entry) => entry.key === key)?.answer;

    expect(answer("schedule")).toContain(COACHING.availability.hours.from);
    expect(answer("commitment")).toContain(String(COACHING.policy.cancelNoticeDays));
    expect(answer("reschedule")).toContain(String(COACHING.policy.postponeMaxPerMonth));
  });
});
