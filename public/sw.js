/*
 * The site kept on the device, as an application does.
 *
 *  - /_next/static: the name changes with the content, so the copy is always right.
 *  - pictures, sounds, 3D: the copy at once, then the new one for the next time.
 *  - the pages of OPEN: the copy at once; when the site has another one since,
 *    the page is told and refreshes itself, without a reload.
 *  - every other page: the site only, and offline.html when it does not answer:
 *    no network, a server that restarts, or nothing after WAIT_MS.
 *  - once the first page is read, the others are made ready one by one: those of
 *    OPEN in full, those of AHEAD without their content, which stays personal.
 *
 * NEVER in OPEN: a page whose HTML holds something of one person
 * (points, name, messages) or of the administrators. Nothing of /api is touched.
 */
const VERSION = "v1";
const STATIC = `static-${VERSION}`;
const MEDIA = `media-${VERSION}`;
const PAGES = `pages-${VERSION}`;
const OFFLINE = "/offline.html";

const OPEN = ["/", "/games", "/how-it-works", "/community"];
/** The programs of the chess board (Stockfish, Draco) are in /chess. */
const AHEAD = ["/parties", "/leaderboard", "/sign-in", "/sign-up", "/games/ludo/prepare"];
const FILES = /^\/chess\/|\.(?:png|jpe?g|webp|svg|ico|mp3|ogg|wav|glb|exr|ktx2|wasm|ttf|woff2)$/;
/** An old copy of a page names files which may have left the cache. */
const DAY_MS = 24 * 60 * 60 * 1000;
/** Written when all is ready; gone when the site changes. */
const READY = "/ready";
/** Past that, a page is not coming. */
const WAIT_MS = 15_000;
/** What the door of the site says when nobody is behind it: an error of the site itself stays shown. */
const GATEWAY = [502, 503, 504];
const MAX = { [STATIC]: 600, [MEDIA]: 400 };

