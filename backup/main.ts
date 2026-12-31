/**
 * The backup program: it runs next to the site, never in it. It keeps its own
 * settings and its own list in /data, so that going back in time cannot
 * remove them. Only the site speaks to it (see src/lib/backup/client.ts).
 */
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, readdirSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";

import type { BackupSettings, BackupState, Copy, Job, NewPlace, PlaceKind } from "../src/lib/backup/types";
import { canUndo, copyBase, dateInside, forgetBefore, lossesSince, reopen, restoreBase, sizeOf, undoRestore } from "./database";
import { connect, fetchCopy, follow, forget, hostKeyOf, reasonOf, startSignIn } from "./places";
import { copyIsDue, downloadDue, FIRST, nameOf, nextSlot, readName, tooOld } from "./plan";
import { addKey, COPIES, isOurs, mark, prepare, readJson, Refused, secretKey, sshPublicKey, writeJson } from "./tools";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const UNDO_DAYS = 7;
const MAX_FILE = 2 * 1024 ** 3;

interface KeptPlace {
  id: string;
  kind: PlaceKind;
  label: string;
  folder: string;
  root: string;
  ok: boolean | null;
  checkedAt: string | null;
  downSince: string | null;
  told: boolean;
  error: string | null;
  copies: { name: string; size: number }[];
}
interface Actor {
  id: string;
  email: string;
}
/** What the site must do for us. It waits here until the site answers. */
type Event = { after: number } & (
  | { mail: { title: string; text: string; reason?: string } }
  | { erase: string[] }
  | { done: { kind: Job["kind"]; copy: string | null; actor: Actor } }
);

const settings = readJson<BackupSettings>("settings.json", FIRST);
const kept = readJson("state.json", {
  places: [] as KeptPlace[],
  events: [] as Event[],
  error: null as string | null,
  failedAt: 0,
  reminderSince: null as string | null,
  remindedFor: null as string | null,
  downloadedAt: null as string | null,
  keySaved: false,
  job: null as Job | null,
  returnedAt: null as string | null,
});
const save = () => writeJson("state.json", kept);
const say = (event: Event) => {
  kept.events.push(event);
  save();
};
const mail = (title: string, text: string, reason?: string) => say({ after: 0, mail: { title, text, reason } });

const now = () => new Date().toISOString();
const ours = (name: string) => {
  const read = readName(name);
  return read !== null && isOurs(read.mark);
};
const here = () => readdirSync(COPIES).filter(ours);
const sent = () => here().filter((name) => readName(name)!.kind !== "import").map((name) => ({ name, size: sizeOf(name) }));

/** One thing at a time touches the database. */
let busy: "copy" | "job" | null = null;
async function alone<T>(what: "copy" | "job", task: () => Promise<T>): Promise<T> {
  if (busy) throw new Refused(busy === "copy" ? "Une copie est en cours. Attends un moment." : "Un retour en arrière est en cours. Attends la fin.");
  busy = what;
  try {
    return await task();
  } finally {
    busy = null;
  }
}

async function copyNow(kind: "auto" | "main") {
  try {
    const name = await alone("copy", () => copyBase(kind));
    Object.assign(kept, { error: null, failedAt: 0 });
    save();
    void Promise.all(kept.places.map(followPlace));
    return name;
  } catch (error) {
    if (error instanceof Refused) throw error;
    console.error("[backup] copy failed:", error);
    if (!kept.error) mail("La sauvegarde n’a pas marché", "La copie de la base n’a pas pu être faite. On essaie encore toutes les 5 minutes.");
    Object.assign(kept, { error: "La dernière copie n’a pas marché.", failedAt: Date.now() });
    save();
    throw new Refused("La copie n’a pas marché. Réessaie dans un moment.");
  }
}

const following = new Set<string>();
async function followPlace(place: KeptPlace) {
  if (following.has(place.id)) return;
  following.add(place.id);
  try {
    place.copies = await follow(place.id, place.root, sent(), settings.rhythm, ours);
    Object.assign(place, { ok: true, error: null, downSince: null, told: false });
  } catch (error) {
    console.error(`[backup] ${place.label}:`, error);
    Object.assign(place, { ok: false, error: reasonOf(error), downSince: place.downSince ?? now() });
    if (!place.told && Date.now() - Date.parse(place.downSince!) >= 30 * MINUTE) {
      place.told = true;
      mail("Les copies ne partent plus", `Les copies de la base n’arrivent plus à « ${place.label} » depuis 30 minutes. Elles restent sur le serveur et partiront dès son retour.`, place.error ?? undefined);
    }
  } finally {
    place.checkedAt = now();
    following.delete(place.id);
    save();
  }
}

