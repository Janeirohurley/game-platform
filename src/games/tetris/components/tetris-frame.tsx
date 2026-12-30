"use client";

import { Crown, MicOff } from "lucide-react";

import type { FramePlayer, GameFrameProps } from "@/components/game-frame/game-frame";
import { useDesk } from "@/components/game-frame/use-desk";
import { foldActions, VOICE, WoodenFrame } from "@/components/game-frame/wooden-frame";
import { Pawn } from "@/components/pawn";
import { cn } from "cn";

import styles from "./tetris.module.css";

const KEYS: [string[], string][] = [
  [["←", "→"], "Bouger"],
  [["↑"], "Tourner"],
  [["↓"], "Descendre"],
  [["Espace"], "Lâcher"],
  [["P"], "Pause"],
  [["S"], "Son"],
  [["R"], "Recommencer"],
];

/**
 * L'écran autour de la console, donné à `LocalFrame` et `OnlineFrame` à la
 * place de `GameFrame`. Au téléphone, la console prend toute la largeur ; en
 * ordinateur, les textes passent à côté d'elle.
 */
export function TetrisFrame({
  players,
  freeSeats = 0,
  announcement,
  pot,
  bottom,
  bar,
  actions,
  children,
  ...frame
}: GameFrameProps) {
  const desk = useDesk();
  const online = Boolean(bar);
  const me = players.find(({ near }) => near);
  const others = players.filter((player) => player !== me);
  const news = (
    <div role="status" className={styles.nouvelles}>
      {announcement}
    </div>
  );

  return (
    <WoodenFrame
      {...frame}
      actions={online && !desk ? foldActions(actions, 1) : actions}
      className={cn(styles.jeu, online && styles.enLigne)}
    >
      {bar && <div className={cn(VOICE, styles.voix)}>{bar}</div>}

      {online && (
        <div className={styles.rangee}>
          {!desk && pot && <div className={styles.pot}>{pot}</div>}
          <ul aria-label="Les autres joueurs" className={styles.adversaires}>
            {others.map((player) => (
              <Opponent key={player.id} player={player} />
            ))}
            {freeSeats > 0 && (
              <li className={cn(styles.adversaire, styles.libre)}>
                {freeSeats > 1 ? `${freeSeats} places libres` : "Place libre"}
              </li>
            )}
          </ul>
        </div>
      )}

      <div className={styles.corps}>
        {children}
        {!desk && bottom && <div className={styles.pied}>{bottom}</div>}
        {!desk && news}
      </div>

      {desk && (
        <aside className={cn(styles.cote, styles.coteToi)}>
          {pot && <div className={styles.pot}>{pot}</div>}
          {news}
          {me && (
            <div className={cn(styles.panneau, styles.moi)}>
              <Head player={me} />
              <span className="min-w-0">
                <b>{me.name}</b>
                <small>{me.info}</small>
              </span>
            </div>
          )}
          {bottom}
        </aside>
      )}
      {desk && !online && (
        <aside className={cn(styles.cote, styles.coteAide)}>
          <dl className={cn(styles.panneau, styles.touches)}>
            {KEYS.map(([keys, what]) => (
              <div key={what}>
                <dt>
                  {keys.map((key) => (
                    <kbd key={key}>{key}</kbd>
                  ))}
                </dt>
                <dd>{what}</dd>
              </div>
            ))}
          </dl>
        </aside>
      )}
    </WoodenFrame>
  );
}

/** Le plateau d'un autre joueur, en petit, avec sa place et ses points. */
function Opponent({ player }: { player: FramePlayer }) {
  const { onFollow, followed, video } = player;
  const Tag = onFollow ? "button" : "div";

  return (
    <li>
      <Tag
        {...(onFollow && {
          type: "button" as const,
          onClick: onFollow,
          "aria-pressed": followed,
        })}
        className={cn(
          styles.adversaire,
          followed && styles.suivi,
          player.away && styles.parti,
        )}
      >
        {onFollow && <span className="sr-only">Suivre</span>}
        <span className={styles.vue}>
          {player.board}
          {/* La caméra et le micro, quand la voix est ouverte. */}
          {video && <Head player={player} />}
        </span>
        <span className="min-w-0">
          <b title={player.name}>
            {player.host && !video && (
              <Crown aria-label="Hôte" strokeWidth={2.6} className={styles.couronne} />
            )}
            {player.name}
          </b>
          <small>{player.away ? "Déconnecté" : player.info}</small>
        </span>
      </Tag>
    </li>
  );
}

function Head({ player }: { player: FramePlayer }) {
  return (
    <span className={cn(styles.tete, player.speaking && styles.parle)}>
      <span>
        {player.video ?? player.face ?? <Pawn color={player.color} className="h-[78%]" />}
      </span>
      {player.host && (
        <Crown aria-label="Hôte" strokeWidth={2.6} className={styles.hote} />
      )}
      {player.micMuted && player.video && (
        <MicOff aria-label="Micro coupé" strokeWidth={2.6} className={styles.muet} />
      )}
    </span>
  );
}
