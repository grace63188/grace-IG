// Sampler 體驗課程同步與前台：node --test scripts/tests/*.test.mjs（不需網路，以 fixtures 模擬 gracesampler.com）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { splitCards, parseCard, enrollmentOf, buildSamplerData, pickSrcset, productInfo, decodeHtml, isSamplerCat, normUrl, diagTable } from '../update_sampler.mjs';
import { samplerCourses, samplerHTML, paintSampler } from '../../assets/js/sampler.js';
import { wire } from '../../assets/js/track.js';

const FIX = new URL('../fixtures/', import.meta.url);
const p1 = readFileSync(new URL('sampler_courses_p1.html', FIX), 'utf8');
const p2 = readFileSync(new URL('sampler_courses_p2.html', FIX), 'utf8');
const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');

const B = 'https://gracesampler.com';
const C = (slug) => `${B}/courses/${slug}/`;
const COURSES = [
  { id: 5366, date: '2026-01-03T10:00:00', date_gmt: '2026-01-03T02:00:00', link: C('%e5%ad%a3%e5%ba%a6%e6%b7%b1%e8%ab%87%e6%97%a5'), title: { rendered: '專屬【✦Sampler智囊站】&#8212;《季度深談日》' }, 'course-category': [59] },
  { id: 6076, date: '2026-03-01T10:00:00', date_gmt: '2026-03-01T02:00:00', link: C('%e9%8a%b7%e5%94%ae'), title: { rendered: '《銷售思維建構群》' }, 'course-category': [63] },
  { id: 5310, date: '2026-02-20T10:00:00', date_gmt: '2026-02-20T02:00:00', link: C('%e4%bd%88%e5%b1%80%e8%80%85'), title: { rendered: '學習高級套組：《從執行者到佈局者》' }, 'course-category': [59] },
  { id: 5821, date: '2026-02-10T10:00:00', date_gmt: '2026-02-10T02:00:00', link: C('%e6%b1%ba%e7%ad%96'), title: { rendered: '《決策底層邏輯》' }, 'course-category': [59],
    _embedded: { 'wp:featuredmedia': [{ source_url: `${B}/u/d.png`, media_details: { sizes: { medium: { source_url: `${B}/u/d-300.png`, width: 300 }, medium_large: { source_url: `${B}/u/d-768.png`, width: 768 } } } }] } },
  { id: 6298, date: '2026-04-01T10:00:00', date_gmt: '2026-04-01T02:00:00', link: C('%e9%a2%a8%e6%9a%b4'), title: { rendered: '《風暴評審團》' }, 'course-category': [63] },
];
const TERMS = [{ id: 59, name: 'G.R.A.C.E SAMPLER', count: 3 }, { id: 63, name: '下架', count: 2 }];
const img = (n) => ({ src: `${B}/u/${n}.png`, srcset: `${B}/u/${n}-300.png 300w, ${B}/u/${n}-768.png 768w, ${B}/u/${n}.png 1600w`, thumbnail: `${B}/u/${n}-300.png` });
const price = (p, r) => ({ price: String(p), regular_price: String(r), sale_price: String(p), currency_code: 'TWD', currency_minor_unit: 0 });
const PRODUCTS = [
  { id: 5368, name: '專屬【✦Sampler智囊站】—《季度深談日》', prices: price(7777, 7777), images: [img('a')], is_purchasable: true },
  { id: 5352, name: '學習高級套組：《從執行者到佈局者》', prices: price(31688, 99999), images: [img('c')], is_purchasable: true },
  { id: 5825, name: '《決策底層邏輯》', prices: price(6888, 6888), images: [], is_purchasable: true },
  { id: 6311, name: '《風暴評審團》', prices: price(930, 2000), images: [], is_purchasable: true },
  { id: 6630, name: '《寶藏開箱室》', prices: price(59999, 59999), images: [], is_purchasable: true },
];

