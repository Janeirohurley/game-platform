"use client";

import { Choices } from "@/components/choices";
import { StakePicker, TokenBalance, useTokens } from "@/components/stakes";
import { CardButton, FrameCard } from "@/components/game-frame/frame-card";
import { splitText, tokens, type Stake } from "@/lib/games/stake";
import {
  LUDO_TURN_DURATION_OPTIONS,
  type LobbySnapshot,
} from "@/lib/realtime/types";

/**
 * The settings of the table. Values are read from the server snapshot: they
 * go back by themselves when the server refuses one.
 */
export function SettingsCard({
  lobby,
  editable,
  onUpdate,
  onClose,
}: {
  lobby: LobbySnapshot;
  /** The host only; everyone else reads. */
  editable: boolean;
  onUpdate: (settings: {
    targetPlayers?: number;
    turnDurationMs?: number;
    stake?: Stake;
  }) => void;
  onClose: () => void;
}) {
  const { targetPlayers, turnDurationMs, stake } = lobby;
  const wallet = useTokens();
  // The others said yes to this stake: the server no longer changes it.
  const stakeFrozen =
    lobby.players.length > 1 || lobby.pendingPlayerRequests.length > 0;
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
            disabled={!editable}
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
        {editable && !stakeFrozen ? (
          <StakePicker
            key={targetPlayers}
            stake={stake}
            players={targetPlayers}
            onChange={(next) => onUpdate({ stake: next })}
          />
        ) : (
          <div>
            <p className="mb-1 font-semibold">Mise de chaque joueur</p>
            <p>
              {stake.amount > 0
                ? `${tokens(stake.amount)}. ${splitText(stake.split)}.`
                : "Aucune."}
            </p>
            {editable && (
              <p className="mt-1 text-sm text-[#6b6380]">
                Elle ne change plus : un autre joueur a déjà dit oui.
              </p>
            )}
          </div>
        )}
        {stake.amount > 0 && (
          <TokenBalance wallet={wallet} needed={stake.amount} />
        )}
      </div>
    </FrameCard>
  );
}
