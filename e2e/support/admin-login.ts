import { createHmac } from "node:crypto";
import { expect, type Page } from "@playwright/test";

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32Decode(secret: string): Buffer {
  let bits = "";
  for (const char of secret.replace(/[\s=]/g, "").toUpperCase()) {
    const value = BASE32.indexOf(char);
    if (value < 0) throw new Error(`Invalid base32 character: ${char}`);
    bits += value.toString(2).padStart(5, "0");
  }
  const bytes = bits.match(/.{8}/g) ?? [];
  return Buffer.from(bytes.map((byte) => Number.parseInt(byte, 2)));
}

/** El código de 6 cifras de una app de autenticación (RFC 6238: SHA-1, 30 s). */
export function totp(secret: string, at = Date.now()): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 1000 / 30)));
  const hmac = createHmac("sha1", base32Decode(secret)).update(counter).digest();
  const offset = hmac[hmac.length - 1]! & 0x0f;
  const value = (hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return value.toString().padStart(6, "0");
}

/** Contraseña y, en el segundo paso, configura la app (primera vez) o pone su código. */
export async function signInStaff(
  page: Page,
  account: { email: string; password: string },
  secret?: string,
): Promise<string> {
  await page.goto("/admin/login");
  await page.getByLabel("Correo").fill(account.email);
  await page.getByLabel("Contraseña").fill(account.password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/admin\/2fa$/);

  const key = secret ?? (await page.getByTestId("totp-secret").textContent())?.trim();
  if (!key) throw new Error("The setup did not show the secret");
  await page.getByLabel("Código de 6 cifras").fill(totp(key));
  await page.getByRole("button", { name: secret ? "Verificar" : "Activar y entrar" }).click();
  await expect(page).not.toHaveURL(/\/admin\/(2fa|login)$/);
  return key;
}
