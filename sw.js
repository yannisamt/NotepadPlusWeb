/* Mode hors ligne : réseau d'abord, cache en secours. */
const CACHE = 'npw-2';
const CORE = ['./', 'index.html', 'manifest.webmanifest', 'img/app.svg', 'css/metro.css', 'css/icons.css', 'css/app.css',
  ...'util encoding hash languages documents settings files edit search view tools macros menus statusbar'.split(' ').map(f => `js/${f}.js`),
  ...'ace ext-language_tools ext-modelist ext-static_highlight mode-text theme-textmate'.split(' ').map(f => `vendor/ace/${f}.js`)];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(location.origin)) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true })));
});
