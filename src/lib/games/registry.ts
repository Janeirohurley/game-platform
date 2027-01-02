/**
 * Platform-side game registry — the single source of truth for the
 * games catalog (`/games`), routes and card visuals.
 *
 * Mirrors `server-games/src/games/registry.ts` (realtime rooms) and the
 * implementations under `src/games/*`. Adding a game to the platform =
 *   1. implement the game module under `src/games/<id>`,
 *   2. register its realtime room on the Colyseus server,
 *   3. add one entry here.
 * The catalog page renders whatever this registry contains — nothing
 * is hardcoded in the page anymore.
 *
 * "Prépare ta partie" (`/games/<slug>/prepare`) is drawn from the same
 * entry. The ways to play come from `playableOnline` and `localModes`, the
 * table sizes from `minPlayers`, `maxPlayers` and `allowedPlayerCounts`.
 * `setup` only adds what is special. Dominoes for 2 to 4, online or on one
 * screen, need nothing more than:
 *
 *   { id: "dominos", slug: "dominos", title: "Dominos", description: "…",
 *     category: "Board", minPlayers: 2, maxPlayers: 4, status: "live",
 *     playableOnline: true, localModes: ["shared"] }
 *
 * and to add a choice, for instance the hand size on one screen:
 *
 *     setup: { shared: [{ id: "hand", label: "Dominos en main",
 *       values: [{ value: 6 }, { value: 7 }], initial: 7 }] }
 *
 * `/games/<slug>/local` reads the choices with `useLocalLaunch`, and
 * `PlayOnline` applies them by itself (see `lib/games/launch.ts`).
 */

export const GAME_CATEGORIES = [
  "Board",
  "Arcade",
  "Strategy",
  "Racing",
  "Puzzle",
] as const;

export type GameCategory = (typeof GAME_CATEGORIES)[number];

/** Shelf and filter names of the library (`/games`). */
export const CATEGORY_LABELS: Record<GameCategory, string> = {
  Board: "Plateau",
  Arcade: "Arcade",
  Strategy: "Stratégie",
  Racing: "Course",
  Puzzle: "Réflexion",
};

export type GameStatus = "live" | "coming-soon";

export type ChoiceValue = number | string;

export interface GameOption {
  /**
   * Handed to the game under this name. Online it must be a host setting
   * the room accepts through `updateLobbySettings`. Two names also change
   * the table: `level` is written under the computer, `color` is the seat
   * you take (0 plays first).
   */
  id: string;
  label: string;
  /** The label defaults to the value. */
  values: readonly { value: ChoiceValue; label?: string; hint?: string }[];
  initial: ChoiceValue;
  note?: string;
}

export interface GameSetup {
  /** Seats in playing order. Generic colours without a name otherwise. */
  seats?: readonly { name: string; color: string }[];
  /** Local seats can each be a friend or a computer of one of these levels. */
  seatLevel?: GameOption;
  online?: readonly GameOption[];
  shared?: readonly GameOption[];
  /** `players` counts you and the computers. Alone when it is absent. */
  solo?: { players?: readonly number[]; options?: readonly GameOption[] };
}

export interface GameEntry {
  /** Stable id — matches the realtime room name on the Colyseus server. */
  id: string;
  /** Route segment under /games. */
  slug: string;
  title: string;
  /** On a phone, it is played lying down. */
  landscape?: boolean;
  /** French name, when it differs from `title`. */
  name?: string;
  description: string;
  category: GameCategory;
  /** Player bounds for the realtime rooms (mirrors the server registry). */
  minPlayers: number;
  maxPlayers: number;
  /**
   * Table sizes the game supports (mirrors the server registry). The
   * room creator picks a capacity among these — nothing else is valid.
   */
  allowedPlayerCounts?: readonly number[];
  /**
   * Whether the realtime server can seat platform bots for this game.
   *
   * Not cosmetic: only the rooms of Ludo and Checkers play for a bot. In
   * any other game it would hold a seat and never play — it would freeze
   * the table rather than fill it. Flip this on only once that game's room
   * implements a brain.
   */
  supportsBots?: boolean;
  status: GameStatus;
  /** Whether /games/<slug>/play (online rooms) is available. */
  playableOnline: boolean;
  /** Card image path under /public (optional — gradient fallback when absent). */
  image?: string;
  /** Two-letter monogram used when no image is available. */
  icon?: string;
  /** Color of the box in the library (hex). Derived from the id when absent. */
  color?: string;
  /** Square drawing on the box, under /public. Monogram when absent. */
  art?: string;
  /**
   * What `/games/<slug>/local` offers: solo (against the computer or a
   * score), several people on one screen. `minPlayers` cannot tell: it
   * describes the online rooms.
   */
  localModes?: readonly ("solo" | "shared")[];
  /** Special choices of "Prépare ta partie" (see the top of this file). */
  setup?: GameSetup;
  /** Tailwind gradient for the fallback visual. */
  accent?: string;
  glow?: string;
}

