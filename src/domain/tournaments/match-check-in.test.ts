import { describe, expect, it } from "vitest";
import { claimBlocker, forfeitScore, missingTeams, readyBlocker } from "./match-check-in";
import { createMatchRoom } from "./match-room";

const match = {
  status: "pending",
  teamAId: "a",
  teamBId: "b",
  startsAt: "2027-01-10T18:00:00.000Z",
  readyAAt: null,
  readyBAt: null,
} as const;
const at = (time: string) => new Date(`2027-01-10T${time}:00.000Z`);
const READY = "2027-01-10T17:55:00.000Z";

describe("readyBlocker", () => {
  it("se abre 15 minutos antes, con los dos equipos y sin jugar", () => {
    expect(readyBlocker(match, at("17:44"))).toBe("ready_too_early");
    expect(readyBlocker(match, at("17:45"))).toBeNull();
    expect(readyBlocker({ ...match, startsAt: null }, at("10:00"))).toBeNull();
    expect(readyBlocker({ ...match, teamBId: null }, at("18:00"))).toBe("match_closed");
    expect(readyBlocker({ ...match, status: "finished" }, at("18:00"))).toBe("match_closed");
  });
});

describe("claimBlocker", () => {
  const present = { ...match, readyAAt: READY };

  it("solo gana quien está listo, sin rival y pasada la cortesía", () => {
    expect(claimBlocker(present, "a", 10, at("18:09"))).toBe("courtesy_running");
    expect(claimBlocker(present, "a", 10, at("18:10"))).toBeNull();
    expect(claimBlocker(present, "a", 15, at("18:10"))).toBe("courtesy_running");
    expect(claimBlocker(present, "b", 10, at("18:10"))).toBe("not_ready");
    expect(claimBlocker({ ...present, readyBAt: READY }, "a", 10, at("18:10"))).toBe("rival_ready");
  });

  it("sin hora no hay cortesía que contar", () => {
    expect(claimBlocker({ ...present, startsAt: null }, "a", 10, at("23:00"))).toBe(
      "courtesy_running",
    );
  });
});

describe("missingTeams", () => {
  it("dice quién falta solo al acabar la cortesía", () => {
    expect(missingTeams(match, 10, at("18:09"))).toBeNull();
    expect(missingTeams(match, 10, at("18:10"))).toBe("both");
    expect(missingTeams({ ...match, readyAAt: READY }, 10, at("18:10"))).toBe("b");
    expect(missingTeams({ ...match, readyBAt: READY }, 10, at("18:10"))).toBe("a");
    expect(
      missingTeams({ ...match, readyAAt: READY, readyBAt: READY }, 10, at("19:00")),
    ).toBeNull();
  });
});

describe("sala y marcador", () => {
  it("el nombre lleva el número de partido", () => {
    expect(createMatchRoom(12, (length) => "K".repeat(length))).toEqual({
      name: "C6-KKK-M12",
      password: "KKKKKK",
    });
  });

  it("la incomparecencia es una victoria sin ceder partidas", () => {
    expect(forfeitScore({ bestOf: 7 }, "b")).toEqual({ scoreA: 0, scoreB: 4 });
  });
});
