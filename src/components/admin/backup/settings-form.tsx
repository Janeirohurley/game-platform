"use client";

import { useState } from "react";

import { Switch } from "@/components/ui/switch";
import { saveBackupSettingsAction } from "@/lib/backup/actions";
import type { BackupSettings } from "@/lib/backup/types";
import { cn } from "cn";
import { useAdminAction } from "../modal";
import { BLOCK, BUTTON_YELLOW, Choices, HINT, TITLE } from "../ui";
import { Field } from "./shared";

function Head({ id, title, text, on, onChange }: { id: string; title: string; text: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div>
        <h2 id={id} className={TITLE}>
          {title}
        </h2>
        <p className={cn(HINT, "mt-0.5")}>{text}</p>
      </div>
      <span className="grid h-11 w-16 shrink-0 place-items-center">
        <Switch
          aria-labelledby={id}
          checked={on}
          onCheckedChange={onChange}
          className="scale-[1.45] after:-inset-x-2 after:-inset-y-2 data-checked:bg-[#12a35a] data-unchecked:bg-[#c9bfe0]"
        />
      </span>
    </div>
  );
}

const number = (text: string) => (/^\d{1,4}$/.test(text.trim()) ? Number(text) : NaN);

/** When a copy leaves by itself, and when somebody must take one by hand. */
export function BackupSettingsForm({ initial }: { initial: BackupSettings }) {
  const [rhythm, setRhythm] = useState(initial.rhythm);
  const [reminder, setReminder] = useState(initial.reminder);
  const [all, setAll] = useState(String(initial.rhythm.keepAll));
  const [days, setDays] = useState(String(initial.rhythm.keepDays));
  const { pending, run } = useAdminAction();
  const next = { rhythm: { ...rhythm, keepAll: number(all), keepDays: number(days) }, reminder };
  const problem = !(next.rhythm.keepAll >= 1 && next.rhythm.keepAll <= 365 && next.rhythm.keepDays <= 3650)
    ? "Écris un nombre de jours, de 1 à 365 puis jusqu’à 3650."
    : next.rhythm.keepDays < next.rhythm.keepAll
      ? "Le deuxième nombre doit être au moins égal au premier."
      : null;
  const changed = JSON.stringify(next) !== JSON.stringify(initial);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!problem) void run(() => saveBackupSettingsAction(next));
      }}
      className="grid gap-4 lg:grid-cols-2"
    >
      <section className={cn(BLOCK, "min-w-0 px-4 pt-3.5 pb-5 lg:px-6 lg:pt-5")}>
        <Head id="auto" title="Copies automatiques" text="Elles partent seules vers tous tes endroits." on={rhythm.on} onChange={(on) => setRhythm({ ...rhythm, on })} />
        <Choices
          className="mt-3.5"
          label="Une copie toutes les"
          value={String(rhythm.every) as "1"}
          onChange={(value) => setRhythm({ ...rhythm, every: Number(value) as 1 })}
          options={(["1", "3", "6", "12", "24"] as const).map((value) => ({ value: value as "1", label: `${value} h` }))}
        />
        <Field
          id="auto-at"
          type="time"
          required
          label={rhythm.every === 24 ? "À quelle heure ?" : "Une des copies part à"}
          hint="Heure du Burundi."
          value={rhythm.at}
          onChange={(event) => setRhythm({ ...rhythm, at: event.target.value })}
        />
        <div className="grid gap-x-3 sm:grid-cols-2">
          <Field id="keep-all" inputMode="numeric" label="Tout garder pendant (jours)" value={all} onChange={(event) => setAll(event.target.value)} aria-invalid={problem !== null} />
          <Field id="keep-days" inputMode="numeric" label="Puis une par jour jusqu’à (jours)" value={days} onChange={(event) => setDays(event.target.value)} aria-invalid={problem !== null} />
        </div>
        <p className={cn(HINT, "mt-1.5", problem && "font-semibold text-[#a92318]")} role={problem ? "alert" : undefined}>
          {problem ?? "Les plus vieilles sont effacées partout. La dernière copie reste toujours."}
        </p>
      </section>
      <section className={cn(BLOCK, "flex min-w-0 flex-col px-4 pt-3.5 pb-5 lg:px-6 lg:pt-5")}>
        <Head id="hand" title="Copie à la main" text="Un mail et une alerte te rappellent de télécharger une copie." on={reminder.on} onChange={(on) => setReminder({ ...reminder, on })} />
        <Choices
          className="mt-3.5"
          label="Me le rappeler"
          value={String(reminder.every) as "1"}
          onChange={(value) => setReminder({ ...reminder, every: Number(value) as 1 })}
          options={[
            { value: "1" as const, label: "Chaque jour" },
            { value: "7" as "1", label: "Chaque semaine" },
            { value: "30" as "1", label: "Tous les 30 jours" },
          ]}
        />
        <Field id="hand-at" type="time" required label="À quelle heure ?" hint="Heure du Burundi." value={reminder.at} onChange={(event) => setReminder({ ...reminder, at: event.target.value })} />
        <button type="submit" disabled={pending || problem !== null || !changed} className={cn(BUTTON_YELLOW, "mt-6 h-12 w-full text-[15px] lg:mt-auto")}>
          {pending ? "Un instant…" : changed ? "Enregistrer les réglages" : "Réglages enregistrés"}
        </button>
      </section>
    </form>
  );
}
