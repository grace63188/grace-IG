// IG直播 標題正規化與重複規則測試（合成資料，無真實行事曆內容）
// 執行：node --test scripts/tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildLiveData, isLiveTitle, normalizeTitle, titleCore, windowEndMs, LIVE_URL, MAX_EVENTS } from '../update_live.mjs';
import { toTaipeiISO } from '../lib/common.mjs';
import { collectOccurrences } from '../lib/ics.mjs';

const NOW = new Date('2026-10-23T01:00:00Z'); // 台北 2026-10-23 09:00（週五）
const cal = (body) =>
  `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nX-WR-TIMEZONE:Asia/Taipei\r\nBEGIN:VEVENT\r\nUID:t1\r\n${body}\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`;
const timed = (title) =>
  cal(`SUMMARY:${title}\r\nDTSTART;TZID=Asia/Taipei:20261025T193000\r\nDTEND;TZID=Asia/Taipei:20261025T210000`);
const starts = (ics) => buildLiveData(ics, { now: NOW }).events.map((e) => e.start);

test('標題正規化：全形英數、零寬字元、BOM、不換行空白皆可比對', () => {
  for (const ok of ['ＩＧ直播', 'ｉｇ直播', 'IG​直播', '﻿IG直播', 'IG 直播', 'IG直播 ']) {
    assert.equal(isLiveTitle(ok), true, ok);
  }
  assert.equal(normalizeTitle('ＩＧ　直播'), 'IG直播');
});

test('頭尾表情符號、星號與一層括號會被去掉後比對', () => {
  for (const ok of ['⭐《IG直播》', '《IG直播》', '⭐IG直播', '★《ＩＧ直播》', '⭐️《IG直播》⭐️', 'IG直播 🔴', '【IG直播】', '🔴 IG直播', '「IG直播」', '✨【 IG 直播 】✨']) {
    assert.equal(isLiveTitle(ok), true, ok);
    assert.equal(titleCore(ok), 'IG直播', ok);
  }
});

test('標題仍為完全相等：加字、主題、非成對括號不會被取用', () => {
  for (const no of ['《直播預告》10月25日IG直播（線上）', 'IG直播準備會議', '校長IG直播', '校長 ＩＧ 直播', '《IG直播》｜主題', '《IG直播》主題', 'IG直播：主題', '⭐《IG直播》《第二場》', 'FB直播', '直播', '《》', '⭐']) {
    assert.equal(isLiveTitle(no), false, no);
  }
});

test('⭐《IG直播》的單次行程會被取用，網站標題固定為 IG直播', () => {
  const d = buildLiveData(timed('⭐《IG直播》'), { now: NOW });
  assert.deepEqual(d.events.map((e) => [e.title, e.start]), [['IG直播', '2026-10-25T19:30:00+08:00']]);
});

test('「校長IG直播」等非完全相等標題不會被取用', () => {
  assert.equal(buildLiveData(timed('校長IG直播'), { now: NOW }).events.length, 0);
});

test('全形標題的單次行程會被取用', () => {
  assert.deepEqual(starts(timed('ＩＧ直播')), ['2026-10-25T19:30:00+08:00']);
});

test('每週重複（WEEKLY BYDAY）從過去開始的系列，取出下一場', () => {
  const ics = cal('SUMMARY:IG直播\r\nDTSTART;TZID=Asia/Taipei:20260904T200000\r\nDTEND;TZID=Asia/Taipei:20260904T210000\r\nRRULE:FREQ=WEEKLY;BYDAY=FR');
  assert.deepEqual(starts(ics).slice(0, 2), ['2026-10-23T20:00:00+08:00', '2026-10-30T20:00:00+08:00']);
});

test('每月重複：BYMONTHDAY（時間窗安全上限 12 個月：到 2027/10/23，2027/10/25 超出）', () => {
  const ics = cal('SUMMARY:IG直播\r\nDTSTART;TZID=Asia/Taipei:20260825T200000\r\nDTEND;TZID=Asia/Taipei:20260825T210000\r\nRRULE:FREQ=MONTHLY;BYMONTHDAY=25');
  const got = starts(ics);
  assert.equal(got.length, 12);
  assert.deepEqual(got.slice(0, 3), ['2026-10-25T20:00:00+08:00', '2026-11-25T20:00:00+08:00', '2026-12-25T20:00:00+08:00']);
  assert.equal(got.at(-1), '2027-09-25T20:00:00+08:00');
});

