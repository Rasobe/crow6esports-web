/**
 * Entrar con Google, además de con Discord. Necesita el proveedor activado en Supabase
 * (Authentication > Providers > Google) y ese mismo cliente en GOOGLE_CLIENT_ID y
 * GOOGLE_CLIENT_SECRET de Vercel. Con `false`, los botones de entrar llevan directos a Discord.
 */
export const GOOGLE_SIGN_IN_ENABLED = true;
