/* B 通行證：首頁與面板的呈現層（不含資料、登入邏輯；追蹤只有加入主畫面的安裝結果）
   - 進站印出：本裝置看過開場（data-intro="none"）時，通行證自出票口往下印出，各段依序「上墨」；捲動時每段在打孔線越過畫面時印出
   - 按下：入口列在手指下方出現銅色聚光
   - 面板：手機自點按的入口抽出（transform-origin 對準點按處）、該列票根撕下、點按處一團柔光；關閉時收回該列、票根接回
   - 電腦版（≥768）面板為右側抽屜：CSS 滑入＋淡入，標題與內容依序浮現（drawerIn），不拖曳關閉
   - 先逛逛（測驗結果頁）：捲到免費資源並亮一下
   - 加入主畫面：瀏覽器提供安裝提示時「安裝 App」鈕，iOS 為分享 → 加入主畫面步驟，App 內建瀏覽器先引導用瀏覽器開啟；在主畫面 App 中開啟時隱藏入口
   只動 transform／opacity／filter；減少動態：不位移、不縮放，只淡入淡出 */
import { $, $$, reduced, esc } from './core.js?v=20261228d';
import { track } from './track.js?v=20261228d';
import { isInApp, inAppName, platform, externalMode, browserUrl, markAppUrl } from './auth.js?v=20261228d';
import { MENU_ART, menuStep, OPEN_LBL, appInappTitle } from './gate.js?v=20261228d';

const root = document.documentElement;
const EO = 'cubic-bezier(.23,1,.32,1)', EI = 'cubic-bezier(.55,0,1,.45)';
const canAnimate = () => typeof Element !== 'undefined' && typeof Element.prototype.animate === 'function';
const desk = () => { try { return matchMedia('(min-width:768px)').matches; } catch (e) { return false; } };

/* ---------- 光塵：票根撕下時約 20 粒，1 秒內散盡 ---------- */
function dust(r) {
  if (reduced() || !canAnimate() || !r || !r.width) return;
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 20; i++) {
    const d = document.createElement('i');
    d.className = 'ps-dust'; d.setAttribute('aria-hidden', 'true');
    d.style.left = `${(r.left - 2 + rnd() * 6).toFixed(1)}px`; d.style.top = `${(r.top + rnd() * r.height).toFixed(1)}px`;
    document.body.appendChild(d);
    const dx = 18 + rnd() * 54, dy = -30 + rnd() * 46, s = 0.6 + rnd() * 1.6;
    const a = d.animate([
      { opacity: 0, transform: `scale(${s})` },
      { opacity: 1, transform: `translate(${dx * 0.4}px,${dy * 0.4}px) scale(${s})`, offset: 0.25 },
      { opacity: 0, transform: `translate(${dx}px,${dy + 14}px) scale(${s * 0.3})` },
    ], { duration: 700 + rnd() * 300, delay: 40 + rnd() * 160, easing: 'ease-out', fill: 'both' });
    a.finished.then(() => d.remove(), () => d.remove());
  }
}

