import { initBotId } from "botid/client/core";

/** Los formularios públicos: entrar en el club y colaborar. El servidor comprueba las mismas rutas. */
const PROTECTED_ROUTES = [
  { path: "/api/contact", method: "POST", advancedOptions: { checkLevel: "basic" as const } },
  { path: "/api/join", method: "POST", advancedOptions: { checkLevel: "basic" as const } },
  { path: "/api/collaborate", method: "POST", advancedOptions: { checkLevel: "basic" as const } },
];

let started = false;

/**
 * Vercel BotID, un captcha invisible: añade la prueba a los envíos de estas rutas. Envuelve `fetch`,
 * así que se arranca una sola vez aunque se navegue entre formularios sin recargar.
 */
export function startBotProtection(): void {
  if (started) return;
  started = true;
  initBotId({ protect: PROTECTED_ROUTES });
}
