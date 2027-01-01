"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Bot, ChevronLeft, Ellipsis, X } from "lucide-react";

import { ARCADE_FONTS } from "@/components/arcade-fonts";
import {
  ActionButton,
  FoldedBar,
  giveKeysBack,
  keepDoubleClicks,
  PanelButton,
  type FrameAction,
  type FramePlayer,
  type GameFrameProps,
} from "@/components/game-frame/game-frame";
import { EffectsCanvas, TurnClock } from "@/components/game-frame/mood";
import { Portrait, spoken } from "@/components/game-frame/wooden-frame";
import { animate } from "@/lib/game-effects";
import { ordinal } from "@/lib/games/stake";
import { playSound } from "@/lib/sounds";
import { cn } from "cn";

import { LUDO_PALETTE, MAX_PLAYER_COUNT, PIECES_PER_PLAYER } from "../data/track";
import { COLOR_PLURALS, pawnImage } from "../labels";
import { DIE_OVER, layoutOf, type Layout, type Seat } from "../layout";
import { turnsFor } from "../pieces";
import { Cell, inPixels, PassingCell } from "./jail";
import styles from "./ludo.module.css";
import { PawnImage } from "./wooden-board";

/** The size of an element, as long as it is there. */
function useSize() {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const measure = useCallback((element: HTMLElement | null) => {
    if (!element) return;
    const observer = new ResizeObserver(() => {
      const { offsetWidth: width, offsetHeight: height } = element;
      setSize((old) => (old.width === width && old.height === height ? old : { width, height }));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [size, measure] as const;
}

const TURN_MIN = 90;

/** The height kept for a turn. It never goes down before the next one: the cards stay still. */
function useTurnHeight(id?: string) {
  const [turn, setTurn] = useState({ id, high: TURN_MIN });
  const measure = useCallback((element: HTMLElement | null) => {
    if (!element) return;
    const observer = new ResizeObserver(() => {
      const high = element.offsetHeight;
      setTurn((old) => (old.id !== id ? { id, high } : high > old.high ? { id, high } : old));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [id]);
  return [turn.id === id ? turn.high : TURN_MIN, measure] as const;
}

const MOVE_MS = 280;

/**
 * The turn goes from one card to the other: on a computer the yellow part fades out of
 * one and into the next, and the cards that make room slide. On a phone the card of who
 * plays comes forward. `size` changes with the screen: then nothing slides.
 */
function useCardMoves(at: Layout | null, talking: FramePlayer | undefined, size: string) {
  const panel = useRef<HTMLElement>(null);
  const leaving = useRef<HTMLSpanElement>(null);
  const before = useRef<{ at: Layout; id?: string; seat: number; active?: boolean; high: number; size: string } | null>(null);

  useLayoutEffect(() => {
    const old = before.current;
    const turn = panel.current;
    const seat = talking?.seat ?? -1;
    before.current = at && turn && { at, id: talking?.id, seat, active: talking?.active, high: at.kind === "desk" ? turn.offsetHeight : 0, size };
    if (!old || !at || !turn || old.size !== size) return;

    const cardOf = (index: number) => turn.parentElement!.querySelector(`[data-joueur="${LUDO_PALETTE[index]}"]`);
    const shift = (index: number) => ({
      x: (old.at.seats[index]?.x ?? 0) - (at.seats[index]?.x ?? 0),
      y: (old.at.seats[index]?.y ?? 0) - (at.seats[index]?.y ?? 0),
    });
    const passes = old.id !== talking?.id;
    const desk = at.kind === "desk";

    at.seats.forEach((_, index) => {
      const { x, y } = shift(index);
      const card = (x || y) && cardOf(index);
      if (!card) return;
      // It may still be sliding.
      const { e, f } = new DOMMatrix(getComputedStyle(card).transform);
      const slide = [{ transform: `translate(${x + e}px, ${y + f}px)` }, { transform: "none" }];
      animate(card, slide, MOVE_MS);
      if (desk && index === seat) animate(turn, slide, MOVE_MS);
    });
    if (!passes) return;

    if (!desk) {
      if (talking?.active) animate(cardOf(seat), [{ scale: 0.92, opacity: 0.5 }, { scale: 1, opacity: 1 }], MOVE_MS);
      return;
    }
    if (talking) animate(turn, [{ opacity: 0 }, { opacity: 1 }], MOVE_MS);
    if (!old.active || !leaving.current) return;
    const { x, y } = shift(old.seat);
    const from = old.at.panel;
    leaving.current.style.cssText = `left:${from.x}px;top:${from.y}px;width:${from.w}px;height:${old.high}px`;
    animate(
      leaving.current,
      [
        { opacity: 1, transform: "none" },
        { opacity: 0, transform: `translate(${-x}px, ${-y}px)` },
      ],
      MOVE_MS,
    );
  });
  return { panel, leaving };
}

/** On a narrow phone, what is used the least goes behind one button. */
function foldSpare(actions: FrameAction[]): FrameAction[] {
  const spare = actions.filter((action) => action.spare);
  if (spare.length < 2) return actions;
  return [
    ...actions.filter((action) => !action.spare),
    {
      label: "Plus",
      icon: Ellipsis,
      panel: (
        <div className="grid gap-2">
          {spare.map(({ label, onClick }) => (
            <PanelButton key={label} wide onClick={() => onClick?.()}>
              {label}
            </PanelButton>
          ))}
        </div>
      ),
    },
  ];
}

/**
 * The screen around the Ludo board, given to `LocalFrame` and `OnlineFrame` in the
 * place of `GameFrame`. Everyone sits next to their base, above their own cell; the
 * turn is always played in the same place. `layoutOf` decides of every place.
 */
export function LudoFrame({
  title,
  players,
  freeSeats = 0,
  seats = players.length + freeSeats,
  actions,
  pot,
  announcement,
  bottom,
  bar,
  left,
  right,
  onQuit,
  children,
}: GameFrameProps) {
  const [{ width, height }, measure] = useSize();
  const [{ height: under }, measureBottom] = useSize();
  const [opened, setOpened] = useState<string | null>(null);

  const playerCount = Math.min(MAX_PLAYER_COUNT, Math.max(2, seats));
  const own = players.find(({ near }) => near);
  const talking = players.find(({ turn }) => turn);
  const leftCount = bar ? 3 : 1;
  const [turnHigh, measureTurn] = useTurnHeight(talking?.id);
  const buttons = (leftCount + actions.length) * 50 > width - 6 ? foldSpare(actions) : actions;
  const at =
    width > 0 && height > 0
      ? layoutOf({
          width,
          height,
          playerCount,
          turns: turnsFor(own?.seat, playerCount),
          jail: players.some(({ jail }) => jail),
          left: leftCount,
          right: buttons.length,
          pot: Boolean(pot),
          bottom: bottom ? under : 0,
          turn: Boolean(talking),
          speaker: talking?.seat,
          turnHigh,
          bar: Boolean(bar),
        })
      : null;

  const desk = at?.kind === "desk";
  const { panel, leaving } = useCardMoves(at, talking, `${width} ${height} ${playerCount}`);
  const sitting = at?.seats.map((_, seat) => players.find((player) => player.seat === seat)) ?? [];
  const free = (at?.seats ?? []).filter((_, seat) => !sitting[seat]).slice(0, freeSeats);
  const choosing = players.some(({ jail }) => jail?.choice);
  const shown = players.find(({ id }) => id === opened);

  const quit = (
    <button
      type="button"
      aria-label="Quitter"
      title="Quitter"
      onClick={(event) => {
        giveKeysBack(event);
        onQuit();
      }}
    >
      <ChevronLeft aria-hidden strokeWidth={2.4} className="size-6" />
      {desk && "Quitter"}
    </button>
  );
  const others = buttons.map((action) => (
    <span key={action.label} className={action.alert ? styles.alerte : "contents"}>
      <ActionButton action={{ ...action, alert: false }} />
    </span>
  ));

  return (
    <main lang="fr" className={cn(ARCADE_FONTS, styles.jeu)} ref={keepDoubleClicks}>
      <h1 className="sr-only">{title}</h1>
      <div className={styles.milieu}>
        {left}
        <div
          ref={measure}
          data-sorte={at?.kind}
          className={styles.zone}
          style={
            at
              ? ({
                  "--u": `${at.u}px`,
                  "--l": at.wood.w,
                  "--h": at.wood.h,
                  "--cx": at.wood.cx,
                  "--cy": at.wood.cy,
                  "--pion": at.wood.pawn,
                  "--x0": `${at.board.x}px`,
                  "--y0": `${at.board.y}px`,
                  "--bouton": `${at.button}px`,
                } as CSSProperties)
              : undefined
          }
        >
          {at && (
            <>
              <header style={inPixels(at.buttons[0])} className={styles.haut}>
                {quit}
                {!desk && <FoldedBar value>{bar}</FoldedBar>}
                {!at.buttons[1] && others}
              </header>
              {at.buttons[1] && (
                <div style={inPixels(at.buttons[1])} className={cn(styles.haut, styles.droite)}>
                  {others}
                </div>
              )}
              {at.bar && (
                <div style={inPixels(at.bar)} className={styles.voix}>
                  <div>{bar}</div>
                </div>
              )}
              {at.pot && (
                <div style={inPixels(at.pot)} className={styles.cagnotte}>
                  {pot}
                </div>
              )}

              {sitting.map(
                (player, seat) =>
                  player && (
                    <PlayerCard
                      key={player.id}
                      player={player}
                      at={at.seats[seat]}
                      seat={seat}
                      calm={choosing && !player.jail?.choice && !player.active}
                      onOpen={() => setOpened(player.id)}
                    />
                  ),
              )}
              {free.map((seat) => (
                <p key={seat.place} style={inPixels(seat)} className={styles.libre}>
                  Place libre
                </p>
              ))}

              {children}

              <span ref={leaving} aria-hidden className={styles.sortie} />
              <section
                ref={panel}
                aria-label="Le tour"
                // On a computer the card is as high as what it says; the layout keeps the place for more.
                style={{
                  ...inPixels(at.panel),
                  ...(desk && { height: "auto", maxHeight: at.panel.h }),
                  paddingTop: desk && talking ? turnTop(at.seats[talking.seat!], talking) : 0,
                }}
                data-sens={at.panel.way}
                data-actif={talking?.active || undefined}
                data-bref={at.panel.low || undefined}
                className={cn(styles.panneau, !talking && (desk || !bottom) && styles.rien)}
              >
                {talking && (
                  <div ref={measureTurn} className={styles.cadran}>
                    <div className={styles.coup}>
                      {desk && talking.die}
                      {talking.turn}
                    </div>
                  </div>
                )}
                {bottom && !desk && (
                  <div ref={measureBottom} className={styles.bas}>
                    {bottom}
                  </div>
                )}
              </section>
              {desk && bottom && (
                <div style={at.foot ? { ...inPixels(at.foot), height: "auto" } : undefined} className={styles.pied}>
                  <div ref={measureBottom} className={styles.bas}>
                    {bottom}
                  </div>
                </div>
              )}

              <div
                role="status"
                style={inPixels(at.news)}
                data-sorte={at.kind}
                className={styles.annonces}
              >
                {announcement}
              </div>
            </>
          )}
        </div>
        {right}
      </div>
      <p role="status" className="sr-only">
        {spoken(talking?.message)}
      </p>
      {shown && (
        <PlayerWindow player={shown} count={players.length} onClose={() => setOpened(null)} />
      )}
      <EffectsCanvas />
    </main>
  );
}

const HURRY_SECONDS = 10;

const plural = (count: number, word: string) => `${count} ${word}${count > 1 ? "s" : ""}`;

/** « 2 à toi, 1 à Kevin », by owner. */
function byOwner(prisoners: NonNullable<FramePlayer["jail"]>["prisoners"]) {
  const owners = Map.groupBy(prisoners, ({ seat }) => seat);
  return [...owners].map(([seat, pawns]) => ({ seat, count: pawns.length, name: pawns[0].name, mine: pawns[0].mine }));
}

function sentence(player: FramePlayer): string {
  const { score, jail } = player;
  return [
    `${player.name}${player.active ? ", à son tour" : ""}`,
    score && `${ordinal(score.rank)}, ${score.percent} %`,
    score && `${plural(score.home, "pion")} ${score.home > 1 ? "arrivés" : "arrivé"} sur ${PIECES_PER_PLAYER}`,
    player.away && "Sa place est gardée",
    jail &&
      (jail.prisoners.length > 0
        ? `Cachot : ${byOwner(jail.prisoners).map(({ count, name, mine }) => (mine ? `${count} à toi` : `${count} de ${name}`)).join(", ")}`
        : "Cachot vide"),
    jail?.choice && `Choix ${jail.choice.number} : récupérer ton pion`,
  ]
    .filter(Boolean)
    .join(". ");
}

/** Where the turn begins in the card of a computer: under the cell, when there is one. */
const turnTop = (seat: Seat, { jail }: FramePlayer) =>
  seat.shape !== "side" && seat.room && jail && jail.prisoners.length > 0 ? seat.full : seat.h;

/** Their camera or picture in the ring of the time, with their pawn on it. */
function PlayerFace({ player, seat, size, children }: { player: FramePlayer; seat: number; size: number; children?: ReactNode }) {
  return (
    <span style={{ width: size, height: size, "--visage": `${size}px` } as CSSProperties} className={styles.visage}>
      <Portrait
        player={player}
        piece={pawnImage(LUDO_PALETTE[seat])}
        seconds={player.secondsTotal ?? 30}
        hurrySeconds={HURRY_SECONDS}
        ring
      />
      {children}
    </span>
  );
}

/** A player above their cell: one thing, and the whole of it is the button. */
function PlayerCard({
  player,
  at,
  seat,
  calm,
  onOpen,
}: {
  player: FramePlayer;
  at: Seat;
  seat: number;
  /** A cell must be chosen, and it is not this one. */
  calm: boolean;
  onOpen: () => void;
}) {
  const { score, jail, active, away } = player;
  const choice = jail?.choice;
  const held = at.room !== null && jail !== undefined && jail.prisoners.length > 0;
  const beside = at.shape === "side";
  const roomy = !at.die && !beside;
  const timed = active && player.secondsLeft != null;
  const way = score && !away && (
    <span className={styles.chemin}>
      {score.paths.map((path, index) => (
        <i key={index} data-plein={path >= 1 || undefined}>
          <u style={{ transform: `scaleX(${path})` }} />
        </i>
      ))}
    </span>
  );
  const details = away
    ? at.shape === "tall" || at.w < 200
      ? "Place gardée"
      : "Sa place est gardée"
    : score
      ? at.line || (beside && at.w > 200)
        ? score.percent > 0
          ? `${ordinal(score.rank)}, ${score.percent} %`
          : "Au départ"
        : null
      : at.h >= at.face + 12 && player.info;

  return (
    <button
      type="button"
      data-joueur={LUDO_PALETTE[seat]}
      aria-current={active || undefined}
      aria-label={sentence(player)}
      title={player.name}
      onClick={(event) => {
        giveKeysBack(event);
        playSound("buttonClick");
        if (choice) choice.play();
        else onOpen();
      }}
      style={
        {
          ...inPixels({ ...at, h: held ? at.full : at.h }),
          "--teinte": `var(--camp-${LUDO_PALETTE[seat]})`,
          "--de": `${at.die?.size ?? 60}px`,
          "--sur": `${DIE_OVER}px`,
        } as CSSProperties
      }
      data-forme={at.shape}
      className={cn(
        styles.joueur,
        active && styles.tour,
        away && styles.absent,
        calm && styles.calme,
        choice && styles.touchable,
        at.face < 28 && styles.mini,
      )}
    >
      <span
        style={{ width: held && beside ? at.w - at.room!.w : at.w, height: at.h }}
        className={styles.carton}
      >
        <PlayerFace player={player} seat={seat} size={at.face}>
          {player.die
            ? at.die && !at.die.after && player.die
            : player.bot &&
              at.die && (
                <span className={cn(styles.badge, styles.robot)}>
                  <Bot aria-hidden strokeWidth={2.4} />
                </span>
              )}
        </PlayerFace>
        <span className={styles.nom}>
          <b>{player.name}</b>
          {details && (
            <small>
              {details}
              {roomy && score && player.info && <> · {player.info}</>}
            </small>
          )}
          {at.shape !== "full" && way}
        </span>
        {at.shape === "full" && way}
        {at.die?.after && player.die}
      </span>
      {timed && (
        <span className={cn(styles.chrono, player.secondsLeft! <= HURRY_SECONDS && styles.presse)}>
          <TurnClock seconds={player.secondsLeft!} mine={player.me} />
        </span>
      )}
      {held && <Cell seat={seat} room={at.room!} jail={jail} />}
      {jail && !at.room && <PassingCell seat={seat} w={at.w} h={at.h} />}
      {choice && (
        <>
          <span className={styles.cadre} />
          <b className={styles.choisi}>{choice.number}</b>
        </>
      )}
    </button>
  );
}

/** All that the card does not show. Touched on yourself, it also says who keeps your pawns. */
function PlayerWindow({ player, count, onClose }: { player: FramePlayer; count: number; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { score, jail, seat = 0 } = player;
  const color = LUDO_PALETTE[seat];

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  const about = [
    `Pions ${COLOR_PLURALS[color]}`,
    typeof player.info === "string" &&
      player.bot &&
      (player.info.startsWith("Ordinateur") ? player.info.toLowerCase() : `niveau ${player.info.toLowerCase()}`),
    player.away && "sa place est gardée",
  ].filter(Boolean);

  return (
    <dialog
      ref={dialog}
      aria-label={player.name}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => event.target === event.currentTarget && onClose()}
      style={{ "--teinte": `var(--camp-${color})` } as CSSProperties}
      className={styles.fiche}
    >
      <div className={styles.feuille}>
        <button type="button" aria-label="Fermer" onClick={onClose} className={styles.fermer}>
          <X aria-hidden strokeWidth={2.6} className="size-6" />
        </button>
        <div className={styles.entete}>
          <PlayerFace player={player} seat={seat} size={56} />
          <p>
            <strong>{player.name}</strong>
            <small>{about.join(", ")}</small>
          </p>
        </div>
        {score && (
          <>
            <p className={styles.ligne}>
              <span>
                <b>{ordinal(score.rank)}</b> sur {count}
              </span>
              <span>
                <b>{score.percent} %</b> du chemin
              </span>
            </p>
            <div className={styles.ligne}>
              <span>
                Arrivés : <b>{score.home}</b> sur {PIECES_PER_PLAYER}
              </span>
              <span aria-hidden className={styles.ronds}>
                {score.paths.map((_, index) => (
                  <i key={index}>{index < score.home && <PawnImage color={color} />}</i>
                ))}
              </span>
            </div>
          </>
        )}
        {jail && (
          <div className={styles.detail}>
            <strong>
              {jail.prisoners.length > 0
                ? `${jail.prisoners.length} dans ${player.near ? "ton" : "son"} cachot`
                : `${player.near ? "Ton" : "Son"} cachot est vide`}
            </strong>
            {jail.prisoners.length > 0 && (
              <ul>
                {byOwner(jail.prisoners).map((owner) => (
                  <li key={owner.seat}>
                    <PawnImage color={LUDO_PALETTE[owner.seat]} />
                    <b>{owner.count}</b> <span>{owner.mine ? "à toi" : owner.name}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {jail && jail.kept.length > 0 && (
          <div className={styles.detail}>
            <strong>{player.near ? "Tes" : "Ses"} pions enfermés</strong>
            <ul>
              {jail.kept.map(({ name, count: pawns }) => (
                <li key={name}>
                  <PawnImage color={color} />
                  <b>{pawns}</b> <span>chez {name}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </dialog>
  );
}
