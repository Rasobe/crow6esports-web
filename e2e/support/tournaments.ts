import { randomUUID } from "node:crypto";
import {
  changeTournamentStatus,
  createTournament,
  recordMatchResult,
  startTournament,
} from "@/application/tournaments/tournament-admin";
import type { Tournament, TournamentStatus } from "@/domain/tournaments/tournament";
import { isPlayable } from "@/domain/tournaments/match-check-in";
import { scheduleSecondDay } from "@/domain/tournaments/second-day";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import { createSupabaseTournamentAdminRepository } from "@/infrastructure/tournaments/tournament-admin.supabase-repository";
import { serviceClient, unique, type TestPlayer } from "./supabase";

const MINUTE = 60_000;

export const tournamentRepository = () => createSupabaseTournamentAdminRepository(serviceClient());

/** Un torneo 1v1 público de eliminación simple, al mejor de 3, como lo crearía un admin. */
export async function createSoloTournament(
  status: Extract<TournamentStatus, "registration" | "check_in">,
  { startsInMinutes = 60 }: { startsInMinutes?: number } = {},
): Promise<Tournament> {
  const repository = tournamentRepository();
  const created = await createTournament(
    repository,
    {
      name: unique("Copa E2E"),
      mode: "1v1",
      format: "single_elim",
      capacity: 4,
      isPrivate: false,
      approval: "auto",
      startsAt: new Date(Date.now() + startsInMinutes * MINUTE).toISOString(),
      rules: "",
      streamUrl: null,
      courtesyMinutes: 10,
      bestOf: { upper: 3, lower: 3, final: 3, swiss: 3 },
      grandFinalReset: false,
      swiss: null,
      maxRank: null,
      registrationClosesAt: null,
      secondDayStartsAt: null,
    },
    () => randomUUID().slice(0, 8),
  );
  if (!created.ok) throw new Error(`The tournament could not be created: ${created.error}`);
  let tournament = created.value;
  for (const next of ["registration", "check_in"] as const) {
    if (tournament.status === status) break;
    const moved = await changeTournamentStatus(repository, tournament, next);
    if (!moved.ok) throw new Error(`The tournament could not move to ${next}: ${moved.error}`);
    tournament = { ...tournament, status: next };
  }
  return tournament;
}

/** Inscribe a los jugadores, ya aceptados y con el check-in hecho (lo haría la base al inscribirse). */
async function addCheckedInPlayers(tournament: Tournament, players: readonly TestPlayer[]) {
  const client = serviceClient();
  for (const player of players) {
    const { data, error } = await client
      .from("tournament_entries")
      .insert({
        tournament_id: tournament.id,
        registered_by: player.userId,
        name: player.name,
        status: "accepted",
        checked_in_at: new Date().toISOString(),
      })
      .select("id")
      .single();
    if (error) throw new Error(`tournament_entries: ${error.message}`);
    const { error: playerError } = await client.from("tournament_entry_players").insert({
      entry_id: data.id,
      tournament_id: tournament.id,
      user_id: player.userId,
      display_name: player.name,
      is_starter: true,
      position: 0,
    });
    if (playerError) throw new Error(`tournament_entry_players: ${playerError.message}`);
  }
}

/**
 * Un torneo ya empezado con estos jugadores: el admin genera el cuadro y el primer partido
 * empezó hace un par de minutos, así que se puede decir que están listos y poner el resultado.
 */
export async function createLiveSoloTournament(
  players: readonly TestPlayer[],
): Promise<{ tournament: Tournament; matches: TournamentMatch[] }> {
  const tournament = await createSoloTournament("check_in", { startsInMinutes: -2 });
  await addCheckedInPlayers(tournament, players);
  const repository = tournamentRepository();
  const started = await startTournament(repository, tournament, () => randomUUID());
  if (!started.ok) throw new Error(`The tournament could not start: ${started.error}`);
  // El cuadro redondea la hora al siguiente hueco: el primer partido tiene que haber empezado ya
  const { error } = await serviceClient()
    .from("tournament_matches")
    .update({ starts_at: new Date(Date.now() - 2 * MINUTE).toISOString() })
    .eq("tournament_id", tournament.id)
    .not("entry_a_id", "is", null)
    .not("entry_b_id", "is", null);
  if (error) throw new Error(`tournament_matches: ${error.message}`);
  const matches = await repository.listMatches(tournament.id);
  return { tournament: { ...tournament, status: "live" }, matches };
}

