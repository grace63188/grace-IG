/* 測驗前關卡：撕票後滑出的儀式卡（登入）、頂部頭像 chip、靜音鈕
   - 未登入：儀式卡顯示 LINE（主）／Google（次）、登入告知（取得名稱、大頭貼、電子郵件與用途）＋隱私權政策連結
   - App 內建瀏覽器：不在此登入，卡片只放「請開啟瀏覽器，進入測驗!!」的開啟方式，沒有 LINE／Google 鈕與登入告知
       IG、Threads、Facebook（iOS）：只有右上角選單說明（大插圖＋指向右上角的箭頭，香檳金輕脈動）
       Android：「用 Chrome 開啟」（intent://，附 browser_fallback_url）＋同一則選單說明
       LINE 內建：「用瀏覽器開啟」（openExternalBrowser=1）單一按鈕；按下後約 1.5 秒頁面仍在前景 → 顯示選單說明
       說明顯示期間目前網址改為深層連結 ?quiz=ability｜career（見 auth.markLoginUrl），由 App 選單或開啟鈕開到瀏覽器時略過開場、直接到該測驗；卡片收起時還原
   - 登入成功（Google 當下、LINE 授權返回）：收起儀式卡，進入測驗的開始前準備頁（入場券＋「開始」→ 3-2-1 倒數 → 第 1 題，見 quiz.js）
   - LINE 授權返回：資料中心換 token 要 3–10 秒，期間先以 hold(kind) 顯示「LINE 登入中」的儀式卡（鈕停用）；
     訪客此時撕票只會重畫同一張登入中卡（不會回到可再按一次登入的卡），完成即收起、進所選測驗的準備頁
   - 撕票自動跳轉（jump，於撕票的同一個點擊內呼叫）：Android 的 IG／Facebook／Threads 直接以 intent:// 開到 Chrome，
     LINE 內建（iOS、Android）以 openExternalBrowser=1 開到預設瀏覽器；約 1.5 秒後頁面仍在前景（未 pagehide／blur）
     才顯示原本的 App 內建瀏覽器卡片（手動鈕不變）；本頁跳轉失敗過一次或網址帶 xj=1（剛跳轉過來）即不再自動跳。iPhone 的 IG／FB／Threads 不跳
   - 已登入回訪：撕票後直接進準備頁
   - 「加入學院官方 LINE」移到測驗結果頁（LINE 登入者，見 quiz.js）；切換帳號在頂部頭像 chip 選單 */
import { $, $$, esc } from './core.js?v=20261228b';
import { session, login, logout, onAuth, initial, isInApp, inAppName, platform, externalMode, externalUrl, openInBrowser, markLoginUrl, autoJumpMode, autoJumpUrl } from './auth.js?v=20261228b';
import { sfx, isMuted, setMuted, onMute } from './sound.js?v=20261228b';
import { track } from './track.js?v=20261228b';
import { OA_URL } from './quiz.js?v=20261228b';

