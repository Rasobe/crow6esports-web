export type RecapLocale = "es" | "en";

export interface RecapData {
  eventName: string;
  champion: string;
  runnerUp: string;
  /** Marcador de la gran final, con el del campeón primero: "4-2". */
  finalScore: string;
  players: number;
  podium: readonly { name: string; points: number }[];
  ai: {
    points: number;
    rank: number;
    hits: number;
    decided: number;
    exact: number;
    /** El campeón que eligió la IA para la gran final; null sin predicción. */
    pickedChampion: string | null;
  };
  /** Jugadores que acabaron por delante de la IA, en orden del ranking. */
  aheadOfAi: readonly string[];
  /** Puntos de la IA en la fase de grupos; null si el evento no tuvo grupos o no los ordenó. */
  aiGroups?: { points: number; max: number; groups: number } | null;
  /** La serie que más sorprendió a la comunidad, si la hubo. */
  upset: { winner: string; loser: string; share: number } | null;
  /** Dirección pública del Pick'em en el idioma de la noticia. */
  pickemUrl: string;
}

export interface EventRecap {
  title: string;
  slug: string;
  excerpt: string;
  coverAlt: string;
  body: string;
}

const NAMED_RIVALS = 5;

/** Slug en minúsculas, sin acentos ni símbolos, como los de las noticias. */
export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const percent = (hits: number, decided: number) =>
  decided === 0 ? 0 : Math.round((hits / decided) * 100);

function listNames(names: readonly string[], and: string): string {
  const shown = names.slice(0, NAMED_RIVALS);
  const rest = names.length - shown.length;
  if (rest > 0) return `${shown.join(", ")} ${and} ${rest} ${and === "y" ? "más" : "more"}`;
  if (shown.length === 1) return shown[0]!;
  return `${shown.slice(0, -1).join(", ")} ${and} ${shown.at(-1)}`;
}

function spanish(data: RecapData): EventRecap {
  const { ai } = data;
  const leader = data.podium[0];
  const title = `Así fue Reta a la IA en la ${data.eventName}`;
  const excerpt = leader
    ? `${data.champion} ganó la ${data.eventName} y ${leader.name} se llevó Reta a la IA. La IA de Crow 6 acertó ${ai.hits} de ${ai.decided} series y terminó en el puesto ${ai.rank}.`
    : `${data.champion} ganó la ${data.eventName}. La IA de Crow 6 acertó ${ai.hits} de ${ai.decided} series.`;

  const tournament = [
    `${data.champion} es el campeón de la ${data.eventName} tras ganar la gran final a ${data.runnerUp} por **${data.finalScore}**.`,
    ...(data.upset
      ? [
          "",
          `La sorpresa llegó con la victoria de ${data.upset.winner} ante ${data.upset.loser}: el ${data.upset.share} % de la comunidad iba con ${data.upset.loser}.`,
        ]
      : []),
  ];

  const podium =
    data.podium.length > 0
      ? [
          `${data.players} ${data.players === 1 ? "jugador predijo" : "jugadores predijeron"} el cuadro serie a serie. Así queda el podio:`,
          "",
          ...data.podium.map(
            (entry, index) => `${index + 1}. **${entry.name}**, ${entry.points} puntos`,
          ),
        ]
      : ["Esta vez nadie llegó a sumar puntos."];

  const championLine = ai.pickedChampion
    ? ai.pickedChampion === data.champion
      ? `Además, acertó el campeón: apostó por ${data.champion} desde el principio.`
      : `No acertó el campeón: en la gran final iba con ${ai.pickedChampion}.`
    : null;
  const rivalsLine =
    data.aheadOfAi.length === 0
      ? "Nadie consiguió ganarle esta vez."
      : `${listNames(data.aheadOfAi, "y")} ${data.aheadOfAi.length === 1 ? "le ganó" : "le ganaron"} a la IA.`;

  const body = [
    "## El torneo",
    "",
    ...tournament,
    "",
    "## El podio de Reta a la IA",
    "",
    ...podium,
    "",
    "## Cómo le fue a la IA",
    "",
    `La IA de Crow 6 acertó **${ai.hits} de ${ai.decided}** series (${percent(ai.hits, ai.decided)} %) y clavó ${ai.exact} ${ai.exact === 1 ? "marcador exacto" : "marcadores exactos"}. Terminó con ${ai.points} puntos, en el puesto ${ai.rank} del ranking.`,
    ...(data.aiGroups
      ? [
          "",
          `En la fase de grupos sumó **${data.aiGroups.points} de ${data.aiGroups.max}** puntos posibles ordenando ${data.aiGroups.groups === 1 ? "el grupo" : `los ${data.aiGroups.groups} grupos`}.`,
        ]
      : []),
    ...(championLine ? ["", championLine] : []),
    "",
    rivalsLine,
    "",
    "## Hasta el próximo evento",
    "",
    `Reta a la IA vuelve con el próximo evento de la RLCS. Entra con Discord en [Reta a la IA](${data.pickemUrl}) y únete al canal #reta-a-la-ia de nuestro Discord para recibir los avisos de cada jornada.`,
  ].join("\n");

  return {
    title,
    slug: slugify(title),
    excerpt,
    coverAlt: `Tarjeta de Reta a la IA con ${data.champion} campeón de la ${data.eventName} y los puntos de la IA frente a los del líder`,
    body,
  };
}

