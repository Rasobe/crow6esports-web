import { SCENE_KINDS, type SceneKind } from "@/ui/features/tournaments/lib/scene-view";
import {
  tournamentOverlayPath,
  tournamentScenePath,
  tournamentScorebugPath,
} from "@/ui/shared/lib/tournament-path";

export type ObsSourceId = "scorebug" | "bracket" | SceneKind;

export interface ObsSource {
  id: ObsSourceId;
  /** Para el lienzo de 1920 × 1080. */
  horizontal: string;
  /** Para el de 1080 × 1920; null si no tiene versión vertical. */
  vertical: string | null;
}

export interface ObsGroup {
  id: "game" | "scenes" | "bare_scenes";
  sources: ObsSource[];
}

const verticalOf = (url: string) => `${url}?layout=vertical`;

/** La misma escena sin su imagen, para poner debajo en OBS cualquier otra o un vídeo. */
const bareOf = ({ id, horizontal, vertical }: ObsSource): ObsSource => ({
  id,
  horizontal: `${horizontal}?bare`,
  vertical: vertical && `${vertical}&bare`,
});

/** Las fuentes de navegador de un torneo, agrupadas como se montan las escenas en OBS. */
export function obsSources(slug: string, absolute: (path: string) => string): ObsGroup[] {
  const scorebug = absolute(tournamentScorebugPath(slug));
  const scenes = SCENE_KINDS.map((kind): ObsSource => {
    const url = absolute(tournamentScenePath(slug, kind));
    return { id: kind, horizontal: url, vertical: verticalOf(url) };
  });
  return [
    {
      id: "game",
      sources: [
        { id: "scorebug", horizontal: scorebug, vertical: verticalOf(scorebug) },
        { id: "bracket", horizontal: absolute(tournamentOverlayPath(slug)), vertical: null },
      ],
    },
    { id: "scenes", sources: scenes },
    { id: "bare_scenes", sources: scenes.map(bareOf) },
  ];
}
