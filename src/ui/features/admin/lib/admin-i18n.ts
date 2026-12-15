import { createTranslator, getMessages, type Locale, type Translate } from "@/ui/i18n";

/** El panel lo usa solo el staff, en español; sus textos viven en las traducciones como el resto. */
export const ADMIN_LOCALE: Locale = "es";

export const adminTranslator = (namespace: string): Translate =>
  createTranslator(ADMIN_LOCALE, `admin.${namespace}`);

/** Las etiquetas de una lista cerrada (estados, formatos…) como objeto, para leerlas por valor. */
export const adminLabels = <K extends string>(namespace: string): Readonly<Record<K, string>> =>
  getMessages(ADMIN_LOCALE, `admin.${namespace}`) as Record<K, string>;

/** El mensaje de un código de error, o el genérico si no tiene uno propio. */
export const adminErrorMessage =
  (namespace: string) =>
  (code: string | null): string | undefined => {
    if (!code) return undefined;
    const messages = adminLabels<string>(namespace);
    return Object.hasOwn(messages, code)
      ? messages[code]
      : adminTranslator("common")("save_failed");
  };