/** Un torneo de dos jugadores ya jugado y cerrado: el primero gana la final 2-1. */
export async function createFinishedSoloTournament(
  players: readonly [TestPlayer, TestPlayer],
): Promise<Tournament> {
  const { tournament, matches } = await createLiveSoloTournament(players);
  const repository = tournamentRepository();
  const final = matches.find((match) => match.teamAId && match.teamBId);
  if (!final) throw new Error("The tournament has no final to play");
  const entries = await repository.listEntries(tournament);
  const winnerIsA = entries.find((entry) => entry.id === final.teamAId)?.name === players[0].name;
  const recorded = await recordMatchResult(
    repository,
    tournament,
    final.id,
    winnerIsA ? { scoreA: 2, scoreB: 1 } : { scoreA: 1, scoreB: 2 },
  );
  if (!recorded.ok) throw new Error(`The final could not be recorded: ${recorded.error}`);
  const finished = await changeTournamentStatus(repository, tournament, "finished");
  if (!finished.ok) throw new Error(`The tournament could not finish: ${finished.error}`);
  return { ...tournament, status: "finished" };
}

export interface TestTeam {
  id: string;
  name: string;
  tag: string;
}

/** Un equipo con este capitán, como lo crearía desde su perfil. */
export async function createTeam(
  captain: TestPlayer,
  name: string,
  tag: string,
): Promise<TestTeam> {
  const { data, error } = await serviceClient()
    .from("teams")
    .insert({ name, tag, captain_id: captain.userId })
    .select("id")
    .single();
  if (error) throw new Error(`teams: ${error.message}`);
  return { id: data.id, name, tag };
}

/**
 * Un torneo 2v2 ya jugado y cerrado entre estos dos equipos: el primero gana la final. Se juega
 * como el de jugadores sueltos y luego cada inscripción pasa a ser la del equipo de su capitán.
 */
export async function createFinishedTeamTournament(
  teams: readonly [
    { team: TestTeam; captain: TestPlayer },
    { team: TestTeam; captain: TestPlayer },
  ],
): Promise<Tournament> {
  const tournament = await createFinishedSoloTournament([teams[0].captain, teams[1].captain]);
  const client = serviceClient();
  const { error } = await client
    .from("tournaments")
    .update({ mode: "2v2" })
    .eq("id", tournament.id);
  if (error) throw new Error(`tournaments: ${error.message}`);
  for (const { team, captain } of teams) {
    const { error: entryError } = await client
      .from("tournament_entries")
      .update({ team_id: team.id, name: team.name, tag: team.tag })
      .eq("tournament_id", tournament.id)
      .eq("registered_by", captain.userId);
    if (entryError) throw new Error(`tournament_entries: ${entryError.message}`);
  }
  return { ...tournament, mode: "2v2" };
}

/**
 * Un torneo de doble eliminación con el sábado ya jugado: quedan sus cuatro últimas series, y la
 * primera empieza dentro de estas horas. Gana siempre el equipo A de cada serie.
 */
export async function createTournamentOnSecondDay(
  players: readonly TestPlayer[],
  { secondDayInHours }: { secondDayInHours: number },
): Promise<{ tournament: Tournament; matches: TournamentMatch[] }> {
  const HOUR = 60 * MINUTE;
  const solo = await createSoloTournament("check_in", { startsInMinutes: -20 * 60 });
  const plan = {
    format: "double_elim" as const,
    capacity: 8,
    secondDayStartsAt: new Date(Date.now() + secondDayInHours * HOUR).toISOString(),
  };
  const { error } = await serviceClient()
    .from("tournaments")
    .update({
      format: plan.format,
      capacity: plan.capacity,
      second_day_starts_at: plan.secondDayStartsAt,
    })
    .eq("id", solo.id);
  if (error) throw new Error(`tournaments: ${error.message}`);
  const checkIn: Tournament = { ...solo, ...plan };
  await addCheckedInPlayers(checkIn, players);
  const repository = tournamentRepository();
  const started = await startTournament(repository, checkIn, () => randomUUID());
  if (!started.ok) throw new Error(`The tournament could not start: ${started.error}`);
  const tournament: Tournament = { ...checkIn, status: "live" };

  const later = new Set(
    scheduleSecondDay(await repository.listMatches(tournament.id), plan.secondDayStartsAt).map(
      ({ id }) => id,
    ),
  );
  for (;;) {
    const matches = await repository.listMatches(tournament.id);
    const next = matches.find((match) => !later.has(match.id) && isPlayable(match));
    if (!next) return { tournament, matches };
    const recorded = await recordMatchResult(repository, tournament, next.id, {
      scoreA: 2,
      scoreB: 0,
    });
    if (!recorded.ok) throw new Error(`A series could not be recorded: ${recorded.error}`);
  }
}
