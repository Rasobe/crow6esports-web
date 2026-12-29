import type { Translate } from "@/ui/i18n";

/** Builds labelled options from domain values, reading `<namespace>.options.<value>`. */
export const toOptions = (values: readonly string[], namespace: string, t: Translate) =>
  values.map((value) => ({ value, label: t(`${namespace}.options.${value}`) }));

/** La etiqueta de una opción elegida, o nada si no se ha elegido. */
export const optionLabel = (value: string | undefined, namespace: string, t: Translate) =>
  value ? t(`${namespace}.options.${value}`) : undefined;

/** Una fecha YYYY-MM-DD como se escribe en cada idioma. */
export const formatPlainDate = (value: string, locale: string) =>
  new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(new Date(value));
