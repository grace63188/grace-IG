/* 入學與諮詢步驟：票根路徑
   - 步驟內容（STEPS）與票根標記（steps）；index.html 內為同一份標記的靜態版本（測試比對一致）
   - 進場：票根自捲筒撕出 → 撕線逐孔打出 → 步驟號翻牌（純 CSS 時間軸，is-in 觸發）
   - 互動：指標聚光＋3D 傾斜（細指標）；按壓存根先裂開、點擊撕下（連結為原生 <a>，照常立即開啟）；存根磁吸
   - 測驗結果「正式入學」主卡：出票口印出 → 撕線畫出 → 印章落下 → 標題光掃（標記由 quiz.js 直接輸出）
   - 只動 transform／opacity／filter；離開畫面暫停循環動畫；減少動態時為靜態完成狀態 */
import { reduced } from './core.js?v=20261226c';

const U = 'https://www.graceschool.com.tw';
const FINE = { get matches() { try { return matchMedia('(hover:hover) and (pointer:fine)').matches; } catch (e) { return false; } } };
const RM = { get matches() { return reduced(); } };

export const URLS = {
  enroll: `${U}/web/enroll/enroll.jsp`,
  member: `${U}/web/member/member_overview.jsp`,
  topup: `${U}/web/topup/topup.jsp`,
  login: `${U}/web/member/login.jsp`,
  consult: `${U}/web/product/consult_course_list.jsp`,
};

export const STEPS = {
  enroll: [
    { n: '註冊帳號', s: 'LINE／Google／Email', go: '前往註冊', href: URLS.enroll, ev: 'enroll.step.register' },
    { n: '補齊資料', s: '綁定官方 LINE', go: '前往個人專區', href: URLS.member, ev: 'enroll.step.profile' },
    { n: '入學考', s: '含真人驗證・通過成為入學生', go: '', href: '', ev: '' },
    { n: '指定儲值', s: '7 天內 <span class="en">$39,999</span>・開通打底層', go: '前往儲值', href: URLS.topup, ev: 'enroll.step.topup' },
  ],
  consult: [
    { n: '登入官網', s: '', go: '前往登入', href: URLS.login, ev: 'consult.step.login' },
    { n: '選購諮詢', s: '', go: '前往選購', href: URLS.consult, ev: 'consult.step.buy' },
    { n: '填寫諮詢單', s: '7 天內完成・同時選擇時段', go: '前往個人專區', href: URLS.member, ev: 'consult.step.form' },
  ],
};

const DIG = '0123456789';
const dots = (n) => Array.from({ length: n }, (_, k) => `<i class="tp-d" style="--d:${k}"></i>`).join('');

/* 翻牌：每格三層（兩個過渡值＋最終值），每層分上下半片 */
function flap(i) {
  const fin = String(i + 1).padStart(2, '0');
  const seq = [`${(i + 7) % 10}${DIG[(i * 3 + 5) % 10]}`, `${(i + 4) % 10}${DIG[(i * 7 + 2) % 10]}`, fin];
  return `<span class="tp-no en" aria-hidden="true">${seq.map((t, k) =>
    `<span class="tp-fl tp-ft${k < 2 ? ' tp-tmp' : ''}" style="--k:${k}">${t}</span><span class="tp-fl tp-fb${k < 2 ? ' tp-tmp' : ''}" style="--k:${k}">${t}</span>`).join('')}</span>`;
}

/* 票根標記：首張黑曜銅箔（極光＋顆粒）；有連結的步驟帶存根（前往＋目的地） */
export function steps(list, kind) {
  return `<ol class="tp-path" aria-label="${kind === 'enroll' ? '入學步驟' : '諮詢步驟'}">${list.map((x, i) => `<li class="tp-tk${i === 0 ? ' is-first' : ''}${x.href ? '' : ' is-plain'}" style="--i:${i}"><span class="tp-foil"><span class="tp-in"><span class="tp-lux" aria-hidden="true">${i === 0 ? '<i class="tp-au"></i><i class="tp-au tp-au2"></i>' : ''}<i class="tp-spot"></i></span><span class="tp-main">${flap(i)}<span class="tp-tx"><b class="tp-n">${x.n}</b>${x.s ? `<span class="tp-s">${x.s}</span>` : ''}</span></span>${x.href ? `<i class="tp-pfv" aria-hidden="true">${dots(7)}</i><a class="tp-stub" href="${x.href}" target="_blank" rel="noopener" data-ev="${x.ev}"><span class="tp-mag"><span class="tp-k">前往</span><span class="tp-g">${x.go.replace('前往', '')}</span></span></a>` : ''}</span></span>${i < list.length - 1 ? `<span class="tp-cn" aria-hidden="true">${dots(3)}</span>` : ''}</li>`).join('')}</ol>`;
}

