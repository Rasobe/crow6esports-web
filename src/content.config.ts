import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

const EXCERPT_MAX = 160;
const SEO_TITLE_MAX = 60;

const articleSchema = z.object({
  title: z.string(),
  seoTitle: z.string().max(SEO_TITLE_MAX).nullish(),
  locale: z.enum(["es", "en"]),
  date: z.coerce.date(),
  updated: z.coerce.date().nullish(),
  excerpt: z.string().max(EXCERPT_MAX),
  cover: z.string(),
  coverAlt: z.string(),
  translationSlug: z.string().nullish(),
});

/**
 * Los artículos los edita Keystatic (ver keystatic.config.tsx): un fichero MDX por artículo.
 * El slug es el nombre del fichero, es decir, el `id` de la entrada.
 */
const news = defineCollection({
  loader: glob({ pattern: "**/*.mdx", base: "./content/news" }),
  schema: articleSchema,
});

/** Las guías son artículos que no caducan: mismos campos, en su propia sección. */
const guides = defineCollection({
  loader: glob({ pattern: "**/*.mdx", base: "./content/guides" }),
  schema: articleSchema,
});

/** Partidos del club, editados en Keystatic: un YAML por partido. */
const matches = defineCollection({
  loader: glob({ pattern: "**/*.yaml", base: "./content/matches" }),
  schema: z.object({
    opponent: z.string(),
    competition: z.string(),
    /** Hora de Madrid sin zona, tal como la guarda Keystatic (YYYY-MM-DDTHH:mm). */
    startsAt: z.string(),
    bestOf: z.coerce
      .number()
      .pipe(z.union([z.literal(1), z.literal(3), z.literal(5), z.literal(7)])),
    scoreCrow: z.number().int().min(0).nullish(),
    scoreOpponent: z.number().int().min(0).nullish(),
    lineup: z.array(z.string()).default([]),
    streamUrl: z.string().nullish(),
    vodUrl: z.string().nullish(),
    liquipediaUrl: z.string().nullish(),
  }),
});

export const collections = { news, guides, matches };
