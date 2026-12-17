import { describe, expect, it } from "vitest";
import {
  describeJobError,
  fallbackOf,
  JOB_ERROR_MAX,
  jobHealth,
  jobTransition,
  needsFallback,
  nextJobStatus,
  type JobStatus,
} from "./scheduled-jobs";

const ok: JobStatus = {
  job: "tournaments",
  lastRunAt: "2027-01-10T18:00:00.000Z",
  lastOkAt: "2027-01-10T18:00:00.000Z",
  failingSince: null,
  lastError: null,
};
const failing: JobStatus = {
  ...ok,
  lastRunAt: "2027-01-10T18:15:00.000Z",
  failingSince: "2027-01-10T18:15:00.000Z",
  lastError: "caído",
};

describe("nextJobStatus", () => {
  it("al ir bien limpia el fallo", () => {
    const run = { ok: true, at: "2027-01-10T18:30:00.000Z", error: null };
    expect(nextJobStatus("tournaments", failing, run)).toEqual({
      job: "tournaments",
      lastRunAt: run.at,
      lastOkAt: run.at,
      failingSince: null,
      lastError: null,
    });
  });

  it("al fallar guarda desde cuándo y conserva la última vez que fue bien", () => {
    const first = { ok: false, at: "2027-01-10T18:15:00.000Z", error: "caído" };
    expect(nextJobStatus("tournaments", ok, first)).toEqual(failing);
    const again = { ok: false, at: "2027-01-10T18:30:00.000Z", error: "otra vez" };
    expect(nextJobStatus("tournaments", failing, again)).toMatchObject({
      lastRunAt: again.at,
      lastOkAt: ok.lastOkAt,
      failingSince: failing.failingSince,
      lastError: "otra vez",
    });
  });

  it("la primera ejecución fallida no tiene ninguna buena", () => {
    const run = { ok: false, at: "2027-01-10T18:00:00.000Z", error: "x" };
    expect(nextJobStatus("pickem", null, run)).toMatchObject({
      lastOkAt: null,
      failingSince: run.at,
    });
  });
});

describe("jobTransition", () => {
  it("avisa solo al empezar a fallar y al recuperarse", () => {
    expect(jobTransition(ok, { ok: false })).toBe("failed");
    expect(jobTransition(null, { ok: false })).toBe("failed");
    expect(jobTransition(failing, { ok: false })).toBeNull();
    expect(jobTransition(failing, { ok: true })).toBe("recovered");
    expect(jobTransition(ok, { ok: true })).toBeNull();
    expect(jobTransition(null, { ok: true })).toBeNull();
  });
});

describe("jobHealth", () => {
  const at = (iso: string) => new Date(iso);

  it("distingue sin datos, fallando, al día y parada", () => {
    expect(jobHealth("tournaments", null, at("2027-01-10T18:00:00.000Z"))).toBe("never");
    expect(jobHealth("tournaments", failing, at("2027-01-10T18:20:00.000Z"))).toBe("failing");
    const tick = { ...ok, job: "pickem" };
    expect(jobHealth("pickem", tick, at("2027-01-10T18:30:00.000Z"))).toBe("ok");
    // Dos turnos de 15 minutos más 5 de margen
    expect(jobHealth("pickem", tick, at("2027-01-10T18:35:00.000Z"))).toBe("ok");
    expect(jobHealth("pickem", tick, at("2027-01-10T18:36:00.000Z"))).toBe("late");
  });

  it("los torneos, cada minuto, se retrasan antes", () => {
    // Dos turnos de 1 minuto más 5 de margen
    expect(jobHealth("tournaments", ok, at("2027-01-10T18:07:00.000Z"))).toBe("ok");
    expect(jobHealth("tournaments", ok, at("2027-01-10T18:08:00.000Z"))).toBe("late");
  });

  it("la diaria tiene su propio margen", () => {
    const daily = { ...ok, job: "pickemMorning" };
    expect(jobHealth("pickemMorning", daily, at("2027-01-11T20:00:00.000Z"))).toBe("ok");
    expect(jobHealth("pickemMorning", daily, at("2027-01-12T18:06:00.000Z"))).toBe("late");
  });
});

describe("needsFallback", () => {
  const at = (iso: string) => new Date(iso);

  it("relanza los torneos desde el tick si pg_cron no llega o nunca ha llegado", () => {
    expect(fallbackOf("tournaments")).toBe("tick");
    expect(needsFallback("tournaments", null, at("2027-01-10T18:00:00.000Z"))).toBe(true);
    expect(needsFallback("tournaments", ok, at("2027-01-10T18:20:00.000Z"))).toBe(true);
    expect(needsFallback("tournaments", ok, at("2027-01-10T18:02:00.000Z"))).toBe(false);
  });

  it("no los relanza si pg_cron llega pero fallan", () => {
    expect(needsFallback("tournaments", failing, at("2027-01-10T18:30:00.000Z"))).toBe(false);
  });

  it("las demás no tienen respaldo", () => {
    expect(fallbackOf("pickem")).toBeNull();
  });
});

describe("describeJobError", () => {
  it("se queda con el mensaje y lo recorta", () => {
    expect(describeJobError(new Error("caído"))).toBe("caído");
    expect(describeJobError("texto")).toBe("texto");
    expect(describeJobError(new Error("x".repeat(500)))).toHaveLength(JOB_ERROR_MAX);
  });
});
