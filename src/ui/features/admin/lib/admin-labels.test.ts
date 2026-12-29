import { describe, expect, it } from "vitest";

import { BRACKET_FORMATS, SERIES_SIDES, SERIES_STATUSES } from "@/domain/brackets/series";
import { EVENT_STATUSES } from "@/domain/pickem/pickem-event";
import { EVENT_STRUCTURES, ZONE_KEYS } from "@/domain/pickem/pickem-stage";
import { CALL_REASONS } from "@/domain/tournaments/admin-call";
import { ENTRY_STATUSES } from "@/domain/tournaments/registration";
import {
  APPROVAL_MODES,
  TOURNAMENT_FORMATS,
  TOURNAMENT_STATUSES,
} from "@/domain/tournaments/tournament";
import {
  COACHING_OPENNESS,
  COMPETITIVE_EXPERIENCES,
  LOSS_REACTIONS,
  PLAYSTYLES,
  REQUEST_STATUSES,
  SCHEDULE_TYPES,
  TEAM_STATUSES,
  WEEKDAYS,
} from "@/domain/tryouts/tryout-application";
import { LOCALES } from "@/ui/i18n";

import * as pickem from "./pickem-labels";
import * as tournaments from "./tournament-labels";
import * as tryouts from "./tryout-labels";

const SWISS_STATUSES = ["alive", "advanced", "eliminated"] as const;

// Cada valor de una lista cerrada del dominio tiene su texto en el panel.
const cases: [string, Readonly<Record<string, string>>, readonly string[]][] = [
  ["estado del evento", pickem.EVENT_STATUS_LABELS, EVENT_STATUSES],
  ["formato del cuadro", pickem.FORMAT_LABELS, BRACKET_FORMATS],
  ["estructura", pickem.STRUCTURE_LABELS, EVENT_STRUCTURES],
  ["zona", pickem.ZONE_LABELS, ZONE_KEYS],
  ["lado de la serie", pickem.SIDE_LABELS, SERIES_SIDES],
  ["estado de la serie", pickem.SERIES_STATUS_LABELS, SERIES_STATUSES],
  ["formato del torneo", tournaments.TOURNAMENT_FORMAT_LABELS, TOURNAMENT_FORMATS],
  ["estado del torneo", tournaments.TOURNAMENT_STATUS_LABELS, TOURNAMENT_STATUSES],
  ["aprobación", tournaments.APPROVAL_LABELS, APPROVAL_MODES],
  ["inscripción", tournaments.ENTRY_STATUS_LABELS, ENTRY_STATUSES],
  ["suizo", tournaments.SWISS_STATUS_LABELS, SWISS_STATUSES],
  ["lado del partido", tournaments.MATCH_SIDE_LABELS, SERIES_SIDES],
  ["aviso", tournaments.CALL_REASON_LABELS, CALL_REASONS],
  ["solicitud", tryouts.STATUS_LABELS, REQUEST_STATUSES],
  ["estilo", tryouts.PLAYSTYLE_LABELS, PLAYSTYLES],
  ["derrota", tryouts.LOSS_REACTION_LABELS, LOSS_REACTIONS],
  ["competitivo", tryouts.COMPETITIVE_LABELS, COMPETITIVE_EXPERIENCES],
  ["equipo", tryouts.TEAM_STATUS_LABELS, TEAM_STATUSES],
  ["coaching", tryouts.COACHING_LABELS, COACHING_OPENNESS],
  ["horario", tryouts.SCHEDULE_TYPE_LABELS, SCHEDULE_TYPES],
  ["día", tryouts.WEEKDAY_LABELS, WEEKDAYS],
  ["idioma", tryouts.LOCALE_LABELS, LOCALES],
];

describe("etiquetas del panel", () => {
  it.each(cases)("cubren cada valor de %s", (_, labels, values) => {
    for (const value of values) expect(labels[value], value).toBeTruthy();
  });

  it("un código de error sin texto propio usa el genérico", () => {
    expect(pickem.pickemErrorMessage("no-existe")).toBeTruthy();
    expect(pickem.pickemErrorMessage(null)).toBeUndefined();
  });
});