/* ---------- 面板抽出／收回 ---------- */
const stubOf = (el) => el && el.querySelector && el.querySelector(':scope > .ps-stub, :scope > .ps-bstub');
let bloomEl = null;
export function popFrom(sheet, from) {
  if (desk()) { drawerIn(sheet, from); return; }
  const ok = from && document.contains(from) && from.getBoundingClientRect;
  const r = ok ? from.getBoundingClientRect() : null;
  const vw = window.innerWidth, vh = window.innerHeight;
  const x = r && r.width ? r.left + r.width / 2 : vw / 2, y = r && r.height ? r.top + r.height / 2 : vh;
  /* 面板版面位置（不含 transform）：手機貼底、電腦置中（translate -50%） */
  const w = sheet.offsetWidth, h = sheet.offsetHeight;
  const bx = desk() ? sheet.offsetLeft - w / 2 : sheet.offsetLeft, by = desk() ? sheet.offsetTop - h / 2 : sheet.offsetTop;
  sheet.style.setProperty('--ox', `${(x - bx).toFixed(1)}px`);
  sheet.style.setProperty('--oy', `${(y - by).toFixed(1)}px`);
  sheet.classList.remove('pop'); void sheet.offsetWidth; sheet.classList.add('pop');
  sheet.addEventListener('animationend', function done(e) { if (e.target !== sheet) return; sheet.classList.remove('pop'); sheet.removeEventListener('animationend', done); });
  const st = stubOf(from);
  if (st) { st.classList.add('is-torn'); dust(st.getBoundingClientRect()); }
  if (!reduced() && canAnimate() && r) {
    const layer = $('#layer');
    if (!bloomEl) { bloomEl = document.createElement('i'); bloomEl.className = 'ps-bloom'; bloomEl.setAttribute('aria-hidden', 'true'); }
    layer.insertBefore(bloomEl, layer.firstChild);
    bloomEl.style.left = `${x - 5}px`; bloomEl.style.top = `${y - 5}px`;
    bloomEl.animate([{ opacity: 0, transform: 'scale(1)' }, { opacity: 0.9, transform: 'scale(18)', offset: 0.3 }, { opacity: 0, transform: 'scale(46)' }],
      { duration: 760, easing: 'ease-out', fill: 'both' });
  }
  /* 面板標題：自模糊中定焦（每個畫面只有這一個標題動） */
  const h2 = sheet.querySelector('.sh-tt h2');
  if (h2 && !reduced() && canAnimate()) h2.animate([{ opacity: 0, filter: 'blur(8px)', transform: 'translateY(.3em)' }, { opacity: 1, filter: 'blur(0)', transform: 'none' }], { duration: 520, delay: 140, easing: EO, fill: 'backwards' });
}
/* 電腦版（≥768）：右側抽屜——滑入與淡入由 CSS 負責；標題自模糊中定焦，內容由右往左依序浮現；入口票根照樣撕下 */
function drawerIn(sheet, from) {
  sheet.classList.remove('pop');
  const st = stubOf(from);
  if (st) { st.classList.add('is-torn'); dust(st.getBoundingClientRect()); }
  if (reduced() || !canAnimate()) return;
  const h2 = sheet.querySelector('.sh-tt h2'), k = sheet.querySelector('.sh-tt .sh-k');
  if (k) k.animate([{ opacity: 0, transform: 'translateX(14px)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: 120, easing: EO, fill: 'backwards' });
  if (h2) h2.animate([{ opacity: 0, filter: 'blur(8px)', transform: 'translateX(18px)' }, { opacity: 1, filter: 'blur(0)', transform: 'none' }], { duration: 560, delay: 150, easing: EO, fill: 'backwards' });
  const body = sheet.querySelector('.sh-body');
  if (body) [...body.children].filter((c) => !c.hidden).slice(0, 6).forEach((c, i) => c.animate(
    [{ opacity: 0, transform: 'translateX(22px)' }, { opacity: 1, transform: 'none' }],
    { duration: 520, delay: 200 + i * 55, easing: EO, fill: 'backwards' }));
}
export function popClose(sheet, opener, instant) {
  const st = stubOf(opener);
  if (st) setTimeout(() => st.classList.remove('is-torn'), instant ? 0 : 200);   /* 票根接回 */
}

/* ---------- 進站印出／捲動上墨 ---------- */
let io = null;
export function inkAll() {
  if (io) { io.disconnect(); io = null; }
  $$('[data-ink]').forEach((n) => { n.classList.add('in'); n.style.removeProperty('transition-delay'); });
  root.classList.add('ink-done');
}
function initInk() {
  if (root.getAttribute('data-intro') !== 'none' || reduced() || !('IntersectionObserver' in window)) { inkAll(); return; }
  root.classList.add('ink');
  /* 通行證自出票口往下印出（只動 transform／opacity）；直播日期自模糊中定焦 */
  if (canAnimate()) {
    const paper = $('.pass-paper');
    if (paper) paper.animate([{ opacity: 0, transform: 'translateY(-36px) scaleY(.9)' }, { opacity: 1, transform: 'none' }], { duration: 900, easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'backwards' });
    const d = $('#kl-date');
    if (d) d.animate([{ opacity: 0, filter: 'blur(10px)', transform: 'translateY(.12em)' }, { opacity: 1, filter: 'blur(0)', transform: 'none' }], { duration: 900, delay: 240, easing: EO, fill: 'backwards' });
  }
  let batch = 0, t0 = 0;
  io = new IntersectionObserver((ents) => {
    const now = performance.now();
    if (now - t0 > 400) { batch = 0; t0 = now; }
    ents.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top).forEach((e) => {
      const n = e.target;
      n.style.transitionDelay = `${Math.min(batch, 12) * 36 + (performance.now() < 1500 ? 160 : 0)}ms`;
      batch += 1;
      n.classList.add('in');
      io.unobserve(n);
    });
  }, { rootMargin: '0px 0px -8% 0px' });
  $$('[data-ink]').forEach((n) => io.observe(n));
  root.addEventListener('intro:done', inkAll);
}

/* ---------- 按下：銅色聚光跟著手指 ---------- */
function initPress() {
  document.addEventListener('pointerdown', (e) => {
    const t = e.target.closest && e.target.closest('.ps-row,.ps-board,.ps-slot');
    if (!t) return;
    const r = t.getBoundingClientRect();
    t.style.setProperty('--sx', `${(((e.clientX - r.left) / r.width) * 100).toFixed(1)}%`);
    t.style.setProperty('--sy', `${(((e.clientY - r.top) / r.height) * 100).toFixed(1)}%`);
  }, { passive: true });
}

/* ---------- 先逛逛：捲到免費資源並亮一下 ---------- */
export function flashFree() {
  const f = $('#free');
  if (!f) return;
  inkAll();
  f.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'center' });
  f.classList.remove('is-flash'); void f.offsetWidth; f.classList.add('is-flash');
  setTimeout(() => f.focus({ preventScroll: true }), reduced() ? 0 : 450);
}

