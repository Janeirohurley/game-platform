import Link from "next/link";

import { cn } from "cn";

/** Pages side by side, each with its own address. */
export function Tabs({
  label,
  tabs,
  className,
}: {
  label: string;
  tabs: { label: string; href: string; current: boolean; count?: number }[];
  className?: string;
}) {
  return (
    <nav aria-label={label} className={cn("mb-3 flex rounded-full bg-[#14102b] p-1 lg:mb-4", className)}>
      {tabs.map(({ label, href, current, count }) => (
        <Link
          key={href}
          href={href}
          aria-current={current ? "page" : undefined}
          className={cn(
            "relative flex h-9 flex-auto items-center justify-center gap-1.5 rounded-full px-1 text-center text-[13.5px] leading-4 font-medium text-white outline-[#5b3fd0] after:absolute after:inset-[-4px] focus-visible:outline-3 focus-visible:outline-offset-4 min-[400px]:text-[15px] sm:text-[15.5px]",
            current && "bg-[#ffd54a] font-bold text-[#14102b]",
          )}
        >
          {label}
          {count ? (
            <span className="grid h-5 min-w-5 place-items-center rounded-full bg-[#e23a2b] px-1.5 text-xs font-bold text-white">
              {count}
            </span>
          ) : null}
        </Link>
      ))}
    </nav>
  );
}

/** The parts of « Tarifs ». */
export function SettingsTabs({ open }: { open: "prices" | "referral" | "paid" }) {
  return (
    <Tabs
      label="Tarifs"
      className="lg:w-[540px]"
      tabs={[
        { label: "Prix et limites", href: "/admin/settings", current: open === "prices" },
        { label: "Parrainage", href: "/admin/settings?onglet=parrainage", current: open === "referral" },
        { label: "Parties payantes", href: "/admin/settings?onglet=payantes", current: open === "paid" },
      ]}
    />
  );
}
