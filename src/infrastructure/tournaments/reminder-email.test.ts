import { describe, expect, it } from "vitest";
import type { ReminderEmail } from "@/domain/tournaments/tournament-reminder";
import { buildReminderEmail } from "./reminder-email";

const email = (extra: Partial<ReminderEmail> = {}): ReminderEmail => ({
  to: "jugador@example.com",
  locale: "es",
  kind: "check_in_open",
  tournament: {
    name: "Copa <b>Ñu</b>",
    slug: "copa-nu",
    startsAt: "2027-01-15T18:00:00Z",
    mode: "2v2",
    isPrivate: false,
  },
  ...extra,
});

describe("buildReminderEmail", () => {
  it("escapa el nombre del torneo en el HTML", () => {
    const { html, subject } = buildReminderEmail(email(), "https://crow6esports.com");
    expect(html).toContain("Copa &lt;b&gt;Ñu&lt;/b&gt;");
    expect(html).not.toContain("<b>Ñu</b>");
    expect(subject).toBe("Check-in abierto: Copa <b>Ñu</b>");
  });

  it("enlaza al torneo y a la cuenta para desactivarlo, en el idioma elegido", () => {
    const { html, text } = buildReminderEmail(
      email({ locale: "en", kind: "day_before" }),
      "https://crow6esports.com",
    );
    expect(html).toContain('href="https://crow6esports.com/en/tournaments/copa-nu"');
    expect(html).toContain('href="https://crow6esports.com/en/account#reminders"');
    expect(text).toContain("Turn off reminders: https://crow6esports.com/en/account#reminders");
    expect(html).toContain('lang="en"');
  });

  it("pone la hora de España", () => {
    const { text } = buildReminderEmail(email(), "https://crow6esports.com");
    expect(text).toContain("19:00");
  });

  describe("el aviso del segundo día", () => {
    const secondDay = (extra: Partial<ReminderEmail> = {}) =>
      email({
        kind: "second_day",
        match: { number: 27, startsAt: "2027-04-18T15:00:00Z", teams: ["Crow 6", "<i>Nova</i>"] },
        ...extra,
      });

    it("lleva la serie, su hora y el enlace al partido", () => {
      const { html, text } = buildReminderEmail(secondDay(), "https://crow6esports.com");
      expect(text).toContain("Crow 6 vs <i>Nova</i>, el domingo, 18 de abril, 17:00");
      expect(html).toContain("&lt;i&gt;Nova&lt;/i&gt;");
      expect(html).toContain('href="https://crow6esports.com/es/tournaments/copa-nu/m/27"');
    });

    it("dice que el rival está por decidir y no enlaza a un torneo privado", () => {
      const { text } = buildReminderEmail(
        secondDay({
          tournament: { ...email().tournament, isPrivate: true },
          match: { number: 27, startsAt: "2027-04-18T15:00:00Z", teams: ["Crow 6", null] },
        }),
        "https://crow6esports.com",
      );
      expect(text).toContain("Crow 6 vs por decidir");
      expect(text).toContain("https://crow6esports.com/es/account/tournaments");
      expect(text).not.toContain("copa-nu");
    });
  });

  it("no deja saltos de línea en el asunto", () => {
    const { subject } = buildReminderEmail(
      email({ tournament: { ...email().tournament, name: "Copa\nBcc: x" } }),
      "https://crow6esports.com",
    );
    expect(subject).not.toMatch(/[\r\n]/);
  });
});
