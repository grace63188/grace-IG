/* 校長IG中心 Service Worker（App 化第一階段）：只為了可安裝，並確保頁面永遠是最新版
   - 頁面（導覽、HTML）：一律走網路；只有網路失敗時才顯示離線頁 offline.html。頁面本身不寫入快取
   - 帶版本參數的站內資源（assets/…?v=版本）：快取優先，版本不同即視為新檔
   - data/*.json（直播、PODCAST、活動、諮詢、設定）：一律走網路，不經快取
   - 其他網域（資料中心 GAS、事件追蹤、IP 查詢、LINE／Google 登入、字型）與非 GET 請求：完全不經手，交由瀏覽器處理
   - 每次部署更新 VERSION（與 index.html 的資源版本相同）：新版立即接手（skipWaiting＋clients.claim），舊版快取於 activate 時刪除 */
const VERSION = '20261226d';
const PREFIX = 'grace-ig-';
const CACHE = PREFIX + VERSION;
const OFFLINE = new URL('offline.html', self.registration.scope).href;
const SCOPE_PATH = new URL(self.registration.scope).pathname;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.add(new Request(OFFLINE, { cache: 'reload' }))).catch(() => {}).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
    .catch(() => {})
    .then(() => self.clients.claim()));
});

/** 請求分類：'page'（導覽／HTML，網路優先＋離線頁）、'asset'（帶 ?v= 的站內資源，快取優先）、''（不經手） */
function route(req) {
  if (req.method !== 'GET') return '';
  let u;
  try { u = new URL(req.url); } catch (e) { return ''; }
  if (u.origin !== self.location.origin || !u.pathname.startsWith(SCOPE_PATH)) return '';
  const p = u.pathname.slice(SCOPE_PATH.length);
  if (p.startsWith('data/')) return '';
  if (req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html')) return 'page';
  if (p.startsWith('assets/') && u.searchParams.has('v')) return 'asset';
  return '';
}

self.addEventListener('fetch', (e) => {
  const req = e.request, kind = route(req);
  if (kind === 'page') {
    e.respondWith(fetch(req).catch(() => caches.match(OFFLINE).then((r) => r || Response.error())));
  } else if (kind === 'asset') {
    e.respondWith(caches.open(CACHE).then((c) => c.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res && res.ok && res.type === 'basic') c.put(req, res.clone()).catch(() => {});
      return res;
    }))).catch(() => fetch(req)));
  }
});
