/* 體驗課程：G.R.A.C.E Sampler 可購買的課程（data/sampler.json，由 sampler.yml 同步）
   - 每門課一列：封面（延遲載入）、名稱（最多兩行）＋下方價格（特價時售價後接刪除線原價）、黑曜石箭頭，點整列前往課程頁
   - 有課程：顯示課程列與「購課後可加入【✦Sampler智囊站】」
   - 沒有課程或讀取失敗：只留「前往 Sampler」
   - 追蹤：點課程＝外連 sampler.course（v＝「課程編號:名稱」，由 track.js 組成）
   - 只接受 https://gracesampler.com/ 的課程網址與圖片網址；其他網址的課程不顯示、圖片不顯示
   純函式（samplerCourses、samplerHTML）不碰 DOM，node 測試直接匯入 */
import { esc } from './core.js?v=20261228f';

export const SAMPLER_ORIGIN = 'https://gracesampler.com/';
export const MAX_COURSES = 12;
const arrow = '<span class="bead mini"><svg class="i" aria-hidden="true" focusable="false"><use href="#i-arrow"/></svg></span>';

const okUrl = (u) => typeof u === 'string' && u.startsWith(SAMPLER_ORIGIN) && !/[\s"'<>]/.test(u);
const money = (n) => Math.round(n).toLocaleString('en-US');

/** sampler.json → 可顯示的課程（欄位不全、網址不合格的略過；最多 MAX_COURSES 門） */
export function samplerCourses(data) {
  const list = data && Array.isArray(data.courses) ? data.courses : [];
  return list.filter((c) => c && Number.isInteger(c.id) && c.id > 0 && typeof c.name === 'string' && c.name.trim() && okUrl(c.url) && Number.isFinite(c.price) && c.price >= 0)
    .slice(0, MAX_COURSES)
    .map((c) => {
      const regular = Number.isFinite(c.regular_price) ? c.regular_price : c.price;
      return { id: c.id, name: c.name.trim(), url: c.url, price: c.price, regular, sale: c.on_sale === true && regular > c.price, image: okUrl(c.image) ? c.image : '' };
    });
}

/** 課程列標記 */
export function samplerHTML(courses) {
  return courses.map((c) => {
    const cover = c.image
      ? `<span class="sp-cv"><img src="${esc(c.image)}" alt="" width="160" height="90" loading="lazy" decoding="async"></span>`
      : '<span class="sp-cv sp-cv-none" aria-hidden="true"></span>';
    const was = c.sale ? `<del class="sp-was en"><span class="sr-only">原價</span><em>NT$</em>${money(c.regular)}</del>` : '';
    const now = `<span class="p en">${c.sale ? '<span class="sr-only">特價</span>' : ''}<em>NT$</em>${money(c.price)}</span>`;
    return `<li><a href="${esc(c.url)}" target="_blank" rel="noopener" data-ev="sampler.course" data-ev-meta='{"id":${c.id}}' data-ev-label="${esc(c.name)}">${cover}<span class="sp-tx"><span class="t">${esc(c.name)}</span><span class="sp-pr">${now}${was}</span></span>${arrow}</a></li>`;
  }).join('');
}

/** 畫到 #sp-list；沒有課程時隱藏課程列與智囊站連結，只留「前往 Sampler」 */
export function paintSampler(data, doc = document) {
  const list = doc.getElementById('sp-list'), group = doc.getElementById('sp-group');
  if (!list) return 0;
  const courses = samplerCourses(data);
  list.innerHTML = samplerHTML(courses);
  list.hidden = courses.length === 0;
  if (group) group.hidden = courses.length === 0;
  return courses.length;
}
