#!/usr/bin/env node
// 更新 data/sampler.json：G.R.A.C.E Sampler 上「可購買的體驗課程」
// 顯示規則（三項同時成立才顯示，其餘一律隱藏）：
//   1. 課程分類為 G.R.A.C.E SAMPLER
//   2. 課程公開（訪客看得到；私密內容不會出現在公開課程列表與 REST）
//   3. 開放招生（課程卡沒有招生狀態標示：Tutor 的「Enrollment is now closed」或停止招生「目前不公開招生」）
// 資料來源（全部是訪客身分可讀的公開資料，不需任何金鑰）：
//   - Tutor 公開課程列表 /courses/、/courses/page/N/：分類、招生狀態、價格、商品編號、封面（判斷依據）
//     （/course/ 是另外用 Kadence 排版的頁面，不會反映停止招生，不採用）
//   - /wp-json/wp/v2/courses（含分類 taxonomy）：課程編號、日期、名稱、網址、分類（交叉比對）
//   - /wp-json/wc/store/v1/products：價格與商品圖片（WooCommerce 的庫存／可購買旗標不可靠，不採用）
// 任一必要步驟失敗、或列表一張課程卡都解析不到時，以非零結束且不覆寫既有檔案。
// DIAG=1：印出每門課的判斷（名稱、分類、私密、招生、顯示或隱藏）與結構樣本，不寫檔。
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchText, toTaipeiISO, writeJsonIfChanged, isMain } from './lib/common.mjs';

export const BASE = 'https://gracesampler.com';
export const SAMPLER_CATEGORY = 'G.R.A.C.E SAMPLER';
export const REMOVED_CATEGORY = '下架';
export const IMAGE_WIDTH = 600;
const MAX_PAGES = 30;

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_PATH = resolve(__dirname, '..', 'data', 'sampler.json');

