/**
 * Errores de la web en Sentry. Solo se envían errores: sin grabación de sesiones, sin medir
 * rendimiento y sin datos personales. Los del navegador pasan por esta ruta de nuestro dominio
 * (el servidor los reenvía), así la CSP no cambia y los bloqueadores de anuncios no los pierden.
 */
export const SENTRY_TUNNEL_PATH = "/api/monitoring";

/**
 * Nada de datos personales: ni usuario, ni cookies, ni cabeceras, ni cuerpos de las peticiones
 * (el del login del panel lleva la contraseña), ni parámetros de la URL. Basta con el error.
 */
export const SENTRY_DATA_COLLECTION = {
  userInfo: false,
  cookies: false,
  httpHeaders: false,
  httpBodies: [],
  urlQueryParams: false,
  graphQL: { document: false, variables: false },
  genAI: { inputs: false, outputs: false },
} as const;
