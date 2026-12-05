/**
 * Service worker de Polymorphe : rend le site installable et garde sa
 * « coquille » (page d'entrée, scripts, styles, polices, icônes) pour qu'elle
 * s'ouvre vite, même avec un réseau lent.
 *
 * - L'API (`/api/…`) ne passe jamais par le cache : les fiches viennent
 *   toujours du serveur, la sauvegarde et les conflits restent fiables.
 * - Pages : le réseau d'abord, pour avoir toujours la dernière version ; la
 *   copie en cache ne sert que hors ligne.
 * - Fichiers compilés (`/assets/…`) : leur nom porte une empreinte, ils ne
 *   changent jamais. Le cache d'abord, puis le réseau.
 *
 * VERSION est remplacée à chaque compilation (voir vite.config.ts) : un
 * nouveau déploiement installe un nouveau service worker, qui vide les caches
 * de l'ancien.
 */
const VERSION = "dev";
const CACHE = `polymorphe-${VERSION}`;

/** Ce qui est gardé dès l'installation. */
const SHELL = ["/", "/manifest.webmanifest", "/icons/icon.svg", "/icons/icon-192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      // La nouvelle version prend la main sans attendre la fermeture des onglets :
      // les pages se chargent déjà depuis le réseau, rien ne casse.
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("polymorphe-") && key !== CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  // Seules les lectures du site lui-même passent par ici ; l'API jamais.
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(fromNetworkFirst(request));
    return;
  }
  event.respondWith(fromCacheFirst(request));
});

/**
 * Page demandée : le réseau, et la page d'entrée gardée en secours. Toutes
 * les adresses du site servent la même page d'entrée (le routeur du front
 * fait le reste) : on la range sous « / ».
 */
async function fromNetworkFirst(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put("/", response.clone());
    return response;
  } catch (error) {
    const cached = await cache.match("/");
    if (cached) return cached;
    throw error;
  }
}

/** Fichier statique : le cache, sinon le réseau (et on le garde). */
async function fromCacheFirst(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}
