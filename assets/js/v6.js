/* v6 進入點：首頁通行證（B）＋面板（自點按的入口抽出）
   B 通行證：近期（直播、活動）→ 學院入口 → 自我測驗 → 免費資源（首頁直接外連）→ 官方客服 → 本站設定；呈現與動態見 pass.css／pass.js
   時效規則沿用 v5 timed.js：
   - 活動過 end → 「現在」移除該則；入口鍵退為霧面「目前無進行中活動」，卡片改導向校長 IG；尚未開始則倒數到 start
   - 直播只取台北日期未過完的場次；只顯示日期與星期（不顯示時間），開播日當天顯示「今天開播」；全無 → 入口鍵顯示「即將公布」
   - PODCAST 無 latest 或標題為空 → 「現在」不顯示該則，追蹤動態只顯示節目
   v7：撕票後未登入者滑出儀式卡（測驗前登入），登入後直接作答、Web Audio 音效、事件追蹤（見 gate.js／sound.js／track.js）
   v8：進站開場儀式（intro.js／intro.css） */
import { $, $$, now, ts, tpe, pad, fmtDate, fmtHM, safeUrl, reduced, esc, getJSON, fallback, setInert } from './core.js?v=20261228f';
import { upcomingLive, liveText, liveList, liveListKey, liveListHTML, liveMoreHTML, gcalUrl } from './live.js?v=20261228f';
import { initQuiz } from './quiz.js?v=20261228f';
import { initTickets } from './ticket.js?v=20261228f';
import { loadConfig } from './config.js?v=20261228f';
import { initSound, sfx } from './sound.js?v=20261228f';
import { initTracking, track } from './track.js?v=20261228f';
import { resume as resumeAuth, takeDeepLink, pendingLine, isInApp } from './auth.js?v=20261228f';
import { initGate, errText } from './gate.js?v=20261228f';
import { initIntro } from './intro.js?v=20261228f';
import { initEnroll } from './enroll.js?v=20261228f';
import { renderConsult } from './consult.js?v=20261228f';
import { paintSampler } from './sampler.js?v=20261228f';
import { replay as replayIntro } from './intro.js?v=20261228f';
import { initPass, popFrom, popClose, flashFree, inkAll } from './pass.js?v=20261228f';

const root = document.documentElement;
const FB = fallback();
const page = $('.page');
const layer = $('#layer');
let campaigns = [], events = [], podcastOk = false;

/* ---------- 底部卡片 ---------- */
let cur = null, opener = null;
const sheetOf = (name) => $(`#s-${name}`);

/* ritual：撕票後由「開始測驗」卡換成儀式卡——舊卡 160ms ease-in 退下，儀式卡 300ms 滑入（減少動態：淡入淡出） */
function openSheet(name, from, { ritual = false } = {}) {
  const next = sheetOf(name);
  if (!next) return;
  if (cur === next) return;
  if (cur) {
    const old = cur;
    old.style.removeProperty('--drag');
    if (ritual && !layer.hidden) {
      old.classList.add('leaving');
      next.classList.add('enter');
      setTimeout(() => { old.hidden = true; old.classList.remove('leaving'); }, 180);
      setTimeout(() => next.classList.remove('enter'), 700);
    } else old.hidden = true;                                              /* 卡片間切換：直接替換，不重播整段開合 */
  } else opener = from || document.activeElement;
  cur = next;
  next.hidden = false;
  if (layer.hidden) popFrom(next, opener);                                 /* 面板自點按的入口抽出（pass.js） */
  next.querySelector('.sh-body').scrollTop = 0;
  if (layer.hidden) {
    layer.hidden = false;
    root.classList.add('sheet-open');
    setInert(page, true);
    void layer.offsetWidth;
    requestAnimationFrame(() => layer.classList.add('on'));
    if (!ritual) sfx('slide', { delay: 0.04 });
  }
  if (name === 'event') paintCampaign(now());
  if (name === 'live') {                                                   /* 開啟時票根進場動畫重播一次 */
    const ol = $('#lv-list');                                              /* 票根格與月份分組一起重播 */
    ol.classList.remove('lt-in'); void ol.offsetWidth; ol.classList.add('lt-in');
  }
  setTimeout(() => { const h = next.querySelector('h2'); h.tabIndex = -1; h.focus({ preventScroll: true }); }, 30);
}

