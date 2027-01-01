"use client";

import { useState } from "react";

import { addPlaceAction, askHostAction, checkPlaceAction, forgetPlaceAction, openSignInAction } from "@/lib/backup/actions";
import type { NewPlace, PlaceKind } from "@/lib/backup/types";
import { cn } from "cn";
import { Modal, ModalActions, useAdminAction } from "../modal";
import { BUTTON_MAUVE, BUTTON_PINK, BUTTON_YELLOW, FOCUS, HINT, LINK, SMALL } from "../ui";
import { Field, Problem, useStep } from "./shared";
import { PLACES } from "./texts";

export function PlaceButtons({ id, label }: { id: string; label: string }) {
  const [asking, setAsking] = useState(false);
  const check = useAdminAction();
  const forget = useAdminAction({ inWindow: true });
  return (
    <span className="flex gap-2">
      <button type="button" disabled={check.pending} onClick={() => void check.run(() => checkPlaceAction(id))} className={cn(BUTTON_MAUVE, SMALL)} aria-label={`Essayer ${label}`}>
        {check.pending ? "On essaie…" : "Essayer"}
      </button>
      <button type="button" onClick={() => setAsking(true)} className={cn(BUTTON_PINK, SMALL)} aria-label={`Oublier ${label}`}>
        Oublier
      </button>
      {asking && (
        <Modal title={`Oublier « ${label} » ?`} onClose={() => setAsking(false)}>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void forget.run(() => forgetPlaceAction(id, label), () => setAsking(false));
            }}
          >
            <p className="mt-3 text-[15px] leading-[22px]">Les copies n’y seront plus envoyées. Celles qui y sont déjà restent là-bas.</p>
            <ModalActions danger onClose={() => setAsking(false)} pending={forget.pending} error={forget.error}>
              Oublier
            </ModalActions>
          </form>
        </Modal>
      )}
    </span>
  );
}

