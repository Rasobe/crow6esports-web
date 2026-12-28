import { describe, expect, it, vi } from "vitest";
import type { PickemEvent } from "@/domain/pickem/pickem-event";
import type { PickemSeries } from "@/domain/pickem/pickem-series";
import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import type { PlayerRepository } from "@/domain/pickem/player.repository";
import { acceptPickemTerms, getPlayerState, getPlayView, submitPrediction } from "./play";

const event: PickemEvent = {
  id: "event",
  slug: "kickoff",
  name: "Kick-Off",
  startsOn: "2027-03-04",
  endsOn: "2027-03-07",
  format: "double_elim",
  status: "open",
  season: 2027,
};

const series = (overrides: Partial<PickemSeries>): PickemSeries => ({
  id: "s1",
  eventId: "event",
  side: "upper",
  round: 1,
  position: 0,
  bestOf: 5,
  teamAId: "alpha",
  teamBId: "beta",
  startsAt: "2027-03-04T17:00:00Z",
  scoreA: null,
  scoreB: null,
  winnerId: null,
  status: "pending",
  winnerTo: null,
  loserTo: null,
  ...overrides,
});

const player = { userId: "user", displayName: "Rasobe", avatarUrl: null };
const profile = { ...player, acceptedTermsAt: "2027-03-01T10:00:00Z" };
const now = new Date("2027-03-04T15:00:00Z");

function playerRepository(overrides: Partial<PlayerRepository> = {}): PlayerRepository {
  return {
    getProfile: vi.fn().mockResolvedValue(profile),
    acceptTerms: vi.fn().mockResolvedValue(undefined),
    listPicks: vi.fn().mockResolvedValue([]),
    savePick: vi.fn().mockResolvedValue("saved"),
    listGroupPicks: vi.fn().mockResolvedValue([]),
    saveGroupPick: vi.fn().mockResolvedValue("saved"),
    ...overrides,
  };
}

const pickemWith = (found: PickemSeries | null) =>
  ({
    getSeries: vi.fn().mockResolvedValue(found),
    listEvents: vi.fn().mockResolvedValue([event]),
    listTeams: vi.fn().mockResolvedValue([]),
    listEventUserPicks: vi.fn().mockResolvedValue([]),
    listEventScoredPicks: vi.fn().mockResolvedValue([]),
    listAiPoints: vi.fn().mockResolvedValue([]),
    listAiPredictions: vi.fn().mockResolvedValue([]),
    listSeries: vi
      .fn()
      .mockResolvedValue([series({}), series({ id: "s2", round: 2, teamBId: null })]),
  }) as unknown as PickemRepository;

describe("getPlayerState", () => {
  it("tells guests, players without consent and ready players apart", async () => {
    expect(await getPlayerState(null, null)).toEqual({ kind: "guest" });
    expect(
      await getPlayerState(
        player,
        playerRepository({ getProfile: vi.fn().mockResolvedValue(null) }),
      ),
    ).toEqual({ kind: "needs_terms", player });
    expect(await getPlayerState(player, playerRepository())).toEqual({ kind: "ready", profile });
  });
});

describe("getPlayView", () => {
  it("only offers series whose two teams are known", async () => {
    const leaderboard = {
      leaderboard: vi.fn().mockResolvedValue([]),
      seasonLeaderboard: vi.fn(),
      playerHistory: vi.fn(),
    };
    const view = await getPlayView(pickemWith(null), leaderboard, null);

    expect(view?.series.map((item) => item.id)).toEqual(["s1"]);
    expect(view?.picks).toEqual([]);
  });

  it("abre el evento pedido y no deja ver un borrador", async () => {
    const leaderboard = {
      leaderboard: vi.fn().mockResolvedValue([]),
      seasonLeaderboard: vi.fn(),
      playerHistory: vi.fn(),
    };
    const past = { ...event, id: "past", slug: "worlds", status: "finished" as const };
    const pickem = pickemWith(null);
    pickem.getEventBySlug = vi
      .fn()
      .mockImplementation(async (slug: string) =>
        slug === "worlds" ? past : slug === "draft" ? { ...event, status: "draft" } : null,
      );

    expect((await getPlayView(pickem, leaderboard, null, "worlds"))?.event.slug).toBe("worlds");
    expect(await getPlayView(pickem, leaderboard, null, "draft")).toBeNull();
  });
});

