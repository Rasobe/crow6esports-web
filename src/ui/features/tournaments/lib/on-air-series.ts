import type { BroadcastSnapshot } from "@/application/tournaments/broadcast";
import type { Translate } from "@/ui/i18n";
import { scorebugView, type ScorebugTeam } from "./scorebug-view";

const team = ({ name, tag, logoUrl, score }: ScorebugTeam) => ({ name, tag, logoUrl, score });

/**
 * La serie en antena para el marcador propio de OBS: los equipos van en el orden del cuadro, porque
 * de los lados se encarga él según quién va de azul.
 */
export function onAirSeries(
  source: Parameters<typeof scorebugView>[0],
  { state, liveGames }: BroadcastSnapshot,
  t: Translate,
) {
  const broadcast = { state: { ...state, isSwapped: false }, liveGames };
  const view = scorebugView(source, state.matchId, broadcast, t);
  return (
    view && {
      id: view.matchId,
      round: view.round,
      bestOf: view.bestOf,
      phase: view.phase,
      a: team(view.left),
      b: team(view.right),
    }
  );
}
