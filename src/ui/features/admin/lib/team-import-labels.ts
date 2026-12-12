import type { TeamRowError, TeamRowErrorCode } from "@/domain/pickem/team-import";

const playerName = (player = 0) => (player === 4 ? "suplente" : `jugador ${player}`);

const MESSAGES: Record<TeamRowErrorCode, (player?: number) => string> = {
  missing_club: () => "Falta el nombre del club.",
  club_too_long: () => "El nombre del club pasa de 60 caracteres.",
  missing_region: () => "Falta la región.",
  region_too_long: () => "La región pasa de 20 caracteres.",
  tag_too_long: () => "El tag pasa de 6 caracteres.",
  invalid_logo: () => "El logo tiene que ser una dirección que empiece por https://.",
  missing_player: (player) => `Falta el ${playerName(player)}.`,
  player_too_long: (player) => `El nombre del ${playerName(player)} pasa de 32 caracteres.`,
  invalid_mmr: (player) =>
    `El MMR del ${playerName(player)} falta o no es un número entero de 0 a 3000.`,
  mmr_without_player: () => "Hay MMR de suplente pero falta su nombre.",
  duplicate_club: () => "Este club ya está en otra fila.",
  duplicate_tag: () => "Este tag ya lo usa otro club.",
};

export const teamRowErrorMessage = ({ code, player }: TeamRowError) => MESSAGES[code](player);
