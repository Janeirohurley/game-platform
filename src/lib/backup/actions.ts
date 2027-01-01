"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { CodeError } from "@/lib/account/code-guard";
import { checkSecretCode } from "@/lib/account/secret-code";
import { writeAuditLog } from "@/lib/admin/audit";
import { adminMessage } from "@/lib/admin/messages";
import { requireAdminSession } from "@/lib/admin/session";
import { BackupError, callBackup } from "./client";
import type { Losses } from "./types";
import { newPlaceSchema, settingsSchema } from "./validation";

type Result<Extra = object> = ({ ok: true; message: string } & Extra) | { ok: false; message: string };
const PAGE = "/admin/sauvegardes";

const say = (error: unknown) => (error instanceof BackupError || error instanceof CodeError ? error.message : adminMessage(error));

/** One action of the page: the guard, the journal, then a sentence. `action` null: nothing to write in the journal. */
async function act<Extra extends object>(
  action: string | null,
  details: Record<string, unknown>,
  task: (actor: { id: string; email: string }) => Promise<{ message: string } & Extra>,
): Promise<Result<Extra>> {
  const session = await requireAdminSession();
  const actor = { id: session.user.id, email: session.user.email };
  try {
    const done = await task(actor);
    if (action) await writeAuditLog({ action, actor, status: "ok", details });
    revalidatePath(PAGE);
    return { ok: true, ...done };
  } catch (error) {
    const message = say(error);
    if (action) await writeAuditLog({ action, actor, status: "error", errorMessage: message, details });
    return { ok: false, message };
  }
}

const idSchema = z.string().regex(/^[0-9a-f]{12}$/);
const nameSchema = z.string().max(120);
const codeSchema = z.string().regex(/^\d{6}$/);

export const copyNowAction = async () =>
  act("backup.copy", {}, async () => {
    await callBackup("/copy", { method: "POST", ms: 120_000 });
    return { message: "La copie est faite." };
  });

export const saveBackupSettingsAction = async (input: unknown) =>
  act("backup.settings", {}, async () => {
    await callBackup("/settings", { method: "POST", json: settingsSchema.parse(input) });
    return { message: "C’est enregistré." };
  });

/** Who answers at this address, and the key to put there. */
export const askHostAction = async (input: unknown) =>
  act(null, {}, async () => {
    const json = z.object({ host: z.string().trim().min(1).max(253), port: z.int().min(1).max(65_535) }).parse(input);
    const [host, key] = await Promise.all([callBackup("/host", { method: "POST", json, ms: 40_000 }), callBackup("/ssh-key")]);
    return { message: "", ...((await host.json()) as { hostKey: string; print: string }), sshKey: ((await key.json()) as { key: string }).key };
  });

export const openSignInAction = async (input: unknown) =>
  act(null, {}, async () => {
    const own = z.string().trim().max(300).optional();
    const json = z.object({ kind: z.enum(["drive", "onedrive", "dropbox"]), id: own, secret: own }).parse(input);
    const answer = await callBackup("/sign-in", { method: "POST", json, ms: 30_000 });
    return { message: "", link: ((await answer.json()) as { link: string }).link };
  });

export async function addPlaceAction(input: unknown) {
  const place = newPlaceSchema.safeParse(input);
  return act("backup.place.add", place.success ? { kind: place.data.kind, label: place.data.label } : {}, async () => {
    if (!place.success) throw place.error;
    await callBackup("/place", { method: "POST", json: place.data, ms: 180_000 });
    return { message: `« ${place.data.label} » est connecté. Les copies y sont envoyées.` };
  });
}

export const forgetPlaceAction = async (id: unknown, label: unknown) =>
  act("backup.place.remove", { label: String(label).slice(0, 60) }, async () => {
    await callBackup(`/place?id=${idSchema.parse(id)}`, { method: "DELETE" });
    return { message: "Cet endroit est oublié. Les copies qui y sont restent là-bas." };
  });

export const checkPlaceAction = async (id: unknown) =>
  act(null, {}, async () => {
    await callBackup(`/check?id=${idSchema.parse(id)}`, { method: "POST", ms: 180_000 });
    return { message: "L’essai est fait." };
  });

export const showKeyAction = async (code: unknown) =>
  act("backup.key.show", {}, async (actor) => {
    await checkSecretCode(actor.id, codeSchema.parse(code));
    const answer = await callBackup("/key");
    return { message: "", key: ((await answer.json()) as { key: string }).key };
  });

export const keySavedAction = async () =>
  act(null, {}, async () => {
    await callBackup("/key-saved", { method: "POST" });
    return { message: "C’est noté. Garde bien ta clé." };
  });

export const addKeyAction = async (key: unknown) =>
  act("backup.key.add", {}, async () => {
    await callBackup("/key", { method: "POST", json: { key: z.string().max(2000).parse(key) } });
    return { message: "La clé est ajoutée. Ses copies apparaissent dans les 5 minutes." };
  });

export const removeImportAction = async (name: unknown) =>
  act("backup.import.remove", {}, async () => {
    await callBackup(`/file?name=${encodeURIComponent(nameSchema.parse(name))}`, { method: "DELETE" });
    return { message: "Le fichier importé est enlevé." };
  });

/** What a return would lose. Null: the return itself is undone. */
export const readLossesAction = async (name: unknown) =>
  act(null, {}, async () => {
    const path = name === null ? "/losses-undo" : `/losses?name=${encodeURIComponent(nameSchema.parse(name))}`;
    return { message: "", losses: (await (await callBackup(path, { ms: 30_000 })).json()) as Losses };
  });

/** Starts it: the window follows it with /api/admin/backup/state. The end is written in the journal of the base which comes back. */
export async function goBackAction(name: unknown, code: unknown) {
  const undo = name === null;
  return act(undo ? "backup.undo.start" : "backup.restore.start", undo ? {} : { copy: String(name).slice(0, 120) }, async (actor) => {
    await checkSecretCode(actor.id, codeSchema.parse(code));
    await callBackup(undo ? "/undo" : "/restore", { method: "POST", json: undo ? { actor } : { name: nameSchema.parse(name), actor } });
    return { message: "" };
  });
}