/** The pages shown from their copy, by tab: does the site have another one? */
const checks = new Map();

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(PAGES)
      .then((cache) => cache.add(new Request(OFFLINE, { cache: "reload" })))
      .then(() => caches.open(MEDIA))
      .then((cache) => cache.add("/apercus/lilita-one.ttf"))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const mine = [STATIC, MEDIA, PAGES];
      for (const name of await caches.keys()) if (!mine.includes(name)) await caches.delete(name);
      for (const [name, max] of Object.entries(MAX)) {
        const cache = await caches.open(name);
        const keys = await cache.keys();
        for (const key of keys.slice(0, Math.max(0, keys.length - max))) await cache.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

/** A full disk must never stop the site. */
async function keep(name, request, response) {
  try {
    await (await caches.open(name)).put(request, response);
  } catch (error) {
    console.warn("[sw]", error);
  }
}

async function fromStatic(request) {
  const copy = await caches.match(request, { cacheName: STATIC });
  if (copy) return copy;
  const response = await fetch(request);
  if (response.status === 200) await keep(STATIC, request, response.clone());
  return response;
}

async function fromMedia(event) {
  const { request } = event;
  const copy = await caches.match(request, { cacheName: MEDIA });
  const fresh = fetch(request).then(async (response) => {
    if (response.status === 200) await keep(MEDIA, request, response.clone());
    return response;
  });
  if (!copy) return fresh;
  event.waitUntil(fresh.catch(() => {}));
  return copy;
}

/** The device emptied its copies: still not the page of the browser. */
const BARE = `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Game Arena</title>
<body style="margin:0;min-height:100vh;display:grid;place-content:center;gap:16px;padding:24px;text-align:center;color:#fff;background:#33207a;font:18px/1.5 system-ui">
<h1 style="margin:0">Tu es hors connexion</h1><p style="margin:0">Vérifie ton réseau, puis réessaie.</p>
<button onclick="location.reload()" style="min-height:52px;border:0;border-radius:16px;background:#f6b71c;color:#14102b;font:700 19px system-ui">Réessayer</button>`;

const offline = async () =>
  (await caches.match(OFFLINE, { cacheName: PAGES }).catch(() => undefined)) ??
  new Response(BARE, { headers: { "Content-Type": "text/html; charset=utf-8" } });

/** A page of the site, or a failure when the site is not there. */
async function ask(request) {
  const response = await fetch(request);
  if (GATEWAY.includes(response.status)) throw new Error(`site: ${response.status}`);
  return response;
}

const inTime = (answer) =>
  Promise.race([answer, new Promise((_, reject) => setTimeout(reject, WAIT_MS, new Error("site: no answer")))]);

async function fromOpen(event, url) {
  const key = url.href;
  const copy = await caches.match(key, { cacheName: PAGES });
  const age = Date.now() - Date.parse(copy?.headers.get("date") ?? "");
  const before = copy && age < DAY_MS ? copy.clone().text() : null;

  const fresh = ask(event.request).then(async (response) => {
    if (response.status === 200) {
      const html = await response.clone().text();
      const old = await before;
      await keep(PAGES, key, response.clone());
      if (old !== null && old !== html) await (await caches.open(PAGES)).delete(READY);
      return { response, changed: old !== null && old !== html };
    }
    // Sent elsewhere (an agent has their own space): no copy for them.
    if (response.type === "opaqueredirect") await (await caches.open(PAGES)).delete(key);
    return { response, changed: response.type === "opaqueredirect" };
  });

  if (before === null) {
    return inTime(fresh).then(({ response }) => response, () => copy ?? offline());
  }
  const check = fresh.then(({ changed }) => changed, () => false);
  checks.set(event.resultingClientId, check);
  event.waitUntil(check);
  return copy;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || request.headers.has("range")) return;

  if (request.mode === "navigate") {
    if (url.pathname.startsWith("/api/")) return;
    // What follows « ? » is written in the HTML: those pages come from the site.
    event.respondWith(OPEN.includes(url.pathname) && !url.search ? fromOpen(event, url) : inTime(ask(request)).catch(offline));
  } else if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(fromStatic(request));
  } else if (url.pathname === "/_next/image" || (FILES.test(url.pathname) && !url.pathname.startsWith("/api/"))) {
    event.respondWith(fromMedia(event));
  }
});

const isOld = (copy) => !(Date.now() - Date.parse(copy?.headers.get("date") ?? "") < DAY_MS);

/** One file after the other, behind everything the visitor asks for, and as nobody: no cookie. */
async function prepare() {
  const pages = await caches.open(PAGES);
  if (!isOld(await pages.match(READY))) return;
  const ask = (path) => fetch(path, { credentials: "omit", priority: "low" });
  for (const path of [...OPEN, ...AHEAD]) {
    const response = await ask(path);
    if (response.status !== 200 || response.redirected) continue;
    const html = await response.clone().text();
    if (OPEN.includes(path)) await keep(PAGES, path, response);
    const files = new Set(html.match(/\/_next\/static\/[\w./~%-]+\.(?:js|css|woff2)|(?<=src=")\/(?!_next)[\w./-]+\.(?:svg|png|webp|jpg)/g));
    for (const file of files) {
      const name = file.startsWith("/_next/") ? STATIC : MEDIA;
      if (await caches.match(file, { cacheName: name })) continue;
      const got = await ask(file);
      if (got.status === 200) await keep(name, file, got);
    }
  }
  await keep(PAGES, READY, new Response("", { headers: { date: new Date().toUTCString() } }));
}

let preparing;

self.addEventListener("message", (event) => {
  const { source, data } = event;
  if (data === "prepare") {
    // Without a network it starts again at the next visit, where it stopped.
    preparing ??= prepare().catch(() => {}).finally(() => (preparing = undefined));
    event.waitUntil(preparing);
    return;
  }
  if (data !== "is-it-fresh" || !source) return;
  event.waitUntil(
    (async () => {
      const changed = await checks.get(source.id);
      checks.delete(source.id);
      if (changed) source.postMessage("changed");
    })(),
  );
});
