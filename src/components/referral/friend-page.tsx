import Link from "next/link";

import { BUTTON, BUTTON_YELLOW, FOCUS } from "@/components/arcade-styles";
import { PieceIcon } from "@/components/piece-icon";
import { CARD, plural } from "@/components/profile/profile-shared";
import { LILITA } from "@/components/wallet/wallet-shared";
import { MATCHES_NEEDED, type Refusal } from "@/lib/referral/rules";
import type { FriendView } from "@/lib/referral/view";
import { cn } from "cn";
import { ReferralPath } from "./referral-path";
import { ReferralTable, reward } from "./referral-shared";

const REASONS: Record<Refusal, string> = {
  left: "Tu as quitté cette partie avant la fin.",
  alone: "Il n’y avait pas d’autre joueur.",
  "same-player": "Tu as déjà joué contre ce joueur.",
  inviter: "Cette partie était contre ton parrain.",
  invited: "Ce joueur a le même parrain que toi.",
  bot: "Cette partie était contre un robot.",
  guest: "Ce joueur n’a pas de compte.",
  banned: "Le compte de ce joueur est fermé.",
};

/** The way of an invited player to their gift. */
export function FriendPage({ view }: { view: FriendView }) {
  const left = MATCHES_NEEDED - view.counted.length;
  const won = view.state === "paid";
  const gift = view.amount !== 0;

  const [title, wide, short] = won
    ? ["C’est gagné", "Tu as fini tes 3 parties.", "Tu as fini tes 3 parties."]
    : view.state === "none"
      ? ["Terminé", "Tu as fini tes 3 parties.", "Tu as fini tes 3 parties."]
    : view.state === "unpaid"
      ? ["Terminé", "Ton cadeau attend l’accord de l’administrateur.", "Ton cadeau attend l’administrateur."]
      : left === 0
        ? ["Confirme ton adresse", "Ouvre le mail que tu as reçu.", "Ouvre le mail que tu as reçu."]
        : [
            `Encore ${plural(left, "partie")}`,
            gift ? "et ton cadeau de bienvenue est à toi." : "et ton chemin est fini.",
            gift ? "et ton cadeau est à toi." : "et ton chemin est fini.",
          ];

  const heading = (className: string, sub: string, text: string) => (
    <header className={className}>
      <h1 className={cn(LILITA, "text-[27px] leading-8 lg:text-[64px] lg:leading-[72px]")}>{title}</h1>
      <p className={cn("text-[15px] leading-6 font-medium lg:mt-2 lg:text-[21px]", sub)}>{text}</p>
    </header>
  );

  return (
    <div className="mx-auto w-full max-w-[1296px] px-3 pb-12 lg:px-6">
      {heading("pt-[50px] max-lg:hidden", "text-[#d6cff0]", wide)}
      <div className="lg:mt-[19px] lg:grid lg:grid-cols-[1fr_minmax(440px,584px)]">
        <ReferralTable
          left="Toi"
          right={view.inviter}
          className="-mx-[17px] mt-12 lg:mt-[88px] lg:mr-0 lg:-ml-[46px] lg:self-start"
        />
        <div className="mt-9 lg:mt-3.5">
          <section className={cn(CARD, "pt-[17px] pb-[18px] lg:px-11 lg:pt-[50px] lg:pb-[26px]")}>
            {heading("lg:hidden", "text-[#6b6380]", short)}
            <ReferralPath
              confirmed={view.confirmed}
              done={view.counted.length}
              won={won}
              pawn="jaune"
              className="mx-1 mt-5 lg:mx-0 lg:mt-0"
            />
            <ol className="mt-[23px] lg:mt-[33px]">
              {Array.from({ length: MATCHES_NEEDED }, (_, index) => {
                const opponent = view.counted[index];
                return (
                  <li
                    key={index}
                    className="flex h-[30px] items-center gap-2 text-[15px] lg:h-[42px] lg:gap-[13px] lg:text-[18.5px]"
                  >
                    {opponent ? (
                      <PieceIcon name="valide" className="ml-0.5 size-[22px] text-[#0a7540] lg:ml-0 lg:size-[25px]" />
                    ) : (
                      <span aria-hidden="true" className="mr-1 ml-1.5 size-[14px] shrink-0 rounded-full border-2 border-[#a59db9] lg:mr-[3px] lg:ml-[3px] lg:size-[19px] lg:border-3" />
                    )}
                    <span className="font-bold">Partie {index + 1}</span>
                    <span className="ml-auto truncate font-medium text-[#6b6380] lg:text-[17.5px]">
                      contre {opponent ?? "un autre joueur"}
                    </span>
                  </li>
                );
              })}
            </ol>
            {!won && view.refused.length > 0 && (
              <details className="mt-1 text-[14px] font-medium text-[#6b6380] lg:text-base">
                <summary className="w-fit cursor-pointer rounded py-1 underline underline-offset-2 outline-[#5b3fd0] focus-visible:outline-3">
                  {plural(view.refused.length, "partie")} qui ne {view.refused.length > 1 ? "comptent" : "compte"} pas
                </summary>
                <ul>
                  {view.refused.map(({ id, opponent, reason }) => (
                    <li key={id} className="py-1">
                      {opponent && <strong className="text-[#14102b]">{opponent} : </strong>}
                      {REASONS[reason]}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            {gift && (
              <p className="mt-1.5 flex min-h-11 items-center justify-between gap-4 rounded-[14px] bg-[#fff0bf] px-4 text-[14.5px] font-semibold text-[#6e4a00] lg:mt-[19px] lg:min-h-14 lg:rounded-[16px] lg:px-[22px] lg:text-[18px]">
                {won ? "Ajouté à ton solde" : "À la fin"}
                <strong className="text-[17px] text-[#14102b] lg:text-[22px]">
                  {reward(view.amount)}
                </strong>
              </p>
            )}
            <FindTable className="mt-5 max-lg:hidden" />
          </section>
          <FindTable className="mt-[26px] lg:hidden" />
          <p className="mt-[23px] text-center text-[14.5px] leading-6 font-medium text-[#d6cff0] lg:mt-[27px] lg:text-[17px]">
            Seules les parties en ligne finies comptent.
            {gift && " Les points offerts servent à jouer, ils ne se retirent pas."}
          </p>
        </div>
      </div>
    </div>
  );
}

function FindTable({ className }: { className: string }) {
  return (
    <Link
      href="/community"
      className={cn(
        BUTTON,
        BUTTON_YELLOW,
        FOCUS,
        "h-[58px] text-[25px] shadow-[0_5px_0_#b87c00] lg:h-[60px] lg:text-[27px] lg:outline-[#5b3fd0]",
        className,
      )}
    >
      Trouver une table
    </Link>
  );
}
