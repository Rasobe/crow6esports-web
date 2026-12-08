import type {
  CoachingFeature,
  CoachingMode,
  CoachingPlan,
  CoachingSingleSession,
} from "@/domain/coaching/coaching-plan";

export interface CoachingConfig {
  coach: {
    name: string;
    photo: string | null;
    startYear: number;
    hoursPlayed: number;
  };
  results: {
    maxMmrReached: number;
    recentCase: { from: number; to: number };
  };
  currency: "EUR";
  teamMinPlayers: number;
  sessionDurationHours: number;
  availability: {
    days: { from: "mon"; to: "sat" };
    /** Hora peninsular española: el texto la nombra así para no cambiar CET/CEST cada estación. */
    hours: { from: string; to: string };
  };
  policy: {
    postponeMaxDays: number;
    postponeMaxPerMonth: number;
    /** Días de aviso para cancelar un pack antes de su renovación mensual. */
    cancelNoticeDays: number;
  };
  plans: Record<CoachingMode, readonly CoachingPlan[]>;
  /** Lo que incluye cada pack, en el orden en que se muestra. Textos en `coaching.plans.features`. */
  features: Record<CoachingMode, readonly CoachingFeature[]>;
  /** Sesiones sueltas. Textos en `coaching.plans.single.items`. */
  singleSessions: readonly CoachingSingleSession[];
  /** Días para pasar a un pack y que se descuente lo pagado en una sesión suelta. */
  singleSessionCreditDays: number;
  teamsWorkedWith: readonly string[];
}

export const LAUNCH_PRICE_ENDS = new Date("2027-01-31T23:59:59+01:00");

// Estudio de mercado y razonamiento de los precios en docs/estudio-precios-coaching.md.
// Los precios de equipo son por equipo (mínimo `teamMinPlayers` jugadores), no por jugador.
export const COACHING: CoachingConfig = {
  coach: { name: "Rasobe", photo: null, startYear: 2020, hoursPlayed: 6000 },
  results: { maxMmrReached: 2000, recentCase: { from: 1700, to: 2000 } },
  currency: "EUR",
  teamMinPlayers: 3,
  sessionDurationHours: 1,
  availability: {
    days: { from: "mon", to: "sat" },
    hours: { from: "16:00", to: "22:00" },
  },
  policy: { postponeMaxDays: 2, postponeMaxPerMonth: 2, cancelNoticeDays: 3 },
  plans: {
    individual: [
      { tier: "basic", launchPrice: 25, regularPrice: 29, weeklySessions: 1 },
      { tier: "pro", launchPrice: 45, regularPrice: 55, weeklySessions: 2, featured: true },
      { tier: "elite", launchPrice: 65, regularPrice: 79, weeklySessions: 3 },
    ],
    teams: [
      { tier: "basic", launchPrice: 49, regularPrice: 59, weeklySessions: 1 },
      { tier: "pro", launchPrice: 79, regularPrice: 95, weeklySessions: 2, featured: true },
      { tier: "elite", launchPrice: 119, regularPrice: 145, weeklySessions: 3 },
    ],
  },
  features: {
    individual: [
      { key: "live_review", tiers: ["basic", "pro", "elite"] },
      { key: "weekly_goals", tiers: ["basic", "pro", "elite"] },
      { key: "training_routine", tiers: ["pro", "elite"] },
      { key: "offline_review", tiers: ["pro", "elite"] },
      { key: "discord_support", tiers: ["elite"] },
      { key: "progress_report", tiers: ["elite"] },
    ],
    teams: [
      { key: "rotations", tiers: ["basic", "pro", "elite"] },
      { key: "match_review", tiers: ["basic", "pro", "elite"] },
      { key: "roles_comms", tiers: ["pro", "elite"] },
      { key: "scrim_review", tiers: ["pro", "elite"] },
      { key: "tournament_prep", tiers: ["elite"] },
      { key: "discord_support", tiers: ["elite"] },
    ],
  },
  // La de presentación es gratis; las de pago son más caras por hora que cualquier pack,
  // para que el pack sea siempre la mejor opción
  singleSessions: [
    { key: "intro", price: 0 },
    { key: "live", price: 12 },
    { key: "replay_review", price: 5 },
    { key: "team_live", price: 24 },
  ],
  singleSessionCreditDays: 7,
  teamsWorkedWith: ["Crow 6 eSports", "VentuCorp eSports", "Prodigy Five"],
};
