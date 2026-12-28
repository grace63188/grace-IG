// 直播日期規則：IG直播一過（台北日期過完），日期就不出現在網站任何地方
// 畫面在每次重畫時以台北「今天」過濾 live.json，不依賴 live.json 何時更新；另有每日排程保底清理 live.json
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { upcomingLive, liveText, liveList, liveListHTML, liveMoreHTML } from '../../assets/js/live.js';

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const T = (iso) => Date.parse(iso);
const day = (d) => ({ title: 'IG直播', start: d, allDay: true, url: 'https://www.instagram.com/grace.wwwwwwww' });
/* live.json 尚未更新、仍留著已過場次的情況 */
const stale = [day('2027-01-05'), day('2027-01-06'), day('2027-01-11'), day('2027-01-26')];

/* 與 v6.js paintLive 相同的取法：倒數目標＝upcomingLive 第一筆，清單＝liveList */
function view(events, t) {
  const x = upcomingLive(events, t)[0];
  const L = x ? liveText(x.e, t) : null;
  const list = liveList(events, t);
  const html = list.length < 2 ? '' : liveListHTML(list) + liveMoreHTML(list);
  return { L, list, html, next: x ? x.e.start : null };
}

test('已過的日期不顯示：01.05 的場次在 01.06 不出現在倒數、近期場次與票根', () => {
  const v = view(stale, T('2027-01-06T00:00:00+08:00'));
  assert.notEqual(v.next, '2027-01-05');
  assert.ok(!v.list.some((r) => r.full === '2027.01.05'));
  assert.doesNotMatch(v.html, /01\.05|2027\.01\.05/);
  assert.deepEqual(v.list.map((r) => r.date), ['01.06', '01.11', '01.26']);
  /* 時間往後走，過完的場次逐一移除 */
  const later = view(stale, T('2027-01-12T09:00:00+08:00'));
  assert.deepEqual(later.list.map((r) => r.date), ['01.26']);
  assert.equal(later.next, '2027-01-26');
  assert.equal(later.L.today, false);
  assert.equal(later.L.days, 14);
});

test('今天的場次整天顯示為「今天開播」，隔天零時才移除', () => {
  for (const iso of ['2027-01-06T00:00:00+08:00', '2027-01-06T12:00:00+08:00', '2027-01-06T23:59:59+08:00']) {
    const v = view(stale, T(iso));
    assert.equal(v.next, '2027-01-06', iso);
    assert.equal(v.L.today, true, iso);
    assert.equal(v.L.days_text, '今天開播');
    assert.equal(v.list[0].next, true);
  }
  const after = view(stale, T('2027-01-07T00:00:00+08:00'));
  assert.equal(after.next, '2027-01-11');
  assert.equal(after.L.today, false);
  assert.equal(after.L.days_text, '還有 4 天');
  assert.ok(!after.list.some((r) => r.date === '01.06'));
});

test('UTC 已跨日但台北仍是開播日：維持今天；台北跨日後才移除', () => {
  assert.equal(view([day('2027-01-05')], T('2027-01-05T15:59:59Z')).L.today, true);
  assert.equal(view([day('2027-01-05')], T('2027-01-05T16:00:00Z')).L, null);
});

test('全部場次都已過：回到「下次開播時間即將公布」，沒有任何日期', () => {
  const v = view(stale, T('2027-01-27T00:00:00+08:00'));
  assert.equal(v.L, null);
  assert.equal(v.next, null);
  assert.deepEqual(v.list, []);
  assert.equal(v.html, '');
  assert.deepEqual(view([], T('2027-01-01T00:00:00+08:00')).list, []);
  /* 畫面上的未排定狀態 */
  const v6 = read('assets/js/v6.js');
  assert.match(v6, /date\.className = 'kl-tbd'; date\.textContent = '即將公布';/);
  assert.match(v6, /ld\.className = 'lv-tbd'; ld\.textContent = '下次開播時間即將公布';/);
});

test('畫面每次重畫都依當下時間過濾：倒數、近期場次、電腦版共用同一套 paintLive', () => {
  const v6 = read('assets/js/v6.js');
  assert.match(v6, /function paintLive\(t\) \{\n  const x = upcomingLive\(events, t\)\[0\], e = x && x\.e, L = e \? liveText\(e, t\) : null/);
  assert.match(v6, /const list = liveList\(events, t\);/);
  assert.match(v6, /const step = \(\) => \{ const t = now\(\); paintCampaign\(t\); paintLive\(t\); \};/);
  assert.match(v6, /iv = setInterval\(step, 1000\)/);
  /* 回到前景立即補畫（隔夜放在背景的分頁也會更新） */
  assert.match(v6, /visibilitychange[\s\S]{0,120}run\(\);/);
  /* 首頁 HTML 不內嵌任何直播日期（只有占位符號） */
  const html = read('index.html');
  assert.match(html, /<span class="kl-date en" id="kl-date">--<span class="dt">\.<\/span>--<\/span>/);
  assert.match(html, /<p class="big-date en" id="lv-date"><span class="yr">----\.<\/span>--\.--<\/p>/);
  /* 電腦版只換 CSS 排版，沒有另外的直播資料來源 */
  assert.doesNotMatch(read('assets/css/desk.css'), /live\.json/);
  assert.doesNotMatch(read('assets/js/pass.js'), /live\.json|upcomingLive|liveList/);
});

test('Service Worker 不快取 data/ 與頁面，舊畫面不會繞過日期過濾', () => {
  const ctx = { self: { registration: { scope: 'https://x.github.io/grace-IG/' }, location: { origin: 'https://x.github.io' }, addEventListener() {} }, URL, Request: class {}, caches: {}, fetch() {} };
  vm.createContext(ctx);
  vm.runInContext(read('sw.js') + '\n;globalThis.__t = { route };', ctx);
  const { route } = ctx.__t;
  const req = (url, extra = {}) => ({ method: 'GET', url, mode: extra.mode || 'cors', headers: { get: (h) => (h === 'accept' ? extra.accept || '' : '') } });
  assert.equal(route(req('https://x.github.io/grace-IG/data/live.json?v=1')), '');
  assert.equal(route(req('https://x.github.io/grace-IG/', { mode: 'navigate' })), 'page');
  assert.match(read('sw.js'), /e\.respondWith\(fetch\(req\)\.catch\(\(\) => caches\.match\(OFFLINE\)/);
  /* live.json 取用時不走瀏覽器快取 */
  assert.match(read('assets/js/core.js'), /cache: 'no-cache'/);
});

test('每日保底排程：台北 00:10 執行，資料沒變不 commit；每月 26 日排程保留', () => {
  const yml = read('.github/workflows/live.yml');
  const crons = [...yml.matchAll(/cron:\s*'([^']+)'/g)].map((m) => m[1].trim());
  assert.deepEqual(crons, ['0 15 26 * *', '10 16 * * *']);
  assert.match(yml, /git status --porcelain -- data\/live\.json/);
  assert.match(yml, /^\s*workflow_dispatch:/m);
});
