import type { ArticleLocale } from "@/domain/news/article";

export interface ClubDate {
  year: number;
  month?: number;
  day?: number;
}

export type MilestoneLink =
  | { kind: "video" | "liquipedia"; href: string }
  /** Noticia del club: el slug cambia con el idioma. */
  | { kind: "news"; slug: Record<ArticleLocale, string> };

/**
 * Hito de la trayectoria. Sus textos (`result`, `event` y `detail`) están en
 * `about.timeline.items.<id>`. En los hitos recientes no se nombra a jugadores: la plantilla cambia.
 */
export interface Milestone {
  id: string;
  date: ClubDate;
  /** `won` y `cover` ocupan el ancho grande; el resto, el pequeño. */
  look?: "won" | "cover";
  cover?: string;
  /** Adorno a la derecha: el cuervo, un coche o una cifra en trazo. */
  mark?:
    | { kind: "image"; src: string; width: number; height: number }
    | { kind: "figure"; text: string };
  lineup?: readonly string[];
  link?: MilestoneLink;
}

export const MILESTONES: readonly Milestone[] = [
  {
    id: "founded",
    date: { year: 2020 },
    mark: { kind: "image", src: "/images/brand/crow6-mascot-full.svg", width: 2163, height: 1525 },
  },
  { id: "crow-6-cup", date: { year: 2021 }, mark: { kind: "figure", text: "30" } },
  {
    id: "sfl-master-series",
    date: { year: 2022, month: 7, day: 16 },
    look: "won",
    lineup: ["Stizzy", "VKSailent", "Marvalz"],
    link: { kind: "video", href: "https://www.youtube.com/watch?v=zaoPw_G9aSc" },
  },
  {
    id: "gamergy-amazon",
    date: { year: 2022 },
    lineup: ["TehQoz", "IvanRL", "alemnz"],
    link: {
      kind: "liquipedia",
      href: "https://liquipedia.net/rocketleague/Gamergy/Amazon_GAMERGY/2022/Liga_Road_to_Gamergy",
    },
  },
  {
    id: "european-ranking",
    date: { year: 2025 },
    mark: { kind: "image", src: "/images/cars/fennec-side.webp", width: 1514, height: 624 },
  },
  {
    id: "comeback",
    date: { year: 2026, month: 11, day: 7 },
    link: {
      kind: "news",
      slug: {
        es: "crow-6-e-sports-vuelve-al-circuito-competitivo",
        en: "crow-6-e-sports-returns-to-the-competitive-circuit",
      },
    },
  },
  {
    id: "rlcs-kick-off-open",
    date: { year: 2026, month: 11, day: 14 },
    look: "cover",
    cover: "/images/news/crow-6-e-sports-pasa-al-dia-2-de-la-rlcs-club-kick-off-open/cover.jpg",
    link: {
      kind: "news",
      slug: {
        es: "crow-6-e-sports-cae-en-el-dia-2-de-la-rlcs-club-kick-off-open",
        en: "crow-6-e-sports-knocked-out-on-day-2-of-rlcs-kick-off-open",
      },
    },
  },
  {
    id: "esm-open",
    date: { year: 2026, month: 11, day: 21 },
    look: "cover",
    cover: "/images/news/crow-6-e-sports-top-16-en-el-clasificatorio-del-esm-open/cover.jpg",
    link: {
      kind: "news",
      slug: {
        es: "crow-6-e-sports-top-16-en-el-clasificatorio-del-esm-open",
        en: "crow-6-e-sports-reach-the-top-16-of-the-esm-open-qualifier",
      },
    },
  },
  {
    id: "esports-series-madrid",
    date: { year: 2026, month: 11, day: 28 },
    link: {
      kind: "news",
      slug: {
        es: "crow-6-e-sports-vive-la-esports-series-madrid-y-el-subcampeonato-de-extaahh",
        en: "crow-6-e-sports-at-esports-series-madrid-as-extaahh-finishes-runner-up",
      },
    },
  },
];

/** Ligas disputadas sin un resultado publicado: se nombran al final de su año. */
export const ALSO_PLAYED: Readonly<Record<number, readonly string[]>> = {
  2026: ["Storm League", "Wall Rush League"],
};

/** Años sin competir: salen como un tramo discreto entre los demás. */
export const PAUSE = { from: 2023, to: 2024 } as const;
