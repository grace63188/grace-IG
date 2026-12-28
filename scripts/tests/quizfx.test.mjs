// 測驗進場 v4（quizfx.js）：分鏡、投影、縮放、資源與版本、quiz.js 的銜接（不需瀏覽器；畫面由 Playwright 逐格錄製另外比對）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { FPS, NF, DUR, TL, REF, easeOut, pickVideo, fitScale, videoMap, pageH } from '../../assets/js/quizfx.js';
import { CD_TL } from '../../assets/js/quiz.js';

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const VER = (read('sw.js').match(/const VERSION = '([^']+)'/) || [])[1];
const fx = read('assets/js/quizfx.js'), quiz = read('assets/js/quiz.js'), css = read('assets/css/v7.css');

test('版本：quizfx.js 與 quiz.js 的匯入版本同 sw.js', () => {
  assert.ok(fx.includes(`const VER = '${VER}'`));
  assert.ok(fx.includes(`./sound.js?v=${VER}`));
  assert.ok(quiz.includes(`import('./quizfx.js?v=${VER}')`));
});

test('資源：四支影片、兩支音軌存在，單檔不超過 2.5MB', () => {
  for (const f of ['quiz-phone-ability.mp4', 'quiz-phone-career.mp4', 'quiz-desk-ability.mp4', 'quiz-desk-career.mp4', 'quiz-phone.m4a', 'quiz-desk.m4a']) {
    const u = new URL(`../../assets/quizfx/${f}`, import.meta.url);
    assert.ok(existsSync(u), f);
    assert.ok(statSync(u).size > 20000 && statSync(u).size < 2.5e6, `${f} ${statSync(u).size}`);
  }
});

test('分鏡：影片 4.5 秒；倒數三拍與原倒數同拍；先不透明、再換頁、再下搖、落地', () => {
  assert.equal(NF, 135); assert.equal(DUR, NF / FPS);
  assert.deepEqual(CD_TL.beats, [450, 1210, 1970]);
  assert.ok(TL.opaque < TL.s0 && TL.s0 < TL.burst && TL.burst <= TL.swap && TL.swap < REF.phone.TC && TL.swap < REF.desk.TC);
  assert.ok(REF.phone.TC < TL.tilt0 && TL.tilt0 < TL.parts && TL.parts < TL.qland && TL.qland < DUR);
  assert.ok(TL.parts + TL.stagger * 6 + TL.part < DUR, '七段內容在影片結束前到位');
  assert.equal(TL.open, 0.35);
});

test('緩動：cubic-bezier(0.23,1,0.32,1)', () => {
  assert.equal(easeOut(0), 0); assert.equal(easeOut(1), 1);
  assert.ok(easeOut(0.5) > 0.95 && easeOut(0.5) < 0.98, String(easeOut(0.5)));
  for (let i = 1; i <= 20; i++) assert.ok(easeOut(i / 20) > easeOut((i - 1) / 20));
});

test('投影：落地那一格為單位矩陣（畫面即真正的第 1 題）；穿越後頁面在鏡頭前方', () => {
  for (const [vk, W, H] of [['phone', 390, 844], ['phone', 360, 640], ['desk', 1440, 900], ['desk', 1024, 768], ['phone', 768, 1024]]) {
    const M = pageH(TL.qland, vk, W, H), n = M.map((x) => x / M[8]);
    [1, 0, 0, 0, 1, 0, 0, 0, 1].forEach((v, i) => assert.ok(Math.abs(n[i] - v) < (i === 2 || i === 5 ? 1e-6 * W : 1e-9), `${vk} ${W}x${H} [${i}] ${n[i]}`));
    assert.ok(pageH(TL.tilt0, vk, W, H), '下搖開始時頁面已在前方');
    assert.equal(pageH(REF[vk].TC - 0.3, vk, W, H), null, '穿越前不顯示頁面');
  }
  const M = pageH(3.8, 'phone', 390, 844), n = M.map((x) => x / M[8]);
  assert.ok(n[0] > 0.3 && n[0] < 1.2 && n[4] > 0.05 && n[4] < 1 && n[7] < 0, n.join(' '));
});

test('縮放：依視窗長寬比選影片；一般尺寸蓋滿視窗，極端比例不裁到 Logo；穿越後一律蓋滿', () => {
  assert.equal(pickVideo(390, 844), 'phone'); assert.equal(pickVideo(1440, 900), 'desk'); assert.equal(pickVideo(768, 1024), 'phone');
  for (const [vk, W, H] of [['phone', 390, 844], ['phone', 360, 640], ['phone', 430, 932], ['desk', 1440, 900], ['desk', 1280, 720], ['desk', 1024, 768]]) {
    const [k0, k1] = fitScale(vk, W, H);
    assert.equal(k0, k1, `${W}x${H}`);
    assert.ok(k1 * REF[vk].W >= W - 1e-6 && k1 * REF[vk].H >= H - 1e-6);
  }
  const [a, b] = fitScale('desk', 844, 390);
  assert.ok(a < b);
  assert.ok(Math.abs(videoMap(TL.x, 'desk', 844, 390).s - b) < 1e-9);
  assert.ok(Math.abs(videoMap(1, 'desk', 844, 390).s - a) < 1e-9);
});

test('quiz.js：就緒才播、其餘沿用倒數；略過、關閉、減少動態、事件名稱不變', () => {
  assert.match(quiz, /if \(!rm && !noFx && !fxBad && fxMod && fxMod\.isReady\(kind, box\) && beginFx\(c, btn, ready\)\) return;/);
  assert.match(quiz, /if \(why !== 'end' && why !== 'resize'\) fxBad = true;/, '卡住或太慢之後改用倒數');
  assert.match(quiz, /const rm = !motionOK\(\) \|\| typeof btn\.animate !== 'function';/);
  assert.match(quiz, /if \(c\.fx\) c\.fx\.stop\(\);/);
  assert.match(quiz, /c\.fx\.leave\(\(\) => cdEnd\(c\)\);/);
  assert.match(quiz, /begin\(btn, true\);/, '一開始就失敗時改播倒數');
  assert.doesNotMatch(read('index.html'), /quizfx/, '不在頁面載入時下載');
  assert.match(quiz, /\['pointerenter', 'focus', 'touchstart'\]\.forEach\(\(ev\) => b\.addEventListener\(ev, \(\) => fxWarm\(b\.dataset\.quiz\)/);
  assert.doesNotMatch(fx, /track\(/, '進場本身不新增事件');
});

test('樣式：疊層在測驗層內、SKIP 可見、影片元素不顯示', () => {
  assert.match(css, /\.qfx\{position:fixed;inset:0;z-index:10\}/);
  assert.match(css, /\.qfx-skip\{[^}]*min-width:54px;height:44px/);
  assert.match(css, /\.qfx-vid\{[^}]*opacity:0;pointer-events:none\}/);
  assert.match(fx, /<span class="qfx-skip" aria-hidden="true" lang="en">SKIP<\/span>/);
});
