"use client";

import { TokenBalance, useTokens } from "@/components/stakes";
import { CardButton, FrameCard } from "@/components/game-frame/frame-card";
import { splitText, tokens, type Stake } from "@/lib/games/stake";

/**
 * Before asking for a seat that commits to something: a stake to pay, or the
 * position of a player who left a running match.
 */
export function AskCard({
  running,
  stake,
  onAsk,
  onClose,
}: {
  running: boolean;
  stake: Stake;
  onAsk: () => void;
  onClose: () => void;
}) {
  const wallet = useTokens();
  const staked = stake.amount > 0;
  const short = staked && (wallet.balance ?? 0) < stake.amount;

  return (
    <FrameCard
      title={running ? "Reprendre une place ?" : "On joue avec une mise"}
      onClose={onClose}
      actions={
        <>
          <CardButton main disabled={short} onClick={onAsk}>
            {running ? "Demander la place" : "D’accord, je joue"}
          </CardButton>
          <CardButton onClick={onClose}>
            {running ? "Non merci" : "Regarder seulement"}
          </CardButton>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {running && (
          <p>
            La partie est déjà commencée. Tu continues à la place d’un joueur
            parti, avec ses pions là où ils sont. Tu risques de perdre, et le
            résultat compte pour toi.
          </p>
        )}
        {staked && (
          <>
            <p className="rounded-2xl bg-[#efeaf8] p-3 text-[#14102b]">
              <strong className="block text-xl">
                {tokens(stake.amount)} par joueur
              </strong>
              {splitText(stake.split)}
            </p>
            <p>
              Ta mise est prise {running ? "dès que tu t’assois" : "au départ"}.
              Si tu quittes en route, tu la perds.
            </p>
            <TokenBalance wallet={wallet} needed={stake.amount} />
          </>
        )}
      </div>
    </FrameCard>
  );
}
