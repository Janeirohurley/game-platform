"use client";

import { useState } from "react";

import { ZONE_HOURS } from "@/lib/admin/format";
import { setPauseAction } from "@/lib/admin/pause-actions";
import { cn } from "cn";
import { Modal, ModalActions, useAdminAction } from "./modal";
import { BLOCK, BUTTON_LILITA, BUTTON_MAUVE, FIELD, HINT, LABEL, SMALL, TITLE } from "./ui";

const HOUR = 3_600_000;
const SOON: [string, number][] = [["Dans 1 h", 1], ["Dans 3 h", 3], ["Dans 1 jour", 24], ["Dans 3 jours", 72]];

/** « 2027-01-02T18:00 », the hour of Burundi, as the field wants it. */
const toField = (time: number) => new Date(time + ZONE_HOURS * HOUR).toISOString().slice(0, 16);
const fromField = (text: string) => Date.parse(`${text}:00Z`) - ZONE_HOURS * HOUR;
const say = (text: string) =>
  new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", dateStyle: "full", timeStyle: "short" }).format(new Date(`${text}:00Z`));

export function PauseForm({ until }: { until: string | null }) {
  const [text, setText] = useState(until ? toField(Date.parse(until)) : "");
  const [asking, setAsking] = useState(false);
  const { pending, error, run } = useAdminAction({ inWindow: asking });

  return (
    <>
    <form
      onSubmit={(event) => {
        event.preventDefault();
        setAsking(true);
      }}
      className={cn(BLOCK, "max-w-[640px] px-4 pt-3.5 pb-5 lg:px-6 lg:pt-5")}
    >
      <h2 className={TITLE}>{until ? "Changer la date" : "Mettre le site en pause"}</h2>
      <label htmlFor="pause-until" className={cn(LABEL, "mt-3")}>
        Les joueurs pourront revenir le
      </label>
      <input
        id="pause-until"
        type="datetime-local"
        required
        value={text}
        onChange={(event) => setText(event.target.value)}
        aria-describedby="pause-hint"
        className={cn(FIELD, "mt-2 h-12 sm:max-w-80")}
      />
      <div className="mt-2.5 flex flex-wrap gap-2">
        {SOON.map(([label, hours]) => (
          <button key={label} type="button" onClick={() => setText(toField(Date.now() + hours * HOUR))} className={cn(BUTTON_MAUVE, SMALL)}>
            {label}
          </button>
        ))}
      </div>
      <p id="pause-hint" className={cn(HINT, "mt-2.5")}>
        C’est l’heure du Burundi. Le site se rouvre tout seul à cette date, et tu peux le rouvrir avant.
      </p>
      <button type="submit" disabled={pending} className={cn(BUTTON_LILITA, "mt-5 h-[50px] w-full px-6 sm:w-auto")}>
        {until ? "Changer la date" : "Mettre en pause"}
      </button>
    </form>
      {asking && (
        <Modal
          title={until ? "Changer la date ?" : "Mettre le site en pause ?"}
          subtitle={`Jusqu’au ${say(text)}. ${until ? "La page de pause montrera cette date." : "Les joueurs et les agents ne pourront plus entrer. Une partie déjà commencée peut se finir."}`}
          onClose={() => setAsking(false)}
        >
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void run(() => setPauseAction(new Date(fromField(text)).toISOString()), () => setAsking(false));
            }}
          >
            <ModalActions onClose={() => setAsking(false)} pending={pending} error={error}>
              {until ? "Changer" : "Mettre en pause"}
            </ModalActions>
          </form>
        </Modal>
      )}
    </>
  );
}

export function OpenSite() {
  const { pending, run } = useAdminAction();
  return (
    <button type="button" disabled={pending} onClick={() => void run(() => setPauseAction(null))} className={cn(BUTTON_LILITA, "h-[46px] px-5")}>
      {pending ? "Un instant…" : "Rouvrir maintenant"}
    </button>
  );
}