/**
 * Every registered game id, as a tuple type + runtime list. Used by the
 * database layer (game_stats/achievements/game_matches CHECKs and
 * foreign-ish validation) so a gameId can only ever be one the registry
 * knows. Add a game above and this follows automatically.
 */
// GAME_IDS feeds the DB CHECK constraints (profiles, bots, stakes). Adding a
// game here changes the generated DDL, so a migration must ship in the same
// change — otherwise Drizzle and Postgres disagree.
export const GAME_IDS = ["ludo", "checkers", "rally", "tetris", "chess", "ikibuguzo"] as const;

export type GameId = (typeof GAME_IDS)[number];

export function isGameId(value: string): value is GameId {
  return (GAME_IDS as readonly string[]).includes(value);
}

/**
 * What the players of ikibuguzo agree on. The names are those of `Rules` in
 * `games/ikibuguzo/engine.ts`, and of the settings of its room.
 */
const IKIBUGUZO_RULES: readonly GameOption[] = [
  {
    id: "prep",
    label: "Préparation",
    values: [
      { value: "libre", label: "Libre", hint: "cachée à l’autre" },
      { value: "quatre", label: "4 par trou", hint: "tout de suite" },
    ],
    initial: "libre",
  },
  {
    id: "temps",
    label: "Temps pour préparer",
    values: [
      { value: 30, label: "30 s" },
      { value: 60, label: "60 s" },
      { value: 90, label: "90 s" },
    ],
    initial: 60,
  },
  {
    id: "prise",
    label: "Pour prendre en face",
    values: [
      { value: "un", label: "Un trou plein", hint: "suffit" },
      { value: "deux", label: "Les deux", hint: "doivent être pleins" },
    ],
    initial: "un",
  },
  {
    id: "seul",
    label: "Un caillou seul",
    values: [
      { value: "joue", label: "Se joue" },
      { value: "non", label: "Ne se joue pas" },
    ],
    initial: "joue",
  },
  {
    id: "manches",
    label: "Manches",
    values: [
      { value: 2, label: "2", hint: "chacun commence" },
      { value: 1, label: "1", hint: "plus court" },
    ],
    initial: 2,
  },
];

/**
 * One entry per way of playing Ludo. The values are the keys of `LUDO_VARIANTS`
 * (`games/ludo/data/track.ts`), here and on the game server.
 */
const LUDO_RULES: GameOption = {
  id: "variant",
  label: "Règles",
  values: [
    { value: "classic", label: "Ludo classique" },
    { value: "kinyinya", label: "Ludo local (Kinyinya)" },
  ],
  initial: "classic",
  note: "À Kinyinya : pas d’abri, deux pions ensemble ferment la route, et les pions pris vont au cachot.",
};

/** For points, the screen never tells: see `isPaid` in the views. */
export const LUDO_HINTS: GameOption = {
  id: "hints",
  label: "Aides",
  values: [
    { value: "oui", label: "Avec" },
    { value: "non", label: "Sans" },
  ],
  initial: "oui",
  note: "Avec : l’écran montre où un pion arrive et s’il en prend un autre. Sans : à toi de compter.",
};
export const NO_HINTS_PAID = "Pas d’aide dans une partie payante : à toi de compter.";

/** The levels of our own computer players, here and on the server. */
const COMPUTER_LEVEL: GameOption = {
  id: "level",
  label: "Niveau",
  values: [
    { value: "easy", label: "Facile" },
    { value: "normal", label: "Normal" },
    { value: "hard", label: "Difficile" },
  ],
  initial: "normal",
};

