<?php
// Service worker : permet d'ouvrir l'appli sans réseau.
// Servi par PHP pour reprendre automatiquement le numéro de version de l'appli.
require __DIR__ . '/../app/version.php';
header('Content-Type: application/javascript; charset=utf-8');
header('Cache-Control: no-cache');
header('Service-Worker-Allowed: /');
?>
const VERSION = <?= json_encode(APP_VERSION) ?>;
const CACHE = 'partage-' + VERSION;
const FICHIERS = [
  '/', '/index.html', '/css/app.css', '/manifest.webmanifest', '/fonts/rubik.woff2',
  '/js/main.js', '/js/api.js', '/js/ui.js', '/js/calcul.js', '/js/compte.js',
  '/icons/icon-192.png', '/icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FICHIERS.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('partage-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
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
