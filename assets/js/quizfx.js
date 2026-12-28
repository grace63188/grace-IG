/* 測驗進場 v4：按下「開始」→ 倒數 3-2-1、金鷹飛入、光點聚成 Logo → Logo 開口迸光 → 穿過開口進入光之空間 → 鏡頭下搖，落在第 1 題
   架構同開場 v6（intro6.js）：預先算好的影片（顏色＋透明度並排在同一個 H.264 畫面）以 WebGL 疊在「真正的測驗頁」之上
   - 影片：assets/quizfx/quiz-{phone|desk}-{ability|career}.mp4（phone：左半顏色、右半透明度；desk：上半顏色、下半透明度）
     顏色為「已乘透明度」。前段（到 2.5 秒）只有錶面、標題、光點、Logo、金鷹，霧面底是活的 DOM（.qfx-bg，與倒數同一個漸層）；
     2.5～2.72 秒轉為不透明（鏡頭開始移動前），之後是整幅畫面（穿越、光之空間）
   - 第 1 題是活的頁面：穿過開口後換上第 1 題，依影片同一台攝影機把 .qz-shell 以 matrix3d 放在雲霧中、隨鏡頭下搖落定；
     著色器依同一個投影在畫布上開出頁面的窗口，所以任何視窗尺寸都對得上；落定那一格起畫布全透明，看到的就是真正的第 1 題
   - 電腦版（≥768）：舞台自測驗卡的位置展開（350ms、cubic-bezier(0.23,1,0.32,1)），外圍維持深色；落地時舞台收回第 1 題的卡片
   - 時間：以影片的 mediaTime 為唯一時鐘；聲音為成品音軌 assets/quizfx/quiz-{phone|desk}.m4a（sound.js playTrack，受「音效」設定控制）
   - 載入：測驗卡出現或滑過時才由 quiz.js 動態匯入並下載；未就緒、慢速裝置、影片無法播放或卡住時，quiz.js 改用原本的 3-2-1 倒數
   - 測試：window.__qfx = { force, step, nowd } 僅供自動化使用（同 __intro6） */
import { decodeTrack, playTrack, hushTrack, isMuted } from './sound.js?v=20261228f';

const VER = '20261228f';
export const FPS = 30, NF = 135, DUR = NF / FPS;
/* 分鏡（秒，按下「開始」＝0）：與影片逐格一致 */
export const TL = {
  frost0: 0.15, frost1: 0.33,          /* 手機：霧面底淡入 */
  press: 4 / 30, open: 0.35,           /* 電腦版：舞台自測驗卡展開 */
  opaque: 2.72,                        /* 疊層已完全不透明 */
  s0: 2.74, burst: 2.95, x: 3.38,      /* 鏡頭逼近開口／迸光／開口蓋滿畫面 */
  swap: 3.0,                           /* 在不透明的畫面底下換上第 1 題 */
  tilt0: 3.55, qland: 4.25,            /* 鏡頭下搖／落在第 1 題 */
  parts: 3.95, stagger: 0.03, part: 0.28,
};
/* 影片的參考畫面與攝影機（lab：plan.py） */
export const REF = {
  phone: { W: 390, H: 844, D: 1000, TC: 3.424841095849667, fx: 4, safe: [0.92, 0.52], color: [0, 0, 0.5, 1], alpha: [0.5, 0, 0.5, 1], tex: [1560, 1688] },
  desk: { W: 1440, H: 900, D: 1300, TC: 3.426702843461184, fx: 3, safe: [0.56, 0.82], color: [0, 0, 1, 0.5], alpha: [0, 0.5, 1, 0.5], tex: [1440, 1800] },
};
const PARTS = ['.q-ask .q-no', '.q-ask .q-text', '.q-ask .opt', '.q-ask .q-nav'];

