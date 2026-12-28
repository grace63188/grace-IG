// 電腦版：登機證排版（desk.css）——分段結構、斷點、手機版不受影響、抽屜面板、測驗橫式卡（不需瀏覽器；畫面由 Playwright 另外比對）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const html = read('index.html');
const css = read('assets/css/desk.css');
const passJs = read('assets/js/pass.js');
const v6 = read('assets/js/v6.js');
const home = html.slice(html.indexOf('<div class="page pass-page">'), html.indexOf('<!-- 底部卡片'));
const V = (html.match(/v6\.js\?v=([\w]+)/) || [])[1];

/* 依 @media 條件切出各區塊（只處理本檔的單層／一層巢狀寫法） */
function blocks(src) {
  const out = []; let i = 0;
  while ((i = src.indexOf('@media', i)) !== -1) {
    const open = src.indexOf('{', i); let d = 1, j = open + 1;
    while (d && j < src.length) { if (src[j] === '{') d++; else if (src[j] === '}') d--; j++; }
    out.push({ q: src.slice(i + 6, open).trim(), body: src.slice(open + 1, j - 1) });
    i = j;
  }
  return out;
}
const top = (() => { let s = css.replace(/\/\*[\s\S]*?\*\//g, ''); for (const b of blocks(s)) s = s.replace(`@media ${b.q}{${b.body}}`, ''); return s.trim(); })();

test('desk.css 最後載入、帶同一版本', () => {
  const links = [...html.matchAll(/<link rel="stylesheet" href="assets\/css\/([\w]+)\.css\?v=([\w]+)">/g)];
  assert.equal(links.at(-1)[1], 'desk');
  assert.equal(links.at(-1)[2], V);
});

test('結構：學院入口標 bp-acad；自我測驗＋（打孔線）＋免費資源包在 bp-c3；條碼票根只有條碼與學院名（不出現「通行證」「PASS」字樣）', () => {
  assert.match(home, /<section class="ps-sec bp-acad" aria-labelledby="g-acad">/);
  const c3 = home.slice(home.indexOf('<div class="bp-c3">'), home.indexOf('</main>'));
  assert.ok(c3.length > 0);
  const order = ['id="g-quiz"', 'class="ps-perf"', 'id="g-free"'].map((s) => c3.indexOf(s));
  assert.ok(order.every((p) => p > 0) && order[0] < order[1] && order[1] < order[2], order.join());
  assert.match(home, /<p class="ps-code" aria-hidden="true"[^>]*><i class="ps-bars"><\/i><span class="en">G\.R\.A\.C\.E ACADEMY<\/span><\/p>/);
  /* 手機版的打孔線一條都沒少：近期｜學院入口｜自我測驗｜免費資源｜條碼 */
  assert.equal((home.match(/<i class="ps-perf" aria-hidden="true" data-rest><\/i>/g) || []).length, 4);
});

test('手機版不受影響：<768 只有一條規則（分段容器不參與排版）', () => {
  assert.equal(top, '.bp-c3{display:contents}');
  for (const b of blocks(css)) assert.match(b.q, /min-width:(768|1024|1200)px/, b.q);
});

test('斷點：768–1199 為 2×2；≥1200 為四段橫向登機證', () => {
  const b = blocks(css);
  const m768 = b.filter((x) => x.q === '(min-width:768px)').map((x) => x.body).join('');
  const m1200 = b.filter((x) => x.q === '(min-width:1200px)').map((x) => x.body).join('');
  assert.match(m768, /grid-template-areas:"mast acad" "near acad" "c3 c3" "code code"/);
  assert.match(m1200, /grid-template-areas:"mast acad c3 code" "near acad c3 code"/);
  assert.match(m1200, /#pass > \.ps-code > span\.en\{writing-mode:vertical-rl/);
});

test('官方客服、本站設定在電腦版照常出現（票身下方一列），入口代號不變；隱私權政策只在登入卡', () => {
  assert.doesNotMatch(css, /\.ps-(after|svc|set|util|lns)\{[^}]*display:none/);
  for (const c of ['foot.line_academy', 'foot.line_sampler', 'app.install', 'intro.replay']) assert.ok(home.includes(`data-ev="${c}"`), c);
  assert.match(home, /id="snd" type="button" data-snd="home"/);
  assert.doesNotMatch(home.replace(/<!--[\s\S]*?-->/g, ""), /href="privacy\.html"|隱私權政策/);
});

test('面板（≥768）：右側抽屜、背景霧化、關閉 240ms 與 closeSheet 收起時間一致', () => {
  const m = blocks(css).filter((x) => x.q === '(min-width:768px)').map((x) => x.body).join('');
  assert.match(m, /\.sheet\{--base:translateX\(0\);left:auto;right:16px;top:16px;bottom:16px;/);
  assert.match(m, /transform:translateX\(calc\(100% \+ 40px\)\);opacity:0;/);
  assert.match(m, /transition:transform 240ms/);
  assert.match(m, /\.sheet-layer\.on \.sheet\{transform:translateX\(0\);opacity:1;/);
  assert.match(m, /\.sheet-layer\.on \.sheet\.pop\{animation:none\}/);
  assert.match(m, /backdrop-filter:blur\(14px\)/);
  assert.match(v6, /if \(instant \|\| reduced\(\)\) done\(\); else setTimeout\(done, 240\);/);
});

test('面板（≥768）：抽屜不走自入口抽出動畫；不拖曳關閉；Esc、焦點鎖定、關閉追蹤沿用', () => {
  assert.match(passJs, /export function popFrom\(sheet, from\) \{\n  if \(desk\(\)\) \{ drawerIn\(sheet, from\); return; \}/);
  const fn = passJs.slice(passJs.indexOf('function drawerIn('), passJs.indexOf('export function popClose('));
  assert.ok(fn.includes("sheet.classList.remove('pop')") && fn.includes('if (reduced() || !canAnimate()) return;'));
  assert.doesNotMatch(fn, /bloom/);
  assert.match(v6, /if \(matchMedia\('\(min-width:768px\)'\)\.matches\) return;/);
  assert.match(v6, /if \(e\.key === 'Escape'\) \{ e\.preventDefault\(\); closeSheet\(false, 'esc'\); return; \}/);
  /* 焦點落在 body（滑鼠點過面板空白處）時 Esc 仍關閉；測驗覆蓋層開著時交給測驗 */
  assert.match(v6, /document\.addEventListener\('keydown', \(e\) => \{\n    if \(e\.key !== 'Escape' \|\| e\.defaultPrevented \|\| !cur \|\| layer\.hidden[^\n]*\n    const q = \$\('#quiz'\); if \(q && !q\.hidden\) return;\n    e\.preventDefault\(\); closeSheet\(false, 'esc'\);/);
  assert.match(v6, /if \(via\) track\(`sheet\.\$\{s\.id\.slice\(2\)\}\.close`, 'close', \{ via \}\);/);
});

test('測驗（≥768）：置中卡、最大寬度 980；≥1024 準備頁左右兩欄', () => {
  const b = blocks(css);
  assert.match(b.filter((x) => x.q === '(min-width:768px)').map((x) => x.body).join(''), /\.qz-shell\{position:relative;width:calc\(100% - 64px\);max-width:980px;[^}]*margin:56px auto/);
  assert.match(b.filter((x) => x.q === '(min-width:1024px)').map((x) => x.body).join(''), /grid-template-areas:"qs sock" "slot sock" "note sock" "stat sock"/);
});

test('動態只用 transform／opacity／filter；減少動態不另加位移；無 emoji', () => {
  for (const m of css.matchAll(/transition:([^;}]+)/g)) {
    if (m[1].trim() === 'none') continue;
    for (const part of m[1].split(/,(?![^(]*\))/)) assert.match(part.trim(), /^(transform|opacity|filter)\b/, m[0]);
  }
  for (const m of css.matchAll(/@keyframes [\w-]+\{([\s\S]*?\})\}/g)) {
    for (const d of m[1].matchAll(/([a-z-]+):/g)) assert.ok(['opacity', 'transform', 'filter'].includes(d[1]), d[1]);
  }
  assert.match(css, /@media \(prefers-reduced-motion:no-preference\)\{\n\s+\.rite\.enter\{animation:dk-rite-in/);
  assert.match(read('assets/css/pass.css'), /\.sheet,\.sheet-layer\.on \.sheet\{transform:var\(--base\)!important;transition:opacity 200ms linear!important;animation:none!important\}/);
  for (const f of ['assets/css/desk.css', 'assets/js/pass.js', 'index.html']) assert.doesNotMatch(read(f), /\p{Extended_Pictographic}/u, f);
});

test('用語：使用者看得到的檔案不出現「通行證」，也沒有獨立的「PASS」字樣', () => {
  const files = ['index.html', 'privacy.html', 'offline.html', 'manifest.webmanifest', 'sw.js',
    ...['js', 'css'].flatMap((d) => readdirSync(new URL(`../../assets/${d}/`, import.meta.url)).map((f) => `assets/${d}/${f}`))];
  for (const f of files) {
    const src = read(f);
    assert.doesNotMatch(src, /\u901a\u884c\u8b49/, f);
    assert.doesNotMatch(src, />\s*PASS\s*</, f);
    assert.doesNotMatch(src, /content:\s*["']PASS["']/i, f);
  }
  assert.match(html, /<meta property="og:image:alt" content="校長IG中心 G\.R\.A\.C\.E">/);
  assert.match(html, /<meta name="twitter:image:alt" content="校長IG中心 G\.R\.A\.C\.E">/);
});
