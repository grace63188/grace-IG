// B 通行證（全站換裝）：首頁六組、入口代號、開場落位目標、動態只用 transform／opacity／filter（不需瀏覽器）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { wire } from '../../assets/js/track.js';

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const html = read('index.html');
const css = read('assets/css/pass.css');
const home = html.slice(html.indexOf('<div class="page pass-page">'), html.indexOf('<!-- 底部卡片'));
const strip = (s) => s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

test('首頁六組依序：近期、學院入口、自我測驗、免費資源、官方客服、本站設定', () => {
  const ids = ['g-near', 'g-acad', 'g-quiz', 'g-free', 'g-svc', 'g-set'];
  const pos = ids.map((id) => home.indexOf(`id="${id}"`));
  assert.ok(pos.every((p) => p > 0), ids.join());
  assert.deepEqual([...pos].sort((a, b) => a - b), pos);
  const name = (id) => strip(home.slice(home.indexOf(`id="${id}"`), home.indexOf('</h2>', home.indexOf(`id="${id}"`))).replace(/^[^>]*>/, '')).replace(/[A-Z ]+$/, '');
  assert.deepEqual(ids.map(name), ['近期', '學院入口', '自我測驗', '免費資源', '官方客服', '本站設定']);
});

test('前往官網：首頁新入口、顯示網址、site.academy', () => {
  assert.match(home, /<a class="ps-row k is-hero"[^>]*href="https:\/\/www\.graceschool\.com\.tw\/" target="_blank" rel="noopener" data-ev="site\.academy"/);
  const row = home.slice(home.indexOf('data-ev="site.academy"'), home.indexOf('</a>', home.indexOf('data-ev="site.academy"')));
  assert.ok(row.includes('前往官網') && row.includes('www.graceschool.com.tw'));
  assert.deepEqual(wire('site.academy', 'link', { href: 'https://www.graceschool.com.tw/', text: '前往官網' }), { n: 'out', k: 'site.academy', v: '前往官網', u: 'www.graceschool.com.tw/' });
});

test('保留的首頁代號都在；退場代號已移除；回覆時間是說明文字', () => {
  for (const c of ['key.live', 'key.event', 'key.study', 'key.consult', 'key.quiz', 'study.tab.sampler', 'follow.ig_principal', 'follow.ig_official', 'follow.youtube',
    'follow.podcast', 'follow.podcast_latest', 'foot.line_academy', 'foot.line_sampler', 'app.install', 'intro.replay']) assert.ok(home.includes(`data-ev="${c}"`), c);
  assert.doesNotMatch(html, /data-ev="now\.|data-ev="foot\.reply_time"|data-ev="key\.follow"|id="now-|id="s-follow"/);
  assert.match(home, /<p class="ps-cap">官方 <span class="en">LINE<\/span> 回覆時間 <span class="en">13:00–16:30<\/span><\/p>/);
  /* 新代號：開場重看、加入主畫面走 card 事件 */
  assert.deepEqual(wire('intro.replay', 'click', {}), { n: 'card', k: 'intro', v: 'intro.replay' });
  assert.deepEqual(wire('app.install', 'click', {}), { n: 'card', k: 'app', v: 'app.install' });
});

test('正式入學、體驗課程：兩個入口預選同一張面板的分頁；面板內分頁代號保留', () => {
  assert.match(home, /data-open="study" data-tab="academy" aria-haspopup="dialog" data-ev="key\.study"/);
  assert.match(home, /data-open="study" data-tab="sampler" aria-haspopup="dialog" data-ev="study\.tab\.sampler"/);
  assert.match(html, /data-ev="study\.tab\.academy">正式入學<\/button>/);
  assert.match(html, /data-ev="study\.tab\.sampler">體驗課程<\/button>/);
  assert.match(html, /data-open="study" data-tab="academy" data-ev="consult\.enroll"/);
});

test('開場：六個落位目標依序、帶 .k（gate.js 以 [data-open="quiz"].k 為返回焦點）', () => {
  const land = [...home.matchAll(/<(?:a|button) class="([^"]+)"[^>]*data-land/g)].map((m) => m[0]);
  assert.equal(land.length, 6);
  const open = land.map((t) => (t.match(/data-open="(\w+)"(?: data-tab="(\w+)")?/) || ['', 'site']).slice(1).filter(Boolean).join(':'));
  assert.deepEqual(open, ['live', 'site', 'study:academy', 'consult', 'study:sampler', 'quiz']);
  for (const t of land) assert.match(t, /class="[^"]*\bk\b/);
  assert.match(read('assets/js/intro.js'), /const keys = \$\$\('\[data-land\]'\)/);
});

test('動態：只用 transform／opacity／filter；減少動態有對應；無 emoji', () => {
  for (const m of css.matchAll(/transition:([^;}]+)/g)) {
    if (m[1].trim() === 'none') continue;
    for (const part of m[1].split(',')) assert.match(part.trim(), /^(transform|opacity|filter)\b/, m[0]);
  }
  for (const m of css.matchAll(/@keyframes [\w-]+\{([\s\S]*?\})\}/g)) {
    for (const d of m[1].matchAll(/([a-z-]+):/g)) assert.ok(['opacity', 'transform', 'filter'].includes(d[1]), d[1]);
  }
  assert.ok(css.includes('@media (prefers-reduced-motion:reduce){'));
  assert.match(css, /--t-panel:520ms/);
  for (const f of ['index.html', 'assets/css/pass.css', 'assets/js/pass.js', 'privacy.html']) assert.doesNotMatch(read(f), /\p{Extended_Pictographic}/u, f);
});

test('隱私權政策：首頁本站設定不放；登入卡（LINE／Google 登入鈕下方的登入告知）連到 privacy.html，代號 rite.privacy', () => {
  const set = home.slice(home.indexOf('id="g-set"'), home.indexOf('</section>', home.indexOf('id="g-set"')));
  assert.doesNotMatch(set, /privacy\.html|隱私權政策/);
  assert.doesNotMatch(home, /href="privacy\.html"/);
  const gate = read('assets/js/gate.js');
  assert.match(gate, /export const PRIVACY_URL = 'privacy\.html';/);
  assert.match(gate, /<a class="priv-a" href="\$\{PRIVACY_URL\}" target="_blank" rel="noopener" data-ev="rite\.privacy">隱私權政策<\/a>/);
  assert.match(gate, /\$\{authHtml\(msg\)\}\$\{notice\(\)\}/);
  assert.match(gate, /\$\{pendingHtml\(\)\}\$\{notice\(\)\}/);
});