/* ---------- 曲線 ---------- */
const cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const sm = (u) => u * u * (3 - 2 * u);
const seg = (t, a, b) => cl((t - a) / (b - a));
/** cubic-bezier(0.23,1,0.32,1) */
export function easeOut(x) {
  x = cl(x);
  if (x === 0 || x === 1) return x;
  const x1 = 0.23, y1 = 1, x2 = 0.32, y2 = 1;
  let lo = 0, hi = 1, u = x;
  for (let i = 0; i < 40; i++) {
    const bx = 3 * (1 - u) * (1 - u) * u * x1 + 3 * (1 - u) * u * u * x2 + u * u * u;
    if (Math.abs(bx - x) < 1e-7) break;
    if (bx < x) lo = u; else hi = u;
    u = (lo + hi) / 2;
  }
  return 3 * (1 - u) * (1 - u) * u * y1 + 3 * (1 - u) * u * u * y2 + u * u * u;
}
export const pickVideo = (w, h) => (w / h < 0.9 ? 'phone' : 'desk');
/** 影片置中時的縮放：蓋滿視窗，但不裁到 Logo 與錶面（安全框） */
export function fitScale(vk, w, h) {
  const R = REF[vk], cover = Math.max(w / R.W, h / R.H);
  return [Math.min(cover, w / (R.W * R.safe[0]), h / (R.H * R.safe[1])), cover];
}
/** 影片（參考畫面 CSS px）→ 視窗：screen = s·v + o；穿越開口時由安全框縮放轉為蓋滿 */
export function videoMap(t, vk, w, h) {
  const R = REF[vk], [k0, k1] = fitScale(vk, w, h);
  const s = Math.exp(Math.log(k0) + (Math.log(k1) - Math.log(k0)) * sm(seg(t, TL.s0, TL.x - 0.1)));
  return { s, ox: w / 2 - (s * R.W) / 2, oy: h / 2 - (s * R.H) / 2 };
}
/** 第 1 題頁面（躺在雲霧中的平面）→ 視窗的投影：3×3（列優先），頁面座標＝落定後的視窗 CSS px；回傳 null 表示頁面還在鏡頭後方 */
export function pageH(t, vk, W, H) {
  const C = REF[vk], Wt = t - C.TC, WT = TL.tilt0 - C.TC, WLD = TL.qland - C.TC;
  if (Wt < 0) return null;                        /* 穿過開口之前畫面還是 Logo，不顯示頁面 */
  const fov0 = 2 * Math.atan(C.H / 2 / C.D), HP = 1, V0 = 25, DZ = (V0 * (WLD - WT)) / 4.35;
  const dn = easeOut(seg(Wt, WT, WLD));
  const cz = Wt <= WT ? -V0 * Wt : -V0 * WT - DZ * dn, zc = -V0 * WT - DZ;
  const fov = fov0 + ((C.fx * Math.PI) / 180) * Math.sin(Math.PI * seg(Wt, 0, WLD)) ** 2;
  const pitch = Math.atan(0.075) * (1 - dn) - (Math.PI / 2) * dn;
  const yaw = ((-2.5 * Math.PI) / 180) * Math.sin(Math.PI * seg(Wt, 0, WLD)), roll = ((-1.2 * Math.PI) / 180) * Math.sin(Math.PI * seg(Wt, 0.05, WLD));
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
  /* R = Ry(yaw)·Rx(pitch)·Rz(roll)（攝影機→世界） */
  const R = [
    [cy * cr + sy * sp * sr, -cy * sr + sy * sp * cr, sy * cp],
    [cp * sr, cp * cr, -sp],
    [-sy * cr + cy * sp * sr, sy * sr + cy * sp * cr, cy * cp],
  ];
  const f = H / 2 / Math.tan(fov / 2), PH = 2 * HP * Math.tan(fov0 / 2), PW = (PH * W) / H;
  const Rt = (v) => [R[0][0] * v[0] + R[1][0] * v[1] + R[2][0] * v[2], R[0][1] * v[0] + R[1][1] * v[1] + R[2][1] * v[2], R[0][2] * v[0] + R[1][2] * v[1] + R[2][2] * v[2]];
  const a = Rt([PW / W, 0, 0]), b = Rt([0, 0, PH / H]), o = Rt([-PW / 2, -HP, zc - PH / 2 - cz]);
  const K = (v) => [f * v[0] - (W / 2) * v[2], -f * v[1] - (H / 2) * v[2], -v[2]];
  const ka = K(a), kb = K(b), ko = K(o);
  const M = [ka[0], kb[0], ko[0], ka[1], kb[1], ko[1], ka[2], kb[2], ko[2]];
  for (const [x, y] of [[0, 0], [W, 0], [W, H], [0, H]]) if (!(M[6] * x + M[7] * y + M[8] > 1e-6)) return null;
  return M;
}
const inv3 = (m) => {
  const [a, b, c, d, e, f, g, h, i] = m, A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, det = a * A + b * B + c * C;
  if (!det) return null;
  return [A / det, (c * h - b * i) / det, (b * f - c * e) / det, B / det, (a * i - c * g) / det, (c * d - a * f) / det, C / det, (b * g - a * h) / det, (a * e - b * d) / det];
};

