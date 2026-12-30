/** Meses que se guarda una solicitud para entrar en el club: lo que dice la política de privacidad. */
export const APPLICATION_RETENTION_MONTHS = 12;

/** Las solicitudes enviadas antes de esta fecha se borran. */
export function applicationCutoff(now: Date): Date {
  const cutoff = new Date(now);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - APPLICATION_RETENTION_MONTHS);
  return cutoff;
}

export interface ApplicationRetention {
  /** Borra las enviadas antes de `cutoff`, de jugador o de otro tipo, y dice cuántas eran. */
  deleteSentBefore(cutoff: Date): Promise<number>;
}