export const GAMES: readonly GameEntry[] = [
  {
    id: "ludo",
    slug: "ludo",
    title: "Ludo",
    description:
      "The classic race-to-home board game — play locally or in realtime online rooms with 2 to 8 players.",
    category: "Board",
    minPlayers: 2,
    // Eight is the size of the client colour palette in
    // `games/ludo/data/track.ts` (LUDO_PALETTE). Must stay equal to
    // the server's `maxPlayers` for the Ludo entry — the two registries
    // are hand-duplicated across separate repositories, so a table the
    // client offers but the server refuses would only fail at creation.
    maxPlayers: 8,
    allowedPlayerCounts: [2, 3, 4, 5, 6, 7, 8],
    supportsBots: true,
    status: "live",
    playableOnline: true,
    image: "/covers/ludo.jpg",
    color: "#24387f",
    art: "/home/ludo.svg",
    localModes: ["shared", "solo"],
    setup: {
      // LUDO_PALETTE order: the rank decides the colour.
      seats: [
        { name: "Jaune", color: "#f6b71c" },
        { name: "Rouge", color: "#e23a2b" },
        { name: "Bleu", color: "#1f7fe0" },
        { name: "Vert", color: "#12a35a" },
        { name: "Orange", color: "#f07f13" },
        { name: "Violet", color: "#9a3fd0" },
        { name: "Rose", color: "#ff74b4" },
        { name: "Turquoise", color: "#12bfc4" },
      ],
      seatLevel: COMPUTER_LEVEL,
      online: [
        LUDO_RULES,
        LUDO_HINTS,
        {
          id: "turnDurationMs",
          label: "Temps par coup",
          values: [
            { value: 0, label: "Sans limite" },
            { value: 30_000, label: "30 s" },
            { value: 60_000, label: "60 s" },
            { value: 90_000, label: "90 s" },
          ],
          initial: 30_000,
        },
      ],
      shared: [LUDO_RULES, LUDO_HINTS],
      solo: { players: [2, 3, 4, 5, 6, 7, 8], options: [LUDO_RULES, LUDO_HINTS] },
    },
    icon: "LU",
    accent: "from-cyan-400 via-sky-500 to-blue-700",
    glow: "bg-cyan-400/20",
  },
  {
    id: "checkers",
    slug: "checkers",
    title: "Checkers",
    description:
      "Le jeu de dames classique — capture obligatoire, rafles et promotion en dame. Contre l’ordinateur, à deux sur un écran ou en ligne.",
    category: "Board",
    minPlayers: 2,
    maxPlayers: 2,
    supportsBots: true,
    status: "live",
    playableOnline: true,
    image: "/covers/checkers.jpg",
    name: "Dames",
    color: "#7d2b18",
    art: "/home/checkers.svg",
    localModes: ["shared", "solo"],
    setup: {
      seats: [
        { name: "Blancs", color: "#f3ead6" },
        { name: "Rouges", color: "#e3261f" },
      ],
      solo: {
        players: [2],
        options: [
          {
            id: "color",
            label: "Ta couleur",
            values: [
              { value: 0, label: "Blancs" },
              { value: 1, label: "Rouges" },
            ],
            initial: 0,
            note: "Les blancs commencent.",
          },
          COMPUTER_LEVEL,
        ],
      },
    },
    icon: "CH",
    accent: "from-amber-300 via-orange-500 to-rose-700",
    glow: "bg-amber-400/20",
  },
  {
    "id" : "tetris",
    "slug" : "tetris",
    "title" : "Tetris",
    "description" : "Le jeu de tetris classique — empilez les pièces et nettoyez les lignes.",
    "category" : "Arcade",
    "minPlayers" : 2,
    "maxPlayers" : 10,
    "allowedPlayerCounts" : [2, 3, 4, 5, 6, 7, 8, 9, 10],
    "status" : "live",
    "playableOnline" : true,
    "icon" : "TE",
    "image" : "/covers/tetris.jpg",
    color: "#4d59ee",
    art: "/home/tetris.svg",
    localModes: ["solo"],
    setup: {
      solo: {
        options: [
          {
            id: "startLines",
            label: "Lignes de départ",
            values: Array.from({ length: 11 }, (_, value) => ({ value })),
            initial: 0,
          },
          {
            id: "startLevel",
            label: "Vitesse",
            values: Array.from({ length: 6 }, (_, i) => ({ value: i + 1 })),
            initial: 1,
          },
        ],
      },
    },
    "accent" : "from-purple-300 via-pink-500 to-rose-700",
    "glow" : "bg-purple-400/20"
  },
  {
    id: "rally",
    slug: "rally",
    title: "Rally",
    description:
      "Tennis de table — seul contre l'ordinateur sur trois niveaux, ou à deux en ligne. Premier à 11 points.",
    category: "Arcade",
    minPlayers: 1,
    maxPlayers: 2,
    status: "live",
    playableOnline: true,
    color: "#d95f14",
    art: "/boxes/rally.svg",
    localModes: ["solo"],
    setup: {
      seats: [
        { name: "Rouge", color: "#d9553a" },
        { name: "Vert", color: "#23865e" },
      ],
      solo: {
        players: [2],
        options: [
          {
            id: "level",
            label: "Niveau",
            values: [
              { value: "chill", label: "Tranquille" },
              { value: "club", label: "Club" },
              { value: "pro", label: "Pro" },
            ],
            initial: "club",
          },
        ],
      },
    },
    icon: "RA",
    accent: "from-orange-300 via-red-500 to-emerald-800",
    glow: "bg-orange-400/20",
  },
  {
    id: "chess",
    slug: "chess",
    title: "Chess",
    description:
      "Échecs 3D : deux joueurs sur un écran ou contre Stockfish. Règles complètes, promotion, roque et échec et mat.",
    category: "Board",
    minPlayers: 2,
    maxPlayers: 2,
    status: "live",
    playableOnline: true,
    image: "/covers/chess.jpg",
    name: "Échecs",
    color: "#1f4a3c",
    art: "/boxes/chess.svg",
    localModes: ["solo", "shared"],
    setup: {
      seats: [
        { name: "Blancs", color: "#f3ead6" },
        { name: "Noirs", color: "#3a3350" },
      ],
      solo: {
        players: [2],
        options: [
          {
            id: "color",
            label: "Ta couleur",
            values: [
              { value: 0, label: "Blancs" },
              { value: 1, label: "Noirs" },
            ],
            initial: 0,
            note: "Les blancs commencent.",
          },
          {
            id: "level",
            label: "Niveau",
            values: [
              { value: "chill", label: "Tranquille", hint: "pour débuter" },
              { value: "club", label: "Club", hint: "pour progresser" },
              { value: "pro", label: "Pro", hint: "comme avant" },
            ],
            initial: "club",
          },
        ],
      },
    },
    icon: "EC",
    accent: "from-stone-200 via-amber-300 to-amber-800",
    glow: "bg-amber-300/20",
  },
  {
    id: "ikibuguzo",
    slug: "ikibuguzo",
    title: "Ikibuguzo",
    landscape: true,
    description:
      "L’urubugu du Burundi : 32 trous, 64 cailloux. Range les tiens en secret, sème, et prends ceux de l’autre.",
    category: "Board",
    minPlayers: 2,
    maxPlayers: 2,
    status: "live",
    playableOnline: true,
    color: "#0e6673",
    art: "/boxes/ikibuguzo.svg",
    icon: "IK",
    localModes: ["shared", "solo"],
    setup: {
      online: IKIBUGUZO_RULES,
      shared: IKIBUGUZO_RULES,
      solo: {
        players: [2],
        options: [
          {
            id: "level",
            label: "Niveau",
            values: [
              { value: "tranquille", label: "Tranquille" },
              { value: "club", label: "Club" },
              { value: "pro", label: "Pro" },
            ],
            initial: "club",
          },
          ...IKIBUGUZO_RULES,
        ],
      },
    },
    accent: "from-amber-300 via-orange-600 to-violet-800",
    glow: "bg-amber-400/20",
  },
] as const;