/** Everywhere we know, the newest first. */
function copies(): Copy[] {
  const all = new Map<string, Copy>();
  const add = (name: string, size: number, place: string) => {
    const { at, kind } = readName(name)!;
    const copy = all.get(name) ?? { name, at: at.toISOString(), kind, size, places: [] };
    copy.places.push(place);
    all.set(name, copy);
  };
  for (const name of here()) add(name, sizeOf(name), "here");
  for (const place of kept.places) for (const { name, size } of place.copies) if (ours(name)) add(name, size, place.id);
  return [...all.values()].sort((a, b) => b.at.localeCompare(a.at));
}

const due = () => downloadDue(new Date(), settings.reminder, kept.downloadedAt ? new Date(kept.downloadedAt) : null, new Date(kept.reminderSince ?? Date.now()));

function state(): BackupState {
  const mine = sent();
  return {
    settings,
    copies: copies(),
    places: kept.places.map(({ id, kind, label, folder, ok, checkedAt, downSince, error, copies: there }) => ({
      id, kind, label, folder, ok, checkedAt, downSince, error,
      waiting: mine.filter(({ name }) => !there.some((one) => one.name === name)).length,
    })),
    nextAt: settings.rhythm.on ? nextSlot(new Date(), settings.rhythm).toISOString() : null,
    error: kept.error,
    copying: busy === "copy",
    downloadDue: due()?.toISOString() ?? null,
    downloadedAt: kept.downloadedAt,
    keySaved: kept.keySaved,
    // A failure of yesterday is no news.
    job: kept.job?.state === "failed" && Date.now() - Date.parse(kept.job.startedAt) > DAY ? null : kept.job,
    undoUntil: kept.returnedAt && new Date(Date.parse(kept.returnedAt) + UNDO_DAYS * DAY).toISOString(),
  };
}

/** Brings the copy here when only another place has it. */
async function pathOf(name: string): Promise<string> {
  if (!ours(name)) throw new Refused("Cette copie n’existe pas.");
  const path = join(COPIES, name);
  if (existsSync(path)) return path;
  const place = kept.places.find(({ copies: there }) => there.some((one) => one.name === name));
  if (!place) throw new Refused("Cette copie n’existe plus.");
  await fetchCopy(place.id, place.root, name).catch((error) => {
    console.error("[backup] fetch failed:", error);
    throw new Refused(`« ${place.label} » : ${reasonOf(error)}`);
  });
  return path;
}

/** Answers at once: the page follows `job`. */
function launch(kind: Job["kind"], copy: string | null, actor: Actor) {
  if (busy) throw new Refused(busy === "copy" ? "Une copie est en cours. Attends un moment." : "Un retour en arrière est déjà en cours.");
  if (copy && !ours(copy)) throw new Refused("Cette copie n’existe pas.");
  const job: Job = { kind, copy, step: "On commence", state: "running", error: null, startedAt: now() };
  kept.job = job;
  save();
  const step = (text: string) => {
    job.step = text;
    save();
  };
  void alone("job", async () => {
    const path = copy && (await pathOf(copy));
    step("On garde une copie de maintenant");
    // The old version stays on the server anyway. Without it, a broken database could never go back.
    await copyBase("avant").catch((error) => {
      if (!path) throw error;
      console.error("[backup] no copy of now:", error);
    });
    const again = path ? await restoreBase(path, step) : await undoRestore(step);
    // Undone: there is nothing left to undo.
    kept.returnedAt = path ? now() : null;
    say({ after: 0, done: { kind, copy, actor } });
    if (again.length) say({ after: 0, erase: again });
    Object.assign(job, { state: "done", step: "C’est fini" });
  })
    .catch((error) => {
      console.error("[backup] return failed:", error);
      Object.assign(job, { state: "failed", error: `${error instanceof Refused ? error.message : "Le retour n’a pas marché."} Rien n’a changé.` });
    })
    .finally(save);
}

