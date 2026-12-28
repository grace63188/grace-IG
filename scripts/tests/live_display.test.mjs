// 直播顯示：只顯示日期與星期（不顯示時間）；狀態只看台北日期（還有 N 天／今天開播）；加入行事曆為整天行程
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { liveText, liveSlot, liveDay, upcomingLive, liveList, liveListKey, liveListHTML, liveMoreHTML, LIST_NEAR, gcalUrl, daysLeft, dayStart, GCAL_DETAILS } from '../../assets/js/live.js';

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const T = (iso) => Date.parse(iso);
const ev = { title: 'IG直播', start: '2026-12-02T18:00:00+08:00', end: '2026-12-02T19:00:00+08:00' };
const odd = { title: 'IG直播', start: '2026-12-09T21:45:00+08:00', end: '2026-12-09T23:10:00+08:00' };
const allDay = { title: 'IG直播', start: '2027-01-05', allDay: true };
const TIME = /\d{1,2}:\d{2}|暫定/;

test('全天日期 YYYY-MM-DD 視為台北日期；含時間的 ISO 只取台北日期', () => {
  assert.equal(liveDay('2027-01-05'), T('2027-01-05T00:00:00+08:00'));
  assert.equal(liveDay('2026-12-02T18:00:00+08:00'), T('2026-12-02T00:00:00+08:00'));
  assert.equal(liveDay('2026-12-01T16:30:00Z'), T('2026-12-02T00:00:00+08:00'));
  assert.ok(Number.isNaN(liveDay('bad')));
  assert.equal(liveSlot({ start: 'bad' }), null);
  assert.deepEqual(liveSlot(allDay), { day: T('2027-01-05T00:00:00+08:00') });
});

test('畫面文字只有日期與星期，不含任何時間或「暫定」', () => {
  for (const e of [ev, odd, allDay]) {
    for (const now of ['2026-11-26T20:00:00+08:00', '2026-12-02T12:00:00+08:00', '2027-01-05T09:00:00+08:00']) {
      const L = liveText(e, T(now));
      assert.doesNotMatch(JSON.stringify(L), TIME, `${e.start} @ ${now}`);
    }
  }
  assert.equal(liveText(odd, T('2026-11-26T20:00:00+08:00')).date, '12.09');
});

test('開播日之前：卡片日期＋星期、還有 N 天；入口鍵與 chip 只有日期與星期', () => {
  const L = liveText(ev, T('2026-11-26T23:59:00+08:00'));
  assert.equal(L.today, false);
  assert.equal(L.date, '12.02'); assert.equal(L.wk, '週三');
  assert.equal(L.days, 6); assert.equal(L.days_text, '還有 6 天');
  assert.equal(L.keyWhen, '週三');
  assert.equal(L.chip, '12.02・週三');
  assert.equal(L.keyLabel, '收看直播：下次開播 2026.12.02 週三，還有 6 天');
  assert.equal(L.calLabel, '加入行事曆：【校長IG直播】 2026.12.02 週三');
  assert.equal(liveText(ev, T('2026-12-01T00:00:00+08:00')).days_text, '還有 1 天');
  const A = liveText(allDay, T('2026-12-26T10:00:00+08:00'));
  assert.equal(A.date, '01.05'); assert.equal(A.wk, '週二'); assert.equal(A.days, 10); assert.equal(A.chip, '01.05・週二');
});

