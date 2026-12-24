// Service Worker do SOFT+.
// - Arquivo com "?v=" no endereço nunca muda de conteúdo: depois da primeira vez,
//   sai do aparelho na hora. Por isso TODA mudança de arquivo troca o "?v=".
// - O resto (a página, firebase-config.js, imagens) pergunta antes ao servidor, e
//   só usa o que está guardado sem internet. Como é a página que diz qual "?v="
//   usar, a atualização continua aparecendo sozinha na próxima abertura.

const CACHE_NAME = 'softplus-cache-v36';
const ARQUIVOS_BASE = [
  './',
  './index.html',
  './app.js?v=33',
  './modo-simples.js?v=33',
  './modo-simples.css?v=33',
  './relatorios-pdf.js?v=32',
  './agendas.js?v=31',
  './agenda-pdf.js?v=31',
  './firebase-config.js',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './logo-horizontal.png',
  './logo-simbolo.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ARQUIVOS_BASE.map((a) => new Request(a, { cache: 'no-cache' }))))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((nomes) =>
      Promise.all(nomes.filter((n) => n !== CACHE_NAME).map((n) => caches.delete(n)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  // Só cuida de requisições GET do mesmo site — o resto (Firebase, APIs
  // externas, etc.) segue direto pela rede, sem passar pelo cache.
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== location.origin) {
    return;
  }
  // "no-cache" não é "sem cache": o navegador pergunta se o arquivo mudou e só
  // baixa de novo se mudou. Assim nunca aparece uma página antiga.
  const daRede = () => fetch(event.request, { cache: 'no-cache' }).then((resposta) => {
    if (resposta.ok) {
      const copia = resposta.clone();
      event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copia)));
    }
    return resposta;
  });
  const guardado = () => caches.match(event.request);
  event.respondWith(new URL(event.request.url).searchParams.has('v')
    ? guardado().then((r) => r || daRede())
    : daRede().catch(guardado));
});
