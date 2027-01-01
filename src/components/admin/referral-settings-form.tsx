"use client";

import { useState } from "react";

import { plural } from "@/components/profile/profile-shared";
import { Switch } from "@/components/ui/switch";
import { updateReferralSettingsAction } from "@/lib/admin/referral-actions";
import { MATCHES_NEEDED } from "@/lib/referral/rules";
import { cn } from "cn";
import { AdminIcon } from "./icons";
import { useAdminAction } from "./modal";
import { BLOCK, BUTTON_LILITA, Choices, count, FIELD, HINT, LABEL, TITLE } from "./ui";

export interface ReferralSettingsValues {
  open: boolean;
  inviterAmount: number | null;
  friendAmount: number | null;
  maxPaid: number | null;
  unlimited: boolean;
}

type Who = "inviter" | "friend" | "both";

const CARD = cn(BLOCK, "px-4 pt-3.5 pb-4 lg:px-6 lg:pt-[17px] lg:pb-6");
const WHOLE = "Un nombre entier, plus grand que 0.";

/** Empty: null. Not a whole number above zero: NaN. */
function read(text: string): number | null {
  const digits = text.replace(/\s/g, "");
  if (!digits) return null;
  return /^\d{1,13}$/.test(digits) && Number(digits) > 0 ? Number(digits) : NaN;
}

const write = (value: number | null) => (value ? count(value) : "");

function whoOf({ inviterAmount, friendAmount }: ReferralSettingsValues): Who | undefined {
  if (friendAmount === 0) return "inviter";
  if (inviterAmount === 0) return "friend";
  return inviterAmount && friendAmount ? "both" : undefined;
}

