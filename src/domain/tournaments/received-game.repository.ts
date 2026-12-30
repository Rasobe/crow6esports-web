import type { SeriesSlot } from "@/domain/brackets/series";
import type { LiveGames } from "./broadcast";
import type {
  GameFeed,
  GamePlacement,
  ReceivedGame,
  ReceivedGameStatus,
  SubmittedGame,
} from "./received-game";

/** Una partida que sube un jugador con su repetición. */
export interface ReplaySubmission {
  game: SubmittedGame;
  /** ISO 8601. */
  playedAt: string | null;
  /** La serie desde cuya página se sube y el equipo de quien la sube. */
  matchId: string;
  entryId: string;
  /** Null si tiene que revisarla el staff. */
  confirmation: Omit<GameConfirmation, "matchId" | "scoreboard"> | null;
  /** Cuántas partidas de la serie se han mirado para decidirlo. */
  seen: number;
}

/** `stale` si mientras tanto ha entrado otra partida de la serie: no se guarda nada. */
export type ReplayOutcome = "confirmed" | "pending" | "duplicate" | "full" | "stale";

/** `full` si el torneo ya ha recibido demasiadas. */
export type SubmitOutcome = "created" | "duplicate" | "full";

export interface GameConfirmation extends GamePlacement {
  /** Null si ya estaba apuntada en el marcador: solo se guardan sus datos. */
  scoreboard: { previous: LiveGames; next: readonly SeriesSlot[] } | null;
  /** Quién es cada jugador, por su posición en la partida. */
  players: readonly { position: number; publicId: string }[];
}

export interface ReceivedGameRepository {
  submit(tournamentId: string, game: SubmittedGame): Promise<SubmitOutcome>;
  /** La guarda y, si trae dónde va, la confirma a la vez. */
  submitReplay(tournamentId: string, submission: ReplaySubmission): Promise<ReplayOutcome>;
  /** De la más antigua a la más nueva. */
  listGames(tournamentId: string, statuses: readonly ReceivedGameStatus[]): Promise<ReceivedGame[]>;
  /** La cuenta de RL Tracker (`epic/nick`) de cada inscrito que la tiene, por su id público. */
  listTrackerAccounts(tournamentId: string): Promise<Map<string, string>>;
  /** False, sin guardar nada, si la partida o el marcador ya no están como se vieron. */
  confirm(tournamentId: string, gameId: string, confirmation: GameConfirmation): Promise<boolean>;
  /** Solo una pendiente. False si ya no lo está. */
  discard(tournamentId: string, gameId: string): Promise<boolean>;
  /** Una confirmada o descartada vuelve a pendiente, sin tocar el marcador. */
  release(tournamentId: string, gameId: string): Promise<boolean>;

  findFeed(tournamentId: string): Promise<GameFeed | null>;
  /** Una clave nueva deja sin efecto la anterior. */
  saveFeedKey(tournamentId: string, key: string): Promise<void>;
  removeFeed(tournamentId: string): Promise<void>;
  /** El torneo de esa clave, y apunta que el PC sigue ahí. Null si la clave no vale. */
  findTournamentByKey(key: string): Promise<FeedTournament | null>;
}

export interface FeedTournament {
  id: string;
  slug: string;
  name: string;
  /** Solo se aceptan partidas con el torneo en juego. */
  isLive: boolean;
}
