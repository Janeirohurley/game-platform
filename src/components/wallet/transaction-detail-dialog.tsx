"use client";

import { useEffect, useState } from "react";

import { ARCADE_FONTS } from "@/components/arcade-fonts";
import { FrameCard } from "@/components/game-frame/frame-card";
import {
  walletApi,
  type LedgerRow,
  type TransactionDetailResponse,
} from "@/lib/wallet/api-client";
import { cn } from "cn";
import {
  BUTTON_MAUVE,
  errorText,
  formatDate,
  KindIcon,
  kindLabel,
  kindOf,
  LINES,
  Pill,
  points,
  signedPoints,
  statusOf,
} from "./wallet-shared";

function accountLabel({ account, walletId }: LedgerRow, own: string | null): string {
  if (account === "wallet") return walletId === own ? "Ton solde" : "Un autre joueur";
  if (account.startsWith("escrow:")) return "Cagnotte de la partie";
  if (account.startsWith("fees:")) return "Compte du site";
  if (account === "hold:withdrawals") return "Retraits à payer";
  if (account === "external:referral") return "Parrainage";
  if (account.startsWith("external:")) return "Administrateur";
  return account;
}

/** Everything about one movement. Mounted with the id as its key. */
export function TransactionDetailDialog({
  transactionId,
  onClose,
}: {
  transactionId: string;
  onClose: () => void;
}) {
  const [detail, setDetail] = useState<TransactionDetailResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let closed = false;
    walletApi.detail(transactionId).then(
      (data) => !closed && setDetail(data),
      (reason) => !closed && setError(errorText(reason)),
    );
    return () => {
      closed = true;
    };
  }, [transactionId]);

  const close = (
    <button
      type="button"
      onClick={onClose}
      className={cn(
        BUTTON_MAUVE,
        "h-[52px] text-base outline-[#5b3fd0] focus-visible:outline-3 focus-visible:outline-offset-2 lg:h-[54px] lg:text-[18px]",
      )}
    >
      Fermer
    </button>
  );

  if (!detail) {
    return (
      <FrameCard title="Le mouvement" actions={close} onClose={onClose}>
        <p aria-live="polite" className={cn(error && "font-semibold text-[#a51d12]")}>
          {error ?? "On cherche le détail…"}
        </p>
      </FrameCard>
    );
  }

  const { transaction: tx, ledger } = detail;
  const delta = ledger
    .filter(({ walletId }) => walletId === tx.walletId)
    .reduce((sum, { amountMinor }) => sum + amountMinor, 0);

  const amount = Math.abs(delta) < 2 ? "point" : "points";
  const { label, tone } = statusOf(tx.status);

  const facts = [
    ["Montant", points(tx.grossAmount)],
    ["Frais", points(tx.providerFee + tx.platformFee)],
    [tx.type === "withdrawal" ? "Demandé le" : "Créé le", formatDate(tx.createdAt)],
    ["Terminé le", formatDate(tx.completedAt)],
  ];

  return (
    <FrameCard
      className="w-[calc(100%-40px)] max-w-[520px] px-[22px] py-6 text-left backdrop:bg-[#1c0f5a]/65 lg:rounded-[28px] lg:px-[34px] lg:pt-[31px]"
      title={
        <span className="flex items-start gap-3.5">
          <KindIcon kind={kindOf(tx.type, delta, tx.metadata)} className="size-[52px]" />
          <span className="min-w-0 flex-1">
            <span className="block text-[27px] leading-[30px] lg:text-[32px] lg:leading-[31px]">
              {signedPoints(delta)} {amount}
            </span>
            <span className={cn(
                ARCADE_FONTS,
                "mt-0.5 block text-[15px] leading-5 text-[#6b6380] lg:text-[17px]",
              )}>
              {kindLabel(tx.type, delta, tx.metadata)}
            </span>
          </span>
          <span className={cn(ARCADE_FONTS, "mt-0.5 flex")}>
            <Pill tone={tone}>{label}</Pill>
          </span>
        </span>
      }
      actions={close}
      onClose={onClose}
    >
      {tx.failureReason && (
        <p className="font-semibold text-[#a51d12]">{tx.failureReason}</p>
      )}

      <dl className={cn(LINES, "mt-5 border-b-[1.5px] border-[#ece7f7] lg:mt-6")}>
        {facts.map(([name, value]) => (
          <Fact key={name} name={name} value={value} />
        ))}
        <Fact name="Numéro" value={`${tx.id.slice(0, 8)}…`} whole={tx.id} />
      </dl>

      {ledger.length > 0 && (
        <section>
          <h3 className="mt-6 text-[15px] font-bold text-[#14102b] lg:text-[17px]">
            D’où ils viennent, où ils vont
          </h3>
          <ul className="mt-2 rounded-[16px] bg-[#f1edfb] px-4 py-1.5 text-[15px] text-[#14102b] lg:text-[17px]">
            {ledger.map((entry) => (
              <li key={entry.id} className="flex justify-between gap-4 py-2">
                <span>{accountLabel(entry, tx.walletId)}</span>
                <span
                  className={cn(
                    "font-bold",
                    entry.amountMinor < 0 ? "text-[#a51d12]" : "text-[#0b6b3a]",
                  )}
                >
                  {signedPoints(entry.amountMinor)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </FrameCard>
  );
}

function Fact({ name, value, whole }: { name: string; value: string; whole?: string }) {
  return (
    <div className="flex justify-between gap-4 py-[7px] text-[15px] leading-[21px] lg:text-[17px] lg:leading-6">
      <dt>{name}</dt>
      <dd title={whole} className="text-right font-bold text-[#14102b]">
        {value}
      </dd>
    </div>
  );
}
