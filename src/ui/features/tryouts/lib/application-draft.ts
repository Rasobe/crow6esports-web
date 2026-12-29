/** Lo escrito en una solicitud a medias. Solo vive en la pestaña: al cerrarla se borra. */
export interface ApplicationDraft<V> {
  reached: number;
  values: Partial<V>;
}

const storageKey = (key: string) => `crow6.application.${key}`;

/** Sin almacenamiento (bloqueado o lleno), el formulario funciona igual pero sin borrador. */
function attempt<T>(action: () => T): T | undefined {
  try {
    return action();
  } catch {
    return undefined;
  }
}

export function readDraft<V>(key: string): ApplicationDraft<V> | undefined {
  return attempt(() => {
    const raw = sessionStorage.getItem(storageKey(key));
    if (!raw) return undefined;
    const draft = JSON.parse(raw) as Partial<ApplicationDraft<V>>;
    if (typeof draft.reached !== "number" || !draft.values) return undefined;
    return { reached: draft.reached, values: draft.values };
  });
}

export const saveDraft = (key: string, draft: { reached: number; values: unknown }) =>
  attempt(() => sessionStorage.setItem(storageKey(key), JSON.stringify(draft)));

export const clearDraft = (key: string) =>
  attempt(() => sessionStorage.removeItem(storageKey(key)));