function fakeFetch(routes) {
  const calls = [];
  const fn = async (url) => {
    calls.push(url);
    const u = new URL(url);
    const key = u.pathname + (u.pathname.startsWith('/wp-json/') ? `#${u.searchParams.get('page')}` : '');
    const body = routes[key];
    if (body === undefined) return { ok: false, status: 404, text: async () => 'not found' };
    return { ok: true, status: 200, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) };
  };
  fn.calls = calls;
  return fn;
}
const ROUTES = {
  '/courses/': p1, '/courses/page/2/': p2,
  '/wp-json/wp/v2/courses#1': COURSES, '/wp-json/wp/v2/course-category#1': TERMS, '/wp-json/wc/store/v1/products#1': PRODUCTS,
};

// ---------------- 列表解析 ----------------
test('課程卡：切卡只認 tutor-course-card 這個 class（不吃到其他字首相同的 class）', () => {
  assert.equal(splitCards(p1).length, 3);
  assert.equal(splitCards(p2).length, 2);
  assert.doesNotMatch(splitCards(p1)[2], /tutor-pagination|should-not-exist/);
});

test('課程卡：名稱、分類、招生狀態、價格、商品編號', () => {
  const [paused, closed, sale] = splitCards(p1).map(parseCard);
  assert.equal(paused.name, '專屬【✦Sampler智囊站】—《季度深談日》');
  assert.deepEqual(paused.categories, ['G.R.A.C.E SAMPLER']);
  assert.equal(paused.enrollment, 'paused');
  assert.equal(paused.closed, true);
  assert.equal(paused.cart, false);
  assert.equal(paused.price, 7777);
  assert.equal(closed.enrollment, 'closed');
  assert.deepEqual(closed.categories, ['下架']);
  assert.equal(sale.enrollment, 'open');
  assert.equal(sale.cart, true);
  assert.equal(sale.productId, 5352);
  assert.equal(sale.price, 31688);
  assert.equal(sale.regular, 99999);
  assert.equal(sale.url, C('%e4%bd%88%e5%b1%80%e8%80%85'));
});

test('招生狀態：Tutor 狀態 class 優先，其次看文字', () => {
  assert.equal(enrollmentOf('<div class="tutor-enrollment-status-wrapper tutor-enrollment-status-paused">x</div>'), 'paused');
  assert.equal(enrollmentOf('<div class="tutor-enrollment-status-wrapper tutor-enrollment-status-closed">x</div>'), 'closed');
  assert.equal(enrollmentOf('<div>Enrollment is now closed</div>'), 'closed');
  assert.equal(enrollmentOf('<div>目前不公開招生，請聯繫管理員</div>'), 'paused');
  assert.equal(enrollmentOf('<a class="add_to_cart_button">加入購物車</a>'), 'open');
});

test('小工具：解碼、分類比對、網址比對、srcset、Store API 價格', () => {
  assert.equal(decodeHtml('A&#8212;B &amp; &#x2726;'), 'A—B & ✦');
  assert.ok(isSamplerCat('G.R.A.C.E  SAMPLER') && isSamplerCat('g.r.a.c.e sampler') && !isSamplerCat('G.R.A.C.E Academy'));
  assert.equal(normUrl('https://gracesampler.com/courses/%E6%B1%BA/?x=1'), normUrl('https://gracesampler.com/courses/%e6%b1%ba'));
  assert.equal(pickSrcset('a.png 300w, b.png 768w, c.png 1600w'), 'b.png');
  assert.equal(pickSrcset('a.png 300w, b.png 500w'), 'b.png');
  assert.deepEqual(productInfo({ prices: { price: '777700', regular_price: '999900', currency_minor_unit: 2 } }), { price: 7777, regular: 9999, on_sale: true, image: '' });
});

