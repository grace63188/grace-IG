// 入學步驟、諮詢步驟、測驗結果主卡、諮詢項目：依官網新制（不需瀏覽器）：node --test scripts/tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STEPS, URLS, steps } from '../../assets/js/enroll.js';

const root = new URL('../../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const html = read('index.html');
const U = 'https://www.graceschool.com.tw';
const strip = (s) => s.replace(/<[^>]+>/g, '');
const pane = (id) => { const i = html.indexOf(`id="${id}"`); return html.slice(i, html.indexOf('</div>\n\n', i)); };
const consultPath = () => { const i = html.indexOf('<section class="sheet" id="s-consult"'); return html.slice(i, html.indexOf('</section>', i)); };

test('官網網址', () => {
  assert.deepEqual(URLS, {
    enroll: `${U}/web/enroll/enroll.jsp`,
    member: `${U}/web/member/member_overview.jsp`,
    topup: `${U}/web/topup/topup.jsp`,
    login: `${U}/web/member/login.jsp`,
    consult: `${U}/web/product/consult_course_list.jsp`,
  });
});

test('入學步驟：四張票根，入學考無按鈕', () => {
  assert.deepEqual(STEPS.enroll.map((x) => [x.n, strip(x.s), x.go, x.href]), [
    ['註冊帳號', 'LINE／Google／Email', '前往註冊', `${U}/web/enroll/enroll.jsp`],
    ['補齊資料', '綁定官方 LINE', '前往個人專區', `${U}/web/member/member_overview.jsp`],
    ['入學考', '含真人驗證・通過成為入學生', '', ''],
    ['指定儲值', '7 天內 $39,999・開通打底層', '前往儲值', `${U}/web/topup/topup.jsp`],
  ]);
});

test('諮詢步驟：三張票根，各自直達', () => {
  assert.deepEqual(STEPS.consult.map((x) => [x.n, x.s, x.go, x.href]), [
    ['登入官網', '', '前往登入', `${U}/web/member/login.jsp`],
    ['選購諮詢', '', '前往選購', `${U}/web/product/consult_course_list.jsp`],
    ['填寫諮詢單', '7 天內完成・同時選擇時段', '前往個人專區', `${U}/web/member/member_overview.jsp`],
  ]);
});

test('index.html 的票根標記與 steps() 一致；舊步驟與舊主按鈕已移除', () => {
  const a = pane('p-acad'), c = consultPath();
  assert.ok(a.includes(steps(STEPS.enroll, 'enroll')));
  assert.ok(c.includes(steps(STEPS.consult, 'consult')));
  assert.doesNotMatch(a, /class="flow"|cta-main|前往入學流程|前往學院官網/);
  assert.doesNotMatch(c, /前往預約|member\/signin|開啟諮詢專區|點選預約諮詢/);
  assert.equal((a.match(/class="tp-stub"/g) || []).length, 3);
  assert.equal((c.match(/class="tp-stub"/g) || []).length, 3);
  for (const m of [...a.matchAll(/<a class="tp-stub" href="([^"]+)" target="_blank" rel="noopener" data-ev="([\w.]+)">/g)]) assert.ok(m[1].startsWith(U), m[1]);
});

test('票根：只有首張帶極光；翻牌號碼與撕線不進讀屏', () => {
  const h = steps(STEPS.enroll, 'enroll');
  assert.equal((h.match(/class="tp-au"/g) || []).length, 1);
  assert.equal((h.match(/class="tp-tk is-first"/g) || []).length, 1);
  assert.match(h, /<li class="tp-tk is-plain" style="--i:2">/);
  assert.match(h, /<span class="tp-no en" aria-hidden="true">/);
  assert.match(h, /<i class="tp-pfv" aria-hidden="true">/);
  assert.match(h, /^<ol class="tp-path" aria-label="入學步驟">/);
});

test('全站：不再出現 10 萬、首次儲值、指令訂製、項數；不用 /member/signin', () => {
  const files = ['index.html', 'data/content.json', 'assets/js/v6.js', 'assets/js/quiz.js', 'assets/js/nextstep.js', 'assets/js/enroll.js'];
  for (const f of files) {
    const s = read(f);
    assert.doesNotMatch(s, /10\s*萬|首次儲值|累積儲值|指令訂製|\d+\s*項<|項<\/span>|c-count|member\/signin/, f);
    assert.doesNotMatch(s, /戰友協作|課後諮詢|AI策略校準|"校長引薦"/, f);
  }
  assert.doesNotMatch(read('assets/js/v6.js'), /\.length\} 項|class="n"/);
  assert.doesNotMatch(read('assets/css/v6.css'), /\.cnt\{|summary \.n\{/);
  assert.match(read('assets/css/v6.css'), /\.acc summary svg\{margin-left:auto;/);
});

test('諮詢項目：名稱與官網一致（content.json 與備援 JSON）', () => {
  const fb = JSON.parse(html.match(/<script type="application\/json" id="fallback">([\s\S]*?)<\/script>/)[1]);
  const cj = JSON.parse(read('data/content.json'));
  const names = (c) => c.consult.groups.flatMap((g) => g.items.map((i) => i.name));
  const want = ['職涯規劃', '版面健檢', '活動設計', '佈局設計', '輸出強化', '戰友輔助', '校長引薦計畫', '課後輔導', '案例指導', 'AI策略調整'];
  for (const n of [names(fb), names(cj)]) {
    for (const w of want) assert.ok(n.includes(w), w);
    assert.ok(!n.includes('指令訂製'));
  }
  assert.deepEqual(names(fb), names(cj));
  assert.match(html, /<h3 class="path-h">諮詢項目<span class="unit">/);
});

test('測驗結果主卡：出票口、印章、撕線、標題光掃；標籤有字才出現；學員專區連到 login.jsp', () => {
  const q = read('assets/js/quiz.js');
  assert.match(q, /const SIGNIN = 'https:\/\/www\.graceschool\.com\.tw\/web\/member\/login\.jsp';/);
  assert.match(q, /<div class="tp-slot"><i class="tp-slit" aria-hidden="true"><\/i><div class="tp-mouth"><div class="nx-pick tp-ticket">/);
  assert.match(q, /<span class="tp-stamp" aria-hidden="true">/);
  assert.match(q, /<i class="tp-pfh" aria-hidden="true"><\/i>\n\s*<button class="cta cta-main gl gl-ink"/);
  assert.match(q, /\$\{E\.cond \? `<span class="lv-tag nx-cond">\$\{esc\(E\.cond\)\}<\/span>` : ''\}<span class="tp-shine" aria-hidden="true">/);
  assert.match(q, /class="nx-row tp-row gl gl-clear"/);
});

test('動態：進場與循環動畫只在未要求減少動態時啟用；首張循環動畫離開畫面暫停', () => {
  const css = read('assets/css/enroll.css');
  const i = css.indexOf('@media (prefers-reduced-motion:no-preference){');
  assert.ok(i > 0);
  const block = css.slice(i, css.indexOf('\n}', i));
  const outside = css.slice(0, i) + css.slice(i + block.length);
  for (const k of ['tp-unroll', 'tp-punch', 'tp-flip-t', 'tp-drift', 'tp-sheen', 'tp-print', 'tp-stamp', 'tp-band']) {
    assert.ok(block.includes(`animation:${k} `), k);
    assert.ok(!outside.includes(`animation:${k} `), k);
  }
  assert.match(block, /\.tp-path:not\(\.is-vis\) \.tp-au,\.tp-path:not\(\.is-vis\) \.tp-foil::after\{animation-play-state:paused\}/);
  const r = css.indexOf('@media (prefers-reduced-motion:reduce){');
  assert.ok(r > 0);
  assert.ok(css.slice(r, css.indexOf('\n}', r)).includes('.is-jelly,.tp-tk.is-torn .tp-stub{animation:none}'));
  assert.doesNotMatch(css + read('assets/js/enroll.js'), /\p{Extended_Pictographic}/u);
  /* 首張銅箔光掃不得撐出橫向捲動 */
  assert.match(css, /\.tp-tk\.is-first \.tp-foil\{[^}]*overflow-x:clip;/);
});

test('正式站不含實驗載入器；資料中心網址不動', () => {
  assert.doesNotMatch(html, /lab\.js|\?lab|get\("lab"\)/);
  assert.match(read('data/hub.json'), /"gas": "https:\/\/script\.google\.com\/macros\/s\/AKfycbwkA7DXKZ6402Y4w6ZBTlzPItLIAmhZ35m5Z6UhI1zbDMZqr1TLKrvAs3kgxtBDmV0_hQ\/exec"/);
});
