"use client";

import type { CSSProperties } from "react";

import type { FramePlayer, GameFrameProps } from "@/components/game-frame/game-frame";
import { TurnClock } from "@/components/game-frame/mood";
import { Portrait, spoken, WoodenFrame } from "@/components/game-frame/wooden-frame";
import { ordinal } from "@/lib/games/stake";
import { cn } from "cn";

import {
  HEX_MIN_PLAYER_COUNT,
  LUDO_PALETTE,
  MAX_PLAYER_COUNT,
  OCTO_MIN_PLAYER_COUNT,
  PIECES_PER_PLAYER,
} from "../data/track";
import { pawnImage } from "../labels";
import { cornersOf, placesOf, turnsFor } from "../pieces";
import styles from "./ludo.module.css";
import { PawnImage } from "./wooden-board";

const HURRY_SECONDS = 10;

const at = (place: string) =>
  ({
    "--place": place,
    "--pose": place[0] === "h" ? "start" : place[0] === "b" ? "end" : "center",
  }) as CSSProperties;

/**
 * The screen around the Ludo board, given to `LocalFrame` and `OnlineFrame`
 * in the place of `GameFrame`. Everyone sits next to their base, the reader at
 * the bottom right.
 */
export function LudoFrame({
  players,
  freeSeats = 0,
  seats = players.length + freeSeats,
  announcement,
  children,
  ...frame
}: GameFrameProps) {
  const size = Math.min(MAX_PLAYER_COUNT, Math.max(2, seats));
  const large = size >= HEX_MIN_PLAYER_COUNT;
  const own = players.find(({ near }) => near);
  const places = placesOf(size, turnsFor(own?.seat, size));
  const sitting = places.map((_, seat) => players.find((player) => player.seat === seat));
  const free = places.filter((_, seat) => !sitting[seat]).slice(0, freeSeats);
  const talking = players.find(({ turn }) => turn);

  // Beside the board, news go where nobody has anything to press.
  const octo = size >= OCTO_MIN_PLAYER_COUNT;
  const quiet =
    cornersOf(size).find((place) => !places.includes(place)) ??
    // With many seats to fill, the last one: the requests keep their place.
    free.at(octo ? -1 : 0) ??
    places.findLast((_, seat) => !sitting[seat]?.turn && !sitting[seat]?.near) ??
    places[1];

  return (
    <WoodenFrame {...frame} status={spoken(talking?.message)} className={styles.jeu}>
      <div
        className={cn(
          styles.table,
          large && styles.grande,
          octo && styles.huit,
          !talking && styles.attente,
        )}
      >
        {sitting.map(
          (player, seat) =>
            player && (
              <PlayerCard key={player.id} player={player} seat={seat} place={places[seat]} />
            ),
        )}
        {free.map((place) => (
          <p key={place} style={at(place)} data-bas={place[0] === "b" || undefined} className={cn(styles.joueur, styles.libre)}>
            Place libre
          </p>
        ))}
        <div className={styles.centre}>{children}</div>
        {talking && <div className={cn(styles.action, styles.sous)}>{talking.turn}</div>}
        <div role="status" style={at(quiet)} className={styles.annonces}>
          {announcement}
        </div>
      </div>
    </WoodenFrame>
  );
}

function PlayerCard({
  player,
  seat,
  place,
}: {
  player: FramePlayer;
  seat: number;
  place: string;
}) {
  const { active, secondsLeft, secondsTotal = 30, score } = player;
  const timed = active && secondsLeft != null;
  const color = LUDO_PALETTE[seat];

  return (
    <section
      aria-label={player.name}
      aria-current={active || undefined}
      style={at(place)}
      data-joueur={color}
      data-bas={place[0] === "b" || undefined}
      className={cn(
        styles.joueur,
        active && styles.tour,
        timed && secondsLeft <= HURRY_SECONDS && styles.presse,
        player.away && styles.parti,
      )}
    >
      <div className={styles.qui}>
        <Portrait
          player={player}
          piece={pawnImage(color)}
          seconds={secondsTotal}
          hurrySeconds={HURRY_SECONDS}
          ring
        />
        <span className={styles.nom}>
          <b title={typeof player.info === "string" ? `${player.name}, ${player.info}` : player.name}>{player.name}</b>
          <small>
            {player.away ? (
              "Sa place est gardée"
            ) : (
              <>
                {score &&
                  (score.percent > 0
                    ? `${ordinal(score.rank)}, ${score.percent} %`
                    : "Au départ")}
                {player.info && (
                  <span className={cn(score && styles.niveau)}>
                    {score && " · "}
                    {player.info}
                  </span>
                )}
              </>
            )}
          </small>
        </span>
        {timed && (
          <TurnClock seconds={secondsLeft} mine={player.me} className={styles.chrono} />
        )}
      </div>
      {score && (
        <div className={styles.suivi}>
          <span className={styles.avance}>
            <i style={{ width: `${score.percent}%` }} />
          </span>
          <span
            role="img"
            aria-label={`${score.home} ${score.home > 1 ? "pions arrivés" : "pion arrivé"} sur ${PIECES_PER_PLAYER}`}
            className={styles.arrives}
          >
            {Array.from({ length: PIECES_PER_PLAYER }, (_, index) => (
              <i
                key={index}
                data-plein={index < score.home || undefined}
                className={cn(index < score.home && styles.plein)}
              >
                {index < score.home && <PawnImage color={color} />}
              </i>
            ))}
          </span>
        </div>
      )}
      {player.turn && <div className={styles.action}>{player.turn}</div>}
    </section>
  );
}
