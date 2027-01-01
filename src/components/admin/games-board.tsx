"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

import { failedText, gamesSummary, heldText, heldTitle, savedText, spreadText, type Way } from "@/lib/admin/games-text";
import { setRuleAction } from "@/lib/admin/rule-actions";
import { ofName } from "@/lib/games/paid";
import { TALK, TALK_NAMES, type Talk } from "@/lib/realtime/talk";
import { cn } from "cn";
import s from "./games-board.module.css";
import { AdminIcon } from "./icons";
import { RuleSwitch } from "./rule-switches";
import { BUTTON_MAUVE, GameIcon, PageHeader, Pill } from "./ui";

export interface BoardGame {
  id: string;
  slug: string;
  name: string;
  /** « 2 à 8 joueurs ». */
  seats: string;
  state: "online" | "offline" | "soon";
  /** The ways of playing it, when it has several. */
  variants: { rule: string; name: string }[];
  /** In the order of `FIGURES`. */
  figures: string[];
}

const FIGURES = ["Parties", "Joueurs", "Cote moyenne", "Temps joué", "Dernière partie"];
const WAYS: readonly Way[] = ["game", ...TALK];
const STATES = {
  online: ["green", "En ligne"],
  offline: ["yellow", "Hors ligne"],
  soon: ["grey", "Bientôt"],
} as const;

const titleOf = (way: Way) => (way === "game" ? "Visible" : TALK_NAMES[way].title);
const without = <T,>(map: Record<string, T>, key: string) =>
  Object.fromEntries(Object.entries(map).filter(([one]) => one !== key));
const ruleOf = (way: Way, id: string | null) => (id ? `${way}:${id}` : way);

interface Toast {
  text: string;
  action?: { label: string; run: () => void };
}

