// 諮詢項目票卡堆疊與按鈕追蹤（不需瀏覽器）：node --test scripts/tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ticket, itemCode, groupCode, itemHref, slug, LIST_URL } from '../../assets/js/consult.js';
import { STEPS } from '../../assets/js/enroll.js';
import { wire } from '../../assets/js/track.js';

const root = new URL('../../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const html = read('index.html');
const fb = JSON.parse(html.match(/<script type="application\/json" id="fallback">([\s\S]*?)<\/script>/)[1]).consult;
const cj = JSON.parse(read('data/content.json')).consult;
const items = (c) => c.groups.flatMap((g) => g.items);
const D = 'https://www.graceschool.com.tw/web/product/consult_course_in.jsp?cd_id=CD00200000000';
const CODE = /^[a-z0-9_.-]{1,24}$/;
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{2764}]/u;

test('項目順序、id、官網項目頁與 content.json／備援一致', () => {
  assert.deepEqual(fb, cj);
  assert.deepEqual(cj.groups.map((g) => [g.id, g.key]), [['open', '可獨立下單'], ['course', '正課區'], ['case', '案例專區'], ['ai', 'AI 應用專區']]);
  assert.deepEqual(items(cj).map((i) => [i.name, i.id, i.url]), [
    ['職涯規劃', 'career', D + '01'], ['版面健檢', 'layout', D + '02'], ['活動設計', 'event', D + '03'], ['佈局設計', 'plan', D + '04'],
    ['輸出強化', 'output', D + '05'], ['校長引薦計畫', 'referral', D + '06'], ['戰友輔助', 'ally', D + '07'],
    ['課後輔導', 'tutor', D + '09'], ['案例指導', 'case', D + '10'], ['AI策略調整', 'ai', D + '11'],
  ]);
  assert.equal(new Set(items(cj).map((i) => i.id)).size, 10);
});

test('購買條件：只有官網有設定的三項，用官網原文', () => {
  assert.deepEqual(items(cj).filter((i) => i.note).map((i) => [i.name, i.note]), [
    ['課後輔導', '需已購對應正課，若有課後作業須先完成'],
    ['案例指導', '需持有該案例的購買紀錄'],
    ['AI策略調整', '需持有 AI應用專區任一項的購買紀錄'],
  ]);
});

test('名稱精簡、無標語、無指令訂製、無 emoji', () => {
  for (const i of items(cj)) {
    assert.doesNotMatch(i.name, /[《》｜]/, i.name);
    assert.ok(i.name.length <= 6, i.name);
  }
  for (const f of ['assets/js/consult.js', 'assets/css/consult.css', 'data/content.json']) {
    assert.doesNotMatch(read(f), EMOJI, f);
    assert.doesNotMatch(read(f), /指令訂製/, f);
  }
});

test('票卡標記：名稱、說明、條件、存根（價格＋30 分鐘）連到官網項目頁並帶追蹤代號', () => {
  const it = items(cj).find((i) => i.id === 'tutor');
  const h = ticket(it, 0, '30 分鐘');
  assert.match(h, /<b class="mb-nm">課後輔導<\/b><span class="mb-d">[^<]+<\/span><span class="mb-c">需已購對應正課，若有課後作業須先完成<\/span>/);
  assert.match(h, new RegExp(`<a class="mb-stub" href="${D.replace(/[?.]/g, '\\$&')}09" target="_blank" rel="noopener" data-ev="consult.item.tutor" data-ev-label="課後輔導"`));
  assert.match(h, /<span class="mb-pr en"><em>NT\$<\/em>8,800<\/span><span class="mb-u">30 分鐘<\/span>/);
  assert.doesNotMatch(ticket(items(cj)[0], 0, '30 分鐘'), /mb-c/);
  assert.equal(itemHref({ url: 'javascript:alert(1)' }), LIST_URL);
  assert.equal(itemHref({}), LIST_URL);
  assert.match(ticket({ id: 'x', name: '<b>', price: '1', desc: '"' }, 0, '30 分鐘'), /&lt;b&gt;.*&quot;/s);
});