/* ---------- 支援與載入 ---------- */
const dbg = () => { try { return window.__qfx || {}; } catch (e) { return {}; } };
const assets = new Map();                         /* `${vk}-${quiz}` → { vk, quiz, video, url, ok } */
const tracks = new Map();                         /* vk → AudioBuffer */
const pending = new Map();
let G = null;                                     /* { cv, gl, uni }：整個頁面共用一個畫布 */

function glInit(cv) {
  const gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: !!dbg().step, powerPreference: 'high-performance' });
  if (!gl) return null;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
  const vs = sh(gl.VERTEX_SHADER, 'attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}');
  /* m：視窗 uv → 影片 uv；cr／ar：顏色與透明度在畫面中的區塊；g：（雜點量、雜點種子、整體透明度、畫面外延伸量）
     res：視窗 CSS px；hi：視窗 → 頁面的反投影；pr／ho：頁面窗口的範圍、（圓角、可見度、是否啟用）
     card／dk：電腦版落地時舞台收回卡片（卡片範圍、圓角；收回量、是否啟用）。外圍底色同 desk.css 的 .quiz 背景 */
  const fs = sh(gl.FRAGMENT_SHADER, `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D u;uniform vec4 m;uniform vec4 cr;uniform vec4 ar;uniform vec2 px;uniform vec4 g;uniform vec2 res;
uniform mat3 hi;uniform vec4 pr;uniform vec3 ho;uniform vec4 card;uniform vec3 dk;varying vec2 v;
float hs(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float rr(vec2 p,vec4 r,float rad){vec2 c=(r.xy+r.zw)*.5,h=(r.zw-r.xy)*.5;vec2 d=abs(p-c)-h+rad;return clamp(.5-(min(max(d.x,d.y),0.)+length(max(d,0.))-rad),0.,1.);}
vec3 sur(vec2 p){
  vec3 c=vec3(.0588,.0627,.0824);
  c=mix(c,vec3(.1059,.1255,.1882),clamp(1.-length((p-vec2(0.,res.y))/(res*vec2(.9,.6)))/.6,0.,1.));
  return mix(c,vec3(.1647,.1294,.1137),clamp(1.-length((p-vec2(res.x*.8,0.))/(res*vec2(1.2,.7)))/.6,0.,1.));
}
void main(){
  vec2 q0=v*m.xy+m.zw,q=clamp(q0,px,1.-px);
  float inb=(q0.x<0.||q0.y<0.||q0.x>1.||q0.y>1.)?g.w:1.;
  vec3 c=texture2D(u,cr.xy+q*cr.zw).rgb*inb;
  float a=clamp((texture2D(u,ar.xy+q*ar.zw).g-.02)/.96,0.,1.)*inb;
  c+=(hs(gl_FragCoord.xy+g.y)+hs(gl_FragCoord.yx*1.37+g.y+11.7)-1.)*g.x*a;
  c=max(c,0.);
  vec2 p=v*res;float hole=0.;
  if(ho.z>.5){vec3 w=hi*vec3(p,1.);if(w.z>1e-6)hole=rr(w.xy/w.z,pr,ho.x);}
  float h=hole*ho.y,s=1.;
  if(dk.z>.5)s=mix(1.,rr(p,card,dk.y),dk.x);
  gl_FragColor=vec4(c*(1.-h)*s+sur(p)*hole*(1.-s),a*(1.-h)*s+hole*(1.-s))*g.z;
}`);
  if (!vs || !fs) return null;
  const pr = gl.createProgram(); gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
  gl.useProgram(pr);
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
  gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.clearColor(0, 0, 0, 0);
  const U = (n) => gl.getUniformLocation(pr, n), uni = {};
  ['m', 'cr', 'ar', 'px', 'g', 'res', 'hi', 'pr', 'ho', 'card', 'dk'].forEach((n) => { uni[n] = U(n); });
  return { cv, gl, uni };
}

