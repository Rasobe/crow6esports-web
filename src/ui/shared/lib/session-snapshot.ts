import type { PlayerSession } from "@/application/players/player-session";
import { avatarInitial } from "@/ui/shared/lib/initial";

/**
 * Lo mínimo para pintar la cabecera de un jugador antes de que llegue su sesión: la inicial y
 * la foto. La cabecera se vuelve a pintar en cada página, y sin esto el avatar y la campana
 * aparecerían de golpe al resolverse la petición. Nunca decide nada: la sesión real lo corrige.
 */
export interface SessionSnapshot {
  initial: string;
  avatarUrl: string | null;
}

/** La misma clave la lee el script en línea de la cabecera (ver Navbar.astro). */
export const SESSION_SNAPSHOT_KEY = "crow6:session";

type SignedIn = Extract<PlayerSession, { signedIn: true }>;

export const snapshotOf = (session: SignedIn): SessionSnapshot => ({
  initial: avatarInitial(session.displayName),
  avatarUrl: session.avatarUrl,
});

// El almacenamiento puede estar bloqueado (modo privado, permisos): entonces no hay atajo
export function saveSessionSnapshot(snapshot: SessionSnapshot): void {
  try {
    localStorage.setItem(SESSION_SNAPSHOT_KEY, JSON.stringify(snapshot));
  } catch {
    /* sin atajo */
  }
}

export function clearSessionSnapshot(): void {
  try {
    localStorage.removeItem(SESSION_SNAPSHOT_KEY);
  } catch {
    /* sin atajo */
  }
}

// Al cerrar sesión, desde cualquier formulario, la próxima página ya sale como invitado
if (typeof document !== "undefined") {
  document.addEventListener("submit", (event) => {
    const form = event.target;
    if (form instanceof HTMLFormElement && form.action.endsWith("/auth/logout")) {
      clearSessionSnapshot();
    }
  });
}