/** The gifts of the referral. Nothing is chosen in advance; the server checks again. */
export function ReferralSettingsForm({
  initial,
  totals,
  lastChange,
}: {
  initial: ReferralSettingsValues;
  totals: { linked: number; done: number; paid: number };
  lastChange: string | null;
}) {
  const [who, setWho] = useState(() => whoOf(initial));
  const [inviterText, setInviterText] = useState(write(initial.inviterAmount));
  const [friendText, setFriendText] = useState(write(initial.friendAmount));
  const [maxText, setMaxText] = useState(write(initial.maxPaid));
  const [unlimited, setUnlimited] = useState(initial.unlimited);
  const [open, setOpen] = useState(initial.open);
  const { pending, run } = useAdminAction();

  const inviterAmount = who === "friend" ? 0 : read(inviterText);
  const friendAmount = who === "inviter" ? 0 : read(friendText);
  const maxPaid = unlimited ? null : read(maxText);
  const valid = ![inviterAmount, friendAmount, maxPaid].some(Number.isNaN);
  const missing = [who, inviterAmount, friendAmount, unlimited || maxPaid].filter(
    (value) => value === undefined || value === null,
  ).length;
  const ready = valid && missing === 0;

  const amountField = (options: {
    id: string;
    label: string;
    text: string;
    onChange: (text: string) => void;
    value: number | null;
    suffix: string;
    off?: string;
  }) => {
    const bad = Number.isNaN(options.value);
    return (
      <div className="min-w-0">
        <label htmlFor={options.id} className={LABEL}>
          {options.label}
        </label>
        <div className="relative mt-2">
          <input
            id={options.id}
            inputMode="numeric"
            autoComplete="off"
            value={options.off ?? options.text}
            disabled={options.off !== undefined}
            placeholder="À choisir"
            onChange={(event) => options.onChange(event.target.value)}
            aria-invalid={bad}
            aria-describedby={`${options.id}-unit${bad ? ` ${options.id}-hint` : ""}`}
            className={cn(FIELD, "h-12 pr-18 disabled:bg-[#f3f0fa] disabled:text-[#6b6380]")}
          />
          <span id={`${options.id}-unit`} className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-[15px] font-semibold text-[#6b6380]">
            {options.suffix}
          </span>
        </div>
        {bad && (
          <p id={`${options.id}-hint`} className={cn(HINT, "mt-1.5 font-semibold text-[#a92318]")}>
            {WHOLE}
          </p>
        )}
      </div>
    );
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!valid) return;
        void run(() =>
          updateReferralSettingsAction({ open: open && ready, inviterAmount, friendAmount, maxPaid, unlimited }),
        );
      }}
    >
      {!initial.open && (
        <p className="mb-3 flex items-center gap-4 rounded-[14px] bg-[#fff0bf] px-4 py-2.5 text-[15px] leading-[22px] font-bold text-[#6e4a00] lg:mb-4 lg:min-h-14 lg:px-5 lg:text-base">
          <AdminIcon name="warning" className="size-5 max-lg:hidden" />
          <span>
            Rien n’est payé pour le moment.{" "}
            <span className="max-lg:block max-lg:text-[14px] max-lg:font-medium">
              {missing ? (
                <>
                  <span className="lg:hidden">Remplis tout, puis allume.</span>
                  <span className="max-lg:hidden">Remplis les quatre réglages, puis allume les cadeaux.</span>
                </>
              ) : (
                "Allume les cadeaux, puis enregistre."
              )}
            </span>
          </span>
        </p>
      )}

      <div className="grid items-start gap-3 lg:gap-4 xl:grid-cols-[minmax(0,1fr)_388px]">
        <section className={CARD}>
          <h2 className={TITLE}>Les cadeaux</h2>
          <Choices
            label="Qui reçoit un cadeau ?"
            value={who}
            onChange={setWho}
            options={[
              { value: "inviter", label: "Celui qui invite" },
              { value: "friend", label: "L’ami invité" },
              { value: "both", label: "Les deux" },
            ]}
            className="mt-3 lg:mt-4 [&_label]:min-h-12 max-lg:[&_label]:px-0.5 max-lg:[&_label]:text-[12.5px]"
          />
          <div className="mt-4 grid gap-3.5 md:grid-cols-3 lg:mt-7 lg:gap-4">
            {amountField({
              id: "inviter-amount",
              label: "Pour celui qui invite",
              text: inviterText,
              onChange: setInviterText,
              value: inviterAmount,
              suffix: "points",
              off: who === "friend" ? "0" : undefined,
            })}
            {amountField({
              id: "friend-amount",
              label: "Pour l’ami invité",
              text: friendText,
              onChange: setFriendText,
              value: friendAmount,
              suffix: "points",
              off: who === "inviter" ? "0" : undefined,
            })}
            {amountField({
              id: "max-paid",
              label: "Au plus, par joueur",
              text: maxText,
              onChange: setMaxText,
              value: maxPaid,
              suffix: unlimited ? "" : "amis",
              off: unlimited ? "Sans limite" : undefined,
            })}
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-6 lg:mt-4">
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-[15px] font-semibold md:order-2">
              <input
                type="checkbox"
                checked={unlimited}
                onChange={(event) => setUnlimited(event.target.checked)}
                className="size-5 accent-[#5b3fd0] outline-[#5b3fd0] focus-visible:outline-3 focus-visible:outline-offset-2"
              />
              Sans limite d’amis
            </label>
            <p className={HINT}>
              Un cadeau sert à jouer, il ne se retire pas. S’il est perdu dans une partie payante, le gagnant peut retirer son gain.
            </p>
          </div>
        </section>

        <aside className="gap-4 max-xl:contents xl:col-start-2 xl:row-span-3 xl:row-start-1 xl:grid">
          <section className={CARD}>
            <h2 className={TITLE}>Quand c’est gagné</h2>
            <ul className="mt-3 grid gap-2 text-[15px] leading-[22px] font-semibold lg:mt-4 lg:gap-3 lg:text-[15.5px]">
              {[
                "L’ami est un nouveau compte",
                "Son adresse mail est confirmée",
                `Il a fini ${MATCHES_NEEDED} parties en ligne`,
                `contre ${MATCHES_NEEDED} joueurs différents`,
              ].map((rule) => (
                <li key={rule} className="flex items-center gap-3">
                  <span className="grid size-[22px] shrink-0 place-items-center rounded-full bg-[#12a35a] text-white">
                    <AdminIcon name="done" className="size-3.5" />
                  </span>
                  {rule}
                </li>
              ))}
            </ul>
          </section>
          <section className={cn(CARD, "max-xl:order-2 lg:pb-[17px]")}>
            <h2 className={TITLE}>Invités</h2>
            <dl className="mt-1.5 text-[15.5px] leading-8">
              {(
                [
                  ["Comptes venus d’un lien", totals.linked],
                  ["Conditions remplies", totals.done],
                  ["Cadeaux payés", totals.paid],
                ] as const
              ).map(([label, value]) => (
                <div key={label} className="flex justify-between gap-3">
                  <dt className="text-[#6b6380]">{label}</dt>
                  <dd className="font-bold">{count(value)}</dd>
                </div>
              ))}
            </dl>
          </section>
        </aside>

        <section className={cn(BLOCK, "flex min-h-[70px] items-center justify-between gap-4 px-4 py-3 lg:min-h-[76px] lg:px-6")}>
          <label htmlFor="referral-open" className={cn("min-w-0 flex-1 text-base font-bold lg:text-[17px]", ready && "cursor-pointer")}>
            Payer les cadeaux
            <span className={cn(HINT, "block font-medium")}>
              {!valid
                ? "Corrige les cases en rouge d’abord."
                : missing
                  ? (
                      <>
                        <span className={cn(missing === 4 && "lg:hidden")}>Il manque {plural(missing, "réglage")}</span>
                        {missing === 4 && <span className="max-lg:hidden">S’allume quand les quatre réglages sont remplis.</span>}
                      </>
                    )
                  : open
                    ? "Les joueurs voient le parrainage, et les cadeaux sont payés tout seuls."
                    : "Éteint : les joueurs ne voient pas le parrainage."}
            </span>
          </label>
          <Switch
            id="referral-open"
            checked={open && ready}
            disabled={!ready}
            onCheckedChange={setOpen}
            className="ml-7 origin-right scale-[1.625] data-unchecked:bg-[#c9bfe0] data-checked:bg-[#12a35a] data-disabled:opacity-100 lg:scale-[1.875]"
          />
        </section>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 max-xl:order-1">
          <button type="submit" disabled={!valid || pending} className={cn(BUTTON_LILITA, "h-[50px] w-full lg:w-60")}>
            {pending ? "Un instant…" : "Enregistrer"}
          </button>
          {lastChange && <p className={cn(HINT, "max-lg:w-full max-lg:text-center")}>Dernier changement : {lastChange}</p>}
        </div>
      </div>
    </form>
  );
}