// ---------------------------------------------------------------------------
// The site
// ---------------------------------------------------------------------------

const secret = process.env.REALTIME_TOKEN_SECRET ?? "";
if (secret.length < 16) throw new Error("REALTIME_TOKEN_SECRET is missing");
const token = createHmac("sha256", secret).update("backup").digest("hex");
const SITE = process.env.SITE_URL ?? "http://game-platform:3000";

async function tellSite() {
  for (const event of [...kept.events]) {
    if (event.after > Date.now()) continue;
    const answer = await fetch(`${SITE}/api/internal/backup`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(event),
      signal: AbortSignal.timeout(60_000),
    }).catch(() => null);
    // The site is away: everything waits.
    if (!answer) return;
    const left = answer.ok ? ((await answer.json()) as { left?: string[] }).left : null;
    if (left?.length) Object.assign(event, { erase: left, after: Date.now() + 60 * MINUTE });
    else if (answer.ok) kept.events = kept.events.filter((one) => one !== event);
    else event.after = Date.now() + 5 * MINUTE;
    save();
  }
}

/** Every 15 seconds. Whatever was missed while we were stopped is done now. */
async function tick() {
  await tellSite();
  if (busy) return;
  const auto = here().map((name) => readName(name)!).filter(({ kind }) => kind === "auto").map(({ at }) => at.getTime());
  if (Date.now() - kept.failedAt > 5 * MINUTE && copyIsDue(new Date(), settings.rhythm, auto.length ? new Date(Math.max(...auto)) : null)) await copyNow("auto").catch(() => {});

  const slot = due()?.toISOString();
  if (slot && slot !== kept.remindedFor) {
    kept.remindedFor = slot;
    mail("Télécharge la copie de la base", "C’est l’heure de ta copie à la main. Ouvre la page Sauvegardes, télécharge la dernière copie et garde-la loin du serveur.");
  }
  for (const name of tooOld(here(), settings.rhythm, new Date())) rmSync(join(COPIES, name), { force: true });
  if (kept.returnedAt && Date.now() - Date.parse(kept.returnedAt) > UNDO_DAYS * DAY) {
    await forgetBefore();
    kept.returnedAt = null;
    save();
  }
  await Promise.all(kept.places.filter(({ checkedAt }) => !checkedAt || Date.now() - Date.parse(checkedAt) >= 5 * MINUTE).map(followPlace));
}

const place = (id: string | null) => {
  const found = kept.places.find((one) => one.id === id);
  if (!found) throw new Refused("Cet endroit n’est plus là.");
  return found;
};

