"use client";

import type { ReactNode } from "react";

import { Choices } from "@/components/choices";
import { CardButton, FrameCard } from "@/components/game-frame/frame-card";
import { isPaid, money } from "@/lib/games/paid";
import { splitText } from "@/lib/games/stake";
import type { Talk } from "@/lib/realtime/talk";
import {
  LUDO_TURN_DURATION_OPTIONS,
  type LobbySnapshot,
} from "@/lib/realtime/types";

import { TalkSwitches } from "./talk-switches";

/**
 * The settings of the table. Values are read from the server snapshot: they
 * go back by themselves when the server refuses one.
 */
export function SettingsCard({
  lobby,
  editable,
  onUpdate,
  onTalk,
  onClose,
  children,
}: {
  onTalk: (name: Talk, open: boolean) => void;
  lobby: LobbySnapshot;
  /** The host only; everyone else reads. */
  editable: boolean;
  onUpdate: (settings: {
    targetPlayers?: number;
    turnDurationMs?: number;
  }) => void;
  onClose: () => void;
  /** The rules of the game, when the table chooses them. */
  children?: ReactNode;
}) {
  const { targetPlayers, turnDurationMs, stake } = lobby;
  const paid = isPaid(stake) ? stake : null;
  const counts = Array.from(
    { length: lobby.maxPlayers - lobby.minPlayers + 1 },
    (_, index) => ({ value: lobby.minPlayers + index }),
  );

  return (
    <FrameCard
      title="Réglages"
      onClose={onClose}
      actions={
        <CardButton main onClick={onClose}>
          D’accord
        </CardButton>
      }
    >
      <p>
        {editable
          ? "Tu peux les changer jusqu’au départ."
          : "Seul l’hôte peut les changer."}
      </p>
      <div className="mt-5 flex flex-col gap-5 text-left text-[#14102b]">
        {counts.length > 1 && (
          <Choices
            label="Joueurs"
            values={counts}
            value={targetPlayers}
            // The pot was announced for this many players.
            disabled={!editable || paid !== null}
            onChange={(value) => onUpdate({ targetPlayers: Number(value) })}
          />
        )}
        {lobby.gameId === "ludo" && (
          <Choices
            label="Temps pour jouer"
            note={
              turnDurationMs === 0
                ? "Chacun prend le temps qu’il veut."
                : "Quand le temps est fini, c’est au suivant."
            }
            values={LUDO_TURN_DURATION_OPTIONS}
            value={turnDurationMs}
            disabled={!editable}
            onChange={(value) =>
              onUpdate({ turnDurationMs: Number(value) })
            }
          />
        )}
        {children}
        <TalkSwitches lobby={lobby} editable={editable} onChange={onTalk} />
        {paid && (
          <div>
            <p className="mb-1 font-semibold">Prix d’entrée</p>
            <p>
              {money(paid.amount)} par joueur. {splitText(paid.split)}.
            </p>
            {editable && (
              <p className="mt-1 text-sm text-[#6b6380]">
                Il ne change plus. Pour un autre prix, ferme la table et ouvre-en une autre.
              </p>
            )}
          </div>
        )}
      </div>
    </FrameCard>
  );
}