/** The games, and for each one who sees it and what people can say there. */
export function GamesBoard({ games, closed }: { games: BoardGame[]; closed: string[] }) {
  /** What the server confirmed: its last answer, then the page read again. */
  const [done, setDone] = useState(closed);
  const [read, setRead] = useState(closed.join());
  if (read !== closed.join()) {
    setRead(closed.join());
    setDone(closed);
  }
  /** What the switches show while it is being saved. */
  const [saving, setSaving] = useState<Record<string, boolean>>({});
  /** What did not change, with the words of the server when it has some. */
  const [failed, setFailed] = useState<Record<string, { open: boolean; reason: string }>>({});
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const switches = useRef(new Map<string, HTMLButtonElement>());
  useEffect(() => () => clearTimeout(timer.current), []);

  function say(next: Toast | null) {
    clearTimeout(timer.current);
    setToast(next);
    if (next) timer.current = setTimeout(() => setToast(null), 6_000);
  }

  const isOpen = (rule: string) => !done.includes(rule);

  async function save(way: Way, game: BoardGame | null, open: boolean, undoing = false) {
    const rule = ruleOf(way, game?.id ?? null);
    if (rule in saving) return;
    const name = game?.name ?? null;
    say(null);
    setSaving((now) => ({ ...now, [rule]: open }));
    setFailed((now) => without(now, rule));

    let refused: string | null = null;
    try {
      const result = await setRuleAction(rule, open);
      if (result.ok) {
        setDone((now) => (open ? now.filter((one) => one !== rule) : [...new Set([...now, rule])]));
        const text = [savedText(way, open, name), result.note].filter(Boolean).join(" ");
        if (!undoing) say({ text, action: { label: "Annuler", run: () => void save(way, game, !open, true) } });
        else if (result.note) say({ text });
      } else {
        refused = result.message;
      }
    } catch (error) {
      console.error("[admin/games]", error);
      refused = "";
    }
    setSaving((now) => without(now, rule));
    if (refused === null) return;
    const reason = refused || "Vérifie ta connexion.";
    setFailed((now) => ({ ...now, [rule]: { open, reason } }));
    if (!game) {
      say({
        text: `${failedText(way, !open, null)} ${reason}`,
        action: { label: "Réessayer", run: () => void save(way, null, open) },
      });
    }
  }

  function control(way: Way, game: BoardGame | null) {
    const rule = ruleOf(way, game?.id ?? null);
    const held = game !== null && way !== "game" && !isOpen(way);
    const busy = rule in saving;
    return (
      <button
        type="button"
        role="switch"
        ref={(element) => {
          if (element) switches.current.set(rule, element);
          else switches.current.delete(rule);
        }}
        aria-checked={!held && (saving[rule] ?? isOpen(rule))}
        aria-busy={busy}
        aria-disabled={held}
        aria-label={`${titleOf(way)}, ${game ? game.name : "pour tous les jeux"}`}
        title={held ? heldTitle(way) : undefined}
        onClick={() => {
          if (held) say({ text: heldText(way) });
          else void save(way, game, !isOpen(rule));
        }}
        className={s.sw}
      >
        <i>{held && <AdminIcon name="lock" />}</i>
      </button>
    );
  }

  const summary = gamesSummary(
    games.map(({ id, name, state }) => ({ name, online: state === "online", hidden: !isOpen(`game:${id}`) })),
    TALK.filter((what) => !isOpen(what)),
  );

  const line = (game: BoardGame) => {
    const shown = isOpen(`game:${game.id}`);
    const [tone, state] = shown ? STATES[game.state] : (["yellow", "Caché"] as const);
    const errors = WAYS.filter((way) => ruleOf(way, game.id) in failed);
    return (
      <li key={game.id} className={cn(s.card, s.g, !shown && s.off)}>
        <p className={s.who}>
          <GameIcon game={game.id} className={s.icon} />
          <span>
            {game.name}
            <small>{game.seats}</small>
          </span>
        </p>
        <span className={s.state}>
          <Pill tone={tone}>{state}</Pill>
        </span>
        {game.figures.map((figure, index) => (
          <p key={FIGURES[index]} className={cn(s.n, index === 4 && s.when)}>
            <span>{index === 4 ? "Dernière" : FIGURES[index]}</span>
            {figure}
          </p>
        ))}
        {WAYS.map((way, index) => (
          <div key={way} className={cn(s.s, index === 0 && s.first, index === WAYS.length - 1 && s.last)}>
            <span aria-hidden>{titleOf(way)}</span>
            {control(way, game)}
          </div>
        ))}
        <Link
          href={`/games/${game.slug}`}
          aria-label={`Voir la page ${ofName(game.name)}`}
          title="Voir la page"
          className={cn(BUTTON_MAUVE, s.see)}
        >
          <AdminIcon name="site" />
          <b>Voir la page</b>
        </Link>
        {game.variants.length > 0 && (
          <ul className={s.types} aria-label={`Types de ${game.name}`}>
            {game.variants.map(({ rule, name }) => (
              <li key={rule}>
                {name}
                <RuleSwitch rule={rule} label={name} open={isOpen(rule)} />
              </li>
            ))}
          </ul>
        )}
        {errors.map((way) => {
          const rule = ruleOf(way, game.id);
          const { open, reason } = failed[rule];
          return (
            <p key={way} role="alert" className={s.err}>
              <span>
                {failedText(way, !open, game.name)} {reason}
              </span>
              <button
                type="button"
                onClick={() => {
                  // The line goes away with the button: its switch takes the focus.
                  switches.current.get(rule)?.focus();
                  void save(way, game, open);
                }}
              >
                Réessayer
              </button>
            </p>
          );
        })}
      </li>
    );
  };

  return (
    <div className={s.page}>
      <PageHeader title="Jeux" subtitle={summary} />
      <p role="status" className="sr-only">{summary}</p>

      <section className={cn(s.card, s.all)} aria-label="Pour tous les jeux">
        <div>
          <h2>Pour tous les jeux</h2>
          <p>Coupe partout d’un coup. Quand tu rouvres, chaque jeu retrouve son réglage.</p>
        </div>
        <ul>
          {TALK.map((what: Talk) => (
            <li key={what} className={cn(!isOpen(what) && s.cut)}>
              <span>
                <AdminIcon name={what} />
              </span>
              <p>
                {titleOf(what)}
                <small>
                  {what in saving
                    ? "Enregistrement…"
                    : what in failed
                      ? "Pas enregistré, réessaie"
                      : spreadText(what, !isOpen(what), games.filter(({ id }) => isOpen(`${what}:${id}`)).length, games.length)}
                </small>
              </p>
              {control(what, null)}
            </li>
          ))}
        </ul>
      </section>

      <ul className={s.games} aria-label="Jeux">
        <li className={s.cols} aria-hidden>
          <span style={{ gridColumn: "1 / 9" }} />
          <span className={s.band}>Ouvert aux joueurs</span>
          <span />
          <span>Jeu</span>
          <span>État</span>
          {FIGURES.map((figure) => <span key={figure} className={s.right}>{figure}</span>)}
          <span />
          {WAYS.map((way) => <span key={way} className={s.way}>{titleOf(way)}</span>)}
          <span />
        </li>
        {games.map(line)}
      </ul>

      <div className={s.note}>
        <p>Un jeu caché disparaît du site. Une partie déjà commencée va jusqu’au bout, et les résultats restent.</p>
        <p>Un type fermé ne peut plus être choisi. Il reste toujours au moins un type ouvert.</p>
        <p>Une partie compte une seule fois, même quand six joueurs y participent.</p>
      </div>

      <div role="status">
        {toast && (
          <div className={s.toast}>
            <span>{toast.text}</span>
            {toast.action && (
              <button type="button" onClick={toast.action.run}>
                {toast.action.label}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