/* ---------- 加入主畫面（App 安裝） ----------
   - 已在主畫面 App 中開啟（display-mode: standalone 或 iOS navigator.standalone）：隱藏入口
   - App 內建瀏覽器：沿用測驗前的「先用瀏覽器開啟」說明（右上角選單插圖＋Android／LINE 開啟鈕）；面板開著時網址為 ?open=app（見 auth.markAppUrl），
     由開啟鈕或 App 選單開到瀏覽器時略過開場、直接開這個面板；面板收起時還原
   - 瀏覽器提供安裝提示（beforeinstallprompt，首頁 head 先接住存於 window.__bip）：「安裝 App」鈕 → prompt()，追蹤 app.prompt
   - iOS：Safari 分享 → 加入主畫面 → 加入；Android 無安裝提示：Chrome 選單步驟；桌機：網址列安裝圖示
   - appinstalled：追蹤 app.installed，面板改顯示完成說明，入口隱藏 */
/** 依環境決定面板模式：'standalone'｜'inapp'｜'prompt'｜'ios'｜'android'｜'desk'｜'done' */
export function appMode({ standalone = false, inapp = false, os = 'other', prompt = false, installed = false } = {}) {
  if (standalone) return 'standalone';
  if (installed) return 'done';
  if (inapp) return 'inapp';
  if (os === 'ios') return 'ios';                                         /* iOS 沒有安裝提示，一律走分享 → 加入主畫面 */
  if (prompt) return 'prompt';
  if (os === 'android') return 'android';
  return 'desk';
}
const isStandalone = () => {
  try { return matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true; } catch (e) { return false; }
};
function initApp() {
  const entry = $('#app-entry'), sheet = $('#s-app'), go = $('#app-go'), steps = $('#app-steps'), inapp = $('#app-inapp'), done = $('#app-done');
  if (!entry || !sheet) return;
  const os = platform();
  let installed = false;
  const bip = () => (typeof window !== 'undefined' && window.__bip) || null;
  function paint() {
    const mode = appMode({ standalone: isStandalone(), inapp: isInApp(), os, prompt: !!bip(), installed });
    sheet.dataset.mode = mode;
    entry.hidden = mode === 'standalone';
    go.hidden = mode !== 'prompt';
    const stepOs = mode === 'prompt' || mode === 'inapp' || mode === 'done' ? '' : mode;
    steps.hidden = !stepOs;
    $$('[data-os]', steps).forEach((li) => { li.hidden = li.dataset.os !== stepOs; });
    inapp.hidden = mode !== 'inapp';
    if (mode === 'inapp' && !inapp.firstChild) {
      const ext = externalMode(), href = browserUrl(ext);
      inapp.innerHTML = `<p class="app-k">${appInappTitle(os)}</p>
        ${href ? `<a class="cta cta-main gl gl-ink cta-ext" href="${esc(href)}" rel="noopener" data-ev="app.inapp.open"><span class="lbl-l"><span class="lead-ic"><svg class="i" aria-hidden="true" focusable="false"><use href="#i-ext"/></svg></span><span class="lbl">${OPEN_LBL[ext]}</span></span><span class="go"><svg class="i" aria-hidden="true" focusable="false"><use href="#i-arrow"/></svg></span></a>` : ''}
        <div class="g-steps">${MENU_ART(os)}<p class="g-step">${menuStep(inAppName(), os, true)}</p></div>
        <p class="note">開啟後再點「加入主畫面」</p>`;
    }
    done.hidden = mode !== 'done';
  }
  paint();
  /* App 內建瀏覽器：面板開著時網址改為 open=app，收起時還原 */
  let restoreUrl = null;
  new MutationObserver(() => {
    const on = !sheet.hidden && sheet.dataset.mode === 'inapp';
    if (on && !restoreUrl) restoreUrl = markAppUrl();
    else if (!on && restoreUrl) { restoreUrl(); restoreUrl = null; }
  }).observe(sheet, { attributes: true, attributeFilter: ['hidden', 'data-mode'] });
  addEventListener('beforeinstallprompt', () => setTimeout(paint, 0));   /* head 內的監聽已 preventDefault 並存入 window.__bip */
  addEventListener('appinstalled', () => {
    installed = true; window.__bip = null;
    track('app.installed', 'click', {});
    paint();
    entry.hidden = true;
  });
  try { matchMedia('(display-mode: standalone)').addEventListener('change', paint); } catch (e) { /* 舊瀏覽器 */ }
  go.addEventListener('click', async () => {
    const d = bip();
    track('app.prompt', 'click', {});
    if (!d) { paint(); return; }
    window.__bip = null;
    go.disabled = true;
    try { d.prompt(); await d.userChoice; } catch (e) { /* 使用者取消或提示失效 */ }
    go.disabled = false;
    paint();
  });
}

export function initPass() {
  initInk();
  initPress();
  initApp();
}
