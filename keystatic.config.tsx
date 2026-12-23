import { collection, config, fields } from "@keystatic/core";
import { REPOSITORY } from "./config/repository";

export const EXCERPT_MAX = 160;
export const SEO_TITLE_MAX = 60;

/** Noticias y guías comparten campos: solo cambian la carpeta y el nombre. */
const articleCollection = (key: "news" | "guides", label: string) =>
  collection({
    label,
    slugField: "title",
    path: `content/${key}/*`,
    format: { contentField: "content" },
    entryLayout: "content",
    schema: {
      title: fields.slug({
        name: { label: "Título", validation: { length: { min: 1, max: 120 } } },
        slug: {
          label: "Slug",
          description:
            "Va en la URL. Debe ser único entre todos los idiomas: usa uno distinto por traducción.",
        },
      }),
      seoTitle: fields.text({
        label: "Título para Google",
        description: `Opcional, máximo ${SEO_TITLE_MAX} caracteres. Úsalo si el titular es más largo: Google lo cortaría.`,
        validation: { length: { max: SEO_TITLE_MAX } },
      }),
      locale: fields.select({
        label: "Idioma",
        description: "Un artículo por idioma. Se muestra solo en /es o /en según este valor.",
        options: [
          { label: "Español", value: "es" },
          { label: "English", value: "en" },
        ],
        defaultValue: "es",
      }),
      date: fields.date({
        label: "Fecha de publicación",
        defaultValue: { kind: "today" },
        validation: { isRequired: true },
      }),
      updated: fields.date({
        label: "Última actualización",
        description:
          "Opcional. Si editas el artículo de forma relevante, pon aquí la fecha: se usa en el sitemap y en los buscadores.",
      }),
      excerpt: fields.text({
        label: "Resumen",
        description: `Máximo ${EXCERPT_MAX} caracteres. Se usa como meta description en Google.`,
        multiline: true,
        validation: { isRequired: true, length: { max: EXCERPT_MAX } },
      }),
      cover: fields.image({
        label: "Imagen de portada",
        description:
          "JPG de 1200x630 y menos de 200 KB (un test falla con más de 300 KB). Se usa también al compartir en redes.",
        directory: `public/images/${key}`,
        publicPath: `/images/${key}/`,
        validation: { isRequired: true },
      }),
      coverAlt: fields.text({
        label: "Texto alternativo de la portada",
        description: "Describe la imagen para personas que no la ven.",
        validation: { isRequired: true, length: { max: 200 } },
      }),
      translationSlug: fields.relationship({
        label: "Traducción (translationSlug)",
        description: "Opcional. El mismo artículo en el otro idioma, para enlazar las versiones.",
        collection: key,
      }),
      content: fields.mdx({ label: "Cuerpo" }),
    },
  });

export default config({
  // Local en desarrollo; en producción commitea al repositorio con login de GitHub
  storage: import.meta.env.PROD
    ? { kind: "github", repo: `${REPOSITORY.owner}/${REPOSITORY.name}` }
    : { kind: "local" },
  ui: { brand: { name: "Crow 6 eSports" } },
  collections: {
    news: articleCollection("news", "Noticias"),
    guides: articleCollection("guides", "Guías"),
    matches: collection({
      label: "Partidos",
      slugField: "opponent",
      path: "content/matches/*",
      columns: ["competition", "startsAt"],
      schema: {
        opponent: fields.slug({
          name: { label: "Rival", validation: { length: { min: 1, max: 80 } } },
          slug: {
            label: "Identificador",
            description:
              "Nombre del fichero. Si repetís rival, añade la fecha para que no choque (rival-2027-01-15).",
          },
        }),
        competition: fields.text({
          label: "Competición",
          validation: { isRequired: true, length: { max: 120 } },
        }),
        startsAt: fields.datetime({
          label: "Fecha y hora (Madrid)",
          validation: { isRequired: true },
        }),
        bestOf: fields.select({
          label: "Formato",
          options: [
            { label: "Bo1", value: "1" },
            { label: "Bo3", value: "3" },
            { label: "Bo5", value: "5" },
            { label: "Bo7", value: "7" },
          ],
          defaultValue: "5",
        }),
        scoreCrow: fields.integer({
          label: "Mapas de Crow 6",
          description: "Déjalo vacío hasta que se juegue.",
          validation: { min: 0, max: 7 },
        }),
        scoreOpponent: fields.integer({
          label: "Mapas del rival",
          description: "Déjalo vacío hasta que se juegue.",
          validation: { min: 0, max: 7 },
        }),
        lineup: fields.array(fields.text({ label: "Jugador" }), {
          label: "Alineación",
          itemLabel: (props) => props.value || "Jugador",
        }),
        streamUrl: fields.url({ label: "Directo (Twitch o YouTube)" }),
        vodUrl: fields.url({ label: "VOD" }),
        liquipediaUrl: fields.url({ label: "Liquipedia" }),
      },
    }),
  },
});
