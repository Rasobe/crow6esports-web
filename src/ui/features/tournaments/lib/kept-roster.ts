import type { RosterOption } from "@/domain/tournaments/tournament.repository";

/** La alineación que se había elegido cuando falló el envío; vuelve en la dirección. */
export interface KeptRoster {
  /** El equipo que se inscribía o la inscripción que se cambiaba. */
  targetId: string;
  roleOf: (publicId: string) => RosterOption["role"];
}

export function readKeptRoster(params: URLSearchParams): KeptRoster | null {
  const targetId = params.get("entry") ?? params.get("team");
  if (!targetId || !params.has("starters")) return null;
  const idsOf = (name: string) => new Set((params.get(name) ?? "").split(","));
  const starters = idsOf("starters");
  const substitutes = idsOf("substitutes");
  return {
    targetId,
    roleOf: (publicId) =>
      starters.has(publicId) ? "starter" : substitutes.has(publicId) ? "substitute" : "",
  };
}
