/* 諮詢項目：票卡堆疊
   - 上方分段切換（role=tablist）：黑曜滑塊以回彈曲線滑到選中的分類；只有一個分類時不顯示
   - 每個項目是一張細長橫票：左側名稱、說明、購買條件；存根為價格＋時長，點存根前往官網該項目頁
   - 票卡區左右延伸到面板邊緣，內層 .mb-stack 橫向裁切：飛出的票卡在面板邊緣消失，頁面、面板、票卡區都不產生橫向捲動
   - 最上層為銅箔黑曜票，其餘霧面票依序壓在下方；非最上層設 inert（不可聚焦、不可點）
   - 點按票面或向左滑：最上層飛出後收回最底；向右滑：最底層翻回最上；按下時聚光＋光掃
   - 鍵盤：分類用左右鍵／Home／End；票卡區可聚焦，左右鍵翻閱；上一張／下一張為原生按鈕
   - 只有一張票的分類隱藏翻閱控制
   - 追蹤（不含任何個人資料）：
     分類切換 consult.group.<分類 id>（點擊）
     存根外連 consult.item.<項目 id>（外連，data-ev 由 track.js 自動收集）
     翻到某張票 consult.item.<項目 id>（畫面，v＝翻閱方式；同一頁面每個項目只記一次）
   - 動畫皆為 CSS（transform／opacity），JS 只換位置變數與類別 */
import { esc, safeUrl, reduced } from './core.js?v=20261226a';
import { track } from './track.js?v=20261226a';

export const LIST_URL = 'https://www.graceschool.com.tw/web/product/consult_course_list.jsp';
const RM = { get matches() { return reduced(); } };
const arrow = '<svg class="i" aria-hidden="true" focusable="false"><use href="#i-arrow"/></svg>';

