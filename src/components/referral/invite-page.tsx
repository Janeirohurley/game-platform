"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { toast } from "sonner";

import { BUTTON, BUTTON_YELLOW } from "@/components/arcade-styles";
import { Coin, ThreePiles } from "@/components/coins";
import { FrameCard } from "@/components/game-frame/frame-card";
import { PieceIcon } from "@/components/piece-icon";
import { CARD, Face, FOCUS_CARD, plural } from "@/components/profile/profile-shared";
import { BUTTON_MAUVE, LILITA, LINES } from "@/components/wallet/wallet-shared";
import { MATCHES_NEEDED } from "@/lib/referral/rules";
import type { GuestView, InviterView } from "@/lib/referral/view";
import { cn } from "cn";
import { pawnOf, ReferralPath } from "./referral-path";
import { ReferralTable, reward } from "./referral-shared";
import { copyText } from "@/lib/copy-text";

const STEPS = [
  ["Envoie ton lien", "À un ami qui n’a pas encore", "de compte Game Arena."],
  ["Il crée son compte", "Il doit confirmer", "son adresse mail."],
  [
    `Il finit ${MATCHES_NEEDED} parties`,
    `En ligne, contre ${MATCHES_NEEDED} joueurs différents.`,
    "Toi et tes autres invités ne comptez pas.",
  ],
];

function gainText(view: InviterView): string {
  if (view.inviterAmount === 0) return "Ton ami joue, et reçoit des points.";
  if (view.friendAmount === 0) return "Ton ami joue, et tu reçois des points.";
  return "Ton ami joue, et vous recevez des points.";
}

function guestLine(guest: GuestView): string {
  if (guest.received) return `${reward(guest.received)} pour toi`;
  if (guest.state === "unpaid" || guest.state === "none") return "Il a fini ses parties";
  if (!guest.confirmed) return "Adresse mail pas encore confirmée";
  if (guest.done === 0) return "Compte créé, aucune partie finie";
  return `Il lui reste ${plural(MATCHES_NEEDED - guest.done, "partie")}`;
}

const SEEN = "parrainage-vus";
const never = () => () => {};
const readSeen = () => {
  try {
    return localStorage.getItem(SEEN) ?? "";
  } catch {
    return "";
  }
};

/** « Kevin a fini ses 3 parties », shown once per friend on this browser. */
function NewReward({ guests, onShare }: { guests: GuestView[]; onShare: () => void }) {
  const stored = useSyncExternalStore(never, readSeen, () => null);
  const [closed, setClosed] = useState<string[]>([]);
  if (stored === null) return null;

  const seen = [...stored.split(","), ...closed];
  const guest = guests.find(
    ({ id, state, received }) => state === "paid" && received && !seen.includes(id),
  );
  if (!guest?.received) return null;

  const close = () => {
    try {
      localStorage.setItem(SEEN, [...seen, guest.id].filter(Boolean).join(","));
    } catch {
      // Private window: the card comes back next time.
    }
    setClosed((ids) => [...ids, guest.id]);
  };
  const amount = guest.received;

  return (
    <FrameCard
      key={guest.id}
      onClose={close}
      className="w-[calc(100%-3.5rem)] max-w-[460px] rounded-[26px] px-7 pt-[25px] pb-[26px] [&>div]:mt-2"
      title={
        <>
          <ThreePiles className="mx-auto mb-3 w-[156px] lg:mb-[10px] lg:w-[188px]" />
          <span className="-mx-4 block text-[28px] leading-8 lg:text-[34px] lg:leading-9">
            {guest.name} a fini ses {MATCHES_NEEDED} parties
          </span>
        </>
      }
      actions={
        <>
          <Link
            href="/wallet"
            onClick={close}
            className={cn(
              BUTTON,
              BUTTON_YELLOW,
              FOCUS_CARD,
              "h-[50px] text-[22px] shadow-[0_5px_0_#b87c00] lg:h-14 lg:text-[25px]",
            )}
          >
            Voir mes points
          </Link>
          <button
            type="button"
            onClick={() => {
              close();
              onShare();
            }}
            className={cn(BUTTON_MAUVE, FOCUS_CARD, "h-[50px] gap-5 text-base lg:h-14 lg:gap-8 lg:text-[18px]")}
          >
            <PieceIcon name="partager" className="size-[22px]" />
            Inviter un autre ami
          </button>
        </>
      }
    >
      <p className="text-[15px] leading-[21px] font-medium lg:text-[17px] lg:leading-6">
        Merci de l’avoir invité.
        <br />
        {reward(amount)} {amount > 1 ? "sont ajoutés" : "est ajouté"} à ton solde.
      </p>
    </FrameCard>
  );
}