// ---------------- 顯示規則 ----------------
test('顯示規則：分類為 G.R.A.C.E SAMPLER、公開、開放招生，三項都成立才顯示；新到舊排序', async () => {
  const f = fakeFetch(ROUTES);
  const { data, rows } = await buildSamplerData({ fetchImpl: f, now: new Date('2026-12-28T07:00:00Z') });
  assert.equal(data.updated, '2026-12-28T15:00:00+08:00');
  assert.deepEqual(data.courses.map((c) => c.id), [5310, 5821]);       /* 5310 發布較晚排前面 */
  assert.deepEqual(data.courses[0], {
    id: 5310, name: '學習高級套組：《從執行者到佈局者》', url: C('%e4%bd%88%e5%b1%80%e8%80%85'),
    price: 31688, regular_price: 99999, on_sale: true, image: `${B}/u/c-768.png`,
  });
  assert.equal(data.courses[1].image, `${B}/u/d-768.png`);               /* 商品沒圖 → 課程精選圖約 600px 的尺寸 */
  assert.equal(data.courses[1].on_sale, false);
  const by = Object.fromEntries(rows.map((r) => [r.name, r]));
  assert.equal(by['專屬【✦Sampler智囊站】—《季度深談日》'].shown, false);   /* 停止招生 */
  assert.equal(by['專屬【✦Sampler智囊站】—《季度深談日》'].enrollment, 'paused');
  assert.equal(by['《風暴評審團》'].shown, false);                          /* 下架分類，即使可購買 */
  assert.equal(by['《風暴評審團》'].enrollment, 'open');
  assert.equal(by['《銷售思維建構群》'].shown, false);
  assert.equal(by['《寶藏開箱室》'].private, 'not public (product only)');  /* 只有商品、沒有公開課程頁 */
  assert.equal(by['《寶藏開箱室》'].shown, false);
  assert.ok(f.calls.filter((u) => u.includes('/courses/')).every((u) => /[?&]nc=\d+/.test(u)), '列表網址帶時間參數避開快取');
  assert.match(diagTable(rows), /\| 停止招生 \|/);
});

test('REST 讀不到時退回只用列表（分類、價格取自課程卡）', async () => {
  const f = fakeFetch({ '/courses/': p1, '/courses/page/2/': p2 });
  const { data, probe } = await buildSamplerData({ fetchImpl: f });
  assert.deepEqual(data.courses.map((c) => c.name).sort(), ['《決策底層邏輯》', '學習高級套組：《從執行者到佈局者》'].sort());
  assert.equal(probe.notes.length, 3);
});

test('列表一張課程卡都解析不到 → 丟出錯誤（不覆寫既有資料）', async () => {
  const f = fakeFetch({ '/courses/': '<html><body>維護中</body></html>' });
  await assert.rejects(buildSamplerData({ fetchImpl: f }), /解析不到任何課程卡/);
});

test('所有課程都不符合規則 → 寫入空清單（前台只留「前往 Sampler」）', async () => {
  const f = fakeFetch({ ...ROUTES, '/courses/page/2/': undefined });
  const { data } = await buildSamplerData({ fetchImpl: f });
  assert.deepEqual(data.courses.map((c) => c.id), [5310]);
  const g = fakeFetch({ ...ROUTES, '/courses/': p1.replace(/G\.R\.A\.C\.E SAMPLER/g, '下架'), '/courses/page/2/': undefined, '/wp-json/wp/v2/courses#1': [] });
  assert.deepEqual((await buildSamplerData({ fetchImpl: g })).data.courses, []);
});

// ---------------- 前台 ----------------
const SAMPLE = { updated: 'x', courses: [
  { id: 5310, name: '學習高級套組：《從執行者到佈局者》', url: C('a'), price: 31688, regular_price: 99999, on_sale: true, image: `${B}/u/c-768.png` },
  { id: 5821, name: '《決策<底層>邏輯》', url: C('b'), price: 6888, regular_price: 6888, on_sale: false, image: '' },
  { id: 1, name: '外站', url: 'https://evil.example/courses/x/', price: 1, regular_price: 1, on_sale: false, image: '' },
  { id: 2, name: '', url: C('c'), price: 1 },
] };

