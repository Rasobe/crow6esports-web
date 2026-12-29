import { describe, expect, it } from "vitest";
import {
  JOIN_STEPS,
  joinFormSchema,
  toJoinApplication,
  type JoinFormValues,
} from "./join-form.schema";

const LONG = "Diez caracteres o más";

const base = {
  discord: "cuervo_6",
  birthDate: "2000-05-10",
  residence: "spain" as const,
  experience: LONG,
  motivation: LONG,
};

const messagesOf = (input: unknown) => {
  const result = joinFormSchema.safeParse(input);
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
};

describe("join form schema", () => {
  it("requires the role only on the staff path", () => {
    expect(messagesOf({ ...base, path: "staff" })).toEqual([
      "validation.staff_role_required",
      "validation.hours_required",
    ]);
    expect(messagesOf({ ...base, path: "game", game: "Valorant", gameRoster: "team" })).toEqual([]);
  });

  it("asks creators for a platform and a link", () => {
    expect(messagesOf({ ...base, path: "creator", platforms: [], links: " " })).toEqual([
      "validation.platforms_required",
      "validation.links_required",
    ]);
  });

  it("shows path errors together with the common ones", () => {
    const messages = messagesOf({ ...base, discord: "", path: "game" });
    expect(messages).toContain("validation.discord_required");
    expect(messages).toContain("validation.game_required");
    expect(messages).toContain("validation.game_roster_required");
  });

  it("asks for the country only outside Spain", () => {
    const player = { ...base, path: "game", game: "Valorant", gameRoster: "solo" };
    expect(messagesOf({ ...player, residence: "other", country: "" })).toEqual([
      "validation.country_required",
    ]);
    expect(messagesOf({ ...player, residence: "other", country: "Chile" })).toEqual([]);
  });

  it("puts every field of a path in exactly one step", () => {
    for (const steps of Object.values(JOIN_STEPS)) {
      const fields = Object.values(steps).flat();
      expect(new Set(fields).size).toBe(fields.length);
      expect(fields).toEqual(expect.arrayContaining(["experience", "motivation", "discord"]));
    }
  });

  it("rejects short answers with a translation key", () => {
    expect(
      messagesOf({ ...base, path: "staff", staffRole: "coach", hours: "1-3", motivation: "hola" }),
    ).toEqual(["validation.long_text_required"]);
  });
});

describe("toJoinApplication", () => {
  it("keeps only the fields of the chosen path", () => {
    const values: JoinFormValues = {
      ...base,
      path: "staff",
      staffRole: "design",
      platforms: ["twitch"],
      game: "Valorant",
      links: "",
      hours: "3-5",
    };
    expect(toJoinApplication(values)).toEqual({
      discord: base.discord,
      birthDate: base.birthDate,
      country: "España",
      experience: LONG,
      motivation: LONG,
      path: "staff",
      staffRole: "design",
      links: undefined,
      availability: "3-5 h/semana",
    });
  });

  it("sends the creator platforms and links", () => {
    const application = toJoinApplication({
      ...base,
      path: "creator",
      platforms: ["youtube", "tiktok"],
      links: "https://youtube.com/@crow",
    });
    expect(application).toMatchObject({
      path: "creator",
      platforms: ["youtube", "tiktok"],
      links: "https://youtube.com/@crow",
    });
  });
});
