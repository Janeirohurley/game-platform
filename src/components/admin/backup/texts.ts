import type { CopyKind, PlaceKind } from "@/lib/backup/types";

export const PLACES: Record<PlaceKind, { name: string; text: string }> = {
  sftp: { name: "Un autre serveur", text: "Par SSH, avec une clé. Aucun mot de passe." },
  drive: { name: "Google Drive", text: "Avec ton propre accès Google, gratuit. On t’explique comment." },
  onedrive: { name: "OneDrive", text: "Tu autorises une fois avec ton compte Microsoft." },
  dropbox: { name: "Dropbox", text: "Tu autorises une fois avec ton compte Dropbox." },
  s3: { name: "Stockage S3", text: "Amazon, Cloudflare R2, Backblaze, Wasabi, MinIO…" },
  webdav: { name: "Nextcloud ou WebDAV", text: "Avec l’adresse WebDAV et un mot de passe d’application." },
};

export const KINDS: Record<CopyKind, string> = {
  auto: "Automatique",
  main: "Faite à la main",
  avant: "Juste avant un retour",
  import: "Fichier importé",
};

export const sizeText = (bytes: number) =>
  bytes < 1_000_000 ? `${Math.max(1, Math.round(bytes / 1000)).toLocaleString("fr-FR")} Ko` : `${(bytes / 1_000_000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo`;