function closeSheet(instant, via) {
  if (!cur) return;
  const s = cur; cur = null;
  popClose(s, opener, instant);
  if (via) track(`sheet.${s.id.slice(2)}.close`, 'close', { via });
  layer.classList.remove('on');
  s.style.removeProperty('--drag');
  root.classList.remove('sheet-open');
  setInert(page, false);
  const done = () => { if (!layer.classList.contains('on')) { layer.hidden = true; s.hidden = true; } };
  if (instant || reduced()) done(); else setTimeout(done, 240);
  if (!instant && opener && document.contains(opener)) opener.focus({ preventScroll: true });
}

function initSheets() {
  document.addEventListener('click', (e) => {
    const o = e.target.closest('[data-open]');
    if (o) {
      e.preventDefault();
      if (o.classList.contains('k')) sfx('key');
      if (o.dataset.open === 'study') studyTab(o.dataset.tab || 'academy');
      openSheet(o.dataset.open, cur ? opener : o); return;
    }
    if (e.target.closest('[data-close]')) closeSheet(false, 'button');
    else if (e.target === $('#scrim')) { if (overLogo(e)) goHome(e); else closeSheet(false, 'scrim'); }
  });
  layer.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); closeSheet(false, 'esc'); return; }
    if (e.key !== 'Tab' || !cur) return;
    const f = $$('a[href],button:not([disabled]),summary,[tabindex="0"]', cur).filter((x) => x.offsetParent !== null);
    if (!f.length) return;
    const a = f[0], z = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === a || document.activeElement.tagName === 'H2')) { e.preventDefault(); z.focus(); }
    else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  });
  /* 點過面板空白處（焦點落到 body）後按 Esc 仍可關閉；電腦版抽屜常用滑鼠操作 */
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented || !cur || layer.hidden || !layer.classList.contains('on')) return;
    const q = $('#quiz'); if (q && !q.hidden) return;
    e.preventDefault(); closeSheet(false, 'esc');
  });

  /* 往下拖曳關閉（手機）：把手與標題列跟手；內容區捲到頂後繼續往下拉也可關閉 */
  $$('.sheet').forEach((s) => {
    const top = s.querySelector('.sh-top'), body = s.querySelector('.sh-body');
    let y0 = null, dy = 0, t0 = 0, fromBody = false;
    const start = (e, viaBody) => {
      if (matchMedia('(min-width:768px)').matches) return;
      if (e.target.closest('button,a,summary,[role="tab"]') && !viaBody) return;
      y0 = e.clientY; dy = 0; t0 = performance.now(); fromBody = viaBody;
    };
    const move = (e) => {
      if (y0 == null) return;
      const d = e.clientY - y0;
      if (fromBody && (body.scrollTop > 0 || d <= 0)) { if (dy === 0) return; }
      dy = Math.max(0, d);
      if (dy > 3) { s.classList.add('dragging'); s.style.setProperty('--drag', dy + 'px'); }
    };
    const end = () => {
      if (y0 == null) return;
      const v = dy / Math.max(1, performance.now() - t0);        /* px/ms */
      y0 = null; s.classList.remove('dragging');
      if (dy > 110 || (dy > 30 && v > 0.6)) closeSheet(false, 'drag');
      else s.style.setProperty('--drag', '0px');
    };
    top.addEventListener('pointerdown', (e) => { start(e, false); if (y0 != null) top.setPointerCapture(e.pointerId); });
    top.addEventListener('pointermove', move); top.addEventListener('pointerup', end); top.addEventListener('pointercancel', end);
    s.querySelector('.grab').addEventListener('pointerdown', (e) => { start(e, false); });
    body.addEventListener('touchstart', (e) => { if (body.scrollTop <= 0) start(e.touches[0], true); }, { passive: true });
    body.addEventListener('touchmove', (e) => move(e.touches[0]), { passive: true });
    body.addEventListener('touchend', end);
  });
}

