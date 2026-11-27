// 直播顯示：日期取 live.json，時段一律「暫定 18:00–20:00」；狀態只看台北日期（還有 N 天／今天開播）；加入行事曆固定 18:00–20:00 台北
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { liveText, liveSlot, upcomingLive, liveList, gcalUrl, daysLeft, dayStart, GCAL_DETAILS } from '../../assets/js/live.js';

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const T = (iso) => Date.parse(iso);
const ev = { title: 'IG直播', start: '2026-12-02T18:00:00+08:00', end: '2026-12-02T19:00:00+08:00' };
const odd = { title: 'IG直播', start: '2026-12-09T21:45:00+08:00', end: '2026-12-09T23:10:00+08:00' };

test('時段固定暫定 18:00–20:00，不採用 live.json 的時間', () => {
  for (const e of [ev, odd]) {
    const L = liveText(e, T('2026-11-26T20:00:00+08:00'));
    assert.equal(L.range, '暫定 18:00–20:00');
    assert.doesNotMatch(JSON.stringify(L), /19:00|21:45|23:10/);
  }
  assert.equal(liveText(odd, T('2026-11-26T20:00:00+08:00')).date, '12.09');
});

test('開播日之前：卡片日期＋星期、還有 N 天；入口鍵與 chip 精簡', () => {
  const L = liveText(ev, T('2026-11-26T23:59:00+08:00'));
  assert.equal(L.today, false);
  assert.equal(L.date, '12.02'); assert.equal(L.wk, '週三');
  assert.equal(L.days, 6); assert.equal(L.days_text, '還有 6 天');
  assert.equal(L.keyWhen, '週三・暫定 18:00');
  assert.equal(L.chip, '12.02・暫定 18:00');
  assert.equal(L.keyLabel, '收看直播：下次開播 2026.12.02 週三，暫定 18:00 至 20:00，還有 6 天');
  assert.equal(L.calLabel, '加入行事曆：【校長IG直播】 2026.12.02 週三 暫定 18:00 至 20:00');
  assert.equal(liveText(ev, T('2026-12-01T00:00:00+08:00')).days_text, '還有 1 天');
});

test('開播日當天（台北日期）一整天都是今天開播，不依分鐘切換', () => {
  for (const iso of ['2026-12-02T00:00:00+08:00', '2026-12-02T17:59:00+08:00', '2026-12-02T18:30:00+08:00', '2026-12-02T23:59:59+08:00']) {
    const L = liveText(ev, T(iso));
    assert.equal(L.today, true, iso);
    assert.equal(L.days_text, '今天開播');
    assert.equal(L.chip, '今天・暫定 18:00');
    assert.equal(L.keyWhen, '週三・暫定 18:00');
  }
  /* UTC 已跨日但台北仍是前一天 */
  assert.equal(liveText(ev, T('2026-12-01T16:30:00Z')).today, true);
  assert.equal(liveText(ev, T('2026-12-01T15:59:00Z')).today, false);
});

test('場次保留到台北日期過完（即使 end 已過）', () => {
  assert.equal(upcomingLive([ev], T('2026-12-02T22:00:00+08:00')).length, 1);
  assert.equal(upcomingLive([ev], T('2026-12-03T00:00:00+08:00')).length, 0);
  const list = upcomingLive([odd, ev, { title: 'x', start: 'bad' }], T('2026-11-26T12:00:00+08:00'));
  assert.deepEqual(list.map((x) => x.e.start), [ev.start, odd.start]);
});

test('dayStart／daysLeft 以台北日期計算', () => {
  assert.equal(dayStart(T('2026-12-02T23:00:00+08:00')), T('2026-12-02T00:00:00+08:00'));
  assert.equal(daysLeft(liveSlot(ev).day, T('2026-11-30T23:59:00+08:00')), 2);
});

test('加入行事曆：固定 18:00–20:00 台北（UTC 10:00–12:00）、標題與說明三行', () => {
  for (const e of [ev, odd]) {
    const u = new URL(gcalUrl(e));
    const day = e === ev ? '20261202' : '20261209';
    assert.equal(u.searchParams.get('dates'), `${day}T100000Z/${day}T120000Z`);
    assert.equal(u.searchParams.get('text'), '【校長IG直播】');
    assert.equal(u.searchParams.get('details'), '傳送門：https://www.instagram.com/grace.wwwwwwww\n不見不散，校長在等妳💗\n暫定時間，實際開播請關注校長 IG');
    assert.equal(u.searchParams.get('location'), 'https://www.instagram.com/grace.wwwwwwww');
  }
  assert.equal(GCAL_DETAILS.split('\n').length, 3);
});