test('開播日當天（台北日期）一整天都是今天開播，不依分鐘切換', () => {
  for (const iso of ['2026-12-02T00:00:00+08:00', '2026-12-02T17:59:00+08:00', '2026-12-02T18:30:00+08:00', '2026-12-02T23:59:59+08:00']) {
    const L = liveText(ev, T(iso));
    assert.equal(L.today, true, iso);
    assert.equal(L.days_text, '今天開播');
    assert.equal(L.chip, '今天・週三');
    assert.equal(L.keyWhen, '週三');
    assert.equal(L.keyLabel, '收看直播：今天開播，2026.12.02 週三，開播時間請關注校長 IG');
  }
  /* UTC 已跨日但台北仍是前一天 */
  assert.equal(liveText(ev, T('2026-12-01T16:30:00Z')).today, true);
  assert.equal(liveText(ev, T('2026-12-01T15:59:00Z')).today, false);
  assert.equal(liveText(allDay, T('2027-01-05T23:59:00+08:00')).today, true);
  assert.equal(liveText(allDay, T('2027-01-04T23:59:00+08:00')).today, false);
});

test('場次保留到台北日期過完（含全天場次）', () => {
  assert.equal(upcomingLive([ev], T('2026-12-02T22:00:00+08:00')).length, 1);
  assert.equal(upcomingLive([ev], T('2026-12-03T00:00:00+08:00')).length, 0);
  assert.equal(upcomingLive([allDay], T('2027-01-05T23:59:59+08:00')).length, 1);
  assert.equal(upcomingLive([allDay], T('2027-01-06T00:00:00+08:00')).length, 0);
  const list = upcomingLive([allDay, odd, ev, { title: 'x', start: 'bad' }], T('2026-11-26T12:00:00+08:00'));
  assert.deepEqual(list.map((x) => x.e.start), [ev.start, odd.start, allDay.start]);
});

test('dayStart／daysLeft 以台北日期計算', () => {
  assert.equal(dayStart(T('2026-12-02T23:00:00+08:00')), T('2026-12-02T00:00:00+08:00'));
  assert.equal(daysLeft(liveSlot(ev).day, T('2026-11-30T23:59:00+08:00')), 2);
});

test('加入行事曆：整天行程（開播日／隔天）、標題與說明三行', () => {
  for (const [e, dates] of [[ev, '20261202/20261203'], [odd, '20261209/20261210'], [allDay, '20270105/20270106'],
    [{ start: '2026-12-31' }, '20261231/20270101'], [{ start: '2028-02-28' }, '20280228/20280229']]) {
    const u = new URL(gcalUrl(e));
    assert.equal(u.searchParams.get('dates'), dates);
    assert.equal(u.searchParams.get('text'), '【校長IG直播】');
    assert.equal(u.searchParams.get('details'), '傳送門：https://www.instagram.com/grace.wwwwwwww\n不見不散，校長在等妳💗\n開播時間請關注校長 IG');
    assert.equal(u.searchParams.get('location'), 'https://www.instagram.com/grace.wwwwwwww');
  }
  assert.equal(GCAL_DETAILS.split('\n').length, 3);
  assert.doesNotMatch(GCAL_DETAILS, /暫定/);
});

