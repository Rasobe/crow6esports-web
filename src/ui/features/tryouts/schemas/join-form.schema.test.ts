import { describe, expect, it } from "vitest";
import { joinFormSchema, toJoinApplication, type JoinFormValues } from "./join-form.schema";

const LONG = "Diez caracteres o más";

const base = {
  discord: "cuervo_6",
  birthDate: "2000-05-10",
  country: "España",
  experience: LONG,
  motivation: LONG,
};

const messagesOf = (input: unknown) => {
  const result = joinFormSchema.safeParse(input);
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
};

describe("join form schema", () => {
  it("requires the role only on the staff path", () => {
    expect(messagesOf({ ...base, path: "staff" })).toEqual(["validation.staff_role_required"]);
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

  it("rejects short answers with a translation key", () => {
    expect(messagesOf({ ...base, path: "staff", staffRole: "coach", motivation: "hola" })).toEqual([
      "validation.long_text_required",
    ]);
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
      availability: "",
    };
    expect(toJoinApplication(values)).toEqual({
      ...base,
      path: "staff",
      staffRole: "design",
      links: undefined,
      availability: undefined,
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