// ---------- 文字處理 ----------
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', middot: '·', times: '×' };
export function decodeHtml(s) {
  return String(s ?? '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const c = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(c) ? String.fromCodePoint(c) : m;
    }
    return NAMED[e.toLowerCase()] ?? m;
  });
}
export const textOf = (html) => decodeHtml(String(html ?? '').replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
/** 分類比對用：去空白、全形轉半形、不分大小寫 */
export const normCat = (s) => decodeHtml(s).normalize('NFKC').replace(/\s+/g, '').toUpperCase();
export const isSamplerCat = (s) => normCat(s) === normCat(SAMPLER_CATEGORY);
export const isRemovedCat = (s) => normCat(s) === normCat(REMOVED_CATEGORY);
/** 網址比對用：解碼百分比編碼、去 query／hash、統一結尾斜線、不分大小寫 */
export function normUrl(u) {
  if (!u) return '';
  let s = decodeHtml(String(u)).trim();
  try { const x = new URL(s, BASE); s = x.origin + x.pathname; } catch { return ''; }
  try { s = decodeURI(s); } catch { /* 保留原樣 */ }
  return s.replace(/\/+$/, '').toLowerCase();
}
const attr = (tag, name) => {
  const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i'));
  return m ? decodeHtml(m[2] ?? m[3] ?? '') : '';
};

// ---------- 公開課程列表（HTML） ----------
export const LISTING = `${BASE}/courses/`;
const CARD_START = /<div\b[^>]*class\s*=\s*["'](?:[^"']*\s)?tutor-course-card(?=[\s"'])[^>]*>/gi;
const PAGER = /<(nav|div|ul)\b[^>]*class\s*=\s*["'][^"']*\b(tutor-pagination|pagination|page-numbers|nav-links)\b/i;

/** 把列表頁切成一張張 Tutor 課程卡（最後一張截到分頁列之前） */
export function splitCards(html) {
  const starts = [...String(html).matchAll(CARD_START)].map((m) => m.index);
  return starts.map((i, k) => {
    let chunk = html.slice(i, k + 1 < starts.length ? starts[k + 1] : html.length);
    if (k + 1 === starts.length) { const p = chunk.search(PAGER); if (p > 0) chunk = chunk.slice(0, p); }
    return chunk;
  });
}

/** 課程卡的招生狀態：'open'，或 Tutor 標示的狀態（closed、paused…） */
export function enrollmentOf(html) {
  const m = String(html).match(/tutor-enrollment-status-(?!wrapper\b)([a-z-]+)/i);
  if (m) return m[1].toLowerCase();
  const plain = textOf(html);
  if (/Enrollment\s+is\s+now\s+closed/i.test(plain)) return 'closed';
  if (/目前不公開招生|停止招生|暫停招生/.test(plain)) return 'paused';
  if (/報名已截止|招生已截止|Fully\s+booked|額滿/i.test(plain)) return 'closed';
  return 'open';
}

/** 解析一張課程卡 */
export function parseCard(html) {
  const hrefs = [...html.matchAll(/<a\b[^>]*>/gi)].map((m) => m[0]);
  const courseA = hrefs.find((a) => /\/courses\/[^"'?#]+/i.test(attr(a, 'href')));
  const url = courseA ? attr(courseA, 'href') : '';
  let name = '';
  const h = html.match(/<h[1-6]\b[^>]*class\s*=\s*["'][^"']*(course-name|course-title|entry-title)[^"']*["'][^>]*>([\s\S]*?)<\/h[1-6]>/i) || html.match(/<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]>/i);
  if (h) name = textOf(h[h.length - 1]) || attr(h[0], 'title');
  if (!name && courseA) name = attr(courseA, 'title');

  /* 分類：連到 /course-category/ 的連結文字；沒有連結時取「In ……」的文字 */
  let categories = [...html.matchAll(/<a\b[^>]*href\s*=\s*["'][^"']*\/course-category\/[^"']*["'][^>]*>([\s\S]*?)<\/a>/gi)].map((m) => textOf(m[1])).filter(Boolean);
  const plain = textOf(html);
  if (!categories.length) {
    const m = plain.match(/(?:^|\s)(?:In|分類)\s+(.+?)(?=\s+(?:By|導師|NT\$|\$|加入購物車|Enrollment|目前不公開招生|Add to cart|Enroll|Free|免費|\d+\s*(?:Lessons?|堂|hours?|小時))|$)/);
    if (m) categories = m[1].split(/\s*,\s*/).map((s) => s.trim()).filter(Boolean);
  }
  const enrollment = enrollmentOf(html);
  const closed = enrollment !== 'open';
  const cart = /加入購物車|add[_-]to[_-]cart|Add to cart/i.test(html);

  let productId = 0;
  const pm = html.match(/data-product_id\s*=\s*["'](\d+)["']/i) || html.match(/[?&]add-to-cart=(\d+)/i);
  if (pm) productId = Number(pm[1]);
  let courseId = 0;
  const cm = html.match(/data-course-id\s*=\s*["'](\d+)["']/i) || html.match(/\bpost-(\d+)\b/) || html.match(/[?&]p=(\d+)/);
  if (cm) courseId = Number(cm[1]);

  /* 價格：<del> 為原價、<ins> 為特價；沒有 del 時第一個金額即售價 */
  const amounts = (s) => [...String(s).matchAll(/([\d.,]+)/g)].map((m) => Number(m[1].replace(/,/g, ''))).filter((n) => Number.isFinite(n) && n > 0);
  const priceBlock = (html.match(/<[^>]+class\s*=\s*["'][^"']*\b(tutor-course-price|list-item-price|price)\b[^"']*["'][^>]*>[\s\S]*?(?=<\/div>|<a\b)/i) || [''])[0].replace(/<span[^>]*screen-reader-text[\s\S]*?<\/span>/gi, '');
  const del = priceBlock.match(/<del\b[\s\S]*?<\/del>/i), ins = priceBlock.match(/<ins\b[\s\S]*?<\/ins>/i);
  let price = null, regular = null;
  if (del && ins) { regular = amounts(textOf(del[0]))[0] ?? null; price = amounts(textOf(ins[0]))[0] ?? null; }
  else { const a = amounts(textOf(priceBlock).replace(/NT\$|\$/g, ' ')); if (a.length) { price = a[0]; regular = a[0]; } }

  const imgTag = (html.match(/<img\b[^>]*>/i) || [''])[0];
  const image = imgTag ? pickSrcset(attr(imgTag, 'srcset'), IMAGE_WIDTH) || attr(imgTag, 'data-src') || attr(imgTag, 'src') : ((html.match(/background-image\s*:\s*url\(\s*['"]?([^'")]+)['"]?\s*\)/i) || [])[1] || '');

  return { url, name, categories, enrollment, closed, cart, productId, courseId, price, regular, image };
}

/** srcset 中取寬度最接近且不小於 target 的一張；都比 target 小時取最大 */
export function pickSrcset(srcset, target = IMAGE_WIDTH) {
  const items = String(srcset || '').split(/,\s+(?=\S)/).map((p) => { const [u, w] = p.trim().split(/\s+/); return { u, w: parseInt(w, 10) || 0 }; }).filter((x) => x.u && x.w);
  if (!items.length) return '';
  const big = items.filter((x) => x.w >= target).sort((a, b) => a.w - b.w);
  return (big[0] || items.sort((a, b) => b.w - a.w)[0]).u;
}

// ---------- REST ----------
/** wp/v2 媒體物件 → 約 600px 的尺寸 */
export function pickMediaSize(media, target = IMAGE_WIDTH) {
  const sizes = media && media.media_details && media.media_details.sizes;
  if (!sizes) return (media && media.source_url) || '';
  const list = Object.values(sizes).filter((s) => s && s.source_url && s.width).map((s) => ({ u: s.source_url, w: s.width }));
  const big = list.filter((x) => x.w >= target).sort((a, b) => a.w - b.w);
  return (big[0] || list.sort((a, b) => b.w - a.w)[0] || { u: media.source_url || '' }).u;
}

/** WooCommerce Store API 商品 → 價格與圖片 */
export function productInfo(p) {
  const pr = (p && p.prices) || {};
  const unit = Number.isFinite(Number(pr.currency_minor_unit)) ? Number(pr.currency_minor_unit) : 0;
  const num = (v) => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v) / 10 ** unit);
  const price = num(pr.price), regular = num(pr.regular_price) ?? price;
  const img = (p && Array.isArray(p.images) && p.images[0]) || null;
  const image = img ? pickSrcset(img.srcset, IMAGE_WIDTH) || img.src || img.thumbnail || '' : '';
  return { price, regular, on_sale: price != null && regular != null && price < regular, image };
}

async function fetchJsonPages(base, label, fetchImpl, log) {
  const all = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const url = `${base}${base.includes('?') ? '&' : '?'}per_page=100&page=${page}`;
    let raw;
    try { raw = await fetchText(url, { fetchImpl, label: `${label} 第 ${page} 頁` }); }
    catch (err) { if (page > 1 && /HTTP 400/.test(err.message)) break; throw err; }
    let arr;
    try { arr = JSON.parse(raw); } catch { throw new Error(`${label} 回傳非 JSON`); }
    if (!Array.isArray(arr)) throw new Error(`${label} 回傳格式不是陣列`);
    all.push(...arr);
    if (arr.length < 100) break;
  }
  log(`${label}：${all.length} 筆`);
  return all;
}

/** 逐頁讀 /courses/、/courses/page/N/；頁面 404、沒有課程卡、或全是已讀過的課程時停止
    加上時間參數避開 CDN 快取（Sampler 的 Cloudflare 快取約 10 分鐘），停止招生後立刻反映 */
async function fetchListing(fetchImpl, log, now) {
  const pages = [], seen = new Set(), cards = [];
  const bust = `nc=${Math.floor(now.getTime() / 1000)}`;
  for (let page = 1; page <= MAX_PAGES; page++) {
    const url = `${page === 1 ? LISTING : `${LISTING}page/${page}/`}?${bust}`;
    let html;
    try { html = await fetchText(url, { fetchImpl, label: `課程列表第 ${page} 頁` }); }
    catch (err) { if (page > 1 && /HTTP 404/.test(err.message)) break; throw err; }
    const raw = splitCards(html);
    const fresh = raw.map((c) => ({ ...parseCard(c), page, raw: c })).filter((c) => { const k = normUrl(c.url) || c.raw; if (seen.has(k)) return false; seen.add(k); return true; });
    pages.push({ page, html, cards: raw });
    if (!fresh.length) break;
    cards.push(...fresh);
  }
  log(`課程列表：${pages.length} 頁、${cards.length} 張課程卡`);
  return { pages, cards };
}

// ---------- 主流程 ----------
/**
 * 組合資料。回傳 { data, rows, probe }：
 *   data＝寫入 data/sampler.json 的內容；rows＝每門課的判斷（診斷用）；probe＝結構樣本（診斷用）
 */
export async function buildSamplerData({ fetchImpl = globalThis.fetch, now = new Date(), log = () => {} } = {}) {
  const { pages, cards } = await fetchListing(fetchImpl, log, now);
  if (!cards.length) throw new Error('公開課程列表解析不到任何課程卡（版面可能改了），不覆寫既有資料');

  /* REST：失敗不致命，退回只用列表 */
  let courses = [], terms = [], products = [];
  const notes = [];
  try { courses = await fetchJsonPages(`${BASE}/wp-json/wp/v2/courses?_embed=wp:featuredmedia,wp:term`, 'wp/v2/courses', fetchImpl, log); }
  catch (err) { notes.push(`wp/v2/courses 無法使用：${err.message}`); }
  try { terms = await fetchJsonPages(`${BASE}/wp-json/wp/v2/course-category`, 'wp/v2/course-category', fetchImpl, log); }
  catch (err) { notes.push(`wp/v2/course-category 無法使用：${err.message}`); }
  try { products = await fetchJsonPages(`${BASE}/wp-json/wc/store/v1/products`, 'wc/store/v1/products', fetchImpl, log); }
  catch (err) { notes.push(`wc/store/v1/products 無法使用：${err.message}`); }

  const termName = new Map(terms.map((t) => [t.id, decodeHtml(t.name)]));
  const courseCats = (c) => {
    const ids = Array.isArray(c['course-category']) ? c['course-category'] : [];
    let names = ids.map((id) => termName.get(id)).filter(Boolean);
    if (!names.length && c._embedded && Array.isArray(c._embedded['wp:term'])) {
      names = c._embedded['wp:term'].flat().filter((t) => t && t.taxonomy === 'course-category').map((t) => decodeHtml(t.name));
    }
    return { exposed: Array.isArray(c['course-category']), names };
  };
  const byUrl = new Map(courses.map((c) => [normUrl(c.link), c]));
  const byId = new Map(courses.map((c) => [c.id, c]));
  const prodById = new Map(products.map((p) => [p.id, p]));
  const prodByName = new Map();
  for (const p of products) { const k = normCat(textOf(p.name)); if (!prodByName.has(k)) prodByName.set(k, p); }

  const rows = [], data = [];
  const seenCourse = new Set(), usedProducts = new Set();
  cards.forEach((card, order) => {
    const c = byUrl.get(normUrl(card.url)) || (card.courseId && byId.get(card.courseId)) || null;
    if (c) seenCourse.add(c.id);
    const rest = c ? courseCats(c) : { exposed: false, names: [] };
    const categories = rest.names.length ? rest.names : card.categories;
    const name = c ? textOf(c.title && c.title.rendered) : card.name;
    const prod = (card.productId && prodById.get(card.productId)) || prodByName.get(normCat(name)) || null;
    if (prod) usedProducts.add(prod.id);

    const isSampler = categories.some(isSamplerCat);
    const removed = categories.some(isRemovedCat);
    const open = !card.closed;
    const reasons = [];
    if (!isSampler) reasons.push('分類不是 G.R.A.C.E SAMPLER');
    if (isSampler && removed) reasons.push('同時在「下架」分類');
    if (!open) reasons.push(card.enrollment === 'paused' ? '停止招生' : '招生已關閉');
    const info = prod ? productInfo(prod) : { price: card.price, regular: card.regular, on_sale: card.price != null && card.regular != null && card.price < card.regular, image: '' };
    const media = c && c._embedded && Array.isArray(c._embedded['wp:featuredmedia']) ? c._embedded['wp:featuredmedia'][0] : null;
    const image = info.image || pickMediaSize(media) || card.image || '';
    if (isSampler && !removed && open && info.price == null) reasons.push('找不到價格');
    const shown = reasons.length === 0;

    rows.push({
      id: c ? c.id : card.courseId || 0, name, categories, cardCategories: card.categories, restCategories: rest.names,
      private: 'no', enrollment: card.enrollment, cart: card.cart, shown, reasons,
      price: info.price, regular: info.regular, productId: prod ? prod.id : 0, page: card.page, date: c ? c.date_gmt || c.date : '',
    });
    if (shown) {
      data.push({
        _order: order, _date: c ? Date.parse((c.date_gmt || c.date) + (c.date_gmt ? 'Z' : '')) : NaN,
        id: c ? c.id : card.courseId || 0,
        name,
        url: (c && c.link) || new URL(card.url, BASE).href,
        price: info.price,
        regular_price: info.regular ?? info.price,
        on_sale: Boolean(info.on_sale),
        image,
      });
    }
  });

  /* REST 有、列表上沒有的公開課程：無法確認招生狀態，一律隱藏 */
  for (const c of courses) {
    if (seenCourse.has(c.id)) continue;
    const rest = courseCats(c);
    rows.push({ id: c.id, name: textOf(c.title && c.title.rendered), categories: rest.names, cardCategories: [], restCategories: rest.names, private: 'no (REST only, not on /courses/)', enrollment: 'unknown', cart: false, shown: false, reasons: ['不在公開課程列表，無法確認招生狀態'], price: null, regular: null, productId: 0, page: 0, date: c.date_gmt || c.date || '' });
  }
  /* 有商品、但找不到公開課程頁：私密課程或非課程商品，一律隱藏 */
  for (const p of products) {
    if (usedProducts.has(p.id)) continue;
    const info = productInfo(p);
    rows.push({ id: 0, name: textOf(p.name), categories: (p.categories || []).map((x) => decodeHtml(x.name)), cardCategories: [], restCategories: [], private: 'not public (product only)', enrollment: 'n/a', cart: false, shown: false, reasons: ['只有商品、沒有公開課程頁'], price: info.price, regular: info.regular, productId: p.id, page: 0, date: '' });
  }

  /* 新到舊：有發布日期時依日期，否則依列表順序（列表預設新到舊） */
  data.sort((a, b) => (Number.isFinite(a._date) && Number.isFinite(b._date) && a._date !== b._date ? b._date - a._date : a._order - b._order));
  const courseList = data.map(({ _order, _date, ...rest }) => rest);

  const probe = {
    pages: pages.map((p) => ({ page: p.page, cards: p.cards.length, bytes: p.html.length })),
    cardSample: cards[0] ? cards[0].raw.replace(/\s+/g, ' ').slice(0, 2500) : pages[0] ? pages[0].html.replace(/\s+/g, ' ').slice(0, 2500) : '',
    enrollmentStates: cards.map((x) => x.enrollment),
    courseKeys: courses[0] ? Object.keys(courses[0]).sort() : [],
    courseMeta: courses[0] && courses[0].meta ? courses[0].meta : null,
    taxonomyExposed: courses.length ? courses.every((c) => Array.isArray(c['course-category'])) : false,
    terms: terms.map((t) => `${t.id}:${decodeHtml(t.name)}(${t.count})`),
    productKeys: products[0] ? Object.keys(products[0]).sort() : [],
    productPriceSample: products[0] ? products[0].prices : null,
    notes,
  };
  return { data: { updated: toTaipeiISO(now), courses: courseList }, rows, probe };
}

// ---------- 診斷輸出 ----------
export function diagTable(rows) {
  const out = ['| # | Course | Category | Private | Enrollment | Price | Published | Decision | Reason |', '|---|---|---|---|---|---|---|---|---|'];
  rows.forEach((r, i) => {
    const price = r.price == null ? '' : r.regular != null && r.regular > r.price ? `${r.price} (was ${r.regular})` : String(r.price);
    out.push(`| ${i + 1} | ${r.name} [id ${r.id || '-'}${r.productId ? `, product ${r.productId}` : ''}] | ${r.categories.join(', ') || '(none)'} | ${r.private} | ${r.enrollment}${r.cart ? ' (cart button)' : ''} | ${price} | ${String(r.date || '').slice(0, 10)} | ${r.shown ? 'SHOWN' : 'hidden'} | ${r.reasons.join('; ')} |`);
  });
  return out.join('\n');
}

async function main() {
  const diag = process.env.DIAG === '1';
  try {
    const { data, rows, probe } = await buildSamplerData({ log: (m) => console.log(m) });
    if (diag) {
      console.log('\n===== PROBE =====');
      console.log(JSON.stringify(probe, null, 2));
      console.log('\n===== DECISIONS =====');
      console.log(diagTable(rows));
      const mism = rows.filter((r) => r.restCategories.length && r.cardCategories.length && r.restCategories.map(normCat).sort().join() !== r.cardCategories.map(normCat).sort().join());
      if (mism.length) console.log('\n分類不一致（REST 與課程卡）：\n' + mism.map((r) => `- ${r.name}: REST=${r.restCategories.join(',')} card=${r.cardCategories.join(',')}`).join('\n'));
      console.log('\n===== data/sampler.json (not written in diag mode) =====');
      console.log(JSON.stringify(data, null, 2));
      return;
    }
    const written = await writeJsonIfChanged(OUT_PATH, data);
    console.log(`顯示 ${data.courses.length} 門課程：${data.courses.map((c) => c.name).join('、') || '（無）'}`);
    console.log(written ? `已更新 ${OUT_PATH}` : '內容無變化，不寫檔');
  } catch (err) {
    console.error(`::error title=Sampler 課程同步失敗::${err.message}`);
    console.error('既有的 data/sampler.json 未被修改。');
    process.exit(1);
  }
}

if (isMain(import.meta.url)) main();
