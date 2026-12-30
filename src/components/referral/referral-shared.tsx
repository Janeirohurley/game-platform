import { count, LILITA } from "@/components/wallet/wallet-shared";
import type { Amount } from "@/lib/referral/view";
import { cn } from "cn";

/** « 50 points », « ? points » while nothing is chosen. */
export function reward(amount: Amount): string {
  if (amount === null) return "? points";
  return `${count(amount)} point${amount > 1 ? "s" : ""}`;
}

/** The table with two names: the pawn on the right is dashed when it waits. */
export function ReferralTable({
  left,
  right,
  waiting,
  className,
}: {
  left: string;
  right: string;
  waiting?: boolean;
  className?: string;
}) {
  const name = cn(
    LILITA,
    "absolute bottom-[89.5%] max-w-[46%] truncate text-[4.8cqw] leading-tight",
  );
  return (
    <div className={cn("@container relative", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element -- drawing */}
      <img
        src={`/pieces/${waiting ? "table-un-ami" : "table-pleine"}.svg`}
        alt=""
        width={500}
        height={220}
        className="w-full"
      />
      <span className={cn(name, "left-[26%] -translate-x-1/2")}>{left}</span>
      <span className={cn(name, "left-[74%] -translate-x-1/2", waiting && "text-[#ffd54a]")}>
        {right}
      </span>
    </div>
  );
}