export function AddPlace() {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<PlaceKind | null>(null);
  const close = () => {
    setOpen(false);
    setKind(null);
  };
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={cn(BUTTON_MAUVE, "mt-3 h-11 w-full px-4 text-[15px] sm:w-auto")}>
        Ajouter un endroit
      </button>
      {open && (
        <Modal wide title={kind ? PLACES[kind].name : "Où envoyer les copies ?"} subtitle={kind ? undefined : "Tu peux en ajouter plusieurs."} onClose={close}>
          {kind ? (
            <PlaceForm kind={kind} onBack={() => setKind(null)} onDone={close} />
          ) : (
            <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
              {(Object.keys(PLACES) as PlaceKind[]).map((one) => (
                <li key={one}>
                  <button
                    type="button"
                    onClick={() => setKind(one)}
                    className={cn("h-full w-full cursor-pointer rounded-[14px] border-[1.5px] border-[#d5cde8] bg-white px-4 py-3 text-left hover:border-[#5b3fd0] hover:bg-[#f8f6fd]", FOCUS)}
                  >
                    <strong className="block text-base font-bold">{PLACES[one].name}</strong>
                    <span className={HINT}>{PLACES[one].text}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Modal>
      )}
    </>
  );
}

function CopyText({ label, text }: { label: string; text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="mt-2 rounded-xl bg-[#f1edfb] p-3">
      <code className="block text-[13px] leading-[18px] break-all select-all">{text}</code>
      <button
        type="button"
        onClick={() => void navigator.clipboard?.writeText(text).then(() => setCopied(true), () => {})}
        className={cn(BUTTON_MAUVE, "mt-2 h-10 bg-white px-3.5 text-sm")}
      >
        {copied ? "Copié" : label}
      </button>
    </div>
  );
}

/** Google refuses new accounts on the access every rclone shares: each site needs its own. */
function GoogleSteps() {
  return (
    <>
      <p className="mt-4 text-[15px] leading-[22px]">Google demande un accès à ton nom. C’est gratuit, à faire une seule fois :</p>
      <ol className="mt-2 grid list-decimal gap-1.5 pl-5 text-[15px] leading-[22px]">
        <li>
          Ouvre{" "}
          <a href="https://console.cloud.google.com" target="_blank" rel="noreferrer" className={LINK}>
            console.cloud.google.com
          </a>{" "}
          et crée un projet.
        </li>
        <li>Cherche «&nbsp;Google Drive API&nbsp;» et active-la.</li>
        <li>Dans «&nbsp;Écran de consentement OAuth&nbsp;», choisis «&nbsp;Externe&nbsp;», puis «&nbsp;Publier l’application&nbsp;». En mode «&nbsp;Test&nbsp;», Google coupe l’accès après 7 jours.</li>
        <li>Dans «&nbsp;Clients&nbsp;», crée un client «&nbsp;Application de bureau&nbsp;». Google te donne les deux codes à coller ici.</li>
      </ol>
    </>
  );
}

const isCloud = (kind: PlaceKind) => kind === "drive" || kind === "onedrive" || kind === "dropbox";

function PlaceForm({ kind, onBack, onDone }: { kind: PlaceKind; onBack: () => void; onDone: () => void }) {
  const [typed, setTyped] = useState<Record<string, string>>({
    label: PLACES[kind].name,
    folder: kind === "sftp" ? "sauvegardes/game-arena" : "Sauvegardes Game Arena",
    port: "22",
    region: "auto",
  });
  const [host, setHost] = useState<{ hostKey: string; print: string; sshKey: string } | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const step = useStep();
  const add = useAdminAction({ inWindow: true });
  const field = (id: string, label: string, more: Partial<Parameters<typeof Field>[0]> = {}) => (
    <Field required id={`place-${id}`} label={label} value={typed[id] ?? ""} onChange={(event) => setTyped({ ...typed, [id]: event.target.value })} {...more} />
  );
  const own = (required: boolean) => (
    <>
      {field("id", "Identifiant client", { required })}
      {field("secret", "Code secret du client", { required, type: "password", autoComplete: "new-password" })}
    </>
  );
  const cloud = isCloud(kind);
  // First who answers there, or the link of the account; then the place itself.
  const ready = kind === "sftp" ? host !== null : cloud ? link !== null : true;

  async function next() {
    if (kind === "sftp" && !host) {
      const answer = await step.ask(() => askHostAction({ host: typed.host, port: Number(typed.port) }));
      if (answer) setHost(answer);
    } else if (cloud && !link) {
      const answer = await step.ask(() => openSignInAction({ kind, id: typed.id || undefined, secret: typed.secret || undefined }));
      if (answer) setLink(answer.link);
    } else {
      const place = { ...typed, kind, port: Number(typed.port), hostKey: host?.hostKey } as unknown as NewPlace;
      await add.run(() => addPlaceAction(place), onDone);
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void next();
      }}
    >
      {!(host || link) && field("label", "Son nom dans cette page", { maxLength: 60 })}
      {kind === "sftp" && !host && (
        <>
          <div className="grid gap-x-3 sm:grid-cols-[1fr_110px]">
            {field("host", "Adresse du serveur", { placeholder: "sauvegarde.exemple.com" })}
            {field("port", "Port", { inputMode: "numeric" })}
          </div>
          {field("user", "Compte sur ce serveur", { placeholder: "sauvegarde", hint: "Un compte qui sert seulement aux copies, jamais « root »." })}
          {field("folder", "Dossier")}
        </>
      )}
      {host && (
        <ol className="mt-4 grid list-decimal gap-4 pl-5 text-[15px] leading-[22px]">
          <li>
            Sur l’autre serveur, ajoute cette ligne dans le fichier <code>~/.ssh/authorized_keys</code> du compte « {typed.user} » :
            <CopyText label="Copier la ligne" text={host.sshKey} />
          </li>
          <li>
            Vérifie que c’est bien ton serveur. Son empreinte est :<code className="mt-1 block text-[13px] break-all">{host.print}</code>
          </li>
          <li>Appuie sur « Connecter ». Un petit fichier est écrit, relu, puis effacé.</li>
        </ol>
      )}
      {kind === "s3" && (
        <>
          {field("endpoint", "Adresse du stockage", { type: "url", placeholder: "https://…" })}
          <div className="grid gap-x-3 sm:grid-cols-2">
            {field("bucket", "Compartiment (bucket)")}
            {field("region", "Région", { required: false })}
            {field("accessKey", "Clé d’accès")}
            {field("secretKey", "Clé secrète", { type: "password", autoComplete: "new-password" })}
          </div>
          {field("folder", "Dossier")}
        </>
      )}
      {kind === "webdav" && (
        <>
          {field("url", "Adresse WebDAV", { type: "url", placeholder: "https://…/remote.php/dav/files/nom" })}
          {field("user", "Compte")}
          {field("password", "Mot de passe d’application", { type: "password", autoComplete: "new-password" })}
          {field("folder", "Dossier")}
        </>
      )}
      {cloud && !link && (
        <>
          {field("folder", "Dossier", { hint: kind === "drive" ? "Il est créé pour toi. Le site ne voit que ses propres fichiers, jamais les autres." : undefined })}
          {kind === "drive" ? (
            <>
              <GoogleSteps />
              {own(true)}
            </>
          ) : (
            <details className="mt-4 text-[15px]">
              <summary className={cn("cursor-pointer rounded font-bold text-[#5b3fd0]", FOCUS)}>J’ai ma propre application {PLACES[kind].name}</summary>
              {own(false)}
            </details>
          )}
        </>
      )}
      {link && (
        <ol className="mt-4 grid list-decimal gap-4 pl-5 text-[15px] leading-[22px]">
          <li>
            Ouvre ce lien et accepte avec ton compte.
            <a href={link} target="_blank" rel="noreferrer" className={cn(BUTTON_YELLOW, "mt-2 h-11 w-full px-4 text-[15px]")}>
              Ouvrir {PLACES[kind].name}
            </a>
          </li>
          <li>
            À la fin, une page ne s’ouvre pas : <strong>c’est normal</strong>. Copie toute son adresse, en haut du navigateur.
          </li>
          <li>
            Colle-la ici, dans les 15 minutes.
            {field("answer", "Adresse de la page", { placeholder: "http://127.0.0.1:53682/?state=…" })}
          </li>
        </ol>
      )}
      <Problem>{step.problem ?? add.error}</Problem>
      <div className="mt-7 grid grid-cols-[2fr_3fr] gap-2.5">
        <button type="button" onClick={host ? () => setHost(null) : link ? () => setLink(null) : onBack} className={cn(BUTTON_MAUVE, "h-12 px-2 text-base")}>
          Retour
        </button>
        <button type="submit" disabled={step.busy || add.pending} className={cn(BUTTON_YELLOW, "h-12 px-2 text-base")}>
          {step.busy || add.pending ? "Un instant…" : ready ? "Connecter" : "Continuer"}
        </button>
      </div>
    </form>
  );
}