test('畫面不再顯示 live.json 時間；秒級倒數已移除', () => {
  const v6 = read('assets/js/v6.js'), html = read('index.html'), css = read('assets/css/v7.css');
  const sec = v6.slice(v6.indexOf('/* ---------- 直播 ---------- */'), v6.indexOf('/* ---------- PODCAST ---------- */'));
  assert.doesNotMatch(sec, /fmtHM|ts\(e\.(start|end)\)|直播中|ON AIR/);
  assert.doesNotMatch(v6, /liveStart|liveStop|liveCount|function roll\(/);
  assert.doesNotMatch(html, /id="lv-cdn|role="timer"|開播倒數/);
  assert.doesNotMatch(css, /\.cdn\b|dg-out|dg-in|\.big-live/);
  assert.match(html, /<p class="lv-note" id="lv-note">實際開播時間請關注校長 IG<\/p>/);
  assert.match(html, /<p class="lv-days" id="lv-days"><\/p>/);
});

test('卡片、入口鍵、chip 不用 emoji；同一元件不重複日期', () => {
  const v6 = read('assets/js/v6.js'), html = read('index.html'), live = read('assets/js/live.js');
  const sec = v6.slice(v6.indexOf('/* ---------- 直播 ---------- */'), v6.indexOf('/* ---------- PODCAST ---------- */'));
  const emoji = /\p{Extended_Pictographic}/u;
  assert.doesNotMatch(sec, emoji);
  assert.doesNotMatch(html.slice(html.indexOf('id="s-live"'), html.indexOf('id="live-ig"')), emoji);
  assert.doesNotMatch(live.replace(/GCAL_DETAILS = `[^`]*`/, ''), emoji);
  /* 卡片：大字日期旁放星期；時段行只有「暫定」標籤＋時間 */
  assert.match(sec, /<span class="wk">\$\{L\.wk\}<\/span>/);
  assert.match(sec, /\$\('#lv-when'\)\.innerHTML = `<span class="tt">暫定<\/span><span class="en">\$\{LIVE_FROM\}<i class="dash">–<\/i>\$\{LIVE_TO\}<\/span>`/);
  /* 入口鍵：日期在大字，下方只有星期＋暫定時間 */
  assert.match(sec, /when\.innerHTML = `\$\{L\.wk\}<i class="sep">・<\/i><span class="tk">暫定<\/span><span class="en">\$\{LIVE_FROM\}<\/span>`/);
  const L = liveText({ start: '2026-12-02T18:00:00+08:00' }, Date.parse('2026-11-26T20:00:00+08:00'));
  assert.equal((L.chip.match(/12\.02/g) || []).length, 1);
});

test('近期場次：只列日期＋星期，第一筆標為下次開播，過完的場次移除', () => {
  const evs = [
    { start: '2026-12-09T18:00:00+08:00' }, ev, { start: '2026-12-20T18:00:00+08:00' }, { start: '2026-11-20T18:00:00+08:00' },
  ];
  assert.deepEqual(liveList(evs, T('2026-11-26T20:00:00+08:00')), [
    { date: '12.02', wk: '週三', full: '2026.12.02', next: true },
    { date: '12.09', wk: '週三', full: '2026.12.09', next: false },
    { date: '12.20', wk: '週日', full: '2026.12.20', next: false },
  ]);
  assert.equal(liveList(evs, T('2026-12-03T09:00:00+08:00'))[0].date, '12.09');
  const v6 = read('assets/js/v6.js'), html = read('index.html');
  assert.match(v6, /\$\('#lv-list'\)\.hidden = list\.length < 2;/);       // 只有一場時不顯示清單（不重複大字日期）
  assert.match(html, /<div class="lv-list" id="lv-list" hidden><p class="lv-list-k" id="lv-list-k">近期場次<\/p><ol id="lv-list-ol" aria-labelledby="lv-list-k"><\/ol><\/div>/);
  assert.doesNotMatch(v6.slice(v6.indexOf('function paintLive('), v6.indexOf('/* ---------- PODCAST')), /暫定 \$\{|18:00/);  // 時段不逐列重複
});

test('沒有場次計數（1/3、第 N 場）', () => {
  const src = read('assets/js/v6.js') + read('index.html') + read('assets/js/live.js').replace(/dates=\$\{[^\n]*/, '');
  assert.doesNotMatch(src, /第\s*\$?\{?[\w.]*\}?\s*場|\$\{[^}]+\}\s*\/\s*\$\{[^}]+\}/);
});