export const RITE_MAIN = '接下來所有作答都沒有標準答案，請誠實作答！';
export const RITE_SUB = '選最像平常的妳就好';
export const NOTICE = '登入時會取得妳的 LINE／Google 名稱、大頭貼與電子郵件，只用於對應學院學員帳號與提供學習資源，不會公開或轉給第三方。';
export const PRIVACY_URL = 'privacy.html';
export { OA_URL };
const KINDS = { ability: { title: '能力健檢', n: 14, min: 3 }, career: { title: '職涯定位', n: 12, min: 2 } };
const ERR = {
  denied: '已取消登入，可再試一次',
  provider_off: '此登入方式暫未開放，請改用另一種',
  state: '登入要在同一個瀏覽器完成，請在這裡再按一次 LINE 登入',
  RATE_LIMIT: '嘗試次數較多，請稍候一分鐘再試',
  NETWORK: '網路連線不穩，請再試一次',
};
/** App 內建瀏覽器（IG、Threads、Facebook、LINE、App）無法使用 Google 登入的說明 */
export const webviewText = (n) => `${n || 'App'} 內建瀏覽器無法使用 Google 登入`;
export const errText = (code) => (code === 'webview' ? webviewText(inAppName()) + '，請先在瀏覽器開啟' : ERR[code] || '登入未完成，請再試一次');
/** App 內建瀏覽器卡片標題 */
export const INAPP_TITLE = '請開啟瀏覽器，進入測驗!!';
/** App 右上角選單步驟（iOS 為 ⋯、Android 為 ⋮；LINE 與其他 App 選單名稱不一，用通稱）；html＝true 時強調按鍵與選項 */
export function menuStep(n, os, html = false) {
  const [key, item] = n === 'App' || n === 'LINE' ? ['選單', '用瀏覽器開啟'] : os === 'android' ? ['⋮', '在瀏覽器中開啟'] : ['⋯', '在外部瀏覽器開啟'];
  return html ? `點右上角 <b class="g-key">${key}</b> → <span class="g-pick">選<b class="g-item">「${item}」</b></span>` : `點右上角 ${key} → 選「${item}」`;
}
/** 外部開啟按鈕文字 */
export const OPEN_LBL = { intent: '用 Chrome 開啟', line: '用瀏覽器開啟' };
/** App 內建瀏覽器開啟方式的卡片標題（加入主畫面用）：iOS 用 Safari、Android 用 Chrome */
export const appInappTitle = (os) => `請先用 ${os === 'ios' ? 'Safari' : os === 'android' ? 'Chrome' : 'Safari／Chrome'} 開啟`;
/** 嘗試開啟後仍停在本頁的等待時間 */
const STAY_MS = 1500;
/** 右上角選單插圖：App 頂部列（關閉、網址、選單鈕），選單鈕外圈香檳金脈動，弧形箭頭指向它 */
export const MENU_ART = (os) => `<svg class="g-art" viewBox="0 0 300 100" aria-hidden="true" focusable="false">
  <rect class="g-bar" x="1.5" y="1.5" width="297" height="50" rx="16"/>
  <path class="g-x" d="M20 19l14 14M34 19 20 33"/>
  <rect class="g-url" x="58" y="20" width="118" height="12" rx="6"/>
  <circle class="g-ring" cx="262" cy="26" r="19"/>
  <circle class="g-btn" cx="262" cy="26" r="15"/>
  ${os === 'android' ? '<circle class="g-dot" cx="262" cy="19" r="2.4"/><circle class="g-dot" cx="262" cy="26" r="2.4"/><circle class="g-dot" cx="262" cy="33" r="2.4"/>'
    : '<circle class="g-dot" cx="254" cy="26" r="2.4"/><circle class="g-dot" cx="262" cy="26" r="2.4"/><circle class="g-dot" cx="270" cy="26" r="2.4"/>'}
  <path class="g-arr" d="M140 94C190 94 236 84 256 56"/>
  <path class="g-arr g-head" d="M244 60 256 54 260 67"/></svg>`;
/** 指向畫面右上角（App 選單所在）的箭頭，放在卡片圖層最上方 */
const POINT = `<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path d="M10 38 36 12M18 12h18v18"/></svg>`;

const ic = (id) => `<svg class="i" aria-hidden="true" focusable="false"><use href="#${id}"/></svg>`;
const G_LOGO = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3z"/><path fill="#34A853" d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22z"/><path fill="#FBBC05" d="M6.4 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.4H3.1a10 10 0 0 0 0 9.2z"/><path fill="#EA4335" d="M12 6c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.4L6.4 10C7.2 7.7 9.4 6 12 6z"/></svg>';
const LINE_LOGO = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#i-linef"/></svg>';

