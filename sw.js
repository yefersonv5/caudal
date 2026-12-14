// Caudal: guarda la app en el teléfono para abrir rápido y sin internet.
const CACHE = 'caudal-v175';
const SHELL = ['./', './index.html', './supabase.js', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable.png', './apple-touch-icon.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // Red primero para tener siempre la última versión. Si no hay internet, o la señal es tan mala que tarda
  // más de 3 segundos, abre con la copia guardada; la descarga sigue y actualiza la copia para la próxima vez.
  const red = fetch(e.request, { cache:'no-cache' }).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; });
  const guardada = () => caches.match(e.request).then(r => r || caches.match('./index.html'));
  const espera = new Promise(ok => setTimeout(ok, 3000)).then(guardada).then(r => r || red);
  e.respondWith(Promise.race([red.catch(guardada), espera]));
});

// Avisos: notificaciones que manda la función "avisos" de Supabase.
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (_) { d = { title:'Caudal', body:e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Caudal', { body:d.body || '', tag:d.tag || 'caudal', icon:'./icon-192.png', badge:'./icon-192.png', data:{ url:d.url || './' } }));
});
// El repaso del día abre la hoja de efectivo: a la app abierta se le avisa con un mensaje; si está cerrada, va en la dirección.
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const efectivo = e.notification.tag === 'diario';
  e.waitUntil(self.clients.matchAll({ type:'window', includeUncontrolled:true }).then(cs => {
    for (const c of cs) { if ('focus' in c) { if (efectivo) c.postMessage({ abrir:'efectivo' }); return c.focus(); } }
    return self.clients.openWindow(efectivo ? './?abrir=efectivo' : (e.notification.data && e.notification.data.url || './'));
  }));
});