function english(data: RecapData): EventRecap {
  const { ai } = data;
  const leader = data.podium[0];
  const title = `How Beat the AI went at the ${data.eventName}`;
  const excerpt = leader
    ? `${data.champion} won the ${data.eventName} and ${leader.name} took Beat the AI. The Crow 6 AI called ${ai.hits} of ${ai.decided} series and finished in place ${ai.rank}.`
    : `${data.champion} won the ${data.eventName}. The Crow 6 AI called ${ai.hits} of ${ai.decided} series.`;

  const tournament = [
    `${data.champion} are the ${data.eventName} champions after beating ${data.runnerUp} **${data.finalScore}** in the grand final.`,
    ...(data.upset
      ? [
          "",
          `The upset of the event was ${data.upset.winner} beating ${data.upset.loser}: ${data.upset.share}% of the community had backed ${data.upset.loser}.`,
        ]
      : []),
  ];

  const podium =
    data.podium.length > 0
      ? [
          `${data.players} ${data.players === 1 ? "player" : "players"} predicted the bracket series by series. Here is the podium:`,
          "",
          ...data.podium.map(
            (entry, index) => `${index + 1}. **${entry.name}**, ${entry.points} points`,
          ),
        ]
      : ["Nobody scored any points this time."];

  const championLine = ai.pickedChampion
    ? ai.pickedChampion === data.champion
      ? `It also called the champion, backing ${data.champion} from the start.`
      : `It missed the champion: it had ${ai.pickedChampion} winning the grand final.`
    : null;
  const rivalsLine =
    data.aheadOfAi.length === 0
      ? "Nobody managed to beat it this time."
      : `${listNames(data.aheadOfAi, "and")} beat the AI.`;

  const body = [
    "## The event",
    "",
    ...tournament,
    "",
    "## The Beat the AI podium",
    "",
    ...podium,
    "",
    "## How the AI did",
    "",
    `The Crow 6 AI called **${ai.hits} of ${ai.decided}** series (${percent(ai.hits, ai.decided)}%) and nailed ${ai.exact} exact ${ai.exact === 1 ? "score" : "scores"}. It finished with ${ai.points} points, in place ${ai.rank} of the leaderboard.`,
    ...(data.aiGroups
      ? [
          "",
          `In the group stage it scored **${data.aiGroups.points} of ${data.aiGroups.max}** possible points ranking ${data.aiGroups.groups === 1 ? "the group" : `the ${data.aiGroups.groups} groups`}.`,
        ]
      : []),
    ...(championLine ? ["", championLine] : []),
    "",
    rivalsLine,
    "",
    "## Until the next event",
    "",
    `Beat the AI returns with the next RLCS event. Sign in with Discord at [Beat the AI](${data.pickemUrl}) and join the #reta-a-la-ia channel on our Discord to get the notices for every matchday.`,
  ].join("\n");

  return {
    title,
    slug: slugify(title),
    excerpt,
    coverAlt: `Beat the AI card with ${data.champion} as ${data.eventName} champions and the AI's points against the leader's`,
    body,
  };
}

/** El borrador de la noticia de cierre del Pick'em, con los campos que pide el CMS. */
export function buildEventRecap(data: RecapData, locale: RecapLocale): EventRecap {
  return locale === "es" ? spanish(data) : english(data);
}
