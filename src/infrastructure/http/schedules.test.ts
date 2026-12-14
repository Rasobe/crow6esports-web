import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TICK_MINUTES } from "@/domain/tournaments/match-escalation";

const { schedules } = JSON.parse(readFileSync("vercel.json", "utf8")) as {
  schedules: Record<string, { schedule: string; path: string }>;
};

/** Ejecuciones al mes de las dos formas que usamos: cada N minutos o una vez al día. */
const minutesOf = (cron: string) => {
  const every = /^\*\/(\d+) \* \* \* \*$/.exec(cron);
  if (every) return Number(every[1]);
  if (/^\d+ \d+ \* \* \*$/.test(cron)) return 24 * 60;
  throw new Error(`Frecuencia sin contemplar: ${cron}`);
};

// Límites del plan Hobby: si se pasan, Vercel rechaza el despliegue entero o deja de ejecutarlas
// https://vercel.com/docs/schedules/limits
describe("tareas programadas de vercel.json", () => {
  it("ninguna va más a menudo que cada 15 minutos", () => {
    for (const { schedule } of Object.values(schedules)) {
      expect(minutesOf(schedule)).toBeGreaterThanOrEqual(15);
    }
  });

  it("entre todas no pasan de 5.000 ejecuciones al mes", () => {
    const runs = Object.values(schedules).reduce(
      (total, { schedule }) => total + (31 * 24 * 60) / minutesOf(schedule),
      0,
    );
    expect(runs).toBeLessThanOrEqual(5000);
  });

  it("apuntan a rutas que existen y el turno de los avisos coincide", () => {
    for (const { path } of Object.values(schedules)) {
      expect(existsSync(`src/pages${path}.ts`), path).toBe(true);
    }
    expect(minutesOf(schedules.tick!.schedule)).toBe(TICK_MINUTES);
  });
});