type Handler = (request: Request, query: URLSearchParams) => unknown;
const ROUTES: Record<string, Handler> = {
  "GET /state": state,
  "POST /settings": async (request) => {
    const next = (await request.json()) as BackupSettings;
    // A reminder which starts now does not complain about yesterday.
    if (next.reminder.on && JSON.stringify(next.reminder) !== JSON.stringify(settings.reminder)) kept.reminderSince = now();
    Object.assign(settings, { rhythm: next.rhythm, reminder: next.reminder });
    writeJson("settings.json", settings);
    save();
  },
  "POST /copy": async () => ({ name: await copyNow("main") }),
  "GET /file": async (_, query) => {
    const name = query.get("name") ?? "";
    const file = Bun.file(await pathOf(name));
    kept.downloadedAt = now();
    save();
    return new Response(file, { headers: { "Content-Length": String(file.size) } });
  },
  "POST /import": async (request) => {
    const path = join(COPIES, `${randomBytes(8).toString("hex")}.partial`);
    try {
      if (!request.body || Number(request.headers.get("content-length") ?? 0) > MAX_FILE) throw new Refused("Ce fichier est vide ou trop grand.");
      const writer = Bun.file(path).writer();
      let size = 0;
      for await (const part of request.body as unknown as AsyncIterable<Uint8Array>) {
        if ((size += part.length) > MAX_FILE) throw new Refused("Ce fichier est trop grand.");
        writer.write(part);
        await writer.flush();
      }
      await writer.end();
      const name = nameOf(mark(), await dateInside(path), "import");
      renameSync(path, join(COPIES, name));
      return { name };
    } finally {
      rmSync(path, { force: true });
    }
  },
  "DELETE /file": (_, query) => {
    const name = query.get("name") ?? "";
    if (readName(name)?.kind !== "import") throw new Refused("Seul un fichier importé s’enlève à la main.");
    rmSync(join(COPIES, name), { force: true });
  },
  "GET /key": () => ({ key: secretKey() }),
  "POST /key-saved": () => {
    kept.keySaved = true;
    save();
  },
  "POST /key": async (request) => addKey(((await request.json()) as { key: string }).key),
  "GET /ssh-key": () => ({ key: sshPublicKey() }),
  "POST /host": async (request) => {
    const { host, port } = (await request.json()) as { host: string; port: number };
    return hostKeyOf(host, port);
  },
  "POST /sign-in": async (request) => {
    const { kind, id, secret: own } = (await request.json()) as { kind: "drive" | "onedrive" | "dropbox"; id?: string; secret?: string };
    return { link: await startSignIn(kind, id, own) };
  },
  "POST /place": async (request) => {
    const asked = (await request.json()) as NewPlace;
    const id = randomBytes(6).toString("hex");
    const root = await connect(id, asked).catch((error) => {
      console.error("[backup] not connected:", error);
      throw new Refused(reasonOf(error));
    });
    const added: KeptPlace = { id, kind: asked.kind, label: asked.label, folder: asked.folder, root, ok: true, checkedAt: null, downSince: null, told: false, error: null, copies: [] };
    kept.places.push(added);
    save();
    await followPlace(added);
  },
  "DELETE /place": (_, query) => {
    const { id } = place(query.get("id"));
    kept.places = kept.places.filter((one) => one.id !== id);
    forget(id);
    save();
  },
  "POST /check": async (_, query) => followPlace(place(query.get("id"))),
  "GET /losses": (_, query) => {
    const read = readName(query.get("name") ?? "");
    if (!read) throw new Refused("Cette copie n’existe pas.");
    return lossesSince(read.at);
  },
  "GET /losses-undo": () => lossesSince(new Date(kept.returnedAt ?? Date.now())),
  "POST /restore": async (request) => {
    const { name, actor } = (await request.json()) as { name: string; actor: Actor };
    launch("restore", name, actor);
  },
  "POST /undo": async (request) => launch("undo", null, ((await request.json()) as { actor: Actor }).actor),
};

const known = (request: Request) => {
  const [a, b] = [Buffer.from(request.headers.get("authorization") ?? ""), Buffer.from(`Bearer ${token}`)];
  return a.length === b.length && timingSafeEqual(a, b);
};

await prepare();
for (const name of readdirSync(COPIES)) if (name.endsWith(".partial")) rmSync(join(COPIES, name));
if (kept.job?.state === "running") {
  // Stopped in the middle: both names changed, or none.
  Object.assign(kept.job, { state: "failed", error: "Le retour a été coupé. Regarde le site, puis recommence si besoin." });
  save();
}
await reopen().catch((error) => console.error("[backup] database not reached:", error));
if (kept.returnedAt && !(await canUndo().catch(() => true))) kept.returnedAt = null;

Bun.serve({
  hostname: process.env.HOSTNAME_LISTEN ?? "0.0.0.0",
  port: Number(process.env.PORT ?? 8090),
  maxRequestBodySize: MAX_FILE,
  idleTimeout: 255,
  async fetch(request) {
    const { pathname, searchParams } = new URL(request.url);
    if (pathname === "/health") return new Response("ok");
    if (!known(request)) return Response.json({ message: "Accès refusé." }, { status: 401 });
    const route = ROUTES[`${request.method} ${pathname}`];
    if (!route) return Response.json({ message: "Introuvable." }, { status: 404 });
    try {
      const answer = await route(request, searchParams);
      return answer instanceof Response ? answer : Response.json(answer ?? {});
    } catch (error) {
      if (error instanceof Refused) return Response.json({ message: error.message }, { status: 409 });
      console.error(`[backup] ${request.method} ${pathname}:`, error);
      return Response.json({ message: "La sauvegarde a eu un problème. Réessaie dans un moment." }, { status: 500 });
    }
  },
});
console.log("[backup] ready");

for (;;) {
  await tick().catch((error) => console.error("[backup]", error));
  await Bun.sleep(15_000);
}
