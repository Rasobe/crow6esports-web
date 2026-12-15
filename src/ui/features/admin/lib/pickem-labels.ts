import type { EventFormat, EventStatus } from "@/domain/pickem/pickem-event";
import type { SeriesSide, SeriesStatus } from "@/domain/pickem/pickem-series";
import type { EventStructure, ZoneKey } from "@/domain/pickem/pickem-stage";
import { adminErrorMessage, adminLabels } from "./admin-i18n";

export type StepState = "done" | "current" | "pending" | "locked";

export const EVENT_STATUS_LABELS = adminLabels<EventStatus>("pickem.event_status");
export const FORMAT_LABELS = adminLabels<EventFormat>("pickem.format");
export const STRUCTURE_LABELS = adminLabels<EventStructure>("pickem.structure");
export const ZONE_LABELS = adminLabels<ZoneKey>("pickem.zone");
export const SIDE_LABELS = adminLabels<SeriesSide>("pickem.side");
export const SERIES_STATUS_LABELS = adminLabels<SeriesStatus>("pickem.series_status");
export const STEP_STATE_LABELS = adminLabels<StepState>("pickem.step_state");

export const pickemErrorMessage = adminErrorMessage("pickem.errors");