/* ---------- 正式入學／體驗課程：同一張面板兩個分頁（首頁兩個入口各自預選） ---------- */
let studyTab = () => {};                                            /* 切換分頁：'academy'／'sampler' */
const STUDY = { 't-acad': ['正式入學', '02'], 't-samp': ['體驗課程', '04'] };
function initTabs() {
  const tabs = $$('#s-study [role="tab"]');
  const sel = (t, focus) => {
    tabs.forEach((x) => { const on = x === t; x.setAttribute('aria-selected', String(on)); x.tabIndex = on ? 0 : -1; $('#' + x.getAttribute('aria-controls')).hidden = !on; });
    const [h, no] = STUDY[t.id] || STUDY['t-acad'];
    $('#s-study-h').textContent = h; $('#s-study-no').textContent = no;
    if (focus) t.focus();
  };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => sel(t));
    t.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); sel(tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length], true); }
    });
  });
  try { const t = new URLSearchParams(location.search).get('tab'); if (t === 'sampler') sel(tabs[1]); } catch (e) { /* 忽略 */ }
  studyTab = (k) => { const t = tabs[k === 'sampler' ? 1 : 0]; if (t) sel(t); };
}

/* ---------- 諮詢項目：票卡堆疊（consult.js） ---------- */
function paintConsult(c) { renderConsult($('#consult-deck'), c); }

/* ---------- 錶盤（沿用 v5） ---------- */
function drawFace() {
  const s = $('#clock-face'), c = 100;
  let h = '';
  for (let i = 0; i < 60; i++) {
    if (i % 15 === 0) continue;
    const a = (i * 6 * Math.PI) / 180, mid = i % 5 === 0, r1 = mid ? 82 : 86, r2 = 90;
    h += `<line x1="${(c + r1 * Math.sin(a)).toFixed(2)}" y1="${(c - r1 * Math.cos(a)).toFixed(2)}" x2="${(c + r2 * Math.sin(a)).toFixed(2)}" y2="${(c - r2 * Math.cos(a)).toFixed(2)}" stroke="${mid ? '#8F8F8B' : '#B5B5B1'}" stroke-width="${mid ? 1.2 : 0.8}" stroke-linecap="round"/>`;
  }
  [[100, 8, 100, 26], [100, 174, 100, 192], [8, 100, 26, 100], [174, 100, 192, 100]].forEach(([a, b, x, y]) => {
    h += `<line x1="${a}" y1="${b}" x2="${x}" y2="${y}" stroke="#6E6E6A" stroke-width="1.4" stroke-linecap="round"/>`;
  });
  s.innerHTML = h;
}
let lastSec = -1;
function tickClock(t) {
  const p = tpe(t), sh = $('#hand-s');
  $('#hand-h').style.setProperty('--a', ((p.h % 12) + p.mi / 60) * 30 + 'deg');
  $('#hand-m').style.setProperty('--a', (p.mi + p.s / 60) * 6 + 'deg');
  if (p.s === 0 && lastSec === 59) { sh.classList.add('no-anim'); sh.style.setProperty('--a', '-6deg'); void sh.offsetWidth; sh.classList.remove('no-anim'); }
  sh.style.setProperty('--a', p.s * 6 + 'deg');
  lastSec = p.s;
}

/* ---------- 活動 ---------- */
function paintCampaign(t) {
  const list = campaigns.filter((c) => Number.isFinite(ts(c.end)) && ts(c.end) > t).sort((a, b) => ts(a.end) - ts(b.end));
  const key = $('#k-event');
  const has = list.length > 0;
  key.hidden = !has;                                                       /* 首頁只在活動期間顯示 */
  $('#ev-on').hidden = !has; $('#ev-off').hidden = has;
  if (!has) return;
  const c = list[0], start = ts(c.start), end = ts(c.end);
  const before = Number.isFinite(start) && t < start;
  const target = before ? start : end;
  let r = Math.max(0, Math.floor((target - t) / 1000));
  const d = Math.floor(r / 86400); r -= d * 86400;
  const hh = Math.floor(r / 3600); r -= hh * 3600;
  const mm = Math.floor(r / 60), ss = r - mm * 60;
  const title = c.title || '限時活動';
  /* 首頁活動列：剩 X 天（不足 1 天顯示時:分） */
  const left = d >= 1 ? `剩 <b class="en">${d}</b> 天` : `剩 <b class="en">${pad(hh)}:${pad(mm)}</b>`;
  const html = before ? `<span class="cu">${esc(title)}</span> <b class="en">${d}</b> 天後開始` : `<span class="cu">${esc(title)}</span> ${left}`;
  const ks = $('#k-event-s'); if (ks.innerHTML !== html) ks.innerHTML = html;
  if (cur && cur.id === 's-event') {
    tickClock(t);
    $('#ev-name').textContent = title;
    $('#cp-d').textContent = String(d);
    $('#cp-verb').textContent = before ? '天後開始' : '天後截止';
    $('#cp-t').textContent = `${pad(hh)}:${pad(mm)}:${pad(ss)}`;
    if (Number.isFinite(start)) $('#cp-start').textContent = `${fmtDate(start)} ${fmtHM(start)}`;
    $('#cp-end').textContent = `${fmtDate(end)} ${fmtHM(end)}`;
    const u = safeUrl(c.url); if (u) $('#cp-go').href = u;
    if (typeof c.cta === 'string' && c.cta.trim()) $('#cp-go .lbl').textContent = c.cta;
  }
}

