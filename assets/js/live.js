/* 直播：日期取 live.json 的 start（台北日期），時段一律顯示固定暫定 18:00–20:00（實際開播時間以校長 IG 公告為準）
   狀態只看台北日期：開播日之前「還有 N 天」、當天「今天開播」，當天結束（台北 24:00）才移除該場
   純函式，不碰 DOM（node 測試直接匯入） */
import { ts, tpe, pad, fmtDate } from './core.js?v=20261126a';

const TPE = 8 * 3600e3, DAY = 864e5;
export const LIVE_FROM = '18:00', LIVE_TO = '20:00';
const HM = (s) => s.split(':').map(Number);
const at = (day, s) => { const [h, m] = HM(s); return day + h * 3600e3 + m * 60e3; };

export const WK = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];
export const wk = (t) => WK[new Date(t + TPE).getUTCDay()];
export const md = (t) => { const p = tpe(t); return `${pad(p.mo)}.${pad(p.d)}`; };
/* 台北日期 00:00 的時間點 */
export const dayStart = (t) => Math.floor((t + TPE) / DAY) * DAY - TPE;

/* 場次的台北日期與暫定時段 */
export function liveSlot(e) {
  const s = ts(e && e.start);
  if (!Number.isFinite(s)) return null;
  const day = dayStart(s);
  return { day, from: at(day, LIVE_FROM), to: at(day, LIVE_TO) };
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

/* 近期場次清單：只列日期與星期（時段共用一行「暫定 18:00–20:00」，不逐列重複）；第一筆＝下次開播 */
export function liveList(events, t) {
  return upcomingLive(events, t).map((x, i) => ({ date: md(x.slot.day), wk: wk(x.slot.day), full: fmtDate(x.slot.day), next: i === 0 }));
}

/* 畫面文字：卡片、入口鍵、「現在」chip、讀屏標籤 */
export function liveText(e, t) {
  const slot = liveSlot(e);
  if (!slot) return null;
  const n = daysLeft(slot.day, t), today = n <= 0;
  const date = md(slot.day), w = wk(slot.day), range = `${LIVE_FROM}–${LIVE_TO}`;
  const srRange = `暫定 ${LIVE_FROM} 至 ${LIVE_TO}`;
  return {
    today, days: Math.max(0, n), date, wk: w, full: fmtDate(slot.day),
    range: `暫定 ${range}`,
    chip: today ? `今天・暫定 ${LIVE_FROM}` : `${date}・暫定 ${LIVE_FROM}`,
    keyWhen: `${w}・暫定 ${LIVE_FROM}`,
    days_text: today ? '今天開播' : `還有 ${n} 天`,
    keyLabel: today
      ? `收看直播：今天開播，${fmtDate(slot.day)} ${w}，${srRange}，實際開播時間請關注校長 IG`
      : `收看直播：下次開播 ${fmtDate(slot.day)} ${w}，${srRange}，還有 ${n} 天`,
    calLabel: `加入行事曆：【校長IG直播】 ${fmtDate(slot.day)} ${w} ${srRange}`,
  };
}

/* 加入行事曆（Google 日曆範本）：標題固定「【校長IG直播】」、地點為校長 IG；時段固定暫定 18:00–20:00（台北）
   說明三行：傳送門＋不見不散＋暫定時間提醒；畫面上的「IG直播」字樣不受影響 */
export const GCAL_TITLE = '【校長IG直播】';
export const GCAL_IG = 'https://www.instagram.com/grace.wwwwwwww';
export const GCAL_DETAILS = `傳送門：${GCAL_IG}\n不見不散，校長在等妳💗\n暫定時間，實際開播請關注校長 IG`;
export function gcalUrl(e) {
  const slot = liveSlot(e);
  if (!slot) return 'https://calendar.google.com/calendar/render';
  const f = (t) => new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const q = ['action=TEMPLATE', `text=${encodeURIComponent(GCAL_TITLE)}`, `dates=${f(slot.from)}/${f(slot.to)}`,
    `details=${encodeURIComponent(GCAL_DETAILS)}`, `location=${encodeURIComponent(GCAL_IG)}`].join('&');
  return `https://calendar.google.com/calendar/render?${q}`;
}