test('前台：只收 gracesampler.com 的完整課程；特價時原價刪除線；圖片延遲載入；名稱跳脫', () => {
  const list = samplerCourses(SAMPLE);
  assert.deepEqual(list.map((c) => c.id), [5310, 5821]);
  const h = samplerHTML(list);
  assert.match(h, /<span class="sp-pr"><span class="p en"><span class="sr-only">特價<\/span><em>NT\$<\/em>31,688<\/span><del class="sp-was en"><span class="sr-only">原價<\/span><em>NT\$<\/em>99,999<\/del><\/span>/);
  assert.match(h, /<img src="https:\/\/gracesampler\.com\/u\/c-768\.png" alt="" width="160" height="90" loading="lazy" decoding="async">/);
  assert.match(h, /data-ev="sampler\.course" data-ev-meta='\{"id":5310\}'/);
  assert.match(h, /<span class="p en"><em>NT\$<\/em>6,888<\/span>/);
  assert.doesNotMatch(h.split('</li>')[1], /<del/);
  assert.match(h, /《決策&lt;底層&gt;邏輯》/);
  assert.match(h, /sp-cv sp-cv-none/);
  assert.equal((h.match(/target="_blank" rel="noopener"/g) || []).length, 2);
  assert.deepEqual(samplerCourses(null), []);
  assert.deepEqual(samplerCourses({ courses: 'x' }), []);
});

function fakeDoc() {
  const el = (hidden) => ({ hidden, innerHTML: '' });
  const m = { 'sp-list': el(true), 'sp-group': el(true) };
  return { m, getElementById: (id) => m[id] || null };
}
test('前台：有課程顯示課程列與智囊站；沒有課程或讀取失敗只留「前往 Sampler」', () => {
  let d = fakeDoc();
  assert.equal(paintSampler(SAMPLE, d), 2);
  assert.equal(d.m['sp-list'].hidden, false);
  assert.equal(d.m['sp-group'].hidden, false);
  for (const bad of [null, { courses: [] }, { courses: [SAMPLE.courses[2]] }]) {
    d = fakeDoc();
    assert.equal(paintSampler(bad, d), 0);
    assert.equal(d.m['sp-list'].hidden, true);
    assert.equal(d.m['sp-group'].hidden, true);
    assert.equal(d.m['sp-list'].innerHTML, '');
  }
});

test('index.html：手寫課程已移除；課程列容器、智囊站、前往 Sampler 都在；v6 讀 data/sampler.json', () => {
  assert.doesNotMatch(html, /study\.sampler\.course\d/);
  assert.match(html, /<ul class="spec spec-links sp-list" id="sp-list" aria-label="體驗課程" hidden><\/ul>/);
  assert.match(html, /<a class="inl" id="sp-group" hidden href="https:\/\/line\.me\/ti\/g2\/[^"]+"[^>]*data-ev="study\.sampler\.group">購課後可加入【✦Sampler智囊站】/);
  assert.match(html, /<a class="cta cta-main gl gl-ink" href="https:\/\/gracesampler\.com\/"[^>]*data-ev="study\.sampler\.site"><span>前往 Sampler<\/span>/);
  const v6 = readFileSync(new URL('../../assets/js/v6.js', import.meta.url), 'utf8');
  assert.match(v6, /getJSON\('data\/sampler\.json'\)/);
  assert.match(v6, /paintSampler\(sampler\)/);
});

test('追蹤：sampler.course＝外連，k＝sampler.course，v＝「課程編號:名稱」', () => {
  assert.deepEqual(wire('sampler.course', 'link', { id: 5310, href: C('a') + '?x=1', text: '學習高級套組：《從執行者到佈局者》' }),
    { n: 'out', k: 'sampler.course', v: '5310:學習高級套組：《從執行者到佈局者》', u: 'gracesampler.com/courses/a/' });
  assert.equal(wire('sampler.course', 'link', { id: '5310', href: C('a'), text: 'x' }).v, ':x');   /* id 必須是整數 */
});

test('sampler.yml：只能手動執行、診斷模式不 commit、資料沒變不 commit', () => {
  const y = readFileSync(new URL('../../.github/workflows/sampler.yml', import.meta.url), 'utf8');
  assert.match(y, /workflow_dispatch:/);
  assert.doesNotMatch(y, /schedule:|cron:/);
  assert.match(y, /DIAG:/);
  assert.match(y, /inputs\.diag != '1'/);
  assert.match(y, /git status --porcelain -- data\/sampler\.json/);
});
