import { sortDirectory, type DirectoryPlayer } from "@/domain/players/player-directory";
import type { PublicPlayerDirectory } from "@/domain/players/public-player.repository";

/** Todos los jugadores con perfil, del rango más alto al más bajo. */
export async function listPlayers(directory: PublicPlayerDirectory): Promise<DirectoryPlayer[]> {
  return sortDirectory(await directory.listAll());
}
