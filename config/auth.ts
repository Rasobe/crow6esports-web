/**
 * Entrar con Google, además de con Discord. Pasa a `true` cuando el proveedor esté activado en
 * Supabase (Authentication > Providers > Google) con su cliente OAuth de Google Cloud, y ese mismo
 * cliente en GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET de Vercel; mientras
 * tanto, los botones de entrar llevan directos a Discord.
 */
export const GOOGLE_SIGN_IN_ENABLED = false;
