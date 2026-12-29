import type { TournamentEntry } from "./entry";
import type { GamePlayer, ReceivedGame } from "./received-game";
import type { TournamentMatch } from "./tournament-bracket";

/** Datos de prueba: dos equipos de dos, una serie al mejor de 3 y una partida que gana el azul. */
export const player = (
  position: number,
  side: GamePlayer["side"],
  name: string,
  stats: Partial<GamePlayer> = {},
): ReceivedGame["players"][number] => ({
  position,
  side,
  name,
  account: `Epic|${name}|0`,
  score: 100,
  goals: 0,
  assists: 0,
  saves: 0,
  shots: 0,
  demos: 0,
  publicId: null,
  ...stats,
});

export const game = (extra: Partial<ReceivedGame> = {}): ReceivedGame => ({
  id: "g1",
  receivedAt: "2027-03-06T18:00:00.000Z",
  status: "pending",
  onAirMatchId: null,
  playedAt: null,
  uploadedBy: null,
  placement: null,
  teamNames: { blue: "", orange: "" },
  goals: { blue: 3, orange: 1 },
  winner: "blue",
  isOvertime: false,
  players: [
    player(0, "blue", "Ana", { goals: 2, score: 500 }),
    player(1, "blue", "Beto", { goals: 1, assists: 2, score: 400 }),
    player(2, "orange", "Caro", { goals: 1, saves: 5, score: 600 }),
    player(3, "orange", "Dani", { score: 50 }),
  ],
  ...extra,
});

export const entry = (id: string, name: string, players: readonly string[]): TournamentEntry =>
  ({
    id,
    name,
    tag: null,
    players: players.map((displayName) => ({
      publicId: displayName.toLowerCase(),
      displayName,
      isStarter: true,
      rank: null,
    })),
  }) as unknown as TournamentEntry;

export const match = (id: string, extra: Partial<TournamentMatch> = {}): TournamentMatch =>
  ({
    id,
    bestOf: 3,
    status: "pending",
    teamAId: "halcones",
    teamBId: "nebula",
    scoreA: null,
    scoreB: null,
    isForfeit: false,
    ...extra,
  }) as TournamentMatch;

export const HALCONES = entry("halcones", "Halcones", ["Ana", "Beto"]);
export const NEBULA = entry("nebula", "Nébula", ["Caro", "Dani"]);
