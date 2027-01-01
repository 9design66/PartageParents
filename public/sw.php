<?php
// Service worker : ouvre l'appli sans réseau et affiche les alertes.
// Servi par PHP pour reprendre automatiquement le numéro de version de l'appli.
require __DIR__ . '/../app/version.php';
header('Content-Type: application/javascript; charset=utf-8');
header('Cache-Control: no-cache');
header('Service-Worker-Allowed: /');
?>
const VERSION = <?= json_encode(APP_VERSION) ?>;
const CACHE = 'tiagoparents-' + VERSION;
const FICHIERS = [
  '/', '/index.html', '/css/app.css', '/manifest.webmanifest', '/fonts/archivo.woff2',
  '/js/main.js', '/js/api.js', '/js/ui.js', '/js/calcul.js', '/js/compte.js', '/js/alertes.js', '/js/signaler.js', '/js/pictos.js', '/js/attente.js',
  '/icons/ticket-192.png', '/icons/ticket-512.png', '/icons/ticket-alerte.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FICHIERS.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin || e.request.method !== 'GET') return;
  // L'API n'est jamais mise en cache ici (l'appli garde sa propre copie des données)
  if (url.pathname.startsWith('/api/') || url.pathname.endsWith('.php')) return;
  // Page et fichiers : cache d'abord. Le cache porte le numéro de version, donc il est remplacé à chaque mise en ligne.
  const cle = e.request.mode === 'navigate' ? '/index.html' : e.request;
  e.respondWith(caches.match(cle).then((r) => r || fetch(e.request)));
});

// L'alerte reçue est vide : le téléphone vient chercher le texte ici, avec la session du parent.
const montrer = (titre, body, tag) => self.registration.showNotification(titre, { body, tag, renotify: true, icon: '/icons/ticket-192.png', badge: '/icons/ticket-alerte.png', lang: 'fr' });
/** Le rappel du mois ne s'affiche qu'une fois par téléphone */
async function premierRappel(mois) {
  const c = await caches.open(CACHE), deja = await c.match('/rappel');
  if (deja && await deja.text() === mois) return false;
  await c.put('/rappel', new Response(mois));
  return true;
}
self.addEventListener('push', (e) => {
  e.waitUntil((async () => {
    let montre = false;
    try {
      const r = await fetch('/api/nouveautes', { credentials: 'same-origin', cache: 'no-store' });
      const { nouveautes: n = [], rappel = null } = r.ok ? await r.json() : {};
      if (rappel && await premierRappel(rappel.mois)) {
        await montrer(rappel.titre, rappel.texte, 'rappel');
        montre = true;
      } else if (n.length) {
        const nom = { papa: 'Papa ', maman: 'Maman ' }[n[0].parent] || '';
        await montrer(nom + n[0].texte, n.length > 1 ? `et ${n.length - 1} autre${n.length > 2 ? 's changements' : ' changement'}` : 'Suivi des dépenses partagées', 'depenses');
        montre = true;
        self.navigator.setAppBadge?.(n.length).catch(() => {});
      }
    } catch { /* sans réseau ou déconnecté : message général */ }
    if (!montre) await montrer('Dépenses partagées', 'Il y a du nouveau. Ouvre l’appli pour voir.', 'depenses');
  })());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((c) => (c[0] ? c[0].focus() : self.clients.openWindow('/'))));
});