/** 元素代號片段：只留 a-z0-9_-，最長 11 字（consult.item.＋片段 ≤ 24 字，符合資料中心代號長度） */
export const slug = (s, i = 0) => {
  const x = String(s ?? '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 11);
  return x || `i${i}`;
};
export const itemCode = (it, i = 0) => `consult.item.${slug(it && it.id, i)}`;
export const groupCode = (g, i = 0) => `consult.group.${slug(g && g.id, i)}`;
export const itemHref = (it) => safeUrl(it && it.url) || LIST_URL;

/** 單張票卡標記（純函式，node 測試直接 import） */
export function ticket(it, i, unit) {
  const note = it.note ? `<span class="mb-c">${esc(it.note)}</span>` : '';
  return `<article class="mb-tk" style="--i:${i}">
        <span class="mb-face">
          <span class="mb-ob" aria-hidden="true"></span>
          <span class="mb-lux" aria-hidden="true"><i class="mb-spot"></i><i class="mb-glare"></i></span>
          <span class="mb-main"><b class="mb-nm">${esc(it.name)}</b><span class="mb-d">${esc(it.desc)}</span>${note}</span>
          <i class="mb-pf" aria-hidden="true"></i>
          <a class="mb-stub" href="${esc(itemHref(it))}" target="_blank" rel="noopener" data-ev="${itemCode(it, i)}" data-ev-label="${esc(it.name)}" aria-label="${esc(`${it.name}，NT$${it.price}，${it.unit || unit}，前往官網選購`)}"><span class="mb-pr en"><em>NT$</em>${esc(it.price)}</span><span class="mb-u">${esc(it.unit || unit)}</span><span class="mb-go">${arrow}</span></a>
        </span>
      </article>`;
}

let stop = () => {};
const seen = new Set();

export function renderConsult(host, c) {
  if (!host || !c || !Array.isArray(c.groups)) return;
  const G = c.groups.filter((g) => g && Array.isArray(g.items) && g.items.length);
  if (!G.length) return;
  stop();
  const unit = c.unit || '30 分鐘';
  host.innerHTML = `<div class="mb">
    <div class="mb-seg" role="tablist" aria-label="諮詢項目分類"${G.length < 2 ? ' hidden' : ''}>
      <span class="mb-ind" aria-hidden="true"></span>
      ${G.map((g, i) => `<button class="mb-tab" type="button" role="tab" id="mb-t-${i}" aria-controls="mb-p" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}">${esc(g.key)}</button>`).join('')}
    </div>
    <div class="mb-p" id="mb-p" role="tabpanel" aria-labelledby="mb-t-0">
      <div class="mb-deck" role="group" tabindex="0" aria-roledescription="票卡堆疊" aria-label="${esc(G[0].key)}"></div>
      <div class="mb-nav">
        <button class="mb-prev" type="button" aria-label="上一張">${arrow}</button>
        <span class="mb-dots" aria-hidden="true"></span>
        <button class="mb-next" type="button" aria-label="下一張">${arrow}</button>
      </div>
      <p class="sr-only mb-live" aria-live="polite"></p>
    </div>
  </div>`;

  const seg = host.querySelector('.mb-seg'), ind = host.querySelector('.mb-ind');
  const tabs = [...host.querySelectorAll('.mb-tab')];
  const panel = host.querySelector('.mb-p'), deck = host.querySelector('.mb-deck');
  const nav = host.querySelector('.mb-nav'), dotsEl = host.querySelector('.mb-dots'), live = host.querySelector('.mb-live');
  let g = 0, order = [], els = [];

  /* 分段滑塊：量選中分頁的位置與寬度 */
  const slide = (instant) => {
    const t = tabs[g];
    if (!t || !t.offsetWidth) return;
    if (instant) seg.classList.add('is-still');
    seg.style.setProperty('--x', `${t.offsetLeft}px`);
    seg.style.setProperty('--w', `${t.offsetWidth}px`);
    if (instant) { void ind.offsetWidth; seg.classList.remove('is-still'); }
  };

  const place = () => {
    order.forEach((ix, p) => {
      const el = els[ix];
      el.style.setProperty('--p', p);
      el.style.setProperty('--q', Math.min(p, 3));
      el.style.setProperty('--o', p > 2 ? 0 : 1);
      el.classList.toggle('is-top', p === 0);
      el.inert = p !== 0;
      el.toggleAttribute('inert', p !== 0);
    });
    [...dotsEl.children].forEach((d, k) => d.classList.toggle('on', k === order[0]));
    deck.style.setProperty('--n', Math.min(order.length, 3));
  };

  const build = () => {
    const items = G[g].items;
    deck.innerHTML = `<div class="mb-stack">${items.map((it, i) => ticket(it, i, unit)).join('')}</div>`;
    els = [...deck.firstElementChild.children];
    order = items.map((_, i) => i);
    dotsEl.innerHTML = items.length > 1 ? items.map(() => '<i></i>').join('') : '';
    nav.hidden = items.length < 2;
    deck.classList.toggle('is-single', items.length < 2);
    deck.classList.toggle('has-note', items.some((it) => it.note));
    deck.setAttribute('aria-label', G[g].key);
    place();
    els.forEach(wireTk);
    deck.classList.remove('is-deal'); void deck.offsetWidth; deck.classList.add('is-deal');
  };

  const say = () => {
    const it = G[g].items[order[0]];
    live.textContent = [`${it.name}，NT$${it.price}`, it.desc, it.note].filter(Boolean).join('，');
  };

  /* 翻到某張票：同一頁面每個項目只記一次畫面事件 */
  const viewed = (via) => {
    const ix = order[0], code = itemCode(G[g].items[ix], ix);
    if (seen.has(code)) return;
    seen.add(code);
    track(code, 'view', { via });
  };

  /* 翻閱：dir=1 最上層飛出收到最底；dir=-1 最底層翻回最上 */
  const turn = (dir, dx = 0, via = dir > 0 ? 'next' : 'prev') => {
    if (order.length < 2) return;
    let mover;
    if (dir > 0) { mover = els[order[0]]; order.push(order.shift()); }
    else { mover = els[order[order.length - 1]]; order.unshift(order.pop()); }
    deck.classList.remove('is-deal');
    els.forEach((e) => e.classList.remove('is-out', 'is-in'));
    mover.style.setProperty('--dx', `${dx}px`);
    mover.style.setProperty('--side', dx > 0 ? 1 : -1);
    place();
    if (!RM.matches) { void mover.offsetWidth; mover.classList.add(dir > 0 ? 'is-out' : 'is-in'); }
    say();
    viewed(via);
  };

  function wireTk(tk) {
    const face = tk.querySelector('.mb-face');
    let x0 = null, y0 = 0, dx = 0, id = null, r = null;
    const spot = (e) => { if (!r) return; tk.style.setProperty('--mx', `${e.clientX - r.left}px`); tk.style.setProperty('--my', `${e.clientY - r.top}px`); };
    tk.addEventListener('pointerdown', (e) => {
      if (!tk.classList.contains('is-top') || e.button > 0 || e.target.closest('.mb-stub')) return;
      r = face.getBoundingClientRect(); spot(e);
      x0 = e.clientX; y0 = e.clientY; dx = 0; id = e.pointerId;
      tk.classList.remove('is-out', 'is-in');
      if (!RM.matches) { tk.classList.remove('is-press'); void tk.offsetWidth; }
      tk.classList.add('is-press');
    });
    tk.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse' && x0 === null && tk.classList.contains('is-top')) { r = face.getBoundingClientRect(); spot(e); tk.classList.add('is-hover'); return; }
      if (x0 === null || e.pointerId !== id) return;
      spot(e);
      dx = e.clientX - x0;
      if (Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(e.clientY - y0) && order.length > 1) {
        if (!tk.hasPointerCapture(id)) tk.setPointerCapture(id);
        tk.classList.add('is-drag');
        tk.style.setProperty('--dx', `${dx}px`);
      }
    });
    const end = (cancel) => {
      if (x0 === null) return;
      tk.classList.remove('is-drag', 'is-press');
      const d = dx; x0 = null;
      if (cancel) { tk.style.setProperty('--dx', '0px'); return; }
      if (d < -48) turn(1, d, 'swipe');
      else if (d > 48) turn(-1, d, 'swipe');
      else if (Math.abs(d) < 8) turn(1, 0, 'tap');
      else tk.style.setProperty('--dx', '0px');
    };
    tk.addEventListener('pointerup', () => end(false));
    tk.addEventListener('pointercancel', () => end(true));
    tk.addEventListener('pointerleave', () => tk.classList.remove('is-hover'));
    tk.addEventListener('animationend', (e) => { if (e.animationName === 'mb-out' || e.animationName === 'mb-in') { tk.classList.remove('is-out', 'is-in'); tk.style.setProperty('--dx', '0px'); } });
  }

  host.querySelector('.mb-next').addEventListener('click', () => turn(1, 0, 'next'));
  host.querySelector('.mb-prev').addEventListener('click', () => turn(-1, 0, 'prev'));
  deck.addEventListener('keydown', (e) => {
    if (e.target !== deck) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); turn(1, 0, 'key'); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); turn(-1, 0, 'key'); }
  });

  const pick = (i, focus) => {
    if (i === g) return;
    tabs[g].setAttribute('aria-selected', 'false'); tabs[g].tabIndex = -1;
    g = i;
    tabs[g].setAttribute('aria-selected', 'true'); tabs[g].tabIndex = 0;
    panel.setAttribute('aria-labelledby', tabs[g].id);
    if (focus) tabs[g].focus();
    slide(RM.matches);
    build();
    track(groupCode(G[g], g), 'click');
  };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => pick(i));
    t.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); pick((i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length, true); }
      if (e.key === 'Home') { e.preventDefault(); pick(0, true); }
      if (e.key === 'End') { e.preventDefault(); pick(tabs.length - 1, true); }
    });
  });

  build();
  /* 面板開啟後才有版面，量到寬度再定位滑塊；尺寸改變時重新量 */
  let ro = null;
  if (typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(() => slide(true)); ro.observe(seg); }
  stop = () => { if (ro) ro.disconnect(); };
}