/** 這台裝置適不適合播：WebGL、H.264、不是慢速裝置、沒有開省流量（同開場 v6 的判斷） */
export function supported() {
  try {
    if (dbg().force) return true;
    const n = navigator, c = n.connection || {};
    if ((n.deviceMemory || 8) <= 2 || (n.hardwareConcurrency || 8) <= 2) return false;
    if (c.saveData || /(^|-)2g$/.test(c.effectiveType || '')) return false;
    const v = document.createElement('video');
    if (!v.canPlayType || !v.canPlayType('video/mp4; codecs="avc1.640032"')) return false;
    if (!window.WebGLRenderingContext) return false;
    return true;
  } catch (e) { return false; }
}
const once = (node, names, ms) => new Promise((res) => {
  let done = false;
  const fin = (ok) => { if (done) return; done = true; names.forEach((n) => node.removeEventListener(n, on)); clearTimeout(tm); res(ok); };
  const on = (e) => fin(e.type !== 'error');
  names.forEach((n) => node.addEventListener(n, on));
  const tm = setTimeout(() => fin(false), ms);
});
/** 還原行內樣式（原本沒有 style 屬性的就不留空屬性） */
const put = (n, css) => { n.style.cssText = css || ''; if (!css && n.getAttribute('style') !== null) n.removeAttribute('style'); };
const view = (box) => [box.clientWidth || document.documentElement.clientWidth || innerWidth, box.clientHeight || innerHeight];
function loadTrack(vk) {
  if (tracks.has(vk) || isMuted()) return;
  tracks.set(vk, null);
  fetch(`assets/quizfx/quiz-${vk}.m4a?v=${VER}`).then((r) => (r.ok ? r.arrayBuffer() : null)).then(decodeTrack)
    .then((b) => { if (b) tracks.set(vk, b); else tracks.delete(vk); }).catch(() => tracks.delete(vk));
}

/** 下載並備妥某個測驗的影片（與音軌、WebGL）；回傳是否可以播放。重複呼叫共用同一份 */
export function prepare(quiz, box = document.getElementById('quiz')) {
  if (!box || (quiz !== 'ability' && quiz !== 'career')) return Promise.resolve(false);
  const [w, h] = view(box), vk = pickVideo(w, h), key = `${vk}-${quiz}`;
  const have = assets.get(key);
  if (have && have.ok) { loadTrack(vk); return Promise.resolve(true); }
  if (pending.has(key)) return pending.get(key);
  const job = (async () => {
    if (!supported()) return false;
    if (!G) {
      const cv = document.createElement('canvas');
      cv.className = 'qfx-cv'; cv.setAttribute('aria-hidden', 'true');
      G = glInit(cv);
      if (!G) return false;
    }
    loadTrack(vk);                                /* 音軌：靜音時不下載；失敗只是沒有聲音 */
    const r = await fetch(`assets/quizfx/quiz-${vk}-${quiz}.mp4?v=${VER}`);
    if (!r.ok) return false;
    const blob = await r.blob();
    const v = document.createElement('video');
    v.muted = true; v.defaultMuted = true; v.playsInline = true; v.preload = 'auto'; v.loop = false;
    v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', ''); v.setAttribute('aria-hidden', 'true');
    v.disablePictureInPicture = true; v.className = 'qfx-vid';
    const url = URL.createObjectURL(blob);
    const loaded = once(v, ['loadeddata', 'canplay', 'error'], 5000);
    v.src = url; box.appendChild(v);
    try { v.load(); } catch (e) { /* 部分瀏覽器不需要 */ }
    if (!(await loaded) && !(v.readyState >= 1 && !v.error)) { v.remove(); URL.revokeObjectURL(url); return false; }
    assets.set(key, { vk, quiz, video: v, url, ok: true });
    return true;
  })().catch(() => false).then((ok) => { pending.delete(key); return ok; });
  pending.set(key, job);
  return job;
}
/** 這個測驗在目前的視窗是否已備妥 */
export function isReady(quiz, box = document.getElementById('quiz')) {
  if (!box || !G) return false;
  const [w, h] = view(box), a = assets.get(`${pickVideo(w, h)}-${quiz}`);
  return !!(a && a.ok && !a.video.error);
}

