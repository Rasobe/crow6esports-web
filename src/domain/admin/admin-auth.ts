import type { AdminMfaState } from "./admin-access";

export interface AdminSession {
  /** Verified against the auth server (never trusted from the cookie alone). */
  email: string;
  mfa: AdminMfaState;
}

/** Lo que necesita la app de autenticación para darse de alta: el QR o, a mano, la clave. */
export interface TotpEnrollment {
  /** SVG as a data: URL. */
  qrCode: string;
  secret: string;
}

export interface AdminAuth {
  getSession(): Promise<AdminSession | null>;
  /** Discards any half-finished setup and starts a new one. Null if it could not. */
  startTotpEnrollment(): Promise<TotpEnrollment | null>;
  /** Checks the 6-digit code (finishing the setup if there was one). Upgrades the session. */
  verifyTotp(code: string): Promise<boolean>;
  /** Starts a session. Resolves false for any failure, without saying why. */
  signIn(email: string, password: string): Promise<boolean>;
  signOut(): Promise<void>;
}
