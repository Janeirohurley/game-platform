import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { movementFilters, movementName, Movements, MovementState } from "@/components/admin/movements";
import { RouteModal } from "@/components/admin/route-modal";
import { BUTTON_MAUVE, count, HINT, LILITA, LINES, ofName } from "@/components/admin/ui";
import { signedPoints } from "@/components/wallet/wallet-shared";
import { formatDate } from "@/lib/admin/format";
import { requireAdminSession } from "@/lib/admin/session";
import type { RawParams } from "@/lib/admin/url-params";
import { getTransactionDetailAdmin } from "@/lib/admin/wallet-queries";
import { cn } from "cn";

export const metadata: Metadata = {
  title: "Mouvement — Administration",
};

function accountName({ account, name }: { account: string; name: string | null }): string {
  if (account === "wallet") return name ? `Solde ${ofName(name)}` : "Un solde";
  if (account.startsWith("escrow:")) return "Cagnotte de la table";
  if (account.startsWith("fees:")) return "Compte du site";
  if (account === "hold:withdrawals") return "Retraits à payer";
  if (account === "external:referral") return "Cadeaux du parrainage";
  if (account.startsWith("external:")) return "Hors du site";
  return account;
}

/** One movement and its lines in the ledger, in a window over the list. */
export default async function AdminTransactionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: RawParams;
}) {
  await requireAdminSession();
  const movement = await getTransactionDetailAdmin((await params).id);
  if (!movement) notFound();

  const { tx, delta, name, ledger } = movement;
  const { href } = await movementFilters(searchParams);
  const amount = (value: number) =>
    `${count(value)} point${Math.abs(value) < 2 ? "" : "s"}`;
  const fees = tx.providerFee + tx.platformFee;
  const total = ledger.reduce((sum, { amountMinor }) => sum + amountMinor, 0);
  // Elsewhere it is a word of the code, not of a person.
  const reason = (tx.type === "adjustment" || tx.type === "recharge") && (tx.metadata as { reason?: unknown } | null)?.reason;

  const facts: [string, string | null][] = [
    [tx.walletId ? "Joueur" : "Compte", name],
    [tx.type === "withdrawal" ? "Demandé le" : "Créé le", formatDate(tx.createdAt)],
    ["Terminé le", tx.completedAt && formatDate(tx.completedAt)],
    ["Montant", fees || Math.abs(delta) !== tx.grossAmount ? amount(tx.grossAmount) : null],
    ["Frais", amount(fees)],
    ["Après les frais", fees ? amount(tx.netAmount) : null],
    ["Raison", typeof reason === "string" ? reason : null],
    ["Pourquoi l’échec", tx.failureReason],
  ];
  const long: [string, string | null][] = [
    ["Numéro", tx.id],
    ["Clé contre les doublons", tx.idempotencyKey],
    ["Mouvement d’origine", tx.originalTransactionId],
  ];

  return (
    <>
      <Movements searchParams={searchParams} />
      <RouteModal title={`${movementName(movement)}${movement.matchNumber === 0 && ["withdrawal", "stake", "payout"].includes(tx.type) ? ` ${ofName(name)}` : `, ${name}`}`} closeHref={href()}>
        <div className="mt-2 flex items-center justify-between gap-3">
          <p className={cn(LILITA, "text-[29px] leading-9 lg:text-[33px] lg:leading-10")}>
            {delta === 0 ? amount(0) : `${delta > 0 ? "+" : "−"}${amount(Math.abs(delta))}`}
          </p>
          <MovementState status={tx.status} />
        </div>
        <dl className={cn(LINES, "mt-3 border-b-[1.2px] border-[#efeaf7] text-[15px]")}>
          {facts.map(
            ([label, value]) =>
              value && (
                <div key={label} className="flex justify-between gap-4 py-[7px] leading-5">
                  <dt className="shrink-0 text-[#6b6380]">{label}</dt>
                  <dd className="min-w-0 text-right font-bold break-words">{value}</dd>
                </div>
              ),
          )}
          <div className="flex justify-between gap-4 py-[7px] leading-5">
            <dt className="text-[#6b6380]">Numéro</dt>
            <dd className="font-bold">{tx.id.slice(0, 8)}…</dd>
          </div>
        </dl>
        <details className="mt-2 text-sm">
          <summary className="w-fit cursor-pointer rounded py-2 font-bold text-[#5b3fd0]">Numéros complets</summary>
          <dl className="grid gap-1.5 pb-1">
            {long.map(
              ([label, value]) =>
                value && (
                  <div key={label}>
                    <dt className="text-[#6b6380]">{label}</dt>
                    <dd className="font-semibold break-all">{value}</dd>
                  </div>
                ),
            )}
          </dl>
        </details>

        <h3 className="mt-2.5 text-[15.5px] font-bold">D’où viennent les points, où ils vont</h3>
        {ledger.length === 0 ? (
          <p className={cn(HINT, "mt-1.5")}>Rien n’a bougé : aucun solde n’a changé.</p>
        ) : (
          <ul className="mt-2 rounded-[14px] bg-[#f1edfb] px-3.5 py-1.5 text-[15px] leading-7 font-semibold">
            {ledger.map((entry) => (
              <li key={entry.id} className="flex justify-between gap-4">
                <span className="min-w-0 break-words">{accountName(entry)}</span>
                <strong className="tabular-nums">{signedPoints(entry.amountMinor)}</strong>
              </li>
            ))}
            <li className={cn("flex justify-between gap-4 font-bold", total === 0 ? "text-[#0a7540]" : "text-[#a92318]")}>
              <span>{total === 0 ? "Total, toujours à zéro" : "Total : il devrait être à zéro"}</span>
              <span>{signedPoints(total)}</span>
            </li>
          </ul>
        )}

        {(tx.type === "withdrawal" || tx.type === "withdrawal_paid") && (
          <>
            <p className={cn(HINT, "mt-3.5")}>La demande de paiement est dans Retraits.</p>
            <Link href="/admin/withdrawals" className={cn(BUTTON_MAUVE, "mt-3 h-[46px] w-full text-base")}>
              Voir la demande
            </Link>
          </>
        )}
      </RouteModal>
    </>
  );
}