test('畫面沒有時間與「暫定」；提示改為「開播時間請關注校長 IG」；秒級倒數已移除', () => {
  const v6 = read('assets/js/v6.js'), html = read('index.html'), css = read('assets/css/v7.css'), live = read('assets/js/live.js');
  const sec = v6.slice(v6.indexOf('/* ---------- 直播 ---------- */'), v6.indexOf('/* ---------- PODCAST ---------- */'));
  const card = html.slice(html.indexOf('id="s-live"'), html.indexOf('id="live-ig"'));
  assert.doesNotMatch(sec, /fmtHM|ts\(e\.(start|end)\)|直播中|ON AIR|暫定|LIVE_FROM|LIVE_TO|lv-when|\d{2}:\d{2}/);
  assert.doesNotMatch(live, /暫定|LIVE_FROM|LIVE_TO|\d{2}:\d{2}/);
  assert.doesNotMatch(card, /暫定|lv-when|big-when|\d{2}:\d{2}/);
  assert.doesNotMatch(html, /now-live-t">[^<]*(暫定|\d{2}:\d{2})/);
  assert.doesNotMatch(v6, /liveStart|liveStop|liveCount|function roll\(/);
  assert.doesNotMatch(html, /id="lv-cdn|role="timer"|開播倒數/);
  assert.doesNotMatch(css, /\.cdn\b|dg-out|dg-in|\.big-live|\.big-when|\.tt\{|\.kl-when \.tk/);
  assert.match(html, /<p class="lv-note" id="lv-note">開播時間請關注校長 IG<\/p>/);
  assert.match(html, /<p class="lv-days" id="lv-days"><\/p>/);
});

test('卡片、入口鍵、chip 不用 emoji；同一元件不重複日期', () => {
  const v6 = read('assets/js/v6.js'), html = read('index.html'), live = read('assets/js/live.js');
  const sec = v6.slice(v6.indexOf('/* ---------- 直播 ---------- */'), v6.indexOf('/* ---------- PODCAST ---------- */'));
  const emoji = /\p{Extended_Pictographic}/u;
  assert.doesNotMatch(sec, emoji);
  assert.doesNotMatch(html.slice(html.indexOf('id="s-live"'), html.indexOf('id="live-ig"')), emoji);
  assert.doesNotMatch(live.replace(/GCAL_DETAILS = `[^`]*`/, ''), emoji);
  /* 卡片：大字日期旁放星期 */
  assert.match(sec, /<span class="wk">\$\{L\.wk\}<\/span>/);
  /* 入口鍵：日期在大字，下方只有星期 */
  assert.match(sec, /when\.textContent = L\.keyWhen;/);
  const L = liveText({ start: '2026-12-02T18:00:00+08:00' }, Date.parse('2026-11-26T20:00:00+08:00'));
  assert.equal((L.chip.match(/12\.02/g) || []).length, 1);
});

test('近期場次：只列日期＋星期，第一筆標為下次開播，過完的場次移除', () => {
  const evs = [
    { start: '2026-12-09T18:00:00+08:00' }, ev, { start: '2026-12-20', allDay: true }, { start: '2026-11-20T18:00:00+08:00' },
  ];
  assert.deepEqual(liveList(evs, T('2026-11-26T20:00:00+08:00')), [
    { date: '12.02', mo: '12', d: '02', wk: '週三', full: '2026.12.02', ym: '2026.12', next: true },
    { date: '12.09', mo: '12', d: '09', wk: '週三', full: '2026.12.09', ym: '2026.12', next: false },
    { date: '12.20', mo: '12', d: '20', wk: '週日', full: '2026.12.20', ym: '2026.12', next: false },
  ]);
  assert.equal(liveList(evs, T('2026-12-03T09:00:00+08:00'))[0].date, '12.09');
  const v6 = read('assets/js/v6.js'), html = read('index.html');
  assert.match(v6, /\$\('#lv-list'\)\.hidden = list\.length < 2;/);       // 只有一場時不顯示清單（不重複大字日期）
  assert.match(html, /<div class="lv-list" id="lv-list" hidden><p class="lv-list-k" id="lv-list-k">近期場次<\/p><ol id="lv-list-ol" aria-labelledby="lv-list-k"><\/ol><div class="lv-more" id="lv-more"><\/div><\/div>/);
});

test('沒有場次計數（1/3、第 N 場）', () => {
  const src = read('assets/js/v6.js') + read('index.html') + read('assets/js/live.js').replace(/dates=\$\{[^\n]*/, '');
  assert.doesNotMatch(src, /第\s*\$?\{?[\w.]*\}?\s*場|\$\{[^}]+\}\s*\/\s*\$\{[^}]+\}/);
});

test('近期場次票根款：下次開播＝黑曜票根（讀屏有「下次開播」與完整日期），其餘＝小票根；無時間、無表情符號', () => {
  const evs = [{ start: '2027-01-05', allDay: true }, { start: '2027-01-11T20:00:00+08:00' }, { start: '2027-01-26', allDay: true }];
  const list = liveList(evs, T('2026-12-25T12:00:00+08:00'));
  const h = liveListHTML(list);
  assert.equal((h.match(/<li /g) || []).length, 3);
  assert.equal((h.match(/class="lt is-next"/g) || []).length, 1);
  assert.match(h, /<li class="lt is-next" style="--i:0" aria-current="true">.*<span class="lt-k">下次開播<\/span><span class="sr-only">01\.05<\/span>/);
  assert.match(h, /<span class="lt-mo en" aria-hidden="true">01<\/span><span class="lt-d en" aria-hidden="true">05<\/span>/);
  assert.match(h, /<li class="lt" style="--i:1"><span class="lt-date en">01\.11<\/span><i class="lt-pf" aria-hidden="true"><\/i><span class="lt-w">週一<\/span><\/li>/);
  assert.match(h, /<span class="lt-w">週二<\/span><\/li>$/);
  assert.doesNotMatch(h, /\d{1,2}:\d{2}|暫定/);
  assert.doesNotMatch(h, /\p{Extended_Pictographic}/u);
});

test('近期場次重畫鍵：只看場次日期與今天狀態，剩餘天數變動不重畫', () => {
  const evs = [{ start: '2027-01-05', allDay: true }, { start: '2027-01-11', allDay: true }];
  const at = (iso) => { const t = T(iso), l = liveList(evs, t); return liveListKey(l, liveText(evs[0], t).today); };
  const a = at('2026-12-25T12:00:00+08:00');
  assert.equal(at('2026-12-25T12:00:01+08:00'), a);       // 每秒更新不重畫
  assert.equal(at('2026-12-28T09:00:00+08:00'), a);       // 剩餘天數改變不重畫
  assert.notEqual(at('2027-01-05T09:00:00+08:00'), a);    // 進入開播日（今天）→ 重畫
  assert.notEqual(at('2027-01-06T00:00:00+08:00'), a);    // 場次過完 → 重畫
  assert.notEqual(liveListKey(liveList([...evs, { start: '2027-01-20' }], T('2026-12-25T12:00:00+08:00')), false), a);
  const v6 = read('assets/js/v6.js');
  assert.match(v6, /const lk = list\.length < 2 \? '' : liveListKey\(list, on\);\n\s*if \(lk !== listKey\) \{ listKey = lk; \$\('#lv-list-ol'\)\.innerHTML = lk \? liveListHTML\(list\) : ''; \$\('#lv-more'\)\.innerHTML = lk \? liveMoreHTML\(list\) : ''; \}/);
  assert.match(v6, /ol\.classList\.remove\('lt-in'\); void ol\.offsetWidth; ol\.classList\.add\('lt-in'\);/);
  assert.match(v6, /const ol = \$\('#lv-list'\);/);       // 票根格與月份分組一起重播進場動畫
});

test('近期場次 CSS：動畫只在未要求減少動態時啟用；舊清單樣式移除', () => {
  const css = read('assets/css/v7.css');
  const nm = css.indexOf('@media (prefers-reduced-motion:no-preference){\n  .lt-in');
  assert.ok(nm > 0);
  const block = css.slice(nm, css.indexOf('\n}', nm));
  for (const k of ['lt-in ', 'lt-in-next', 'lt-sheen']) assert.ok(block.includes(k), k);
  assert.equal((css.match(/animation:lt-/g) || []).length, 2);
  assert.ok(!(css.slice(0, nm) + css.slice(nm + block.length)).match(/animation:lt-/));
  assert.doesNotMatch(css, /\.lv-list li|is-next::after/);
});

/* 多個月份的場次（例：排到半年後） */
const MANY = ['2027-01-05', '2027-01-11', '2027-01-26', '2027-01-27', '2027-01-28', '2027-01-30',
  '2027-02-03', '2027-02-10', '2027-03-15', '2027-06-01', '2027-06-08', '2027-12-20'].map((start) => ({ title: 'IG直播', start, allDay: true }));
const NOWM = T('2026-12-28T12:00:00+08:00');

test('多個月份：同一台北日期只列一次（全天＋含時間、重複資料）', () => {
  const dup = [...MANY, { title: 'IG直播', start: '2027-01-05T20:00:00+08:00', end: '2027-01-05T21:00:00+08:00' }, { title: 'IG直播', start: '2027-02-03', allDay: true }];
  const list = liveList(dup, NOWM);
  assert.equal(list.length, MANY.length);
  assert.equal(new Set(list.map((r) => r.full)).size, list.length);
  assert.equal(list.filter((r) => r.next).length, 1);
  assert.equal(list[0].full, '2027.01.05');
});

test('多個月份：前 5 場維持票根格，其餘依月份分組；日期不重複出現', () => {
  const list = liveList(MANY, NOWM);
  const near = liveListHTML(list), more = liveMoreHTML(list);
  assert.equal(LIST_NEAR, 5);
  assert.equal((near.match(/<li /g) || []).length, LIST_NEAR);
  assert.equal((near.match(/class="lt is-next"/g) || []).length, 1);
  assert.match(near, /<span class="lt-date en">01\.28<\/span>/);
  assert.doesNotMatch(near, /01\.30|02\.03/);
  /* 月份標籤依序、每個月份只出現一次（1 月剩下的 01.30 接在格子後面，仍標 2027.01） */
  assert.deepEqual([...more.matchAll(/<p class="lm-k en">([^<]+)<\/p>/g)].map((m) => m[1]), ['2027.01', '2027.02', '2027.03', '2027.06', '2027.12']);
  assert.equal((more.match(/<li /g) || []).length, MANY.length - LIST_NEAR);
  assert.match(more, /<ol class="lm-ol" aria-label="2027\.06"><li class="lt lt-s" style="--i:\d+"><span class="sr-only">06\.01<\/span><span class="lt-date en" aria-hidden="true">01<\/span><i class="lt-pf" aria-hidden="true"><\/i><span class="lt-w">週二<\/span><\/li>/);
  /* 每個日期在整份清單只出現一次 */
  for (const r of list) {
    const inNear = near.includes(`>${r.date}<`), inMore = more.includes(`<span class="sr-only">${r.date}</span>`);
    assert.equal(Number(inNear) + Number(inMore), 1, r.full);
  }
  /* 進場動畫延遲有上限，場次多時不拖長 */
  const is = [...(near + more).matchAll(/--i:(\d+)/g)].map((m) => +m[1]);
  assert.ok(Math.max(...is) <= 10);
  assert.doesNotMatch(near + more, /\d{1,2}:\d{2}|暫定|\p{Extended_Pictographic}/u);
});

test('多個月份：場次不多時沒有月份分組；過完的場次移除後分組跟著更新', () => {
  assert.equal(liveMoreHTML(liveList(MANY.slice(0, 5), NOWM)), '');
  assert.equal(liveMoreHTML(liveList(MANY.slice(0, 2), NOWM)), '');
  const later = liveList(MANY, T('2027-01-29T09:00:00+08:00'));
  assert.equal(later[0].full, '2027.01.30');
  assert.deepEqual([...liveMoreHTML(later).matchAll(/<p class="lm-k en">([^<]+)<\/p>/g)].map((m) => m[1]), ['2027.06', '2027.12']);
});

test('多個月份：倒數與下次開播只看最近一場（跨月、跨年不受影響）', () => {
  const x = upcomingLive(MANY, NOWM)[0];
  const L = liveText(x.e, NOWM);
  assert.equal(L.full, '2027.01.05'); assert.equal(L.days, 8); assert.equal(L.days_text, '還有 8 天');
  const css = read('assets/css/v7.css');
  assert.match(css, /\.lv-list \.lm-ol\{display:grid;grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
  assert.match(css, /\.lv-more:empty\{display:none\}/);
});
