"use client";

import { useState } from "react";

import { CodeField } from "@/components/account/secret-code";
import { addKeyAction, keySavedAction, showKeyAction } from "@/lib/backup/actions";
import { cn } from "cn";
import { Modal, ModalActions, useAdminAction } from "../modal";
import { BUTTON_MAUVE, BUTTON_YELLOW, FIELD, LABEL } from "../ui";
import { CodeHelp, Problem, useStep } from "./shared";

export function KeyButtons({ saved }: { saved: boolean }) {
  const [open, setOpen] = useState<"show" | "add" | null>(null);
  const close = () => setOpen(null);
  return (
    <div className="mt-3 flex flex-wrap gap-2.5">
      <button type="button" onClick={() => setOpen("show")} className={cn(saved ? BUTTON_MAUVE : BUTTON_YELLOW, "h-11 px-4 text-[15px] max-sm:w-full")}>
        Voir la clé
      </button>
      <button type="button" onClick={() => setOpen("add")} className={cn(BUTTON_MAUVE, "h-11 px-4 text-[15px] max-sm:w-full")}>
        Ajouter une ancienne clé
      </button>
      {open === "show" && <ShowKey onClose={close} />}
      {open === "add" && <OldKey onClose={close} />}
    </div>
  );
}

function ShowKey({ onClose }: { onClose: () => void }) {
  const [code, setCode] = useState("");
  const [key, setKey] = useState<string | null>(null);
  const { busy, problem, ask } = useStep();
  const saved = useAdminAction({ inWindow: true });
  return (
    <Modal title="La clé des copies" subtitle="Sans elle, personne ne peut lire une copie. Toi non plus." onClose={onClose}>
      {key ? (
        <>
          <code className="mt-4 block rounded-xl bg-[#f1edfb] p-3.5 text-sm leading-5 break-all select-all">{key}</code>
          <p className="mt-3 text-[15px] leading-[22px]">Garde-la dans un gestionnaire de mots de passe ou sur un papier. Jamais au même endroit que les copies.</p>
          <a
            href={`data:text/plain;charset=utf-8,${encodeURIComponent(`${key}\n`)}`}
            download="cle-sauvegardes-game-arena.txt"
            className={cn(BUTTON_MAUVE, "mt-4 h-12 w-full text-base")}
          >
            Télécharger la clé
          </a>
          <Problem>{saved.error}</Problem>
          <button type="button" disabled={saved.pending} onClick={() => void saved.run(keySavedAction, onClose)} className={cn(BUTTON_YELLOW, "mt-2.5 h-12 w-full text-base")}>
            Je l’ai gardée
          </button>
        </>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void ask(() => showKeyAction(code)).then((answer) => (answer ? setKey(answer.key) : setCode("")));
          }}
        >
          <CodeField autoFocus id="key-code" label="Ton code secret" value={code} onChange={setCode} />
          <CodeHelp />
          <ModalActions onClose={onClose} disabled={code.length !== 6} pending={busy} error={problem}>
            Voir la clé
          </ModalActions>
        </form>
      )}
    </Modal>
  );
}

function OldKey({ onClose }: { onClose: () => void }) {
  const [key, setKey] = useState("");
  const { pending, error, run } = useAdminAction({ inWindow: true });
  return (
    <Modal title="Ajouter une ancienne clé" subtitle="Pour lire les copies d’un serveur perdu ou remplacé." onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void run(() => addKeyAction(key), onClose);
        }}
      >
        <label htmlFor="old-key" className={cn(LABEL, "mt-5")}>
          La clé
        </label>
        <textarea id="old-key" required autoComplete="off" spellCheck={false} value={key} onChange={(event) => setKey(event.target.value)} placeholder="AGE-SECRET-KEY-1…" className={cn(FIELD, "mt-2 block h-[96px] py-3")} />
        <ModalActions onClose={onClose} disabled={!key.trim()} pending={pending} error={error}>
          Ajouter
        </ModalActions>
      </form>
    </Modal>
  );
}