test('每月重複：第 n 個週幾（Google「每月第四個週日」）與最後一個週五', () => {
  const ics = cal('SUMMARY:IG直播\r\nDTSTART;TZID=Asia/Taipei:20260823T193000\r\nDTEND;TZID=Asia/Taipei:20260823T210000\r\nRRULE:FREQ=MONTHLY;BYDAY=4SU');
  const got = starts(ics);
  assert.deepEqual(got.slice(0, 3), ['2026-10-25T19:30:00+08:00', '2026-11-22T19:30:00+08:00', '2026-12-27T19:30:00+08:00']);
  assert.equal(got.length, 12);
  assert.equal(got.at(-1), '2027-09-26T19:30:00+08:00'); // 2027/10/24 超出 12 個月上限
  const last = cal('SUMMARY:IG直播\r\nDTSTART;TZID=Asia/Taipei:20260925T200000\r\nDTEND;TZID=Asia/Taipei:20260925T210000\r\nRRULE:FREQ=MONTHLY;BYDAY=-1FR;COUNT=3');
  assert.deepEqual(starts(last), ['2026-10-30T20:00:00+08:00', '2026-11-27T20:00:00+08:00']);
});

test('每月重複：無 BY* 時沿用 DTSTART 日期，31 日在小月跳過', () => {
  const occ = collectOccurrences(
    cal('SUMMARY:IG直播\r\nDTSTART;TZID=Asia/Taipei:20260831T200000\r\nDTEND;TZID=Asia/Taipei:20260831T210000\r\nRRULE:FREQ=MONTHLY'),
    { now: NOW.getTime(), days: 60, match: isLiveTitle },
  );
  assert.equal(occ.length, 1); // lib 以 days=60 呼叫：10/31；11 月沒有 31 日；12/31 超出
});

test('時區邊界：UTC Z 與台北時間換算一致；當天稍早已結束的不顯示、進行中的顯示', () => {
  assert.deepEqual(starts(cal('SUMMARY:IG直播\r\nDTSTART:20261025T113000Z\r\nDTEND:20261025T130000Z')), ['2026-10-25T19:30:00+08:00']);
  assert.deepEqual(starts(cal('SUMMARY:IG直播\r\nDTSTART;TZID=Asia/Taipei:20261023T070000\r\nDTEND;TZID=Asia/Taipei:20261023T083000')), []);
  assert.deepEqual(starts(cal('SUMMARY:IG直播\r\nDTSTART;TZID=Asia/Taipei:20261023T083000\r\nDTEND;TZID=Asia/Taipei:20261023T100000')), ['2026-10-23T08:30:00+08:00']);
});

test('全天行程：解析為台北日期、只有日期欄位、仍以完整標題比對', () => {
  let w = 0;
  const d = buildLiveData(cal('SUMMARY:⭐《IG直播》\r\nDTSTART;VALUE=DATE:20261025\r\nDTEND;VALUE=DATE:20261026'), { now: NOW, warn: () => w++ });
  assert.deepEqual(d.events, [{ title: 'IG直播', start: '2026-10-25', allDay: true, url: LIVE_URL }]);
  assert.equal(w, 0);
  /* 不帶 VALUE=DATE 的 8 碼日期同樣視為全天 */
  assert.deepEqual(buildLiveData(cal('SUMMARY:IG直播\r\nDTSTART:20261025\r\nDTEND:20261026'), { now: NOW }).events.map((e) => e.start), ['2026-10-25']);
  /* 預告類標題不採用 */
  for (const t of ['《直播預告》明天 IG直播（1/5）', '《直播預告》IG直播（2/5）', 'IG直播準備']) {
    assert.deepEqual(buildLiveData(cal(`SUMMARY:${t}\r\nDTSTART;VALUE=DATE:20261025\r\nDTEND;VALUE=DATE:20261026`), { now: NOW }).events, [], t);
  }
});

test('全天與含時間的場次混合：依日期排序、含時間的保持原格式', () => {
  const ics = ['BEGIN:VCALENDAR', 'X-WR-TIMEZONE:Asia/Taipei',
    'BEGIN:VEVENT', 'UID:a@t', 'SUMMARY:⭐《IG直播》', 'DTSTART;VALUE=DATE:20261105', 'DTEND;VALUE=DATE:20261106', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:b@t', 'SUMMARY:⭐《IG直播》', 'DTSTART;TZID=Asia/Taipei:20261103T180000', 'DTEND;TZID=Asia/Taipei:20261103T190000', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:c@t', 'SUMMARY:⭐《IG直播》', 'DTSTART;VALUE=DATE:20261111', 'DTEND;VALUE=DATE:20261112', 'END:VEVENT',
    'END:VCALENDAR'].join('\r\n');
  assert.deepEqual(buildLiveData(ics, { now: NOW }).events, [
    { title: 'IG直播', start: '2026-11-03T18:00:00+08:00', end: '2026-11-03T19:00:00+08:00', url: LIVE_URL },
    { title: 'IG直播', start: '2026-11-05', allDay: true, url: LIVE_URL },
    { title: 'IG直播', start: '2026-11-11', allDay: true, url: LIVE_URL },
  ]);
});

test('全天行程保留到台北日期過完；隔天移除', () => {
  const one = cal('SUMMARY:IG直播\r\nDTSTART;VALUE=DATE:20261025\r\nDTEND;VALUE=DATE:20261026');
  assert.equal(buildLiveData(one, { now: new Date('2026-10-25T23:30:00+08:00') }).events.length, 1);
  assert.equal(buildLiveData(one, { now: new Date('2026-10-26T00:00:00+08:00') }).events.length, 0);
});