/** Name shown to players. */
export function gameName(game: GameEntry): string {
  return game.name ?? game.title;
}

/** "2 joueurs", "1 ou 2 joueurs", "2 à 6 joueurs". */
export function playersLabel({ minPlayers, maxPlayers }: GameEntry): string {
  if (maxPlayers === 1) return "1 joueur";
  if (minPlayers === maxPlayers) return `${maxPlayers} joueurs`;

  const link = maxPlayers - minPlayers === 1 ? "ou" : "à";
  return `${minPlayers} ${link} ${maxPlayers} joueurs`;
}

/** All catalog entries, newest additions last. */
export function listGames(): GameEntry[] {
  return [...GAMES];
}

export function getGameBySlug(slug: string): GameEntry | undefined {
  return GAMES.find((game) => game.slug === slug);
}

export function getGameById(id: string): GameEntry | undefined {
  return GAMES.find((game) => game.id === id);
}

/** The choice of rules of a game that has several. */
export const variantOf = (gameId: string): GameOption | undefined =>
  getGameById(gameId)?.setup?.online?.find(({ id }) => id === "variant");

/** The rule which closes one way of playing (see lib/site-rules.ts). */
export const variantRule = (gameId: string, variant: ChoiceValue) => `variant:${gameId}:${variant}`;