/* ---------- 直播 ---------- */
/* 收看直播（A：日期主視覺）：只顯示日期與星期（live.js），不顯示時間；開播時間以校長 IG 為準
   三種狀態：排定（下次開播＋大字日期與星期＋還有 N 天）／當天（台北日期＝開播日：今天開播）／未排定（霧面「下次開播時間即將公布」，入口鍵不隱藏）
   狀態只看台北日期，不依分鐘切換；卡面只在狀態、場次或剩餘天數改變時重畫 */
let liveKey = '', listKey = '';

function paintLive(t) {
  const x = upcomingLive(events, t)[0], e = x && x.e, L = e ? liveText(e, t) : null, on = !!L && L.today;
  const list = liveList(events, t);
  const k = L ? `${x.slot.day}|${e.title}|${L.days}|${list.map((r) => r.full).join(',')}` : 'none';
  if (k === liveKey) return;
  const first = liveKey === '';
  liveKey = k;
  const key = $('#k-live'), dot = $('#kl-dot'), box = $('#lv-box');
  key.classList.toggle('k-off', !L); key.classList.toggle('kl-on', on);
  if (!first) { key.classList.remove('kl-in'); void key.offsetWidth; key.classList.add('kl-in'); }   /* 換場次時日期再淡入一次 */
  dot.hidden = !L; dot.classList.toggle('on', on);
  $('#kl-tag').classList.toggle('on', on);
  $('#lv-dot').hidden = !L; $('#lv-dot').classList.toggle('on', on);
  box.classList.toggle('on', on); box.classList.toggle('tbd', !L);
  $('#live-cal').hidden = !L;
  const ig = $('#live-ig');                                                /* 只剩 IG 一顆時升為主鍵 */
  ig.classList.toggle('gl-ink', !L); ig.classList.toggle('cta-main', !L);
  ig.classList.toggle('gl-clear', !!L); ig.classList.toggle('cta-sec', !!L);
  ['#lv-k', '#lv-note', '#lv-days'].forEach((s) => { $(s).hidden = !L; });
  if (!L) { $('#lv-list').hidden = true; $('#lv-list-ol').innerHTML = ''; $('#lv-more').innerHTML = ''; listKey = ''; }
  const date = $('#kl-date'), when = $('#kl-when'), ld = $('#lv-date');
  $('#kl-f').hidden = !L;
  if (!L) {
    $('#kl-tag-t').textContent = '下次開播時間';
    $('#kl-name').textContent = 'IG直播';
    date.className = 'kl-tbd'; date.textContent = '即將公布';
    when.textContent = '';
    key.setAttribute('aria-label', '收看直播：下次開播時間即將公布');
    ld.className = 'lv-tbd'; ld.textContent = '下次開播時間即將公布';
    return;
  }
  const p = tpe(x.slot.day), name = (typeof e.title === 'string' && e.title.trim()) || 'IG直播';
  $('#kl-name').textContent = name;
  $('#lv-name').textContent = name;
  when.textContent = L.keyWhen;
  $('#kl-days').innerHTML = on ? '今天' : `還有 <i class="en">${L.days}</i> 天`;
  key.setAttribute('aria-label', L.keyLabel);
  $('#kl-tag-t').textContent = on ? '今天開播' : '下次開播';
  if (on) { date.className = 'kl-live'; date.textContent = '今天開播'; }
  else { date.className = 'kl-date en'; date.innerHTML = `${pad(p.mo)}<span class="dt">.</span>${pad(p.d)}`; }
  $('#lv-state').textContent = on ? '今天開播' : '下次開播';
  ld.className = 'big-date en'; ld.innerHTML = `<span class="yr">${p.y}.</span>${pad(p.mo)}.${pad(p.d)}<span class="wk">${L.wk}</span>`;
  const dd = $('#lv-days'); dd.classList.toggle('on', on);
  dd.innerHTML = on ? '今天開播' : `還有 <b class="en">${L.days}</b> 天`;
  /* 近期場次（票根款）：兩場以上才顯示；前 5 場為票根格，之後依月份分組；只在場次日期或今天狀態改變時重畫 */
  $('#lv-list').hidden = list.length < 2;
  const lk = list.length < 2 ? '' : liveListKey(list, on);
  if (lk !== listKey) { listKey = lk; $('#lv-list-ol').innerHTML = lk ? liveListHTML(list) : ''; $('#lv-more').innerHTML = lk ? liveMoreHTML(list) : ''; }
  const cal = $('#live-cal'); cal.href = gcalUrl(e); cal.setAttribute('aria-label', L.calLabel);
}

