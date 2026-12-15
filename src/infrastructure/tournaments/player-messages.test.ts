import { describe, expect, it } from "vitest";
import type { NoticeContext } from "@/application/tournaments/player-notices";
import type { TournamentEntry } from "@/domain/tournaments/entry";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import type { Tournament } from "@/domain/tournaments/tournament";
import type { PlayerNotice } from "@/domain/tournaments/player-notice";
import { playerMessage } from "./player-messages";

const ORIGIN = "https://crow6esports.com";
const match = {
  id: "m1",
  teamAId: "e1",
  teamBId: "e2",
  startsAt: "2027-01-10T18:00:00.000Z",
} as TournamentMatch;
const context = (isPrivate: boolean): NoticeContext => ({
  tournament: {
    name: "Copa",
    slug: isPrivate ? "copa-a1b2c3d4e5" : "copa",
    isPrivate,
    startsAt: "2027-01-10T18:00:00.000Z",
  } as Tournament,
  entries: [
    { id: "e1", name: "@everyone [link](x)" },
    { id: "e2", name: "Kraken" },
  ] as TournamentEntry[],
  numbers: new Map([["m1", 3]]),
});
const ready: PlayerNotice = { kind: "match_ready", key: "k", match, entryIds: ["e1", "e2"] };

describe("playerMessage", () => {
  it("enlaza al partido y pone la hora en la zona de cada uno", () => {
    const text = playerMessage(ready, context(false), ORIGIN);
    expect(text).toContain(`<${ORIGIN}/es/tournaments/copa/m/3>`);
    expect(text).toContain("<t:1799604000:t>");
  });

  it("escapa el nombre de un equipo para que no mencione a todos ni cuele enlaces", () => {
    const text = playerMessage(ready, context(false), ORIGIN);
    expect(text).toContain("\\@everyone \\[link\\]\\(x\\)");
  });

  it("no publica el enlace secreto de un torneo privado", () => {
    const text = playerMessage(ready, context(true), ORIGIN);
    expect(text).not.toContain("a1b2c3d4e5");
    expect(text).toContain(`<${ORIGIN}/es/account/tournaments>`);
  });

  it("dice al rival qué resultado han puesto y hasta cuándo puede contestar", () => {
    const text = playerMessage(
      {
        kind: "result_reported",
        key: "k",
        match,
        reporterId: "e2",
        report: {
          matchId: "m1",
          slot: "b",
          games: [
            { a: 0, b: 1 },
            { a: 0, b: 1 },
          ],
          evidenceFile: null,
          reportedAt: "2027-01-10T18:30:00.000Z",
        },
        until: new Date("2027-01-10T18:45:00.000Z"),
        entryIds: ["e1"],
      },
      context(false),
      ORIGIN,
    );
    expect(text).toContain("Kraken ha puesto el resultado");
    expect(text).toContain("0-2");
  });
});
