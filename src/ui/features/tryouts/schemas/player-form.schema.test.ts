import { describe, expect, it } from "vitest";
import {
  PLAYER_STEPS,
  playerFormSchema,
  toTryoutApplication,
  type PlayerFormValues,
} from "./player-form.schema";

const valid: PlayerFormValues = {
  platform: "epic",
  nick: "Cuervo 6",
  rank: "1930",
  peak: "2010",
  availableDays: ["fri", "sat"],
  timeSlot: "evening",
  scheduleFrom: "",
  scheduleTo: "",
  teamStatus: "never",
  previousTeams: "",
  highlights: "",
  playstyle: "calm",
  reactionToMistakes: "Le animo y lo hablamos al acabar",
  lookingFor: "Quiero competir en equipo",
  discord: "cuervo_6",
  birthDate: "2008-05-10",
  residence: "spain",
  country: "",
};

const messagesOf = (overrides: object) => {
  const result = playerFormSchema.safeParse({ ...valid, ...overrides });
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
};

describe("player form schema", () => {
  it("accepts a complete application", () => {
    expect(messagesOf({})).toEqual([]);
  });

  it("asks for a whole MMR and a peak that is not below it", () => {
    expect(messagesOf({ rank: "GC2" })).toEqual(["validation.mmr_required"]);
    expect(messagesOf({ rank: "1930", peak: "1800" })).toEqual(["validation.peak_low"]);
    expect(messagesOf({ rank: "1930", peak: "1930" })).toEqual([]);
  });

  it("needs the account number on Steam, or the address of the profile", () => {
    expect(messagesOf({ platform: "steam" })).toEqual(["validation.steam_invalid"]);
    expect(messagesOf({ platform: "steam", nick: "76561198000000000" })).toEqual([]);
    expect(messagesOf({ nick: "https://example.com/yo" })).toEqual(["validation.nick_invalid"]);
  });

  it("asks for the hours only with another schedule", () => {
    expect(messagesOf({ timeSlot: "custom" })).toEqual([
      "validation.schedule_from_required",
      "validation.schedule_to_required",
    ]);
    expect(messagesOf({ timeSlot: "custom", scheduleFrom: "20:00", scheduleTo: "20:00" })).toEqual([
      "validation.schedule_same_time",
    ]);
  });

  it("reports the rules of a step even when later steps are empty", () => {
    const result = playerFormSchema.safeParse({ timeSlot: "custom" });
    const messages = result.success ? [] : result.error.issues.map((issue) => issue.message);
    expect(messages).toContain("validation.schedule_from_required");
  });

  it("covers every form field exactly once across steps", () => {
    const stepped: string[] = Object.values(PLAYER_STEPS).flat();
    expect(new Set(stepped).size).toBe(stepped.length);
    expect(stepped.sort()).toEqual(Object.keys(playerFormSchema.shape).sort());
  });
});

describe("toTryoutApplication", () => {
  it("builds the RL Tracker profile and the hours from what was tapped", () => {
    expect(toTryoutApplication(valid, "Europe/Madrid")).toMatchObject({
      rltracker: "https://rocketleague.tracker.network/rocket-league/profile/epic/Cuervo%206",
      scheduleType: "fixed",
      scheduleFrom: "19:00",
      scheduleTo: "22:00",
      timeZone: "Europe/Madrid",
      country: "España",
    });
  });

  it("drops the answers hidden by another one", () => {
    const application = toTryoutApplication(
      { ...valid, previousTeams: "Otro club", country: "Chile", scheduleFrom: "10:00" },
      "Europe/Madrid",
    );
    expect(application.previousTeams).toBeUndefined();
    expect(application.country).toBe("España");
    expect(application.scheduleFrom).toBe("19:00");
  });
});
