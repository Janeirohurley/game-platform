import Link from "next/link";

import { monthName, readPeriod, type PeriodKey } from "@/lib/admin/dossier";
import { dayKey } from "@/lib/admin/format";
import { LiveForm } from "./live-form";
import s from "./dossier.module.css";
import type { View } from "./view";

/** The same dates for the summary and for the points. */
export function PeriodChips({ view }: { view: View }) {
  const month = monthName();
  const chips: [PeriodKey, string][] = [
    ["all", "Depuis le début"],
    ["mois", month[0].toUpperCase() + month.slice(1)],
    ["7", "7 jours"],
    ["dates", "Choisir les dates"],
  ];
  const today = dayKey(new Date());
  const days = { min: dayKey(view.account.user.createdAt), max: today, type: "date", className: s.f };
  return (
    <>
      <nav className={s.chips} aria-label="Période">
        {chips.map(([key, label]) => (
          <Link
            key={key}
            scroll={false}
            href={view.link({ per: key === "all" ? "" : key, voir: "", ...(key === "dates" && !view.du && !view.au ? { du: days.min, au: today } : {}) })}
            aria-current={view.per === key ? "true" : undefined}
          >
            {label}
          </Link>
        ))}
      </nav>
      {view.per === "dates" && (
        <LiveForm path={view.path} params={{ ...view.params, voir: "" }} className={s.dates} aria-label="Dates">
          <label htmlFor="du">Du</label>
          <input id="du" name="du" defaultValue={view.du} {...days} />
          <label htmlFor="au">au</label>
          <input id="au" name="au" defaultValue={view.au} {...days} />
        </LiveForm>
      )}
    </>
  );
}

export const periodOf = ({ per, du, au }: View) => readPeriod(per, du, au);
