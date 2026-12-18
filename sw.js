/* Service worker do Manual PEC · CAPS AD.
   Este arquivo é gerado por ferramentas/build.py a partir de sw.template.js. Não edite sw.js à mão. */
const VERSAO = '2026.12.18-69bd98d';
const CACHE = 'manual-pec-' + VERSAO;

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const lista = await (await fetch('precache.json?v=' + VERSAO, { cache: 'no-store' })).json();
    const cache = await caches.open(CACHE);
    // baixa tudo de novo (sem usar o cache HTTP do navegador)
    await Promise.all(lista.map(async (url) => {
      const r = await fetch(url + (url.includes('?') ? '&' : '?') + 'v=' + VERSAO, { cache: 'no-store' });
      if (!r.ok) throw new Error('Falha ao baixar ' + url);
      await cache.put(new URL(url, self.registration.scope).href, r);
    }));
  })());
  // não chama skipWaiting: o app pergunta antes de atualizar
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('manual-pec-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => {
  if (e.data === 'ATUALIZAR') self.skipWaiting();
  if (e.data === 'VERSAO') {
    if (e.ports && e.ports[0]) e.ports[0].postMessage({ versao: VERSAO });
    else if (e.source) e.source.postMessage({ versao: VERSAO });
  }
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.includes('/admin/')) return; // painel de edição sempre direto da internet
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (req.mode === 'navigate') {
      return (await cache.match(new URL('./', self.registration.scope).href)) ||
             (await cache.match(new URL('index.html', self.registration.scope).href)) || fetch(req);
    }
    const chave = url.origin + url.pathname;
    const salvo = await cache.match(chave);
    if (salvo) return salvo;
    try {
      const r = await fetch(req);
      if (r.ok) cache.put(chave, r.clone());
      return r;
    } catch (err) {
      return new Response('', { status: 504, statusText: 'Sem internet' });
    }
  })());
});