/** The ways of playing the administrators left open; the first one is the usual one. */
export function openVariants(option: GameOption, gameId: string, closed: readonly string[]): GameOption {
  const values = option.values.filter(({ value }) => !closed.includes(variantRule(gameId, value)));
  if (option.id !== "variant" || values.length === 0 || values.length === option.values.length) return option;
  const [{ value: initial }] = values;
  // The note tells what the other rules change.
  return { ...option, values, initial, note: values.some(({ value }) => value !== option.initial) ? option.note : undefined };
}

/** A game as the players may prepare it now. */
export function openGame(game: GameEntry, closed: readonly string[]): GameEntry {
  const { setup } = game;
  const open = (options?: readonly GameOption[]) => options?.map((option) => openVariants(option, game.id, closed));
  return setup
    ? { ...game, setup: { ...setup, online: open(setup.online), shared: open(setup.shared), solo: setup.solo && { ...setup.solo, options: open(setup.solo.options) } } }
    : game;
}

/** « Ludo local (Kinyinya) »; null for the usual rules. */
export function variantName(gameId: string, variant?: string): string | null {
  const rules = variantOf(gameId);
  if (!rules || variant === rules.initial) return null;
  return rules.values.find(({ value }) => value === variant)?.label ?? null;
}

/** What is played at a table: its local rules when it has some, else the game. */
export function tableTitle(gameId: string, variant?: string): string {
  const game = getGameById(gameId);
  return variantName(gameId, variant) ?? (game ? gameName(game) : gameId);
}

/** Distinct categories present in the registry, for the filter row. */
export function listCategories(): GameCategory[] {
  return [...new Set(GAMES.map((game) => game.category))];
}

/**
 * True when the game is open to everyone. Anything else (e.g.
 * "coming-soon") hides it from matchmaking and blocks its play routes.
 */
export function isGameLive(slug: string): boolean {
  return getGameBySlug(slug)?.status === "live";
}

/**
 * True when the online rooms of a game can be created and joined.
 * A game can be live locally while its realtime rooms stay closed.
 */
export function isGamePlayableOnline(slug: string): boolean {
  const game = getGameBySlug(slug);
  return Boolean(game && game.status === "live" && game.playableOnline);
}

/**
 * The table sizes a game can offer online, ascending.
 *
 * One function instead of a literal in every play page: those fallbacks
 * had already drifted — Ludo's page defaulted to `[2, 3, 4]` while the
 * registry (and the server) allow up to six, so a server outage on the
 * registry read would have silently hidden the 5- and 6-player tables.
 */
export function tablePlayerCounts(slug: string): number[] {
  const game = getGameBySlug(slug);
  return game ? playerCounts(game) : [2];
}

export function playerCounts(game: GameEntry): number[] {
  if (game.allowedPlayerCounts && game.allowedPlayerCounts.length > 0) {
    return [...game.allowedPlayerCounts].sort((a, b) => a - b);
  }
  // An online table always seats at least two. `minPlayers` can be 1 for
  // a game that also has a solo-versus-AI local mode (Rally), and the
  // realtime server refuses a one-seat room.
  const min = Math.max(2, game.minPlayers);
  const max = Math.max(min, game.maxPlayers);
  return Array.from({ length: max - min + 1 }, (_, index) => min + index);
}

/** Without those an administrator hid, as the game server lists them. */
export const onlineGames = (closed: readonly string[]): GameEntry[] =>
  GAMES.filter(({ id, slug }) => isGamePlayableOnline(slug) && !closed.includes(id));
