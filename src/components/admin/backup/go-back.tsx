"use client";

import { useEffect, useState } from "react";

import { CodeField } from "@/components/account/secret-code";
import { plural } from "@/components/profile/profile-shared";
import { formatDate } from "@/lib/admin/format";
import { goBackAction, readLossesAction } from "@/lib/backup/actions";
import type { Job, Losses } from "@/lib/backup/types";
import { cn } from "cn";
import { Modal, ModalActions } from "../modal";
import { BUTTON_YELLOW, HINT, LINES, points } from "../ui";
import { CodeHelp, Problem, useStep } from "./shared";

/** `copy` null: the last return is undone. */
export function GoBack({ copy, children, className }: { copy: { name: string; at: string } | null; children: string; className: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className} aria-label={copy ? `${children} au ${formatDate(new Date(copy.at))}` : undefined}>
        {children}
      </button>
      {open && <GoBackWindow copy={copy} onClose={() => setOpen(false)} />}
    </>
  );
}

function GoBackWindow({ copy, onClose }: { copy: { name: string; at: string } | null; onClose: () => void }) {
  const [losses, setLosses] = useState<Losses | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [started, setStarted] = useState(false);
  const { busy, problem, ask } = useStep();
  const name = copy?.name ?? null;

  useEffect(() => {
    let gone = false;
    readLossesAction(name).then(
      (answer) => {
        if (gone) return;
        if (answer.ok) setLosses(answer.losses);
        else setFailed(answer.message);
      },
      () => !gone && setFailed("Pas de réseau. Réessaie."),
    );
    return () => {
      gone = true;
    };
  }, [name]);

  if (started) return <Progress undo={!copy} onClose={onClose} />;
  const lost =
    losses &&
    [
      losses.movements > 0 && `${plural(losses.movements, "mouvement")} de points`,
      losses.accounts > 0 && (losses.accounts === 1 ? "1 nouveau compte" : `${losses.accounts} nouveaux comptes`),
      losses.matches > 0 && `${plural(losses.matches, "partie")} dans l’historique`,
      losses.deposits > 0 && `${plural(losses.deposits, "dépôt")} accepté${losses.deposits > 1 ? "s" : ""}`,
      losses.exclusions > 0 && `${plural(losses.exclusions, "exclusion")} à refaire`,
    ].filter((text) => text !== false);

  return (
    <Modal
      wide
      title={copy ? "Revenir en arrière ?" : "Annuler le retour ?"}
      subtitle={copy ? `Le site redevient comme le ${formatDate(new Date(copy.at))}.` : "Le site redevient comme juste avant le retour."}
      onClose={onClose}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void ask(() => goBackAction(name, code)).then((answer) => (answer ? setStarted(true) : setCode("")));
        }}
      >
        <h3 className="mt-4 font-bold">{copy ? "Ce qui sera perdu depuis cette copie" : "Ce qui sera perdu depuis le retour"}</h3>
        {failed ? (
          <Problem>{failed}</Problem>
        ) : !lost ? (
          <p className={cn(HINT, "mt-1")}>On compte…</p>
        ) : lost.length === 0 ? (
          <p className="mt-1 text-[15px]">Rien : aucun mouvement, aucun compte, aucune partie.</p>
        ) : (
          <ul className={cn(LINES, "mt-1.5 rounded-xl bg-[#fde8e5] px-4 text-[15px] font-semibold text-[#a92318] divide-[#f6cfc9]")}>
            {lost.map((text) => (
              <li key={text} className="py-2">
                {text}
              </li>
            ))}
          </ul>
        )}
        {losses && losses.paid.length > 0 && (
          <div className="mt-3 rounded-xl bg-[#fff0bf] px-4 py-3 text-[15px] leading-[22px] text-[#6e4a00]">
            <strong className="font-bold">Déjà payés en vrai : note-les, et ne les paie pas deux fois.</strong>
            <ul className="mt-1 max-h-40 overflow-y-auto">
              {losses.paid.map((paid, index) => (
                <li key={index}>
                  {paid.who}, {points(paid.points)}, le {formatDate(new Date(paid.at.replace(" ", "T")))}
                </li>
              ))}
            </ul>
          </div>
        )}
        {losses && losses.playing > 0 && (
          <p className="mt-3 rounded-xl bg-[#fff0bf] px-4 py-3 text-[15px] leading-[22px] font-semibold text-[#6e4a00]">
            {plural(losses.playing, "partie")} payante{losses.playing > 1 ? "s" : ""} en cours. Attends la fin si tu peux.
          </p>
        )}
        <p className="mt-3 text-[15px] leading-[22px]">Tout le monde devra se reconnecter. L’état de maintenant est gardé : tu pourras {copy ? "annuler pendant 7 jours" : "le retrouver dans les copies"}.</p>
        <CodeField id="back-code" label="Ton code secret" value={code} onChange={setCode} />
        <CodeHelp />
        <ModalActions danger onClose={onClose} disabled={code.length !== 6 || !losses} pending={busy} error={problem}>
          {copy ? "Revenir" : "Annuler le retour"}
        </ModalActions>
      </form>
    </Modal>
  );
}

/** Follows the program. When it is over the session is gone too: it belonged to the other base. */
function Progress({ undo, onClose }: { undo: boolean; onClose: () => void }) {
  const [job, setJob] = useState<Job | null>(null);
  const [over, setOver] = useState(false);
  useEffect(() => {
    if (over || job?.state === "failed") return;
    const timer = setInterval(async () => {
      const answer = await fetch("/api/admin/backup/state", { redirect: "manual" }).catch(() => null);
      if (!answer) return;
      if (answer.type === "opaqueredirect" || answer.status === 401) return setOver(true);
      if (!answer.ok) return;
      const { job: next } = (await answer.json()) as { job: Job | null };
      if (next?.state === "done") setOver(true);
      else if (next) setJob(next);
    }, 1500);
    return () => clearInterval(timer);
  }, [over, job?.state]);

  const failed = job?.state === "failed";
  return (
    <Modal title={over ? "C’est fini" : failed ? "Ça n’a pas marché" : undo ? "On annule le retour" : "On revient en arrière"} onClose={onClose}>
      <div aria-live="polite" className="mt-4 text-[16px] leading-6">
        {over ? (
          <>
            <p>{undo ? "L’état d’avant est de nouveau en place." : "L’ancienne version est en place."} Reconnecte-toi pour continuer.</p>
            {/* A full load: nothing of the other base stays on the screen. */}
            {/* eslint-disable-next-line @next/next/no-location-assign-relative-destination */}
            <button type="button" onClick={() => window.location.assign("/sign-in?redirect=/admin/sauvegardes")} className={cn(BUTTON_YELLOW, "mt-5 h-12 w-full text-base")}>
              Me reconnecter
            </button>
          </>
        ) : failed ? (
          <Problem>{job.error}</Problem>
        ) : (
          <>
            <p className="font-bold">{job?.step ?? "On commence"}…</p>
            <p className={cn(HINT, "mt-1")}>Ça continue même si tu fermes cette fenêtre.</p>
          </>
        )}
      </div>
    </Modal>
  );
}
