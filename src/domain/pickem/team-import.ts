import type { PickemTeam } from "./pickem-event";

export const STARTERS = 3;
export const MMR_MAX = 3000;
export const TAG_MAX = 6;
export const IMPORT_MAX_TEAMS = 64;
const NAME_MAX = 60;
const REGION_MAX = 20;
const PLAYER_MAX = 32;
const LOGO_MAX = 500;

/** Una fila de la hoja tal cual llega, con los textos sin interpretar. */
export interface RawTeamRow {
  /** Línea de la hoja, para señalar dónde está el error. */
  line: number;
  club: string;
  tag: string;
  region: string;
  logoUrl: string;
  /** Los 3 titulares y, en cuarto lugar, el suplente (que puede ir vacío). */
  players: readonly { name: string; mmr: string }[];
}

export interface ImportedTeam {
  line: number;
  name: string;
  tag: string | null;
  region: string;
  logoUrl: string | null;
  players: string[];
  playerMmr: (number | null)[];
}

export const TEAM_ROW_ERRORS = [
  "missing_club",
  "club_too_long",
  "missing_region",
  "region_too_long",
  "tag_too_long",
  "invalid_logo",
  "missing_player",
  "player_too_long",
  "invalid_mmr",
  "mmr_without_player",
  "duplicate_club",
  "duplicate_tag",
] as const;
export type TeamRowErrorCode = (typeof TEAM_ROW_ERRORS)[number];

export interface TeamRowError {
  line: number;
  code: TeamRowErrorCode;
  /** Jugador afectado, desde 1 (el 4 es el suplente). */
  player?: number;
}

export type TeamImportCheck =
  { ok: true; teams: ImportedTeam[] } | { ok: false; errors: TeamRowError[] };

/** Media redondeada de los 3 titulares. Null si falta el MMR de alguno: el suplente no cuenta. */
export function teamAverageMmr(team: Pick<PickemTeam, "playerMmr">): number | null {
  const starters = (team.playerMmr ?? []).slice(0, STARTERS);
  if (starters.length < STARTERS || starters.some((mmr) => mmr === null)) return null;
  return Math.round((starters as number[]).reduce((sum, mmr) => sum + mmr, 0) / STARTERS);
}

/** Del MMR medio más alto al más bajo; a igual media se respeta el orden de entrada. */
export function sortByAverageMmr<T extends Pick<PickemTeam, "playerMmr">>(
  teams: readonly T[],
): T[] {
  return teams
    .map((team, index) => ({ team, index, average: teamAverageMmr(team) ?? -1 }))
    .sort((a, b) => b.average - a.average || a.index - b.index)
    .map(({ team }) => team);
}

const parseMmr = (raw: string): number | null | "invalid" => {
  const value = raw.trim();
  if (value === "") return null;
  if (!/^\d+$/.test(value)) return "invalid";
  const mmr = Number(value);
  return mmr <= MMR_MAX ? mmr : "invalid";
};

const isValidLogo = (url: string) => url.length <= LOGO_MAX && /^https:\/\/\S+$/.test(url);

function checkPlayers(row: RawTeamRow, errors: TeamRowError[]) {
  const players: string[] = [];
  const playerMmr: (number | null)[] = [];
  row.players.forEach(({ name: rawName, mmr: rawMmr }, index) => {
    const name = rawName.trim();
    const mmr = parseMmr(rawMmr);
    const player = index + 1;
    const starter = index < STARTERS;
    if (!name) {
      if (starter) errors.push({ line: row.line, code: "missing_player", player });
      else if (rawMmr.trim()) errors.push({ line: row.line, code: "mmr_without_player", player });
      return;
    }
    if (name.length > PLAYER_MAX) errors.push({ line: row.line, code: "player_too_long", player });
    if (mmr === "invalid" || (starter && mmr === null)) {
      errors.push({ line: row.line, code: "invalid_mmr", player });
    }
    players.push(name);
    playerMmr.push(mmr === "invalid" ? null : mmr);
  });
  return { players, playerMmr };
}

function checkRow(row: RawTeamRow): { team: ImportedTeam; errors: TeamRowError[] } {
  const errors: TeamRowError[] = [];
  const name = row.club.trim();
  const region = row.region.trim();
  const tag = row.tag.trim();
  const logoUrl = row.logoUrl.trim();
  if (!name) errors.push({ line: row.line, code: "missing_club" });
  else if (name.length > NAME_MAX) errors.push({ line: row.line, code: "club_too_long" });
  if (!region) errors.push({ line: row.line, code: "missing_region" });
  else if (region.length > REGION_MAX) errors.push({ line: row.line, code: "region_too_long" });
  if (tag.length > TAG_MAX) errors.push({ line: row.line, code: "tag_too_long" });
  if (logoUrl && !isValidLogo(logoUrl)) errors.push({ line: row.line, code: "invalid_logo" });
  const { players, playerMmr } = checkPlayers(row, errors);
  return {
    team: {
      line: row.line,
      name,
      tag: tag || null,
      region,
      logoUrl: logoUrl || null,
      players,
      playerMmr,
    },
    errors,
  };
}

function duplicateErrors(teams: readonly ImportedTeam[]): TeamRowError[] {
  const errors: TeamRowError[] = [];
  const clubs = new Set<string>();
  const tags = new Set<string>();
  for (const team of teams) {
    const club = team.name.toLowerCase();
    const tag = team.tag?.toLowerCase();
    if (club && clubs.has(club)) errors.push({ line: team.line, code: "duplicate_club" });
    if (tag && tags.has(tag)) errors.push({ line: team.line, code: "duplicate_tag" });
    clubs.add(club);
    if (tag) tags.add(tag);
  }
  return errors;
}

/** Valida todas las filas y devuelve los equipos ya ordenados por MMR medio, o todos los errores. */
export function checkTeamImport(rows: readonly RawTeamRow[]): TeamImportCheck {
  const checked = rows.map(checkRow);
  const teams = checked.map(({ team }) => team);
  const errors = [...checked.flatMap((row) => row.errors), ...duplicateErrors(teams)].sort(
    (a, b) => a.line - b.line,
  );
  return errors.length > 0 ? { ok: false, errors } : { ok: true, teams: sortByAverageMmr(teams) };
}
