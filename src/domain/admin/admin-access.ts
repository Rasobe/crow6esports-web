const LOGIN_PAGE = "/admin/login";
const LOGIN_ENDPOINT = "/api/admin/login";
const ADMIN_PREFIXES = ["/admin", "/api/admin"] as const;
const API_PREFIX = "/api/";

export const ADMIN_LOGIN_PAGE = LOGIN_PAGE;
export const ADMIN_HOME_PAGE = "/admin";
export const ADMIN_MFA_PAGE = "/admin/2fa";
const MFA_ENDPOINT = "/api/admin/2fa";
const LOGOUT_ENDPOINT = "/api/admin/logout";

/**
 * El segundo paso del login. `verified`: ya ha puesto el código de su app en esta sesión.
 * `challenge`: tiene la app configurada y le falta el código. `enroll`: aún no la ha configurado.
 */
export type AdminMfaState = "verified" | "challenge" | "enroll";

/** Lo único que puede abrir quien ha puesto la contraseña pero aún no el código. */
const MFA_PENDING_PATHS: ReadonlySet<string> = new Set([
  ADMIN_MFA_PAGE,
  MFA_ENDPOINT,
  LOGOUT_ENDPOINT,
]);

const PUBLIC_ADMIN_PATHS: ReadonlySet<string> = new Set([LOGIN_PAGE, LOGIN_ENDPOINT]);

/** Lowercase, no repeated or trailing slashes: variants of a path must not slip past the guard. */
function normalizePath(pathname: string): string {
  const collapsed = pathname.toLowerCase().replace(/\/{2,}/g, "/");
  return collapsed.length > 1 ? collapsed.replace(/\/+$/, "") : collapsed;
}

export function isAdminPath(pathname: string): boolean {
  const path = normalizePath(pathname);
  return ADMIN_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

/** Comma separated list, case insensitive. An empty or missing list allows nobody. */
export function parseAllowedEmails(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

export function isAllowedAdminEmail(
  email: string | null | undefined,
  allowedEmails: readonly string[],
): boolean {
  return Boolean(email) && allowedEmails.includes(email!.trim().toLowerCase());
}

/** Roles que el superadmin da desde el panel. El superadmin sale de ADMIN_EMAILS, no de aquí. */
export const STAFF_ROLES = ["admin", "tournaments"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];
export type AdminRole = "superadmin" | StaffRole;

export const isStaffRole = (value: string): value is StaffRole =>
  (STAFF_ROLES as readonly string[]).includes(value);

/** Lo que puede abrir cada rol del staff, además de cerrar su sesión. */
const ROLE_PREFIXES: Record<StaffRole, readonly string[]> = {
  // Lleva la competición y a los jugadores. Las solicitudes (datos personales de quien las envía),
  // el resumen y el staff son solo del superadmin
  admin: [
    "/admin/alerts",
    "/api/admin/alerts",
    "/admin/players",
    "/api/admin/players",
    "/admin/tournaments",
    "/api/admin/tournaments",
    "/admin/reviews",
    "/api/admin/reviews",
    "/admin/ranks",
    "/api/admin/ranks",
    "/admin/pickem",
    "/api/admin/pickem",
  ],
  // Verificar los rangos va de la mano de los torneos: sin verificar no se inscribe nadie
  // Empieza en los avisos: ahí está todo lo que le espera, de todos los torneos
  tournaments: [
    "/admin/alerts",
    "/api/admin/alerts",
    "/admin/tournaments",
    "/api/admin/tournaments",
    "/admin/reviews",
    "/api/admin/reviews",
  ],
};
const ANY_ROLE_PATHS: ReadonlySet<string> = new Set([LOGOUT_ENDPOINT]);

const underPrefix = (path: string, prefix: string) =>
  path === prefix || path.startsWith(`${prefix}/`);

export function canUseAdminPath(role: AdminRole, pathname: string): boolean {
  if (role === "superadmin") return true;
  const path = normalizePath(pathname);
  return (
    ANY_ROLE_PATHS.has(path) || ROLE_PREFIXES[role].some((prefix) => underPrefix(path, prefix))
  );
}

/** Donde empieza cada rol: el resumen solo lo ve el superadmin. */
export const adminHomeFor = (role: AdminRole): string =>
  role === "superadmin" ? ADMIN_HOME_PAGE : ROLE_PREFIXES[role][0]!;

export type AdminAccess =
  | { kind: "allow" }
  | { kind: "login_redirect" }
  | { kind: "unauthorized" }
  /** Tiene rol, pero aún no ha pasado el segundo paso (página). */
  | { kind: "mfa_redirect" }
  /** Lo mismo desde la API. */
  | { kind: "mfa_required" }
  /** Tiene sesión de staff, pero esa parte no es de su rol. */
  | { kind: "forbidden" }
  | { kind: "home_redirect"; path: string };

interface AccessInput {
  pathname: string;
  /** Role of the session verified on the server, or null when there is no staff session. */
  role: AdminRole | null;
  /** El segundo paso de esa sesión; da igual si no hay rol. */
  mfa: AdminMfaState;
}

/**
 * What to do with a request to /admin/* or /api/admin/*. Only the login page and endpoint are
 * public; everything else needs a staff session, and each role only reaches its own part. Pages
 * send the visitor to the login (or to their own part), API calls get a 401 or a 403.
 * With a role but without the code of their authenticator app (2FA), they only reach that step.
 */
export function decideAdminAccess({ pathname, role, mfa }: AccessInput): AdminAccess {
  const path = normalizePath(pathname);
  const isApi = path.startsWith(API_PREFIX);
  if (PUBLIC_ADMIN_PATHS.has(path)) return { kind: "allow" };
  if (!role) return isApi ? { kind: "unauthorized" } : { kind: "login_redirect" };
  if (mfa !== "verified") {
    if (MFA_PENDING_PATHS.has(path)) return { kind: "allow" };
    return isApi ? { kind: "mfa_required" } : { kind: "mfa_redirect" };
  }
  // Con el código ya puesto, el segundo paso no tiene nada que hacer
  if (path === ADMIN_MFA_PAGE) return { kind: "home_redirect", path: adminHomeFor(role) };
  if (canUseAdminPath(role, path)) return { kind: "allow" };
  return isApi ? { kind: "forbidden" } : { kind: "home_redirect", path: adminHomeFor(role) };
}
