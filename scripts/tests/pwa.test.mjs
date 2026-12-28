// App 化第一階段：manifest、head 標籤、圖示與分享縮圖、Service Worker 快取規則、加入主畫面模式（不需瀏覽器）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';
import { wire } from '../../assets/js/track.js';

const root = new URL('../../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const bin = (p) => readFileSync(new URL(p, root));
const html = read('index.html');
const privacy = read('privacy.html');
const V = (html.match(/assets\/js\/v6\.js\?v=(\w+)"/) || [])[1];
const SITE = 'https://grace63188.github.io/grace-IG/';

/** PNG 寬高（IHDR） */
const pngSize = (b) => [b.readUInt32BE(16), b.readUInt32BE(20)];
/** JPEG 寬高（第一個 SOF） */
function jpgSize(b) {
  let i = 2;
  while (i < b.length) {
    const m = b[i + 1], len = b.readUInt16BE(i + 2);
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
    i += 2 + len;
  }
  return null;
}

test('manifest：名稱、相對 start_url／scope、standalone、配色、語言', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.equal(m.name, '校長IG中心');
  assert.equal(m.short_name, '校長IG中心');
  assert.equal(m.start_url, './');
  assert.equal(m.scope, './');
  assert.equal(m.display, 'standalone');
  assert.equal(m.lang, 'zh-Hant-TW');
  assert.equal(m.theme_color, '#0F1015');
  assert.equal(m.background_color, '#0F1015');
  assert.match(html, new RegExp(`<meta name="theme-color" content="${m.theme_color}">`));
});

test('manifest 圖示：192／512 any、512 maskable，檔案存在且尺寸正確（assets/app/ 換圖只需取代檔案）', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  const want = [['192x192', 'any'], ['512x512', 'any'], ['512x512', 'maskable']];
  for (const [sizes, purpose] of want) {
    const ic = m.icons.find((x) => x.sizes === sizes && x.purpose === purpose);
    assert.ok(ic, `${sizes} ${purpose}`);
    assert.equal(ic.type, 'image/png');
    assert.match(ic.src, /^assets\/app\/[\w-]+\.png$/);
    assert.ok(existsSync(new URL(ic.src, root)), ic.src);
    assert.deepEqual(pngSize(bin(ic.src)), sizes.split('x').map(Number), ic.src);
  }
  assert.deepEqual(pngSize(bin('assets/app/apple-touch-icon.png')), [180, 180]);
  assert.deepEqual(pngSize(bin('assets/app/favicon-32.png')), [32, 32]);
  assert.deepEqual(pngSize(bin('assets/app/favicon-16.png')), [16, 16]);
  assert.deepEqual(pngSize(bin('assets/app/favicon-48.png')), [48, 48]);
  /* 分頁圖示（書套抽卡）：根目錄 favicon.ico 內含 16／32／48，PNG 皆為圓角透明底；不附 SVG（立體材質無法以向量忠實呈現） */
  const ico = bin('favicon.ico');
  assert.deepEqual([ico.readUInt16LE(0), ico.readUInt16LE(2), ico.readUInt16LE(4)], [0, 1, 3]);
  assert.deepEqual([0, 1, 2].map((i) => ico[6 + 16 * i]), [16, 32, 48]);
  for (const s of [16, 32, 48]) assert.equal(bin(`assets/app/favicon-${s}.png`)[25], 6, `favicon-${s} RGBA`);
  assert.ok(!existsSync(new URL('assets/app/favicon.svg', root)));
  const ver = (read('sw.js').match(/const VERSION = '([^']+)'/) || [])[1];
  const off = read('offline.html');
  for (const t of [
    `<link rel="icon" href="favicon.ico?v=${ver}" sizes="48x48">`,
    `<link rel="icon" type="image/png" sizes="16x16" href="assets/app/favicon-16.png?v=${ver}">`,
    `<link rel="apple-touch-icon" sizes="180x180" href="assets/app/apple-touch-icon.png?v=${ver}">`,
  ]) assert.ok(off.includes(t), `offline.html: ${t}`);
});

test('head：manifest、apple-touch-icon 180、favicon、theme-color、主畫面 App 標籤（index.html 與 privacy.html）', () => {
  const ver = (read('sw.js').match(/const VERSION = '([^']+)'/) || [])[1];
  assert.ok(ver);
  for (const [f, s] of [['index.html', html], ['privacy.html', privacy]]) {
    for (const t of [
      '<link rel="manifest" href="manifest.webmanifest">',
      `<link rel="apple-touch-icon" sizes="180x180" href="assets/app/apple-touch-icon.png?v=${ver}">`,
      `<link rel="icon" href="favicon.ico?v=${ver}" sizes="48x48">`,
      `<link rel="icon" type="image/png" sizes="48x48" href="assets/app/favicon-48.png?v=${ver}">`,
      `<link rel="icon" type="image/png" sizes="32x32" href="assets/app/favicon-32.png?v=${ver}">`,
      `<link rel="icon" type="image/png" sizes="16x16" href="assets/app/favicon-16.png?v=${ver}">`,
      '<meta name="theme-color" content="#0F1015">',
      '<meta name="mobile-web-app-capable" content="yes">',
      '<meta name="apple-mobile-web-app-capable" content="yes">',
      '<meta name="apple-mobile-web-app-status-bar-style" content="black">',
      '<meta name="application-name" content="校長IG中心">',
      '<meta name="apple-mobile-web-app-title" content="校長IG中心">',
    ]) assert.ok(s.includes(t), `${f}: ${t}`);
    assert.doesNotMatch(s, /assets\/img\/(favicon-32|apple-touch-icon)\.png/, f);
    assert.doesNotMatch(s, /favicon\.svg/, f);
  }
});

test('分享縮圖：og:image／twitter:image 為絕對 https 網址，1200×630，檔案存在', () => {
  const og = (html.match(/<meta property="og:image" content="([^"]+)">/) || [])[1];
  const tw = (html.match(/<meta name="twitter:image" content="([^"]+)">/) || [])[1];
  assert.ok(og && og.startsWith(SITE + 'assets/'), og);
  assert.equal(tw, og);
  assert.match(html, new RegExp(`<meta property="og:image:secure_url" content="${og.replace(/[?.]/g, '\\$&')}">`));
  assert.match(html, /<meta property="og:image:width" content="1200">/);
  assert.match(html, /<meta property="og:image:height" content="630">/);
  assert.match(html, /<meta property="og:image:type" content="image\/jpeg">/);
  const file = og.slice(SITE.length).split('?')[0];
  assert.deepEqual(jpgSize(bin(file)), [1200, 630], file);
});

test('Service Worker 註冊：只在支援時、載入後註冊，失敗不影響頁面；head 先接住安裝提示', () => {
  const s = html.slice(html.indexOf('beforeinstallprompt') - 80, html.indexOf('</script>', html.indexOf('beforeinstallprompt')));
  assert.match(s, /'serviceWorker' in navigator/);
  assert.match(s, /register\('sw\.js',\{scope:'\.\/',updateViaCache:'none'\}\)\.catch\(/);
  assert.match(s, /addEventListener\('load'/);
  assert.match(s, /^[\s\S]*try\{[\s\S]*\}catch\(e\)\{\}\}\)\(window\);$/);
  assert.match(s, /e\.preventDefault\(\);w\.__bip=e/);
  assert.ok(existsSync(new URL('offline.html', root)));
});

/* ---------- sw.js 在 vm 中執行，用假的 fetch 事件驗證分流 ---------- */
function loadSw() {
  const handlers = {}, deleted = [], put = [];
  let skipped = false, claimed = false;
  const store = new Map();
  const cache = { add: async () => {}, match: async (r) => store.get(r.url || r), put: async (r) => { put.push(r.url); } };
  const self = {
    registration: { scope: SITE },
    location: { origin: 'https://grace63188.github.io' },
    addEventListener: (t, fn) => { handlers[t] = fn; },
    skipWaiting: () => { skipped = true; return Promise.resolve(); },
    clients: { claim: () => { claimed = true; return Promise.resolve(); } },
  };
  const caches = {
    open: async () => cache, match: async () => undefined,
    keys: async () => ['grace-ig-20200101a', `grace-ig-${V}`, 'other-app-cache'],
    delete: async (k) => { deleted.push(k); return true; },
  };
  const ctx = vm.createContext({ self, caches, URL, Request: class { constructor(u) { this.url = u; } }, Response: { error: () => 'error' },
    fetch: async () => ({ ok: true, type: 'basic', clone() { return this; } }), Promise, console });
  vm.runInContext(read('sw.js') + '\n;globalThis.__t = { VERSION, CACHE, route };', ctx);
  const req = (url, { method = 'GET', mode = 'cors', accept = '*/*' } = {}) => ({ url, method, mode, headers: { get: (h) => (h === 'accept' ? accept : null) } });
  const fire = (r) => { let responded = false; handlers.fetch({ request: r, respondWith: () => { responded = true; } }); return responded; };
  return { ctx: ctx.__t, handlers, req, fire, deleted, put, flags: () => ({ skipped, claimed }) };
}

test('sw.js：快取版本與資源版本相同', () => {
  const { ctx } = loadSw();
  assert.equal(ctx.VERSION, V);
  assert.equal(ctx.CACHE, `grace-ig-${V}`);
});

test('sw.js：資料中心（GAS）、事件追蹤、IP 查詢、登入、字型等其他網域請求一律不經手', () => {
  const { req, fire } = loadSw();
  const gas = 'https://script.google.com/macros/s/AKfycbwkA7DXKZ6402Y4w6ZBTlzPItLIAmhZ35m5Z6UhI1zbDMZqr1TLKrvAs3kgxtBDmV0_hQ/exec';
  assert.equal(fire(req(gas, { method: 'POST' })), false, 'GAS POST（事件批次、登入）');
  assert.equal(fire(req(gas + '?a=visitor.me')), false, 'GAS GET');
  assert.equal(fire(req('https://script.googleusercontent.com/macros/echo?user_content_key=x')), false, 'GAS 轉址');
  assert.equal(fire(req('https://grace-hub-d8l.pages.dev/api/ip')), false, 'IP 查詢');
  assert.equal(fire(req('https://access.line.me/oauth2/v2.1/authorize?x=1', { mode: 'navigate', accept: 'text/html' })), false, 'LINE 授權頁');
  assert.equal(fire(req('https://accounts.google.com/gsi/client')), false, 'Google 登入');
  assert.equal(fire(req('https://fonts.googleapis.com/css2?family=Manrope')), false, '字型');
  assert.equal(fire(req(SITE + 'track', { method: 'POST' })), false, '同網域 POST（sendBeacon 等）');
});

test('sw.js：data/*.json（直播、PODCAST、活動、設定）一律走網路，即使帶 ?v=', () => {
  const { req, fire, ctx } = loadSw();
  for (const f of ['live', 'podcast', 'content', 'hub']) {
    assert.equal(fire(req(`${SITE}data/${f}.json?v=2967890`)), false, f);
    assert.equal(ctx.route(req(`${SITE}data/${f}.json`)), '', f);
  }
});

test('sw.js：導覽與 HTML 走網路優先（含 LINE／Google 回呼 ?code=）；帶 ?v= 的站內資源快取優先；其他不經手', () => {
  const { req, ctx } = loadSw();
  const nav = (u) => ctx.route(req(u, { mode: 'navigate', accept: 'text/html' }));
  assert.equal(nav(SITE), 'page');
  assert.equal(nav(SITE + '?auth=line&code=abc&state=xyz'), 'page');
  assert.equal(nav(SITE + '?go=login&k=career&xj=1'), 'page');
  assert.equal(nav(SITE + 'privacy.html'), 'page');
  assert.equal(ctx.route(req(SITE + 'assets/js/v6.js?v=' + V)), 'asset');
  assert.equal(ctx.route(req(SITE + 'assets/css/pass.css?v=' + V)), 'asset');
  assert.equal(ctx.route(req(SITE + 'assets/img/logo-engraved.webp')), '', '未帶版本的圖片');
  assert.equal(ctx.route(req(SITE + 'manifest.webmanifest')), '');
  assert.equal(ctx.route(req('https://grace63188.github.io/other-site/assets/x.js?v=1')), '', '範圍外');
});

test('sw.js：頁面請求網路失敗才回離線頁；頁面本身不寫入快取', async () => {
  const s = read('sw.js');
  const page = s.slice(s.indexOf("if (kind === 'page')"), s.indexOf("} else if (kind === 'asset')"));
  assert.match(page, /fetch\(req\)\.catch\(\(\) => caches\.match\(OFFLINE\)/);
  assert.doesNotMatch(page, /\.put\(/);
});

test('sw.js：install 立即接手、activate 刪除舊版快取（只刪本站前綴）並 clients.claim', async () => {
  const { handlers, deleted, flags } = loadSw();
  let p; handlers.install({ waitUntil: (x) => { p = x; } }); await p;
  handlers.activate({ waitUntil: (x) => { p = x; } }); await p;
  assert.deepEqual(deleted, ['grace-ig-20200101a']);
  assert.deepEqual(flags(), { skipped: true, claimed: true });
});

test('加入主畫面：依環境切換模式；已在主畫面 App 中開啟時隱藏入口', () => {
  const src = read('assets/js/pass.js');
  const fn = src.slice(src.indexOf('export function appMode'), src.indexOf('\n}\n', src.indexOf('export function appMode')) + 2).replace('export ', '');
  const appMode = new Function(`${fn}; return appMode;`)();
  assert.equal(appMode({ standalone: true, inapp: true, prompt: true }), 'standalone');
  assert.equal(appMode({ installed: true, os: 'android' }), 'done');
  assert.equal(appMode({ inapp: true, os: 'ios', prompt: true }), 'inapp');
  assert.equal(appMode({ os: 'android', prompt: true }), 'prompt');
  assert.equal(appMode({ os: 'other', prompt: true }), 'prompt');
  assert.equal(appMode({ os: 'ios' }), 'ios');
  assert.equal(appMode({ os: 'ios', prompt: true }), 'ios');
  assert.equal(appMode({ os: 'android' }), 'android');
  assert.equal(appMode({ os: 'other' }), 'desk');
  assert.match(src, /entry\.hidden = mode === 'standalone'/);
  const sheet = html.slice(html.indexOf('id="s-app"'), html.indexOf('</section>', html.indexOf('id="s-app"')));
  for (const os of ['ios', 'android', 'desk']) assert.ok(sheet.includes(`data-os="${os}"`), os);
  assert.match(sheet, /id="app-go"[\s\S]*安裝 <span class="en">App<\/span>/);
  assert.match(sheet, /選「加入主畫面」/);
  assert.doesNotMatch(sheet, /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u, '不用表情符號');
});

test('加入主畫面追蹤：app.install（開面板）、app.prompt（安裝 App 鈕）、app.installed（安裝完成）都走 card 事件', () => {
  assert.deepEqual(wire('app.install', 'click', {}), { n: 'card', k: 'app', v: 'app.install' });
  assert.deepEqual(wire('app.prompt', 'click', {}), { n: 'card', k: 'app', v: 'app.prompt' });
  assert.deepEqual(wire('app.installed', 'click', {}), { n: 'card', k: 'app', v: 'app.installed' });
  const src = read('assets/js/pass.js');
  assert.match(src, /addEventListener\('appinstalled'[\s\S]*?track\('app\.installed'/);
  assert.match(src, /track\('app\.prompt'[\s\S]*?d\.prompt\(\)/);
});