describe("acceptPickemTerms", () => {
  const form = { displayName: "Rasobe", terms: true, age: true };

  it("needs both the rules and the age declaration", async () => {
    const repository = playerRepository();

    expect(await acceptPickemTerms(repository, player, { ...form, age: false })).toEqual({
      ok: false,
      error: "consent_required",
    });
    expect(await acceptPickemTerms(repository, player, form)).toEqual({ ok: true });
    expect(repository.acceptTerms).toHaveBeenCalledTimes(1);
  });

  it("saves the name the player chooses and needs one", async () => {
    const repository = playerRepository();

    expect(await acceptPickemTerms(repository, player, { ...form, displayName: "  " })).toEqual({
      ok: false,
      error: "invalid_name",
    });
    await acceptPickemTerms(repository, player, { ...form, displayName: " Otro  nick " });
    expect(repository.acceptTerms).toHaveBeenCalledExactlyOnceWith({
      displayName: "Otro nick",
      avatarUrl: null,
    });
  });

  it("keeps the Discord picture and drops the Google one", async () => {
    const repository = playerRepository();
    const discord = "https://cdn.discordapp.com/avatars/1/00000000000000000000000000000002.png";
    const google = "https://lh3.googleusercontent.com/a/photo=s96-c";

    await acceptPickemTerms(repository, { ...player, avatarUrl: discord }, form);
    await acceptPickemTerms(repository, { ...player, displayName: null, avatarUrl: google }, form);

    expect(repository.acceptTerms).toHaveBeenNthCalledWith(1, {
      displayName: "Rasobe",
      avatarUrl: discord,
    });
    expect(repository.acceptTerms).toHaveBeenNthCalledWith(2, {
      displayName: "Rasobe",
      avatarUrl: null,
    });
  });
});

describe("submitPrediction", () => {
  const pick = { seriesId: "s1", winnerId: "alpha", scoreA: 3, scoreB: 1 };

  it("saves a valid pick before the series starts", async () => {
    const repository = playerRepository();
    expect(await submitPrediction(pickemWith(series({})), repository, pick, now)).toEqual({
      ok: true,
    });
    expect(repository.savePick).toHaveBeenCalledWith(pick);
  });

  it("explains why a pick is refused and never writes it", async () => {
    const repository = playerRepository();
    const started = pickemWith(series({ startsAt: "2027-03-04T14:00:00Z" }));

    expect(await submitPrediction(started, repository, pick, now)).toEqual({
      ok: false,
      error: "locked",
    });
    expect(
      await submitPrediction(
        pickemWith(series({})),
        repository,
        { ...pick, scoreA: 1, scoreB: 3 },
        now,
      ),
    ).toEqual({ ok: false, error: "invalid_score" });
    expect(repository.savePick).not.toHaveBeenCalled();
  });

  it("trusts the database when it locks the pick at the last second", async () => {
    const repository = playerRepository({ savePick: vi.fn().mockResolvedValue("locked") });
    expect(await submitPrediction(pickemWith(series({})), repository, pick, now)).toEqual({
      ok: false,
      error: "locked",
    });
  });

  it("needs the rules accepted first", async () => {
    const repository = playerRepository({ getProfile: vi.fn().mockResolvedValue(null) });
    expect(await submitPrediction(pickemWith(series({})), repository, pick, now)).toEqual({
      ok: false,
      error: "no_profile",
    });
  });
});