/* ---------- PODCAST ---------- */
function applyPodcast(p) {
  const L = p && p.latest;
  const title = L && typeof L.title === 'string' ? L.title.trim() : '';
  podcastOk = !!(title && safeUrl(L.url));
  $('#pc-latest').hidden = !podcastOk;
  if (p && p.show && p.show.title) $('#pc-show').textContent = String(p.show.title).split('｜').pop();
  const all = p && p.show && safeUrl(p.show.url); if (all) $('#pc-all').href = all;
  if (!podcastOk) return;
  $('#pc-title').textContent = title;
  const d = ts(L.date);
  $('#pc-meta').textContent = [Number.isFinite(d) ? fmtDate(d) : '', L.duration || ''].filter(Boolean).join('・');
  $('#pc-latest').href = safeUrl(L.url);
  const img = safeUrl(L.image); if (img) $('#pc-img').src = img;
}

/* ---------- Logo 回到首頁 ----------
   版頭 Logo、測驗標題列 Logo（[data-home]），以及卡片開著時點在遮罩下的版頭 Logo 位置：
   收起卡片（含登入卡）與測驗（作答保留）→ 首頁 → 回到頂端；網址去掉參數與 #（維持 /grace-IG/）；不重播開場。
   追蹤沿用既有畫面事件（sheet.<名>.close v=logo、quiz.close），不另增事件 */
let quizApi = null;
const homePath = () => location.pathname.replace(/index\.html$/, '');
function overLogo(e) {
  const l = $('#home-logo'); if (!l || !Number.isFinite(e.clientX)) return false;
  const r = l.getBoundingClientRect();
  return r.width > 0 && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
}
function goHome(e) {
  if (e) e.preventDefault();
  if (root.classList.contains('intro-play')) return;
  const q = $('#quiz'), was = !!cur || !!(q && !q.hidden);
  if (cur) closeSheet(true, 'logo');
  if (q && !q.hidden && quizApi) quizApi.close();
  try { if (location.search || location.hash || location.pathname !== homePath()) history.replaceState(null, '', homePath()); } catch (x) { /* 忽略 */ }
  window.scrollTo({ top: 0, left: 0, behavior: reduced() ? 'auto' : 'smooth' });
  if (was) setTimeout(() => { const a = $('#home-logo'); if (a) a.focus({ preventScroll: true }); }, 30);
}
function initHome() {
  $$('[data-home]').forEach((a) => a.addEventListener('click', goHome));
}

/* ---------- 啟動 ---------- */
let ticking = false;
function initTimed(data) {
  campaigns = Array.isArray(data.campaigns) ? data.campaigns : [];
  events = data.live && Array.isArray(data.live.events) ? data.live.events : [];
  liveKey = ''; listKey = '';
  const step = () => { const t = now(); paintCampaign(t); paintLive(t); };
  step();
  if (ticking) return;
  ticking = true;
  drawFace();
  let iv = 0;
  const run = () => { clearInterval(iv); iv = 0; if (document.hidden) return; step(); setTimeout(() => { if (!iv && !document.hidden) { step(); iv = setInterval(step, 1000); } }, 1000 - (now() % 1000)); };
  run();
  /* 頁面隱藏時停掉所有計時；回到前景立即補畫 */
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { clearInterval(iv); iv = 0; return; }
    run();
  });
  if (reduced()) $('#hand-s').classList.add('no-anim');
}