export function initGate({ openSheet, closeSheet, startQuiz }) {
  const sheet = $('#s-rite'), body = $('#rite-body');
  let kind = 'ability', busy = false;

  /* ---------- 儀式卡 ---------- */
  const pLink = () => `<a class="priv-a" href="${PRIVACY_URL}" target="_blank" rel="noopener" data-ev="rite.privacy">隱私權政策</a>`;
  const notice = () => `<p class="priv priv-note" id="auth-notice">${ic('i-lock')}<span>${NOTICE}${pLink()}</span></p>`;
  const head = () => `<h2 class="rite-h" id="rite-h">${RITE_MAIN.replace('，', '，<wbr>')}</h2>
      <p class="rite-p">${RITE_SUB}</p>`;

  const lineBtn = (main) => `<button class="cta ${main ? 'cta-main gl gl-ink' : 'cta-sub gl gl-clear'} cta-line" type="button" data-provider="line"><span class="lbl-l"><span class="lead-ic">${LINE_LOGO}</span><span class="lbl">LINE 登入</span></span><span class="go">${ic('i-arrow')}</span></button>`;
  const gBtn = () => `<button class="cta cta-sub gl gl-clear cta-g" type="button" data-provider="google"><span class="lbl-l"><span class="lead-ic">${G_LOGO}</span><span class="lbl">Google 登入</span></span><span class="go">${ic('i-arrow')}</span></button>`;
  /** App 內建瀏覽器：只放開啟方式（Android／LINE 的開啟鈕＋右上角選單說明），不放登入鈕 */
  function inappHtml() {
    const name = inAppName(), os = platform(), mode = externalMode();
    const steps = `<div class="g-steps" id="inapp-steps"${mode === 'line' ? ' hidden' : ''}>${MENU_ART(os)}<p class="g-step" id="inapp-step">${menuStep(name, os, true)}</p></div>`;
    const open = mode ? `<a class="cta cta-main gl gl-ink cta-ext" href="${esc(externalUrl(mode, kind))}" data-act="ext" data-mode="${mode}" rel="noopener"><span class="lbl-l"><span class="lead-ic">${ic('i-ext')}</span><span class="lbl">${OPEN_LBL[mode]}</span></span><span class="go">${ic('i-arrow')}</span></a>` : '';
    return `<div class="auth auth-inapp" id="auth" data-mode="${mode || 'menu'}">${open}${steps}
        <p class="sr-only" id="inapp-tip" role="status" aria-live="polite"></p></div>`;
  }
  function authHtml(msg = '') {
    return `<div class="auth" id="auth">
        ${lineBtn(true)}${gBtn()}
        <div class="gsi-slot" id="gsi-slot" hidden><p class="gsi-hint">請點下方 Google 按鈕完成登入</p><div class="gsi-btn" id="gsi-btn"></div></div>
        <p class="auth-msg" id="auth-msg" role="status" aria-live="polite"${msg ? '' : ' hidden'}>${esc(msg)}</p>
      </div>`;
  }
  /** LINE 授權返回、等待資料中心期間：同一張登入卡，LINE 鈕呈連線中、兩鈕停用 */
  const PENDING_MSG = 'LINE 登入中，馬上為妳開始測驗…';
  function pendingHtml() {
    return authHtml(PENDING_MSG)
      .replace('data-provider="line"', 'data-provider="line" disabled aria-busy="true"').replace('cta-line"', 'cta-line pending"')
      .replace('<span class="lbl">LINE 登入</span>', '<span class="lbl">連線中…</span>')
      .replace('data-provider="google"', 'data-provider="google" disabled')
      .replace('class="auth-msg"', 'class="auth-msg is-wait"');
  }
  /* App 內建瀏覽器卡片顯示期間：網址帶 quiz=測驗種類（選單開到瀏覽器時直接到該測驗）、右上角箭頭；卡片收起時還原 */
  const layer = $('#layer');
  const point = document.createElement('div');
  point.className = 'ig-point'; point.setAttribute('aria-hidden', 'true'); point.innerHTML = POINT;
  if (layer) layer.append(point);
  let restoreUrl = null;
  function inappOn(on) {
    if (layer) layer.classList.toggle('inapp-on', on);
    document.documentElement.classList.toggle('inapp-card', on);
    if (on && !restoreUrl) restoreUrl = markLoginUrl(kind);
    else if (!on && restoreUrl) { restoreUrl(); restoreUrl = null; }
  }
  new MutationObserver(() => inappOn(!sheet.hidden && sheet.dataset.state === 'inapp')).observe(sheet, { attributes: true, attributeFilter: ['hidden', 'data-state'] });
  let webviewSent = false;
  let pending = null;                        /* LINE 返回等待資料中心：{ kind } */
  function render(msg) {
    const k = KINDS[kind];
    $('#rite-kind').textContent = k.title;
    $('#rite-meta').innerHTML = `<span class="en">${k.n}</span> 題・約 <span class="en">${k.min}</span> 分鐘`;
    if (pending) {
      sheet.dataset.state = 'pending';
      body.innerHTML = `${head()}<i class="perf-line" aria-hidden="true"></i><div class="rite-slot" id="rite-slot">${pendingHtml()}${notice()}</div>`;
      return;
    }
    if (isInApp()) {
      if (restoreUrl) { restoreUrl(); restoreUrl = null; }               /* 換測驗種類時重新標記網址 */
      sheet.dataset.state = 'inapp';
      body.innerHTML = `<h2 class="rite-h inapp-h" id="rite-h">${INAPP_TITLE.replace('，', '，<wbr>')}</h2><div class="rite-slot" id="rite-slot">${inappHtml()}</div>`;
      inappOn(!sheet.hidden);
    } else {
      sheet.dataset.state = 'login';
      body.innerHTML = `${head()}<i class="perf-line" aria-hidden="true"></i><div class="rite-slot" id="rite-slot">${authHtml(msg)}${notice()}</div>`;
    }
    /* 契約：IG 內建瀏覽器偵測到時送一筆 login_fail（google／webview），每次載入一筆 */
    if (isInApp() && !webviewSent) { webviewSent = true; track('auth.google.blocked', 'view', { kind }); }
  }

  /** 已登入（含剛登入、LINE 返回）：收起儀式卡，進測驗準備頁 */
  function go(k, { fresh = false } = {}) {
    /* 登入中期間訪客改撕另一張票：以最後選的種類為準 */
    kind = pending ? pending.kind : KINDS[k] ? k : kind;
    pending = null;
    busy = false;
    track('rite.start', 'click', { kind, auto: true, fresh });
    closeSheet(true);
    startQuiz(kind);
  }

  /** LINE 授權返回、等待資料中心換 token：立刻顯示「登入中」的儀式卡（所選種類來自 gh.state），完成由 go() 收起 */
  function hold(k) {
    pending = { kind: KINDS[k] ? k : 'ability' };
    kind = pending.kind;
    busy = true;
    render();
    openSheet('rite', $('[data-open="quiz"].k'), { ritual: true });
    track('rite.pending', 'view', { kind, provider: 'line' });
  }

  /* ---------- 撕票自動跳轉 ---------- */
  let jumping = null;                        /* 跳轉等待中：{ kind, open }，open＝撕票動畫結束時要開的種類 */
  let jumpFailed = false;                    /* 本頁自動跳轉失敗過：之後撕票直接顯示卡片 */
  /** 撕票的同一個點擊內呼叫：會顯示 App 內建瀏覽器卡片、且可自動跳轉時，直接導向手機瀏覽器；回傳是否已跳轉 */
  function jump(k) {
    if (jumping || jumpFailed || pending || session() || !isInApp()) return false;
    const mode = autoJumpMode();
    if (!mode) return false;
    const jk = KINDS[k] ? k : 'ability', href = autoJumpUrl(mode, jk);
    if (!href) return false;
    jumping = { kind: jk, open: '' };
    track('gate.autojump', 'view', { kind: jk, via: mode });
    let left = false;
    const mark = () => { left = true; };
    const vis = () => { if (document.visibilityState !== 'visible') left = true; };
    window.addEventListener('pagehide', mark); window.addEventListener('blur', mark); document.addEventListener('visibilitychange', vis);
    try { location.href = href; } catch (e) { /* 忽略：交給下方的卡片 */ }
    setTimeout(() => {
      window.removeEventListener('pagehide', mark); window.removeEventListener('blur', mark); document.removeEventListener('visibilitychange', vis);
      const j = jumping; jumping = null;
      if (left || document.visibilityState !== 'visible') return;   /* 已換到瀏覽器 */
      jumpFailed = true;
      if (j && j.open) open(j.open);                                 /* 仍在本頁：顯示原本的卡片 */
    }, STAY_MS);
    return true;
  }

  /** 撕票後呼叫：已登入直接進準備頁；未登入換成儀式卡（登入）；登入中則維持登入中卡（換成這張票的種類） */
  function open(k, { msg } = {}) {
    if (jumping && !msg) { jumping.open = KINDS[k] ? k : 'ability'; return; }   /* 自動跳轉等待中：結果出來再決定 */
    kind = KINDS[k] ? k : 'ability';
    if (pending && !msg) {
      pending.kind = kind;
      render();
      openSheet('rite', $('[data-open="quiz"].k'), { ritual: true });
      return;
    }
    pending = null;
    busy = false;
    if (session() && !msg) { go(kind); return; }
    render(msg);
    openSheet('rite', $('[data-open="quiz"].k'), { ritual: true });
    sfx('crystal');
    track('rite.open', 'view', { kind, state: sheet.dataset.state, inapp: isInApp() });
  }

  /* 登入完成：左上 chip 出現，同時收起儀式卡、進測驗準備頁 */
  function toDone() {
    sfx('login');
    paintWho(true);
    go(kind, { fresh: true });
  }

  function setMsg(text) {
    const m = $('#auth-msg'); if (!m) return;
    m.hidden = !text; m.textContent = text || '';
  }
  async function doLogin(btn) {
    const provider = btn.dataset.provider;
    if (busy) return;
    busy = true;
    track(`auth.${provider}.start`, 'auth_start', { kind, provider });
    setMsg('');
    $$('[data-provider]', body).forEach((b) => { b.disabled = b !== btn; });
    btn.setAttribute('aria-busy', 'true'); btn.classList.add('pending');
    const lbl = btn.querySelector('.lbl'), was = lbl.textContent; lbl.textContent = '連線中…';
    try {
      const s = await login(provider, {
        kind,
        /* Google 提示被略過：改放官方按鈕，使用者點它即完成同一個登入流程 */
        fallback: (renderBtn) => {
          const slot = $('#gsi-slot');
          if (!slot) return;
          slot.hidden = false;
          btn.hidden = true;
          renderBtn($('#gsi-btn'));
          $$('[data-provider]', body).forEach((b) => { b.disabled = false; });
          busy = false;
        },
      });
      track('auth.success', 'auth', { provider, kind, demo: !!s.demo });
      busy = false;
      toDone();
    } catch (e) {
      busy = false;
      const code = (e && e.code) || 'error';
      track('auth.fail', 'auth', { provider, kind, code });
      $$('[data-provider]', body).forEach((b) => { b.disabled = false; b.hidden = false; });
      const gs = $('#gsi-slot'); if (gs) gs.hidden = true;
      btn.removeAttribute('aria-busy'); btn.classList.remove('pending'); lbl.textContent = was;
      setMsg(errText(code));
    }
  }

  /** 嘗試以外部瀏覽器開啟；仍停在本頁時顯示並強調右上角選單步驟 */
  function ext(el, e) {
    const mode = el.dataset.mode || '';
    track('auth.inapp.open', 'click', { kind, os: platform(), mode });
    if (e) e.preventDefault();
    let left = false;
    const mark = () => { left = true; };
    const vis = () => { if (document.visibilityState !== 'visible') left = true; };
    window.addEventListener('pagehide', mark); window.addEventListener('blur', mark); document.addEventListener('visibilitychange', vis);
    openInBrowser(mode, kind);
    setTimeout(() => {
      window.removeEventListener('pagehide', mark); window.removeEventListener('blur', mark); document.removeEventListener('visibilitychange', vis);
      if (left || document.visibilityState !== 'visible') return;
      stay();
    }, STAY_MS);
  }
  function stay() {
    const st = $('#inapp-steps', body); if (!st) return;
    st.hidden = false;
    st.classList.remove('hl'); void st.offsetWidth; st.classList.add('hl');
    const tip = $('#inapp-tip'); if (tip) tip.textContent = `沒有自動開啟，請${menuStep(inAppName(), platform())}`;
  }

  body.addEventListener('click', (e) => {
    const b = e.target.closest('button,a[data-act]');
    if (!b) return;
    if (b.dataset.provider) return doLogin(b);
    const act = b.dataset.act;
    if (act === 'ext') return ext(b, e);
  });

  /* ---------- 登入者（只顯示在測驗標題列）＋切換帳號 ---------- */
  function paintWho() {
    const s = session();
    $('#qz-who').hidden = !s;
    if (!s) return;
    $('#qz-who-av').textContent = initial(s.name); $('#qz-who-n').textContent = s.name;
  }
  /** 切換帳號（測驗結果頁「不是妳？切換帳號」）：登出本站，回到該測驗的登入卡 */
  function switchAccount(k) {
    logout();
    const live = $('#who-live'); if (live) live.textContent = '已登出，請用其他帳號登入';
    open(KINDS[k] ? k : kind);
  }
  onAuth(() => paintWho());
  paintWho();

  /* ---------- 靜音鈕（首頁右上角＋測驗標題列，兩顆同步） ---------- */
  const sndBtns = $$('[data-snd]');
  const paintSnd = (m) => sndBtns.forEach((b) => {
    b.classList.toggle('off', m);
    b.setAttribute('aria-pressed', String(m));
    b.setAttribute('aria-label', m ? '已靜音，點一下開啟音效' : '音效開啟，點一下靜音');
  });
  sndBtns.forEach((b) => b.addEventListener('click', () => {
    const m = !isMuted();
    setMuted(m);
    track('snd.toggle', 'click', { on: !m, at: b.dataset.snd });
    if (!m) sfx('on', { haptic: false });
  }));
  onMute(paintSnd);
  paintSnd(isMuted());

  return { open, jump, go, hold, render, paintWho, switchAccount, pending: () => (pending ? pending.kind : '') };
}
