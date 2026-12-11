import type { PlayerSession } from "@/application/players/player-session";

let pending: Promise<PlayerSession> | null = null;

// Una sola petición por página aunque la pidan la cabecera y el perfil. Al navegar con el
// router de Astro se vuelve a pedir: la sesión puede haber cambiado.
if (typeof document !== "undefined") {
  document.addEventListener("astro:before-swap", () => {
    pending = null;
  });
}

export function loadPlayerSession(): Promise<PlayerSession> {
  pending ??= fetch("/api/players/session", { credentials: "same-origin" })
    .then((response) => (response.ok ? (response.json() as Promise<PlayerSession>) : null))
    .then((session) => session ?? { signedIn: false as const })
    .catch(() => ({ signedIn: false as const }));
  return pending;
}