/* 進場與循環動畫的開關：進入畫面加 is-in（每次開啟面板播一次）；is-vis 控制循環動畫是否播放 */
function observe(el) {
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    el.classList.toggle('is-vis', e.isIntersecting);
    if (e.isIntersecting && !el.classList.contains('is-in')) el.classList.add('is-in');
    if (!e.isIntersecting && el.offsetParent === null) el.classList.remove('is-in');
  }), { threshold: 0.2 });
  io.observe(el);
}

/* 指標聚光＋傾斜：rAF 節流，矩形只在進入時量一次 */
function lux(tk) {
  const foil = tk.querySelector('.tp-foil'), spot = tk.querySelector('.tp-spot');
  let r = null, raf = 0, px = 0, py = 0;
  const paint = () => {
    raf = 0; if (!r) return;
    const x = px - r.left, y = py - r.top;
    spot.style.transform = `translate3d(${x - 90}px,${y - 90}px,0)`;
    if (FINE.matches && !RM.matches) {
      const nx = x / r.width - 0.5, ny = y / r.height - 0.5;
      foil.style.transform = `rotateX(${(-ny * 7).toFixed(2)}deg) rotateY(${(nx * 5).toFixed(2)}deg)`;
    }
  };
  const move = (e) => { px = e.clientX; py = e.clientY; if (!raf) raf = requestAnimationFrame(paint); };
  const on = (e) => { r = foil.getBoundingClientRect(); tk.classList.add('is-lit'); move(e); };
  const off = () => { r = null; tk.classList.remove('is-lit'); foil.style.transform = ''; };
  tk.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' || e.pointerType === 'pen') on(e); });
  tk.addEventListener('pointermove', (e) => { if (r) move(e); });
  tk.addEventListener('pointerleave', off);
  tk.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && e.target.closest('.tp-stub')) on(e); });
  tk.addEventListener('pointercancel', off);
  tk.addEventListener('pointerup', (e) => { if (e.pointerType === 'touch') setTimeout(off, 260); });
}

/* 磁吸：內容往指標偏移（只限細指標） */
function magnet(el, inner, max = 4) {
  if (!inner) return;
  el.addEventListener('pointermove', (e) => {
    if (!FINE.matches || RM.matches) return;
    const r = el.getBoundingClientRect();
    const dx = (e.clientX - r.left) / r.width - 0.5, dy = (e.clientY - r.top) / r.height - 0.5;
    inner.style.transform = `translate3d(${(dx * max * 2).toFixed(1)}px,${(dy * max * 1.4).toFixed(1)}px,0)`;
  });
  el.addEventListener('pointerleave', () => { inner.style.transform = ''; });
}

/* 撕下存根：按下先裂開，點擊完成撕下後回位；連結照常由瀏覽器開啟 */
function tear(stub) {
  const tk = stub.closest('.tp-tk');
  stub.addEventListener('pointerdown', () => { if (!RM.matches) tk.classList.add('is-crack'); });
  ['pointerleave', 'pointercancel'].forEach((t) => stub.addEventListener(t, () => tk.classList.remove('is-crack')));
  stub.addEventListener('click', () => {
    if (RM.matches) return;
    tk.classList.remove('is-crack', 'is-torn'); void tk.offsetWidth; tk.classList.add('is-torn');
  });
  stub.addEventListener('animationend', (e) => { if (e.animationName === 'tp-tear') tk.classList.remove('is-torn'); });
}

/* 按壓回饋：放開時果凍回彈 */
function jelly(el) {
  el.addEventListener('pointerup', () => { if (RM.matches) return; el.classList.remove('is-jelly'); void el.offsetWidth; el.classList.add('is-jelly'); });
  el.addEventListener('animationend', (e) => { if (e.animationName === 'tp-jelly') el.classList.remove('is-jelly'); });
}

function wirePath(p) {
  if (p.dataset.w) return;
  p.dataset.w = '1';
  observe(p);
  p.querySelectorAll('.tp-tk').forEach(lux);
  p.querySelectorAll('.tp-stub').forEach((s) => { tear(s); magnet(s, s.querySelector('.tp-mag')); });
}

function wireResult(slot) {
  if (slot.dataset.w) return;
  slot.dataset.w = '1';
  observe(slot);
  const nx = slot.closest('.nx');
  const btn = slot.querySelector('.cta-main');
  if (btn) { jelly(btn); magnet(btn, btn.querySelector('.go')); }
  const row = nx && nx.querySelector('.nx-row.tp-row');
  if (row) jelly(row);
}

export function initEnroll() {
  document.querySelectorAll('.tp-path').forEach(wirePath);
  const quiz = document.getElementById('quiz');
  if (!quiz) return;
  const scan = () => quiz.querySelectorAll('.tp-slot:not([data-w])').forEach(wireResult);
  new MutationObserver(scan).observe(quiz, { childList: true, subtree: true });
  scan();
}
