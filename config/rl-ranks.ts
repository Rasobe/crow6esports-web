import type { MmrCutoffs } from "@/domain/players/mmr-ranks";

/**
 * MMR mínimo de cada rango por modo, de Bronce I a Supersonic Legend (el orden de RL_RANKS).
 * Fuente: mmrmate.com (datos de RL Tracker, octubre de 2026, temporada 24), contrastada con
 * climbify.gg y tesoro.gg. Psyonix los mueve un poco cada temporada: al cambiarlos, los peaks ya
 * guardados conservan el rango con el que se guardaron.
 */
export const MMR_CUTOFFS: MmrCutoffs = {
  "1v1": [
    0, 155, 200, 260, 320, 380, 440, 500, 560, 620, 680, 740, 800, 875, 935, 995, 1046, 1100, 1175,
    1226, 1285, 1350,
  ],
  "2v2": [
    0, 170, 229, 294, 355, 415, 475, 535, 594, 654, 715, 773, 835, 915, 995, 1075, 1195, 1315, 1435,
    1575, 1715, 1861,
  ],
  "3v3": [
    0, 171, 220, 280, 340, 400, 460, 520, 580, 640, 715, 760, 835, 915, 980, 1075, 1195, 1315, 1435,
    1575, 1707, 1868,
  ],
};
