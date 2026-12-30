import { cn } from "cn";
import { Tabs } from "./settings-tabs";
import { BLOCK, LINES, TITLE } from "./ui";

/** The two sides of « Compte du site »: its points, then its money. */
export function SiteTabs({ open }: { open: "points" | "compta" }) {
  return (
    <Tabs
      label="Compte du site"
      className="lg:w-[340px]"
      tabs={[
        { label: "Points", href: "/admin/caisse", current: open === "points" },
        { label: "Mini-compta", href: "/admin/caisse?onglet=compta", current: open === "compta" },
      ]}
    />
  );
}

/** A title, lines with their amount, and their total. */
export function Sums({ title, lines, total }: { title: string; lines: [string, string][]; total: [string, string] }) {
  return (
    <section className={cn(BLOCK, "min-w-0 px-4 py-3 lg:px-[19px]")}>
      <h2 className={TITLE}>{title}</h2>
      <dl className={LINES}>
        {[...lines, total].map(([label, value], index) => (
          <div key={label} className={cn("flex items-baseline justify-between gap-3 py-2 text-[15.5px]", index === lines.length && "font-bold")}>
            <dt className="min-w-0">{label}</dt>
            <dd className="font-bold whitespace-nowrap tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
