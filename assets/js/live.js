/* 直播：只顯示日期（取 live.json 的 start 之台北日期），不顯示時間；開播時間以校長 IG 公告為準
   start 可為全天日期「YYYY-MM-DD」（allDay）或含時間的 ISO（只取其台北日期）
   狀態只看台北日期：開播日之前「還有 N 天」、當天「今天開播」，台北日期過完才移除該場
   純函式，不碰 DOM（node 測試直接匯入） */
import { ts, tpe, pad, fmtDate } from './core.js?v=20261228g';

const TPE = 8 * 3600e3, DAY = 864e5;
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

export const WK = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];
export const wk = (t) => WK[new Date(t + TPE).getUTCDay()];
export const md = (t) => { const p = tpe(t); return `${pad(p.mo)}.${pad(p.d)}`; };
/* 台北日期當天零時的時間點 */
export const dayStart = (t) => Math.floor((t + TPE) / DAY) * DAY - TPE;

/* 開始值 → 台北日期零時；全天日期「YYYY-MM-DD」直接視為台北日期 */
export function liveDay(start) {
  const m = typeof start === 'string' && start.trim().match(DATE_ONLY);
  if (m) {
    const t = Date.UTC(+m[1], +m[2] - 1, +m[3]) - TPE;
    return Number.isFinite(t) ? t : NaN;
  }
  const s = ts(start);
  return Number.isFinite(s) ? dayStart(s) : NaN;
}

/* 場次的台北日期 */
export function liveSlot(e) {
  const day = liveDay(e && e.start);
  return Number.isFinite(day) ? { day } : null;
}
/* 距開播日還有幾天（台北日期相減；0＝今天） */
export const daysLeft = (day, t) => Math.round((day - dayStart(t)) / DAY);

/* 尚未結束（台北日期還沒過完）的場次，依日期排序 */
export function upcomingLive(events, t) {
  return (Array.isArray(events) ? events : [])
    .map((e) => ({ e, slot: liveSlot(e) }))
    .filter((x) => x.slot && x.slot.day + DAY > t)
    .sort((a, b) => a.slot.day - b.slot.day);
}

/* 近期場次清單：只列日期與星期；第一筆＝下次開播；同一台北日期只列一次 */
export function liveList(events, t) {
  const seen = new Set();
  return upcomingLive(events, t).filter((x) => !seen.has(x.slot.day) && seen.add(x.slot.day)).map((x, i) => {
    const p = tpe(x.slot.day);
    return { date: md(x.slot.day), mo: pad(p.mo), d: pad(p.d), wk: wk(x.slot.day), full: fmtDate(x.slot.day), ym: `${p.y}.${pad(p.mo)}`, next: i === 0 };
  });
}

/* 近期場次（票根款）：前 LIST_NEAR 場＝原本的票根格（下次開播＝銅箔邊黑曜票根直跨兩列＋右側 2×2 霧面小票根）
   之後的場次＝依月份分組的迷你票根（月份標籤 yyyy.mm；票根只寫日與星期，不重複月份）
   打孔線只作裝飾；重畫鍵只看場次日期與「今天」狀態，剩餘天數變動不重畫（避免進場動畫重播） */
export const LIST_NEAR = 5;
const STAGGER_MAX = 10;                                                        /* 進場動畫延遲上限：場次多時不拖長 */
export const liveListKey = (list, today) => `${today ? 1 : 0}|${list.map((r) => r.full).join(',')}`;
const PF = '<i class="lt-pf" aria-hidden="true"></i>';
export function liveListHTML(list) {
  return list.slice(0, LIST_NEAR).map((r, i) => r.next
    ? `<li class="lt is-next" style="--i:0" aria-current="true"><span class="lt-foil"><span class="lt-body">`
      + `<span class="lt-k">下次開播</span><span class="sr-only">${r.date}</span>`
      + `<span class="lt-mo en" aria-hidden="true">${r.mo}</span><span class="lt-d en" aria-hidden="true">${r.d}</span>`
      + `${PF}<span class="lt-w">${r.wk}</span></span></span></li>`
    : `<li class="lt" style="--i:${i}"><span class="lt-date en">${r.date}</span>${PF}<span class="lt-w">${r.wk}</span></li>`).join('');
}

/* 之後場次：依月份分組（同一月份只出現一次標籤）；沒有更多場次時回傳空字串 */
export function liveMoreHTML(list) {
  const groups = [];
  for (const r of list.slice(LIST_NEAR)) {
    const g = groups.at(-1);
    if (g && g.ym === r.ym) g.rows.push(r); else groups.push({ ym: r.ym, rows: [r] });
  }
  let i = LIST_NEAR;
  return groups.map((g) => `<div class="lm"><p class="lm-k en">${g.ym}</p><ol class="lm-ol" aria-label="${g.ym}">`
    + g.rows.map((r) => `<li class="lt lt-s" style="--i:${Math.min(i++, STAGGER_MAX)}"><span class="sr-only">${r.date}</span>`
      + `<span class="lt-date en" aria-hidden="true">${r.d}</span>${PF}<span class="lt-w">${r.wk}</span></li>`).join('')
    + '</ol></div>').join('');
}

/* 畫面文字：卡片、入口鍵、「現在」chip、讀屏標籤（只有日期與星期，不含時間） */
export function liveText(e, t) {
  const slot = liveSlot(e);
  if (!slot) return null;
  const n = daysLeft(slot.day, t), today = n <= 0;
  const date = md(slot.day), w = wk(slot.day), full = fmtDate(slot.day);
  return {
    today, days: Math.max(0, n), date, wk: w, full,
    chip: today ? `今天・${w}` : `${date}・${w}`,
    keyWhen: w,
    days_text: today ? '今天開播' : `還有 ${n} 天`,
    keyLabel: today
      ? `收看直播：今天開播，${full} ${w}，開播時間請關注校長 IG`
      : `收看直播：下次開播 ${full} ${w}，還有 ${n} 天`,
    calLabel: `加入行事曆：【校長IG直播】 ${full} ${w}`,
  };
}

/* 加入行事曆（Google 日曆範本）：整天行程（dates=開播日/隔天），標題固定「【校長IG直播】」、地點為校長 IG
   說明三行：傳送門＋不見不散＋開播時間提醒；畫面上的「IG直播」字樣不受影響 */
export const GCAL_TITLE = '【校長IG直播】';
export const GCAL_IG = 'https://www.instagram.com/grace.wwwwwwww';
export const GCAL_DETAILS = `傳送門：${GCAL_IG}\n不見不散，校長在等妳💗\n開播時間請關注校長 IG`;
const ymd = (day) => { const p = tpe(day); return `${p.y}${pad(p.mo)}${pad(p.d)}`; };
export function gcalUrl(e) {
  const slot = liveSlot(e);
  if (!slot) return 'https://calendar.google.com/calendar/render';
  const q = ['action=TEMPLATE', `text=${encodeURIComponent(GCAL_TITLE)}`, `dates=${ymd(slot.day)}/${ymd(slot.day + DAY)}`,
    `details=${encodeURIComponent(GCAL_DETAILS)}`, `location=${encodeURIComponent(GCAL_IG)}`].join('&');
  return `https://calendar.google.com/calendar/render?${q}`;
}
