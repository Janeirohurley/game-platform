import Link from "next/link";

import { BUTTON, BUTTON_YELLOW } from "@/components/arcade-styles";
import { PieceIcon } from "@/components/piece-icon";
import { CARD, FOCUS_CARD } from "@/components/profile/profile-shared";
import { BUTTON_MAUVE, LILITA } from "@/components/wallet/wallet-shared";
import type { Amount } from "@/lib/referral/view";
import { cn } from "cn";
import { ReferralTable, reward } from "./referral-shared";

/** What somebody sees after opening the link of a friend. */
export function InviteLanding({
  inviter,
  amount,
  signedIn,
}: {
  inviter: string;
  amount: Amount;
  /** A known player: the gift is not for them. */
  signedIn: boolean;
}) {
  const gift = !signedIn && amount !== 0;
  return (
    <div className="mx-auto w-full max-w-[1296px] px-3 pb-10 lg:grid lg:grid-cols-[1fr_minmax(400px,544px)] lg:gap-x-[clamp(24px,3vw,48px)] lg:px-6">
      <ReferralTable
        left={inviter}
        right="Toi"
        waiting
        className="-mx-[17px] mt-7 lg:row-start-2 lg:-mx-0 lg:mt-[122px] lg:mr-5 lg:-ml-[34px]"
      />
      <header className="max-lg:text-center lg:col-span-2 lg:row-start-1 lg:pt-[52px]">
        <h1
          className={cn(
            LILITA,
            "mx-auto mt-[17px] max-w-[17rem] text-[36px] leading-[38px] wrap-anywhere lg:mt-0 lg:max-w-none lg:text-[clamp(52px,5.14vw,74px)] lg:leading-[84px]",
          )}
        >
          {inviter} t’invite à&nbsp;jouer
        </h1>
        <p className="mx-auto mt-3 max-w-[18rem] text-base leading-[22px] font-medium text-[#d6cff0] lg:mt-2 lg:max-w-none lg:text-[21px] lg:leading-8">
          Ludo, Dames, Échecs, Tetris et Rally, dans ton navigateur, gratuitement.
        </p>
      </header>

      <div className="mt-6 lg:row-start-2 lg:mt-[53px]">
        <section className={cn(CARD, "pt-[18px] pb-[22px] lg:px-9 lg:pt-9 lg:pb-[30px]")}>
          {gift && (
            <div className="mb-[14px] flex items-center gap-[17px] border-b-[1.5px] border-[#ece7f7] pb-[14px] lg:mb-[22px] lg:gap-[19px] lg:pb-[23px]">
              <PieceIcon name="cadeau" className="ml-0.5 size-[31px] text-[#b87c00] lg:-ml-1 lg:size-[43px]" />
              <p>
                <span className="block text-[15px] leading-5 font-semibold text-[#6b6380] lg:text-[18px] lg:leading-6">
                  Ton cadeau de bienvenue
                </span>
                <span className={cn(LILITA, "block text-[26px] leading-[30px] lg:text-[36px] lg:leading-8")}>
                  {reward(amount)}
                </span>
              </p>
            </div>
          )}
          <p className={cn("text-[15px] leading-[22px] font-medium lg:text-[18.5px] lg:leading-[26px]", !signedIn && "max-w-[17.5rem] lg:max-w-[26rem]")}>
            {signedIn ? (
              "Ce cadeau est pour les nouveaux joueurs. Toi, tu as déjà un compte : va jouer !"
            ) : gift ? (
              <>
                Crée ton compte, puis finis 3 parties en&nbsp;ligne{" "}
                <span className="max-lg:hidden">contre 3 joueurs différents </span>
                pour le recevoir. Il sert à jouer, il ne se retire pas.
              </>
            ) : (
              "Crée ton compte, et joue avec tes amis."
            )}
          </p>
          <div className="mt-[18px] flex flex-col gap-[14px] lg:mt-[30px] lg:gap-[22px]">
            {!signedIn && (
              <Link
                href="/sign-up"
                className={cn(
                  BUTTON,
                  BUTTON_YELLOW,
                  FOCUS_CARD,
                  "h-14 text-[24px] shadow-[0_5px_0_#b87c00] lg:h-[66px] lg:text-[29px] lg:shadow-[0_6px_0_#b87c00]",
                )}
              >
                Créer mon compte
              </Link>
            )}
            <Link
              href="/games"
              className={cn(BUTTON_MAUVE, FOCUS_CARD, "h-[50px] text-[17px] lg:h-[58px] lg:text-[18px]")}
            >
              {signedIn ? "Voir les jeux" : "Voir les jeux d’abord"}
            </Link>
          </div>
        </section>
        {!signedIn && (
          <p className="mt-[25px] text-center text-[14.5px] leading-[22px] font-medium text-[#d6cff0] lg:mt-[30px] lg:text-[16.5px] xl:-mx-6">
            Déjà un compte ?{" "}
            <Link href="/sign-in" className="rounded underline-offset-4 outline-white hover:underline focus-visible:outline-3">
              Connecte-toi<span className="lg:hidden"> pour jouer</span>
            </Link>
            .{" "}
            {gift && <span className="max-lg:block">Le cadeau est pour les nouveaux joueurs.</span>}
          </p>
        )}
      </div>
    </div>
  );
}