/** The page « Invite tes amis ». */
export function InvitePage({ view }: { view: InviterView }) {
  const [copied, setCopied] = useState(false);
  const { guests } = view;
  const paid = guests.filter(({ state }) => state === "paid").length;

  async function copy() {
    if (!(await copyText(view.url))) {
      toast.error(`Copie ce lien : ${view.url}`);
      return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  async function share() {
    if (!navigator.share) {
      await copy();
      toast.success("Lien copié");
      return;
    }
    try {
      await navigator.share({ title: "Game Arena", text: "Viens jouer avec moi !", url: view.url });
    } catch (error) {
      // Closing the share sheet is not a failure.
      if ((error as Error).name !== "AbortError") await copy();
    }
  }

  const gains = [
    ["Pour toi", view.inviterAmount],
    ["Pour ton ami", view.friendAmount],
  ] as const;

  return (
    <div className="mx-auto w-full max-w-[1296px] px-3 pb-12 lg:px-6 lg:pb-[60px]">
      <div className="grid lg:grid-cols-[540fr_544fr] lg:justify-between lg:gap-x-[clamp(40px,11vw,164px)]">
        <header className="px-1 pt-[2px] lg:px-0 lg:pt-9">
          <h1 className={cn(LILITA, "text-[36px] leading-[44px] lg:text-[64px] lg:leading-[72px]")}>
            Invite tes amis
          </h1>
          <p className="text-[15px] leading-6 font-medium text-[#d6cff0] lg:mt-0.5 lg:text-[20px] lg:leading-7">
            {gainText(view)}
          </p>
        </header>

        <ReferralTable
          left="Toi"
          right={guests[0]?.name ?? "Un ami ?"}
          waiting={guests.length === 0}
          className="-mx-3 mt-[5px] lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mx-0 lg:mt-[69px] lg:w-[73.5%] lg:self-start lg:justify-self-end lg:mr-[17.6%]"
        />

        <section className={cn(CARD, "-mt-[5px] pt-[18px] pb-[22px] max-lg:z-1 lg:mt-[34px] lg:px-8 lg:pt-[23px] lg:pb-[22px]")}>
          <div className="flex items-baseline justify-between gap-4">
            <h2 className={cn(LILITA, "text-[24px] leading-[26px] lg:text-[29px] lg:leading-8")}>
              Ton lien
            </h2>
            <p className="truncate text-[13px] font-semibold text-[#6b6380] lg:text-[15.5px]">
              Ton code : {view.code.toUpperCase()}
            </p>
          </div>
          <p className="mt-[10px] flex h-[46px] items-center gap-4 rounded-[14px] border-2 border-dashed border-[#d5cde8] bg-[#f1edfb] px-3 text-[15px] font-semibold lg:mt-[11px] lg:h-[52px] lg:text-[18px]">
            <PieceIcon name="lien" className="size-[22px] text-[#5b3fd0]" />
            <span className="truncate">Game Arena / invite / {view.code.toLowerCase()}</span>
          </p>
          <div className="mt-[18px] grid grid-cols-[195fr_119fr] gap-3 lg:mt-5 lg:grid-cols-[288fr_176fr]">
            <button
              type="button"
              onClick={copy}
              className={cn(
                BUTTON,
                BUTTON_YELLOW,
                FOCUS_CARD,
                "h-[50px] cursor-pointer rounded-[15px] text-[20px] shadow-[0_5px_0_#b87c00] lg:h-[54px] lg:text-[24px]",
              )}
            >
              <span aria-live="polite">{copied ? "Lien copié" : "Copier le lien"}</span>
            </button>
            <button
              type="button"
              onClick={share}
              className={cn(BUTTON_MAUVE, FOCUS_CARD, "h-[50px] rounded-[15px] text-base lg:h-[54px] lg:gap-[18px] lg:text-[17px]")}
            >
              <PieceIcon name="partager" className="size-[22px] max-lg:hidden" />
              Partager
            </button>
          </div>
        </section>

        <ul className="mt-3.5 flex flex-wrap gap-2 lg:mt-5 lg:gap-x-4">
          {gains
            .filter(([, amount]) => amount !== 0)
            .map(([label, amount]) => (
              <li
                key={label}
                className="flex h-[62px] min-w-0 flex-1 items-center gap-[9px] rounded-[18px] border-2 border-white/15 bg-white/9 px-[11px] lg:h-[76px] lg:gap-[13px] lg:px-[15px]"
              >
                <Coin className="w-[30px] lg:w-[42px]" />
                <span className="min-w-0">
                  <span className="block text-[13px] leading-4 font-semibold text-[#d6cff0] lg:text-[15.5px] lg:leading-[19px]">
                    {label}
                  </span>
                  <span className={cn(LILITA, "block truncate text-[20px] leading-6 text-[#ffd54a] lg:text-[26px] lg:leading-[29px]")}>
                    {reward(amount)}
                  </span>
                </span>
              </li>
            ))}
          {gains.some(([, amount]) => amount !== 0) && (
            <li className="basis-full px-1 text-[13.5px] leading-[18px] font-medium text-[#d6cff0] lg:text-[15.5px]">
              Ces points servent à jouer, ils ne se retirent pas.
            </li>
          )}
        </ul>

        <ol className="mt-[23px] flex flex-col gap-6 px-1 lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:mt-0 lg:mb-[15px] lg:self-end lg:px-0">
          {STEPS.map(([title, first, second], index) => (
            <li key={title} className="flex h-[54px] items-center gap-3.5">
              <span
                aria-hidden="true"
                className={cn(LILITA, "grid size-[54px] shrink-0 place-items-center rounded-full bg-[#ffd54a] text-[28px] text-[#14102b] shadow-[0_4px_0_#b87c00]")}
              >
                {index + 1}
              </span>
              <div>
                <h3 className={cn(LILITA, "text-[20px] leading-6")}>{title}</h3>
                <p className="text-[14px] leading-[18px] font-medium text-[#d6cff0]">
                  {first}
                  <br />
                  {second}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>

      {guests.length === 0 ? (
        <section className={cn(CARD, "mt-8 h-[150px] pt-[26px] text-center lg:mt-[46px] lg:h-[190px] lg:pt-10")}>
          <h2 className={cn(LILITA, "text-[24px] leading-7 lg:text-[34px] lg:leading-[42px]")}>
            Pas encore d’invité
          </h2>
          <p className="mx-auto mt-2 max-w-[17rem] text-[15px] leading-[22px] font-medium text-[#6b6380] lg:mt-[10px] lg:max-w-none lg:text-[18px]">
            Tes amis apparaîtront ici, avec leur chemin jusqu’au gain.
          </p>
        </section>
      ) : (
        <>
          <section className={cn(CARD, "mt-[33px] pt-[18px] pb-[26px] lg:mt-[46px] lg:px-9 lg:pt-[29px] lg:pb-7")}>
            <div className="flex items-baseline justify-between gap-4">
              <h2 className={cn(LILITA, "text-[25px] leading-[30px] lg:text-[32px] lg:leading-10")}>
                Tes invités
              </h2>
              <p className="text-[14px] font-semibold text-[#6b6380] lg:text-[17px]">
                {paid} {paid > 1 ? "gagnés" : "gagné"} sur {guests.length}
              </p>
            </div>
            <ul className={cn(LINES, "lg:mt-[9px]")}>
              {guests.map((guest, index) => {
                const won = guest.state === "paid";
                return (
                  <li
                    key={guest.id}
                    className="relative grid items-center gap-y-[18px] pt-[14px] pb-[17px] lg:min-h-[106px] lg:grid-cols-[minmax(200px,356px)_440px_1fr] lg:gap-x-0 lg:py-0"
                  >
                    <div className="flex min-w-0 items-center gap-[11px] lg:gap-[15px] lg:pr-4">
                      <Face src={guest.image} className="size-[38px] shrink-0 lg:size-[54px]" />
                      <div className="min-w-0">
                        <h3 className="truncate text-[16.5px] leading-5 font-bold max-lg:pr-32 lg:text-[19px] lg:leading-6">
                          {guest.name}
                        </h3>
                        <p
                          className={cn(
                            "text-[13.5px] leading-[18px] font-medium text-[#6b6380] lg:text-[15.5px] lg:leading-6",
                            won && "font-bold text-[#0a7540]",
                          )}
                        >
                          {guestLine(guest)}
                        </p>
                      </div>
                    </div>
                    <p
                      className={cn(
                        "text-right whitespace-nowrap text-[13.5px] leading-5 max-lg:absolute max-lg:top-[14px] max-lg:right-0 font-bold lg:order-3 lg:text-[17px]",
                        won && "text-[#0a7540]",
                      )}
                    >
                      {won
                        ? "Gagné"
                        : guest.state === "unpaid"
                          ? "Terminé, à valider"
                          : guest.state === "none"
                          ? "Terminé"
                          : `${plural(guest.done, "partie")} sur ${MATCHES_NEEDED}`}
                    </p>
                    <ReferralPath
                      confirmed={guest.confirmed}
                      done={guest.done}
                      won={won}
                      pawn={pawnOf(index)}
                      className="max-lg:mx-1"
                    />
                  </li>
                );
              })}
            </ul>
          </section>
          <p className="mt-[21px] text-center text-[13.5px] font-medium text-[#d6cff0] lg:mt-7 lg:ml-1 lg:text-left lg:text-base">
            Un gain par ami, une seule fois.
          </p>
        </>
      )}

      <NewReward guests={guests} onShare={share} />
    </div>
  );
}
