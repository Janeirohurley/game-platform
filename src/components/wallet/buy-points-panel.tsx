import { Check } from "lucide-react";

import { TwoPiles } from "@/components/coins";
import type { WalletSettingsDto } from "@/lib/wallet/api-client";
import { pointPrices } from "@/lib/wallet/prices";
import type { MoneyView } from "@/lib/wallet/rates";
import { cn } from "cn";
import { CARD, CARD_TITLE, LILITA, wide } from "./wallet-shared";

const STEPS = [
  { title: "Tu paies", text: "Hors du site, comme indiqué dans la consigne." },
  { title: "Tu donnes la référence", text: "À l’administrateur, pour qu’il te retrouve." },
  { title: "Tes points arrivent", text: "Après vérification. Tu les vois dans ton historique." },
];

/** The payment happens outside the site: nothing moves here. */
export function BuyPointsPanel({ settings, view }: { settings: WalletSettingsDto; view: MoneyView | null }) {
  const instructions = settings.contactInstructions.trim();

  return (
    <div className="grid gap-[21px] lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)] lg:gap-[66px]">
      <section className={cn(CARD, "pt-[18px] pb-[26px] lg:min-h-[500px] lg:pt-8 lg:pb-10")}>
        <h2 className={CARD_TITLE}>Comment payer</h2>
        <p className="mt-3 flex min-h-[52px] flex-wrap items-center justify-between gap-x-4 rounded-[14px] bg-[#fff0bf] px-4 lg:mt-5 lg:min-h-[76px] lg:rounded-[18px] lg:px-6">
          <span className="text-[15px] font-medium text-[#6b4700] lg:text-[18px]">
            Prix d’achat
          </span>
          <strong className="text-[17px] lg:text-[23px]">
            {wide(pointPrices(settings, view).buy)}
          </strong>
        </p>
        <h3 className="font-bold max-lg:sr-only lg:mt-7 lg:text-[17px]">
          Consigne de paiement
        </h3>
        <p className="mt-3 min-h-[111px] rounded-[16px] border-2 border-[#d5cee9] bg-white px-4 py-3.5 text-[15px] leading-6 whitespace-pre-line wrap-anywhere lg:mt-1.5 lg:min-h-[187px] lg:rounded-[20px] lg:px-[22px] lg:py-5 lg:text-[18px] lg:leading-[30px]">
          {instructions ||
            "Aucune instruction n’est configurée pour le moment. Contacte l’administrateur pour savoir comment payer."}
        </p>
        <p className="mt-5 flex items-center gap-2 text-[15px] font-medium text-[#0b6b3a] lg:mt-6 lg:gap-3 lg:text-[17px]">
          <Check className="size-5 lg:size-6" strokeWidth={2.4} aria-hidden="true" />
          Aucun prélèvement automatique
        </p>
      </section>

      <div className="relative">
        <ol className="px-[5px] lg:px-0 lg:pt-3">
          {STEPS.map(({ title, text }, index) => (
            <li
              key={title}
              className="group relative flex h-[98px] gap-4 last:h-auto lg:h-[178px] lg:gap-[29px]"
            >
              <span
                aria-hidden="true"
                className="absolute top-[62px] bottom-0 left-[25px] w-[5px] bg-[radial-gradient(circle,#ffd54a_2.5px,transparent_3px)] bg-size-[5px_16px] group-last:hidden lg:top-[104px] lg:left-[45px] lg:w-[7px] lg:bg-[radial-gradient(circle,#ffd54a_3.2px,transparent_3.7px)] lg:bg-size-[7px_20px]"
              />
              <span
                aria-hidden="true"
                className={cn(
                  LILITA,
                  "grid size-[54px] shrink-0 place-items-center rounded-full bg-[#ffd54a] text-[29px] text-[#14102b] shadow-[0_4px_0_#b87c00] lg:size-24 lg:text-[50px] lg:shadow-[0_6px_0_#b87c00]",
                )}
              >
                {index + 1}
              </span>
              <div className="pt-[5px] lg:pt-[14px]">
                <h3 className={cn(LILITA, "text-[22px] leading-none lg:text-[34px]")}>
                  {title}
                </h3>
                <p className="mt-[5px] max-w-[178px] text-[15px] leading-5 text-[#cfc4f3] lg:mt-2.5 lg:max-w-none lg:text-[19px] lg:leading-6">
                  {text}
                </p>
              </div>
            </li>
          ))}
        </ol>
        <TwoPiles className="absolute top-[176px] -right-[15px] hidden w-[165px] xl:block" />
      </div>
    </div>
  );
}