test('追蹤代號：都在 24 字內、合法字元、對應到資料中心事件', () => {
  cj.groups.forEach((g, gi) => {
    const gc = groupCode(g, gi);
    assert.match(gc, CODE);
    assert.deepEqual(wire(gc, 'click', {}), { n: 'card', k: 'consult', v: gc });
    g.items.forEach((it, i) => {
      const c = itemCode(it, i);
      assert.match(c, CODE);
      assert.deepEqual(wire(c, 'link', { href: it.url, text: it.name }), { n: 'out', k: c, v: it.name, u: 'www.graceschool.com.tw/web/product/consult_course_in.jsp' });
      assert.deepEqual(wire(c, 'view', { via: 'swipe' }), { n: 'view', k: c, v: 'swipe' });
    });
  });
  assert.equal(slug('A Very Long Identifier!!'), 'averylongid');
  assert.equal(slug('', 3), 'i3');
});

test('入學與諮詢步驟存根：代號清楚、首頁靜態標記同步', () => {
  assert.deepEqual(STEPS.enroll.map((x) => x.ev), ['enroll.step.register', 'enroll.step.profile', '', 'enroll.step.topup']);
  assert.deepEqual(STEPS.consult.map((x) => x.ev), ['consult.step.login', 'consult.step.buy', 'consult.step.form']);
  for (const ev of [...STEPS.enroll, ...STEPS.consult].map((x) => x.ev).filter(Boolean)) {
    assert.ok(html.includes(`data-ev="${ev}"`), ev);
    const w = wire(ev, 'link', { href: 'https://www.graceschool.com.tw/web/member/login.jsp', text: '前往登入' });
    assert.equal(w.n, 'out'); assert.equal(w.k, ev);
  }
  assert.doesNotMatch(html, /data-ev="study\.step\.|data-ev="consult\.step\.list"/);
});

test('外連文字：有 data-ev-label 時用名稱（存根只顯示價格）', () => {
  assert.match(read('assets/js/track.js'), /meta\.text = \(t\.dataset\.evLabel \|\| t\.textContent/);
});

test('測驗結果：開始入學、前往學員專區已帶代號', () => {
  const q = read('assets/js/quiz.js');
  assert.match(q, /data-dest="enroll" data-ev="quiz\.enroll"><span>\$\{esc\(E\.btn\)\}/);
  assert.match(q, /href="\$\{SIGNIN\}" target="_blank" rel="noopener" data-ev="quiz\.backend">\$\{esc\(NX\.member\.link\)\}/);
  assert.deepEqual(wire('quiz.enroll', 'click', {}), { n: 'card', k: 'quiz', v: 'quiz.enroll' });
  assert.equal(wire('quiz.backend', 'link', { href: 'https://www.graceschool.com.tw/web/member/login.jsp' }).n, 'out');
});

test('新代號不以 quiz.next／quiz.prev 開頭；追蹤不帶個人資料', () => {
  const codes = [...[...html.matchAll(/data-ev="([^"]+)"/g)].map((m) => m[1]),
    ...cj.groups.map(groupCode), ...items(cj).map((it, i) => itemCode(it, i))];
  for (const c of codes) if (!/^quiz\.(next|prev)$/.test(c)) assert.doesNotMatch(c, /^quiz\.(next|prev)/, c);
  const js = read('assets/js/consult.js');
  const calls = [...js.matchAll(/track\(([^;]+)\);/g)].map((m) => m[1]);
  assert.deepEqual(calls, ["code, 'view', { via }", "groupCode(G[g], g), 'click'"]);
});

test('版面：清單容器、版本參數、減少動態、單張隱藏控制、裁切', () => {
  const css = read('assets/css/consult.css'), js = read('assets/js/consult.js');
  assert.match(html, /<div class="items">\s*<h3 class="path-h">諮詢項目<span class="unit">30 分鐘／堂<\/span><\/h3>\s*<div class="mb-host" id="consult-deck"><\/div>/);
  assert.doesNotMatch(html, /id="acc"/);
  assert.match(css, /@media \(prefers-reduced-motion:reduce\)\{\s*\.mb-ind,\.mb-tk/);
  assert.match(css, /@media \(prefers-reduced-motion:no-preference\)\{[\s\S]*?\.mb-tk\.is-out\{animation:mb-out/);
  assert.match(css, /\.mb-stack\{[^}]*overflow-x:clip/);
  assert.match(css, /\.mb-deck\{[^}]*margin:0 calc\(-1 \* var\(--sg\)\)/);
  assert.match(js, /nav\.hidden = items\.length < 2;/);
  assert.match(js, /el\.inert = p !== 0;/);
  assert.match(js, /aria-live="polite"/);
});