async function start() {
  root.classList.add('ready', 'booted');
  const cfgP = loadConfig();
  initSound();
  /* 開場儀式（intro.js）：重播前先收起卡片與測驗，通行證各段先全部印好（落位需要最終位置） */
  initIntro({ prepare: () => { closeSheet(true); const q = $('#quiz'); if (q && !q.hidden) $('#qz-close').click(); inkAll(); } });
  initPass();
  /* 本站設定：重看開場（intro.replay）＝回到開場畫面，按 ENTER 播放 */
  $('#intro-replay').addEventListener('click', () => { replayIntro(); });
  initSheets();
  initTabs();
  initEnroll();
  initHome();
  let gate = null;
  /* 測驗結果頁「下一步」：關閉測驗後開卡（sheet＝卡片、tab＝分頁）；焦點回來時落在該卡的入口
     先逛逛（follow）：免費資源已在首頁，改為捲到該段並亮一下 */
  const onOpen = (sheet, tab) => {
    if (sheet === 'follow') { flashFree(); return; }
    if (sheet === 'study') studyTab(tab || 'academy');
    openSheet(sheet, $(`[data-open="${sheet}"]${sheet === 'study' ? `[data-tab="${tab || 'academy'}"]` : ''}.k`));
  };
  const quiz = quizApi = initQuiz({ onOpen, onSwitch: (k) => gate && gate.switchAccount(k) });
  /* 撕票 →（未登入：儀式卡登入）→ 開始前準備頁 → 3-2-1 倒數 → 第一題；測驗關閉時焦點回到「開始測驗」鍵 */
  gate = initGate({
    openSheet, closeSheet,
    startQuiz: (k) => quiz.open(k, $('[data-open="quiz"].k'), { direct: true }),
  });
  initTickets({ open: (k) => gate.open(k), jump: (k) => gate.jump(k) });
  const dl = takeDeepLink();                                            /* ?quiz=／?open=app（舊 ?go=login）：讀取後即清掉網址參數 */
  cfgP.then(async () => {
    initTracking();
    let ref = ''; try { ref = document.referrer ? new URL(document.referrer).host : ''; } catch (e) { /* 忽略 */ }
    track('page.enter', 'view', { ref });
    /* 從 LINE 授權頁返回：資料中心換 token 要數秒，先顯示「登入中」的儀式卡（所選種類），成功進測驗準備頁；失敗回到儀式卡並顯示原因
       深層連結（App 內建瀏覽器換到瀏覽器，?quiz=）：不等 visitor.me 續期，立刻開該測驗——已登入直接進準備頁，未登入先到該測驗的登入卡
       ?open=app：直接開「加入主畫面」面板；仍在 App 內建瀏覽器時照常顯示開啟說明 */
    if (dl) track(dl.kind ? 'quiz.deeplink' : 'app.deeplink', 'view', { kind: dl.kind || '', via: dl.via, jumped: dl.jumped, inapp: isInApp() });
    const pl = pendingLine();
    if (pl) gate.hold(pl.kind);
    else if (dl && dl.kind) gate.open(dl.kind);
    else if (dl && dl.open === 'app') openSheet('app', $('[data-open="app"]'));
    const r = await resumeAuth();
    if (r && r.kind) {
      if (r.session) { track('auth.success', 'auth', { provider: r.provider, kind: r.kind }); gate.go(r.kind, { fresh: true }); }
      else { track('auth.fail', 'auth', { provider: r.provider || 'line', kind: r.kind, code: r.error }); gate.open(r.kind, { msg: errText(r.error) }); }
    }
  });
  paintConsult(FB.consult);
  initTimed({ campaigns: FB.campaigns, live: FB.live });
  applyPodcast(FB.podcast || null);

  const [content, podcast, live, sampler] = await Promise.all([getJSON('data/content.json'), getJSON('data/podcast.json'), getJSON('data/live.json'), getJSON('data/sampler.json')]);
  paintSampler(sampler);                                                  /* 讀取失敗（null）或沒有課程：只留「前往 Sampler」 */
  if (content && content.consult) paintConsult(content.consult);
  const cps = content && content.events && Array.isArray(content.events.campaigns) ? content.events.campaigns : null;
  const liveOk = live && Array.isArray(live.events);
  if (cps || liveOk) initTimed({ campaigns: cps || FB.campaigns, live: liveOk ? live : FB.live });
  applyPodcast(podcast || FB.podcast || null);
}

start();
