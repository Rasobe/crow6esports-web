import type { Tournament } from "@/domain/tournaments/tournament";
import { SCENE_KINDS, type SceneKind } from "@/ui/features/tournaments/lib/scene-view";
import {
  tournamentLogoOverlayPath,
  tournamentOverlayPath,
  tournamentScenePath,
  tournamentScorebugPath,
} from "@/ui/shared/lib/tournament-path";

export type ObsSourceId = "scorebug" | "bracket" | "logo" | SceneKind;

export interface ObsSource {
  id: ObsSourceId;
  /** El horizontal, para el lienzo de 1920 × 1080; las variantes salen de `obsUrl`. */
  url: string;
  hasVertical: boolean;
}

export interface ObsGroup {
  id: "game" | "scenes";
  /** Las escenas llevan una imagen de fondo que se puede quitar; lo demás ya es transparente. */
  hasBackground: boolean;
  sources: ObsSource[];
}

/** Las fuentes de navegador de un torneo, agrupadas como se montan las escenas en OBS. */
export function obsSources(
  { slug, logo }: Pick<Tournament, "slug" | "logo">,
  absolute: (path: string) => string,
): ObsGroup[] {
  return [
    {
      id: "game",
      hasBackground: false,
      sources: [
        { id: "scorebug", url: absolute(tournamentScorebugPath(slug)), hasVertical: true },
        { id: "bracket", url: absolute(tournamentOverlayPath(slug)), hasVertical: false },
        ...(logo
          ? [
              {
                id: "logo" as const,
                url: absolute(tournamentLogoOverlayPath(slug)),
                hasVertical: false,
              },
            ]
          : []),
      ],
    },
    {
      id: "scenes",
      hasBackground: true,
      sources: SCENE_KINDS.map((kind) => ({
        id: kind,
        url: absolute(tournamentScenePath(slug, kind)),
        hasVertical: true,
      })),
    },
  ];
}