test('時間窗：安全上限＝12 個月後同一天的最後一刻（台北時間），跨年、大小月與閏年', () => {
  const end = (iso) => toTaipeiISO(windowEndMs(new Date(iso)) + 1);
  assert.equal(end('2026-10-26T15:00:00Z'), '2027-10-27T00:00:00+08:00'); // 26 日排程（台北 23:00）→ 到隔年 10/26
  assert.equal(end('2026-12-26T15:00:00Z'), '2027-12-27T00:00:00+08:00'); // 跨年排程
  assert.equal(end('2026-10-31T16:30:00Z'), '2027-11-02T00:00:00+08:00'); // UTC 仍是 10/31、台北已是 11/1
  assert.equal(end('2027-01-31T15:00:00Z'), '2028-02-01T00:00:00+08:00'); // 隔年同月同日
  assert.equal(end('2028-02-29T04:00:00Z'), '2029-03-01T00:00:00+08:00'); // 閏日 → 隔年 2/28 為止
  assert.equal(end('2027-02-28T04:00:00Z'), '2028-02-29T00:00:00+08:00'); // 隔年為閏年：仍到 2/28 為止
});

test('不設月底截止：下個月、三個月後、半年後、11 個月後的場次都載入；超過 12 個月才略過', () => {
  const run26 = new Date('2026-12-26T15:00:00Z'); // 台北 12/26 23:00
  const one = (d) => buildLiveData(cal(`SUMMARY:IG直播\r\nDTSTART;VALUE=DATE:${d}\r\nDTEND;VALUE=DATE:${d}`.replace(/(DTEND;VALUE=DATE:)(\d+)/, (_, k, x) => k + String(+x + 1))), { now: run26 }).events;
  for (const d of ['20270105', '20270301', '20270615', '20271130', '20271226']) assert.equal(one(d).length, 1, d);
  for (const d of ['20271227', '20280105']) assert.equal(one(d).length, 0, d);
  const at = buildLiveData(cal('SUMMARY:IG直播\r\nDTSTART;TZID=Asia/Taipei:20271226T233000\r\nDTEND;TZID=Asia/Taipei:20271227T003000'), { now: run26 }).events;
  assert.equal(at.length, 1); // 上限當天深夜開播仍在窗內
  assert.equal(buildLiveData(cal('SUMMARY:IG直播\r\nDTSTART;TZID=Asia/Taipei:20271227T000000\r\nDTEND;TZID=Asia/Taipei:20271227T010000'), { now: run26 }).events.length, 0);
});

test('每日重複（誤設的無限系列）：受 12 個月與 MAX_EVENTS 雙重上限保護', () => {
  const run26 = new Date('2026-10-26T15:00:00Z'); // 台北 10/26 23:00
  const ics = cal('SUMMARY:IG直播\r\nDTSTART;TZID=Asia/Taipei:20261002T200000\r\nDTEND;TZID=Asia/Taipei:20261002T210000\r\nRRULE:FREQ=DAILY;INTERVAL=1');
  const got = buildLiveData(ics, { now: run26 }).events.map((e) => e.start);
  assert.equal(got.length, MAX_EVENTS);
  assert.equal(got[0], '2026-10-27T20:00:00+08:00');
  const weekly = cal('SUMMARY:IG直播\r\nDTSTART;TZID=Asia/Taipei:20261002T200000\r\nDTEND;TZID=Asia/Taipei:20261002T210000\r\nRRULE:FREQ=WEEKLY;BYDAY=FR');
  const w = buildLiveData(weekly, { now: run26 }).events.map((e) => e.start);
  assert.equal(w[0], '2026-10-30T20:00:00+08:00');
  assert.equal(w.at(-1), '2027-10-22T20:00:00+08:00'); // 每週五：一路到 12 個月上限前最後一個週五
  assert.equal(w.length, 52);
});

test('標題比對不變：只取「IG直播」，《直播預告》等其他行程一律略過', () => {
  const run26 = new Date('2026-12-26T15:00:00Z');
  for (const t of ['《直播預告》', '直播預告', 'IG直播預告', '《IG直播》預告', 'IG直播準備會議']) {
    assert.equal(buildLiveData(cal(`SUMMARY:${t}\r\nDTSTART;VALUE=DATE:20270601\r\nDTEND;VALUE=DATE:20270602`), { now: run26 }).events.length, 0, t);
  }
  assert.deepEqual(buildLiveData(cal('SUMMARY:《IG直播》\r\nDTSTART;VALUE=DATE:20270601\r\nDTEND;VALUE=DATE:20270602'), { now: run26 }).events,
    [{ title: 'IG直播', start: '2027-06-01', allDay: true, url: LIVE_URL }]);
});