/* ---------- 播放 ---------- */
let run = null;
export const playing = () => !!run;

/** 開始播放。o：{ box, shell, quiz, onSwap()→第 1 題的 .qpage, onEnd(reason) }
    回傳 { el, hit, stop(), leave(cb) }；無法開始時回傳 null（由呼叫端改用原本的倒數） */
export function play(o) {
  const { box, shell, quiz } = o;
  if (run || !G || !box || !shell) return null;
  const [W, H] = view(box), vk = pickVideo(W, H), A = assets.get(`${vk}-${quiz}`);
  if (!A || !A.ok || A.video.error) return null;
  const { cv, gl, uni } = G, v = A.video, R = REF[vk], D = dbg();
  const desk = typeof matchMedia === 'function' && matchMedia('(min-width:768px)').matches;
  const card0 = shell.getBoundingClientRect();
  if (!(W > 40 && H > 40)) return null;

  /* 疊層：霧面底（活的）＋畫布，再上面是整面的「略過」按鈕與 SKIP 字樣 */
  const el = document.createElement('div');
  el.className = `qfx${desk ? ' desk' : ''}`;
  el.innerHTML = '<span class="qfx-stage"><span class="qfx-bg" aria-hidden="true"></span></span>'
    + '<button class="qfx-hit" type="button" aria-label="略過，直接開始"><span class="qfx-skip" aria-hidden="true" lang="en">SKIP</span></button>'
    + '<span class="sr-only" role="status"></span>';
  const stageEl = el.firstChild, bg = stageEl.firstChild, hit = el.children[1], skip = hit.firstChild;
  stageEl.appendChild(cv);
  /* 電腦版舞台：四邊內縮 36／30px；測驗卡貼近視窗邊緣時該邊不內縮（舞台一定蓋得住卡片） */
  const ix = desk ? Math.min(36, Math.max(0, Math.floor(card0.left - 8))) : 0;
  const iy = desk ? Math.min(30, Math.max(0, Math.floor(card0.top - 8))) : 0, ib = desk && card0.bottom <= H - iy - 8 ? iy : 0;
  const ST = [ix, iy, W - ix, H - ib], rad0 = desk ? parseFloat(getComputedStyle(shell).borderTopLeftRadius) || 0 : 0;
  if (desk) { skip.style.top = `${iy + 8}px`; skip.style.right = `${ix + 16}px`; }
  box.appendChild(el);

  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  gl.viewport(0, 0, cv.width, cv.height);
  gl.uniform4fv(uni.cr, R.color); gl.uniform4fv(uni.ar, R.alpha);
  gl.uniform2f(uni.px, 0.75 / R.tex[0] / R.color[2], 0.75 / R.tex[1] / R.color[3]);
  gl.uniform2f(uni.res, W, H);
  try { gl.clear(gl.COLOR_BUFFER_BIT); } catch (e) { /* 已失效 */ }

  if (!tracks.get(vk) && !isMuted() && !D.step) loadTrack(vk);   /* 準備時是靜音、之後才打開音效 */
  const boxCss = box.style.cssText, shellCss = shell.style.cssText;
  box.style.overflow = 'hidden';
  shell.style.transition = 'none';
  const me = { el, hit, t: -1, done: false, raf: 0, vfc: 0, trk: null, t0: 0, n: 0, lastAdv: 0, lastT: -1, resync: 0, swapped: false, q: null, parts: [], card: null, posed: false };
  run = me;

  function swap() {
    me.swapped = true;
    shell.style.transform = ''; shell.style.visibility = 'hidden';
    me.q = (o.onSwap && o.onSwap()) || null;
    const r = shell.getBoundingClientRect();
    me.card = desk ? [r.left, r.top, r.right, r.bottom, parseFloat(getComputedStyle(shell).borderTopLeftRadius) || 0] : [-2, -2, W + 2, H + 2, 0];
    me.org = [r.left, r.top];
    shell.style.transformOrigin = '0 0'; shell.style.willChange = 'transform';
    if (me.q) PARTS.forEach((sel) => me.q.querySelectorAll(sel).forEach((n) => { me.parts.push({ n, css: n.style.cssText }); n.style.transition = 'none'; n.style.opacity = '0'; }));
  }
  function restore() {
    put(shell, shellCss); put(box, boxCss);
    me.parts.forEach((p) => put(p.n, p.css));
    me.parts = [];
  }
  /** 第 1 題頁面的姿勢與各段內容的浮現 */
  function pose(t, M) {
    if (!me.swapped) return;
    if (t >= TL.qland) { shell.style.transform = ''; shell.style.visibility = ''; }
    else if (!M) shell.style.visibility = 'hidden';
    else {
      const [x0, y0] = me.org;
      /* 元素自己的座標 → 視窗：T(−o)·M·T(o) */
      const a = M[0], b = M[1], c = M[0] * x0 + M[1] * y0 + M[2], d = M[3], e = M[4], f = M[3] * x0 + M[4] * y0 + M[5], g = M[6], h = M[7], i = M[6] * x0 + M[7] * y0 + M[8];
      const m = [a - x0 * g, d - y0 * g, 0, g, b - x0 * h, e - y0 * h, 0, h, 0, 0, 1, 0, c - x0 * i, f - y0 * i, 0, i].map((x) => +(x / i).toFixed(7));
      shell.style.transform = `matrix3d(${m.join(',')})`;
      shell.style.visibility = '';
    }
    const n = me.parts.length, step = n > 1 ? Math.min(TL.stagger, (DUR - 0.06 - TL.part - TL.parts) / (n - 1)) : 0;
    me.parts.forEach((p, k) => {
      const e = easeOut(seg(t, TL.parts + step * k, TL.parts + step * k + TL.part));
      if (e >= 1) { if (p.e !== 1) { p.e = 1; p.n.style.opacity = ''; p.n.style.transform = ''; p.n.style.filter = ''; } return; }
      p.e = e;
      p.n.style.opacity = e.toFixed(3);
      p.n.style.transform = `translateY(${((1 - e) * 16).toFixed(2)}px)`;
      p.n.style.filter = e > 0.02 ? `blur(${((1 - e) * 5).toFixed(2)}px)` : '';
    });
    me.endT = TL.parts + step * Math.max(0, n - 1) + TL.part + 0.02;
  }
  function draw(t, M) {
    if (t >= TL.qland) { if (!me.cleared) { me.cleared = true; gl.clear(gl.COLOR_BUFFER_BIT); } return true; }
    const vm = videoMap(t, vk, W, H);
    gl.uniform4f(uni.m, W / (vm.s * R.W), H / (vm.s * R.H), -vm.ox / (vm.s * R.W), -vm.oy / (vm.s * R.H));
    gl.uniform4f(uni.g, 0.012, (Math.round(t * FPS) * 17.13) % 289, 1, sm(seg(t, 2.5, TL.opaque)));
    const Hi = M && me.card ? inv3(M) : null;
    if (Hi) {
      const s = Math.sign(Hi[6] * (W / 2) + Hi[7] * (H / 2) + Hi[8]) || 1;       /* 頁面在鏡頭前方的一側為正 */
      gl.uniformMatrix3fv(uni.hi, false, new Float32Array([Hi[0], Hi[3], Hi[6], Hi[1], Hi[4], Hi[7], Hi[2], Hi[5], Hi[8]].map((x) => x * s)));
      gl.uniform4f(uni.pr, me.card[0], me.card[1], me.card[2], me.card[3]);
      gl.uniform3f(uni.ho, me.card[4], 1 - 0.55 * (1 - easeOut(seg(t, TL.tilt0, TL.qland))), 1);
    } else gl.uniform3f(uni.ho, 0, 0, 0);
    if (desk && me.card) { gl.uniform4f(uni.card, me.card[0], me.card[1], me.card[2], me.card[3]); gl.uniform3f(uni.dk, easeOut(seg(t, TL.tilt0, TL.qland - 0.05)), me.card[4], 1); }
    else gl.uniform3f(uni.dk, 0, 0, 0);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, v); } catch (e) { return false; }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return true;
  }
  /** 舞台（霧面底＋畫布的外框）與 SKIP */
  function stageAt(t) {
    let e = 1;
    if (desk) {
      e = easeOut(seg(t, TL.press, TL.press + TL.open));
      const r = [card0.left, card0.top, card0.right, card0.bottom].map((a, k) => a + (ST[k] - a) * e), rad = rad0 + (22 - rad0) * e;
      stageEl.style.clipPath = `inset(${r[1].toFixed(2)}px ${(W - r[2]).toFixed(2)}px ${(H - r[3]).toFixed(2)}px ${r[0].toFixed(2)}px round ${rad.toFixed(2)}px)`;
      stageEl.style.opacity = e.toFixed(3);
    } else bg.style.opacity = easeOut(seg(t, TL.frost0, TL.frost1)).toFixed(3);
    const off = t > TL.opaque + 0.05;                          /* 疊層已不透明：撤掉霧面底（落地時窗口後面是活的頁面） */
    if (off !== me.bgOff) { me.bgOff = off; bg.style.display = off ? 'none' : ''; }
    skip.style.opacity = ((desk ? e : sm(seg(t, 0.05, 0.3))) * (1 - sm(seg(t, TL.qland - 0.4, TL.qland - 0.15)))).toFixed(3);
  }
  function frame(t) {
    if (me.done) return;
    t = cl(t, 0, DUR);
    me.t = t;
    if (!me.swapped && t >= TL.swap) swap();
    const M = me.swapped && t < TL.qland ? pageH(t, vk, W, H) : null;
    pose(t, M);
    stageAt(t);
    if (!draw(t, M)) { finish('gl'); return; }
  }
  function teardown() {
    me.done = true; run = null;
    if (me.raf) cancelAnimationFrame(me.raf);
    if (me.vfc && v.cancelVideoFrameCallback) v.cancelVideoFrameCallback(me.vfc);
    clearInterval(me.wd);
    v.removeEventListener('ended', onEnded); cv.removeEventListener('webglcontextlost', onLost);
    removeEventListener('resize', onResize);
    try { v.pause(); } catch (e) { /* 已停止 */ }
    restore();
    try { gl.clear(gl.COLOR_BUFFER_BIT); } catch (e) { /* 已失效 */ }
    el.remove();
    if (D.step) { delete D.seek; delete D.end; }
  }
  function finish(reason) {
    if (me.done) return;
    if (reason !== 'end') hushTrack();            /* 正常播完：音軌的尾音自然收完 */
    teardown();
    if (o.onEnd) o.onEnd(reason);
  }
  const onEnded = () => finish('end');
  const onLost = (e) => { e.preventDefault(); finish('gl'); };
  const onResize = () => finish('resize');
  v.addEventListener('ended', onEnded); cv.addEventListener('webglcontextlost', onLost);
  addEventListener('resize', onResize);
  /** 立即停止並還原；不觸發 onEnd */
  me.stop = () => { if (!me.done) { hushTrack(); teardown(); } };
  /** 略過：頁面立即回到原位，疊層 150ms 淡出，完成後呼叫 cb；不觸發 onEnd */
  me.leave = (cb) => {
    if (me.done || me.leaving) return;
    me.leaving = true;
    if (me.raf) cancelAnimationFrame(me.raf);
    if (me.vfc && v.cancelVideoFrameCallback) v.cancelVideoFrameCallback(me.vfc);
    clearInterval(me.wd); me.raf = me.vfc = 0;
    try { v.pause(); } catch (e) { /* 已停止 */ }
    hushTrack();
    restore();
    el.style.pointerEvents = 'none';
    const end = () => { if (me.done) return; teardown(); if (cb) cb(); };
    try {
      const a = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, easing: 'cubic-bezier(0.55,0,1,0.45)', fill: 'forwards' });
      a.finished.then(end, end);
      setTimeout(end, 350);
    } catch (e) { end(); }
  };
  me.swappedNow = () => me.swapped;

  /* 逐格模式（自動化錄製用）：不播放，由外部 seek */
  if (D.step) {
    try { v.pause(); } catch (e) { /* 尚未播放 */ }
    let chain = Promise.resolve();
    const seekTo = (tv) => new Promise((res) => {
      if (Math.abs(v.currentTime - tv) < 1e-4 && !v.seeking && v.readyState >= 2) { res(); return; }
      v.addEventListener('seeked', () => res(), { once: true });
      v.currentTime = tv;
    });
    const raf = () => new Promise((res) => requestAnimationFrame(() => res()));
    D.seek = (t) => (chain = chain.then(async () => {
      const tv = Math.min(DUR - 0.01, t + 0.4 / FPS);
      do { await seekTo(tv); } while (v.seeking || Math.abs(v.currentTime - tv) > 1e-3);
      await raf(); frame(t); await raf(); frame(t); await raf();
      return me.t;
    }));
    D.end = () => finish('end');
    D.seek(0);
    return me;
  }

  /* 一般播放：影片時鐘驅動；第一格出現時起播音軌 */
  const tick = (t) => {
    if (me.done) return;
    const nowMs = performance.now(), buf = tracks.get(vk);
    if (t !== me.lastT) { me.lastT = t; me.lastAdv = nowMs; me.n++; }
    if (!me.trk && buf && t < DUR - 0.3 && !v.paused) { me.trk = playTrack(buf, t); me.resync = nowMs; }
    else if (me.trk && nowMs - me.resync > 1000) {
      me.resync = nowMs;
      if (Math.abs(me.trk.pos() - v.currentTime) > 0.09) me.trk = playTrack(buf, v.currentTime);
    }
    frame(t);
    if (t >= DUR - 0.5 / FPS || (me.endT && t >= me.endT)) finish('end');
  };
  const loop = () => {
    if (me.done || me.leaving) return;
    if (v.requestVideoFrameCallback) me.vfc = v.requestVideoFrameCallback((_, md) => { tick(md.mediaTime); loop(); });
    else me.raf = requestAnimationFrame(() => { tick(v.currentTime); loop(); });
  };
  try { v.currentTime = 0; } catch (e) { /* 尚未可定位 */ }
  me.t0 = performance.now(); me.lastAdv = me.t0;
  stageAt(0);
  let pr;
  try { pr = v.play(); } catch (e) { teardown(); return null; }
  if (pr && pr.catch) pr.catch(() => finish('play'));
  loop();
  /* 看門狗：影片卡住超過 0.9 秒，或前 2 秒出格不到一半 → 收尾，由 quiz.js 決定改播倒數或直接進第 1 題 */
  if (!D.nowd) {
    me.wd = setInterval(() => {
      if (me.done || me.leaving) return;
      const nowMs = performance.now();
      if (nowMs - me.lastAdv > 900) { finish('stall'); return; }
      if (!me.chk && nowMs - me.t0 > 2000) { me.chk = true; if (me.n < 26) finish('slow'); }
    }, 150);
  }
  return me;
}
