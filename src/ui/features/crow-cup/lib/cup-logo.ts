import type { Tournament } from "@/domain/tournaments/tournament";
import { tournamentLogoAlt } from "@/domain/tournaments/tournament-logo";

/** El logo de la copa: con patrocinador, la imagen subida al torneo, que ya lleva su marca dentro. */
export function cupLogoAttributes({ name, logo }: Pick<Tournament, "name" | "logo">) {
  return logo?.sponsor
    ? { src: logo.url, alt: tournamentLogoAlt(name, logo) }
    : { src: "/images/crow-cup/logo.svg", alt: name, width: 2155, height: 1443 };
}
