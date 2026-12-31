import type { ReactNode } from "react";
import type { Metadata } from "next";

import { Copies } from "@/components/admin/backup/copies";
import { CopyNow } from "@/components/admin/backup/copy-now";
import { GoBack } from "@/components/admin/backup/go-back";
import { KeyButtons } from "@/components/admin/backup/key";
import { AddPlace, PlaceButtons } from "@/components/admin/backup/places";
import { BackupSettingsForm } from "@/components/admin/backup/settings-form";
import { PLACES } from "@/components/admin/backup/texts";
import { BLOCK, BUTTON_MAUVE, EmptyBlock, HINT, LINES, PageHeader, Pill, SMALL, TITLE } from "@/components/admin/ui";
import { plural } from "@/components/profile/profile-shared";
import { agoText, formatDate } from "@/lib/admin/format";
import { requireAdminSession } from "@/lib/admin/session";
import { readBackup } from "@/lib/backup/client";
import { cn } from "cn";

export const metadata: Metadata = {
  title: "Sauvegardes — Administration",
};

function Notice({ red, children }: { red?: boolean; children: ReactNode }) {
  return (
    <div className={cn("mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-[14px] px-4 py-3 text-[15px] leading-[22px] font-semibold", red ? "bg-[#fde8e5] text-[#a92318]" : "bg-[#fff0bf] text-[#6e4a00]")}>
      {children}
    </div>
  );
}

const SECTION = cn(BLOCK, "mt-4 px-4 pt-3.5 pb-4 lg:px-6 lg:pt-5 lg:pb-5");

/** The copies of the database: when, where, and the way back. */
export default async function AdminBackupPage() {
  await requireAdminSession();
  const backup = await readBackup();
  if (!backup) {
    return (
      <>
        <PageHeader title="Sauvegardes" subtitle="Les copies de la base, et le retour en arrière." />
        <EmptyBlock icon="warning" color="#e23a2b" title="Le programme de sauvegarde ne répond pas">
          Aucune copie ne se fait pour le moment. Relance-le sur le serveur, puis actualise cette page.
        </EmptyBlock>
      </>
    );
  }

  const { copies, places, settings, job } = backup;
  const last = copies.find(({ kind }) => kind !== "import");
  const summary = last ? `Dernière copie ${agoText(new Date(last.at))}` : "Aucune copie pour le moment";
  return (
    <>
      <PageHeader title="Sauvegardes" subtitle={`${summary}${backup.nextAt ? `, la prochaine le ${formatDate(new Date(backup.nextAt))}` : ""}.`} phoneSubtitle={summary}>
        <CopyNow />
      </PageHeader>

      {job?.state === "running" && <Notice>Un retour en arrière est en cours : {job.step.toLowerCase()}.</Notice>}
      {job?.state === "failed" && <Notice red>Dernier retour en arrière : {job.error}</Notice>}
      {backup.undoUntil && (
        <Notice>
          <span>Le site est revenu en arrière. Tu peux l’annuler jusqu’au {formatDate(new Date(backup.undoUntil))}.</span>
          <GoBack copy={null} className={cn(BUTTON_MAUVE, SMALL, "bg-white")}>
            Annuler le retour
          </GoBack>
        </Notice>
      )}
      {backup.error && <Notice red>{backup.error} On essaie encore toutes les 5 minutes.</Notice>}
      {backup.downloadDue && <Notice>C’est l’heure de ta copie à la main : télécharge la dernière copie, plus bas.</Notice>}
      {!settings.rhythm.on && !settings.reminder.on && <Notice red>Rien n’est allumé : aucune copie ne se fera seule.</Notice>}
      {!backup.keySaved && copies.length > 0 && <Notice>Garde la clé loin du serveur. Sans elle, les copies sont illisibles.</Notice>}

      <BackupSettingsForm key={JSON.stringify(settings)} initial={settings} />

      <section className={SECTION}>
        <h2 className={TITLE}>Où vont les copies</h2>
        <ul className={cn(LINES, "mt-1.5")}>
          <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
            <span className="min-w-0 flex-1 basis-64">
              <strong className="font-bold">Ce serveur</strong>
              <span className={cn(HINT, "block")}>Toujours. Si le serveur est perdu, ces copies le sont aussi.</span>
            </span>
            <Pill tone="green">Toujours là</Pill>
          </li>
          {places.map((place) => (
            <li key={place.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
              <span className="min-w-0 flex-1 basis-64">
                <span className="flex flex-wrap items-center gap-2">
                  <strong className="font-bold break-words">{place.label}</strong>
                  {place.ok === null ? <Pill tone="grey">Pas encore essayé</Pill> : place.ok ? <Pill tone="green">Connecté</Pill> : <Pill tone="red">Coupé</Pill>}
                </span>
                <span className={cn(HINT, "block break-words")}>
                  {PLACES[place.kind].name}, dossier {place.folder}
                  {place.checkedAt && `, essayé ${agoText(new Date(place.checkedAt))}`}
                </span>
                {!place.ok && place.error && (
                  <span className="block text-sm font-semibold text-[#a92318]">
                    {place.error}
                    {place.waiting > 0 && ` ${plural(place.waiting, "copie")} en attente.`}
                  </span>
                )}
              </span>
              <PlaceButtons id={place.id} label={place.label} />
            </li>
          ))}
        </ul>
        {places.length === 0 && <p className="text-[15px] font-semibold text-[#a92318]">Ajoute au moins un endroit hors du serveur.</p>}
        <AddPlace />
      </section>

      <section className={SECTION}>
        <h2 className={TITLE}>Les copies</h2>
        {copies.length === 0 && <p className={cn(HINT, "mt-1")}>Aucune copie pour le moment. Allume les copies automatiques, ou fais-en une.</p>}
        <Copies copies={copies} places={{ here: "ce serveur", ...Object.fromEntries(places.map(({ id, label }) => [id, label])) }} />
      </section>

      <section className={SECTION}>
        <h2 className={TITLE}>La clé</h2>
        <p className={cn(HINT, "mt-0.5")}>Chaque copie est fermée avec cette clé avant de partir. Garde-la ailleurs : elle rouvre les copies si le serveur est perdu.</p>
        <KeyButtons saved={backup.keySaved} />
      </section>
    </>
  );
}
