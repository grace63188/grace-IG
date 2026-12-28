/* 開場 v6：金色光束 → 通行證飛入 → Logo 雷射雕刻 → 撕開 → Logo 升起 → 鏡頭穿過 Logo 開口 → 金鷹盤旋（慢動作掠過）→ 落在版頭 Logo
   架構：預先算好的影片（顏色＋透明度並排在同一個 H.264 畫面）以 WebGL 疊在「真正的首頁」之上；
        首頁本身（.page）依同一條時間軸做縮放／位移／模糊，所以鏡頭穿過開口後看到的、金鷹最後落上的，都是活的頁面與真正的版頭 Logo
   - 影片：assets/intro/intro-phone.mp4（直式，左半顏色、右半透明度）／intro-desk.mp4（橫式，上半顏色、下半透明度）；依視窗長寬比擇一
     顏色為「已乘透明度」：透明度 0 而有顏色的地方＝加亮（金粉、光暈），透明度 1＝完全遮住首頁
   - 對位：飛行前段以視窗置中；落地段改以真正的版頭 Logo 為基準（影片內的金色 Logo 逐格對到 .mast .logo 的實際位置與寬度），任何寬度都落在同一點
   - 時間：以影片的 mediaTime 為唯一時鐘（requestVideoFrameCallback；不支援時用 rAF＋currentTime）；首頁與疊層同一格更新
   - 聲音：成品音軌 assets/intro/intro-*.m4a，第一格出現時自同一時間點起播（sound.js playTrack），每秒校正一次漂移
   - 載入：只在要播放開場時由 intro.js 動態匯入本模組；影片以 fetch 整檔下載成 Blob（不擋頁面），未就緒時 intro.js 改播舊版開場
   - 退場：播完、SKIP、卡住或太慢（看門狗）都回到同一個收尾——還原 .page 的所有 inline 樣式，首頁即是原樣
   - 測試：window.__intro6 = { force, step, nowd } 僅供自動化使用（force：忽略慢速裝置判斷；step：不自動播放，以 seek(t) 逐格推進；nowd：關閉看門狗） */
import { $, $$ } from './core.js?v=20261228a';
import { decodeTrack, playTrack, hushTrack, isMuted } from './sound.js?v=20261228a';

const VER = '20261228a';
export const FPS = 30, NF = 239, DUR = NF / FPS;
/* 分鏡（秒）：與影片逐格一致 */
export const TL = { tear: 2.92, tp: 4.33, sl0: 4.84, sl1: 5.26, land: 6.95, swap: 7.41 };
const V3TP = 4.02;
const rt = (x) => TL.tear + ((x - TL.tear) * (TL.tp - TL.tear)) / (V3TP - TL.tear);
export const PAGE_ON = rt(3.45);                 /* 首頁開始從 Logo 開口透出 */
const GLUE0 = 5.5, GLUE1 = 6.25;                 /* 疊層基準：視窗置中 → 版頭 Logo */
/* 影片的參考畫面（CSS px）：畫面尺寸、版頭 Logo 中心與寬度、透視參數 */
export const REF = {
  phone: { W: 390, H: 844, slot: [90, 68.3125], slotw: 112, x0: 0.62, Zm: 1.7, st: 0.03, safe: [0.94, 0.70], color: [0, 0, 0.5, 1], alpha: [0.5, 0, 0.5, 1], tex: [1560, 1688] },
  desk: { W: 1440, H: 900, slot: [186, 214.73], slotw: 128, x0: 0.30, Zm: 1.7, st: 0.025, safe: [0.84, 0.62], color: [0, 0, 1, 0.5], alpha: [0, 0.5, 1, 0.5], tex: [1440, 1800] },
};
/* 慢動作推近的錨點（金鷹中心，參考畫面 CSS px）：第 141～171 格 */
const EC0 = 141;
const EC = {
  phone: [[195.0,5.1],[195.0,45.0],[195.0,68.6],[195.0,86.7],[195.0,100.7],[195.0,111.8],[194.7,120.9],[194.1,128.6],[193.4,135.2],[192.5,141.2],[191.7,147.1],[191.0,153.2],[190.4,159.1],[189.9,164.7],[189.4,170.2],[188.8,175.6],[188.0,181.1],[187.0,186.9],[185.0,193.7],[182.3,200.9],[179.0,207.1],[175.5,211.0],[171.7,213.3],[167.3,215.3],[162.4,217.0],[157.5,218.3],[152.7,219.1],[148.2,219.4],[143.9,218.7],[140.8,217.0],[137.5,214.3]],
  desk: [[720.0,-0.5],[720.0,49.5],[720.0,77.4],[720.0,98.6],[720.0,115.0],[720.0,128.6],[719.0,140.2],[716.8,150.2],[714.0,159.0],[710.8,166.9],[707.7,174.3],[705.1,181.4],[703.0,188.1],[701.2,194.1],[699.2,199.9],[697.0,205.5],[694.1,211.2],[690.3,217.3],[683.2,223.9],[672.9,230.6],[660.8,237.2],[648.0,243.0],[634.0,248.4],[617.6,253.8],[599.8,258.8],[581.5,263.4],[563.7,267.2],[547.2,270.0],[532.7,272.2],[519.5,274.3],[506.7,276.2]],
};
/* 隨鏡頭各自浮起、再貼回票面的元素（依版面） */
const ITEMS = {
  phone: ['.mast .mast-h', '.mast .ps-name', '#g-near', '#k-live', '.ps-perf', '#g-acad', '[aria-labelledby="g-acad"] .ps-rows > *', '#g-quiz', '[aria-labelledby="g-quiz"] .ps-rows > *'],
  desk: ['.mast .mast-h', '.mast .ps-name', '#g-near', '#k-live', '#g-acad', '[aria-labelledby="g-acad"] .ps-rows > *', '#g-quiz', '[aria-labelledby="g-quiz"] .ps-rows > *', '#free > *', '.bp-code > *', '.ps-svc', '.ps-set'],
};

/* ---------- 曲線 ---------- */
const cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const sm = (u) => u * u * (3 - 2 * u);
const lerp = (a, b, u) => a + (b - a) * u;

/** 首頁到鏡頭的距離（1＝原尺寸）：穿過開口前等速逼近，之後以阻尼彈簧落定 */
export function hdist(t, x0) {
  const v0 = -3, w = 7.5, z = 0.75;
  if (t <= TL.tp) return 1 + x0 - v0 * (TL.tp - t);
  const u = t - TL.tp, wd = w * Math.sqrt(1 - z * z);
  return 1 + Math.exp(-z * w * u) * (x0 * Math.cos(wd * u) + ((v0 + z * w * x0) / wd) * Math.sin(wd * u));
}
/** 落地時鏡頭朝版頭推近：倍率 */
export function lzoomZ(t, Zm) {
  const z0 = TL.land - 0.8, z1 = TL.land + 0.08;       /* 推到最近後隨即緩緩拉回（0.8 秒），結尾留 4 格靜止 */
  return 1 + (Zm - 1) * (sm(cl((t - z0) / (TL.land + 0.1 - z0))) * (1 - sm(cl((t - z1) / 0.8))));
}
/** 推近的固定點：讓版頭 Logo 在最大倍率時移到 tgt */
export function lzoomA(G) {
  const { W, H, slot, Zm } = G, C = [W / 2, H / 2];
  const tgt = G.kind === 'desk'
    ? [slot[0] + 0.14 * (C[0] - slot[0]), slot[1] + 0.14 * (C[1] - slot[1])]
    : [slot[0] + 0.33 * (C[0] - slot[0]), Math.min(Zm * slot[1] - 10, slot[1] + 0.33 * (C[1] - slot[1]))];
  return [(tgt[0] - Zm * slot[0]) / (1 - Zm), (tgt[1] - Zm * slot[1]) / (1 - Zm)];
}
/** 首頁上一點 p（靜止時的視窗座標）在 t 時的畫面位置＝a·p＋b */
export function homeAff(t, G) {
  const sc = 1 / hdist(t, G.x0), z = lzoomZ(t, G.Zm), A = G.A;
  return { a: sc * z, bx: A[0] + ((G.W / 2) * (1 - sc) - A[0]) * z, by: A[1] + ((G.H / 2) * (1 - sc) - A[1]) * z, sc };
}
/** 版頭 Logo 在 t 時的中心與寬度 */
export function header(t, G) {
  const h = homeAff(t, G);
  return { x: h.a * G.slot[0] + h.bx, y: h.a * G.slot[1] + h.by, w: G.slotw * h.a };
}
/** 慢動作段的輕推（倍率） */
export const pushIn = (t) => 1 + 0.045 * sm(cl((t - (TL.sl0 - 0.1)) / 0.2)) * (1 - sm(cl((t - (TL.sl1 - 0.02)) / 0.4)));
/** 參考畫面的幾何（影片本身的鏡頭） */
function refGeo(kind) {
  const R = REF[kind], G = { kind, W: R.W, H: R.H, slot: R.slot, slotw: R.slotw, x0: R.x0, Zm: R.Zm };
  G.A = lzoomA(G);
  return G;
}
/** 視窗置中時影片的縮放：蓋滿視窗，但不裁到通行證（安全框）；參考畫面上恰為 1 */
export function fitScale(kind, w, h) {
  const R = REF[kind];
  return Math.min(Math.max(w / R.W, h / R.H), w / (R.W * R.safe[0]), h / (R.H * R.safe[1]));
}
/** 影片（參考畫面 CSS px）→ 視窗：screen = s·v + o */
export function overlayMap(t, kind, w, h, G, GR) {
  const R = REF[kind], k = fitScale(kind, w, h);
  const o0 = [w / 2 - (k * R.W) / 2, h / 2 - (k * R.H) / 2];
  const g = sm(cl((t - GLUE0) / (GLUE1 - GLUE0)));
  if (g <= 0) return { s: k, ox: o0[0], oy: o0[1] };
  const hv = header(t, GR), hr = header(t, G), s1 = hr.w / hv.w;
  const s = Math.exp(lerp(Math.log(k), Math.log(s1), g));
  return { s, ox: lerp(o0[0], hr.x - s1 * hv.x, g), oy: lerp(o0[1], hr.y - s1 * hv.y, g) };
}
export const pickKind = (w, h) => (w / h < 0.8 ? 'phone' : 'desk');

/* ---------- 支援與載入 ---------- */
const dbg = () => { try { return window.__intro6 || {}; } catch (e) { return {}; } };
let S = null;                                    /* { kind, video, url, buf, cv, gl, uni, ok } */
let ctl = null;

function glInit(cv) {
  const gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: !!dbg().step, powerPreference: 'high-performance' });
  if (!gl) return null;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
  const vs = sh(gl.VERTEX_SHADER, 'attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}');
  const fs = sh(gl.FRAGMENT_SHADER, `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D u;uniform vec4 m;uniform vec4 cr;uniform vec4 ar;uniform vec2 px;uniform vec3 g;varying vec2 v;
float hs(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
void main(){
  vec2 q=clamp(v*m.xy+m.zw,px,1.-px);
  vec3 c=texture2D(u,cr.xy+q*cr.zw).rgb;
  float a=clamp((texture2D(u,ar.xy+q*ar.zw).g-.02)/.96,0.,1.);
  float n=(hs(gl_FragCoord.xy+g.y)+hs(gl_FragCoord.yx*1.37+g.y+11.7)-1.)*g.x;
  c+=n;float d=max(0.,-min(c.r,min(c.g,c.b)));
  gl_FragColor=vec4(max(c,0.),min(1.,a+d))*g.z;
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
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
  gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.clearColor(0, 0, 0, 0);
  const U = (n) => gl.getUniformLocation(pr, n);
  return { gl, uni: { m: U('m'), cr: U('cr'), ar: U('ar'), px: U('px'), g: U('g') } };
}

/** 這台裝置適不適合播 v6：WebGL、H.264、不是慢速裝置、沒有開省流量 */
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

/** 下載並備妥（影片、音軌、WebGL）；回傳是否可以播放。重複呼叫共用同一份 */
let pending = null;
export function prepare() {
  if (S && S.ok) return Promise.resolve(true);
  if (pending) return pending;
  pending = (async () => {
    if (!supported()) return false;
    const box = $('#intro');
    if (!box) return false;
    const kind = pickKind(document.documentElement.clientWidth || innerWidth, innerHeight);
    ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const sig = ctl ? { signal: ctl.signal } : {};
    const st = { kind, ok: false };
    /* 音軌：靜音時不下載；失敗只是沒有聲音 */
    const audio = isMuted() ? Promise.resolve(null)
      : fetch(`assets/intro/intro-${kind}.m4a?v=${VER}`, sig).then((r) => (r.ok ? r.arrayBuffer() : null)).then(decodeTrack).catch(() => null);
    const r = await fetch(`assets/intro/intro-${kind}.mp4?v=${VER}`, sig);
    if (!r.ok) return false;
    const blob = await r.blob();
    const v = document.createElement('video');
    v.muted = true; v.defaultMuted = true; v.playsInline = true; v.preload = 'auto'; v.loop = false;
    v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', ''); v.setAttribute('aria-hidden', 'true');
    v.disablePictureInPicture = true; v.className = 'intro-vid';
    st.url = URL.createObjectURL(blob);
    const loaded = once(v, ['loadeddata', 'canplay', 'error'], 5000);
    v.src = st.url; box.appendChild(v);
    try { v.load(); } catch (e) { /* 部分瀏覽器不需要 */ }
    if (!(await loaded) && !(v.readyState >= 1 && !v.error)) { v.remove(); URL.revokeObjectURL(st.url); return false; }
    const cv = document.createElement('canvas');
    cv.className = 'intro-cv'; cv.setAttribute('aria-hidden', 'true');
    const g = glInit(cv);
    if (!g) { v.remove(); URL.revokeObjectURL(st.url); return false; }
    box.insertBefore(cv, $('#intro-skip', box));
    st.video = v; st.cv = cv; st.gl = g.gl; st.uni = g.uni;
    st.buf = await Promise.race([audio, new Promise((res) => setTimeout(() => res(null), 4000))]);
    audio.then((b) => { if (b) st.buf = b; });
    st.ok = true; S = st;
    return true;
  })().catch(() => false).then((ok) => { pending = null; return ok; });
  return pending;
}
/** 放棄尚未完成的下載（使用者略過） */
export function cancel() { try { if (ctl && pending) ctl.abort(); } catch (e) { /* 已完成 */ } }
export const isReady = () => !!(S && S.ok);

/* ---------- 播放 ---------- */
let run = null;
/** 是否正在播放 */
export const playing = () => !!run;

/** 開始播放。o：{ onEnd(reason) }；回傳 false 表示無法開始（由呼叫端改播舊版） */
export function play(o = {}) {
  if (!S || !S.ok || run) return false;
  const root = document.documentElement, page = $('.page'), logo = $('.mast .logo'), body = document.body;
  if (!page || !logo) return false;
  const { video: v, cv, gl, uni, kind } = S, R = REF[kind], D = dbg();
  const VB = $('#intro').getBoundingClientRect();
  const W = VB.width || root.clientWidth || innerWidth, H = VB.height || innerHeight;   /* 開場層＝視窗（不含捲軸） */
  const L = logo.getBoundingClientRect(), P = page.getBoundingClientRect(), B = body.getBoundingClientRect();
  if (!(L.width > 8)) return false;
  /* 首頁鏡頭：參數沿用影片的版本，尺寸與 Logo 位置用實際量到的 */
  const G = { kind, W, H, slot: [L.left + L.width / 2, L.top + L.height / 2], slotw: L.width, x0: R.x0, Zm: R.Zm };
  G.A = lzoomA(G);
  const GR = refGeo(kind);
  const layout = W >= 768 ? 'desk' : 'phone';
  const items = [];
  ITEMS[layout].forEach((sel) => $$(sel).forEach((n) => {
    const r = n.getBoundingClientRect();
    if (r.width < 4 || r.height < 4 || r.top > H || r.bottom < 0 || getComputedStyle(n).display === 'none') return;
    items.push({ n, x: r.left, y: r.top, k: items.length, css: n.style.cssText });
  }));
  const head = items.length && items[0].n.matches('.mast-h') ? items[0].n : $('.mast .mast-h');
  const headCss = head ? head.style.cssText : '';

  /* 底板（複製 body 的背景，跟著首頁一起縮放）與邊緣羽化（遠景時頁面邊緣融入黑色） */
  const bs = getComputedStyle(body), plate = document.createElement('i'), feather = document.createElement('i');
  plate.className = 'intro6-plate'; feather.className = 'intro6-feather';
  ['backgroundImage', 'backgroundColor', 'backgroundSize', 'backgroundPosition', 'backgroundRepeat', 'backgroundOrigin', 'backgroundClip'].forEach((k) => { plate.style[k] = bs[k]; });
  plate.style.cssText += `;left:${(B.left - P.left).toFixed(2)}px;top:${(B.top - P.top).toFixed(2)}px;width:${B.width.toFixed(2)}px;height:${B.height.toFixed(2)}px`;
  feather.style.cssText = `left:${(-P.left).toFixed(2)}px;top:${(-P.top).toFixed(2)}px;width:${W}px;height:${H}px`;
  const pageCss = page.style.cssText;
  /* 放大的首頁不可撐開版面（手機瀏覽器會因此把整頁縮小）：播放期間由 body 裁掉溢出；html 明確指定 overflow，捲軸有無維持原狀 */
  const ovf = [root.style.overflowX, root.style.overflowY, body.style.overflow];
  root.style.overflowX = 'hidden'; root.style.overflowY = innerWidth - root.clientWidth > 0 ? 'scroll' : 'hidden';
  body.style.overflow = 'hidden'; body.style.overflow = 'clip';
  page.appendChild(plate); page.appendChild(feather);
  page.style.transformOrigin = '0 0';
  page.style.willChange = 'transform,filter';
  /* 只留第一屏（遠景時不露出下方內容）；左右與上方多留 15%，浮起的入口列可以超出票面 */
  const mx = 0.15 * W;
  page.style.clipPath = `inset(${(-P.top - mx).toFixed(2)}px ${(P.right - W - mx).toFixed(2)}px ${(P.bottom - H).toFixed(2)}px ${(-P.left - mx).toFixed(2)}px)`;
  items.forEach((it) => { it.n.style.transition = 'none'; it.n.style.transformOrigin = '0 0'; });
  if (head) { head.style.transition = 'none'; head.style.opacity = '0'; }

  /* 畫布：裝置像素（最多 2 倍） */
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  gl.viewport(0, 0, cv.width, cv.height);
  gl.uniform4fv(uni.cr, R.color); gl.uniform4fv(uni.ar, R.alpha);
  gl.uniform2f(uni.px, 0.75 / R.tex[0] / R.color[2], 0.75 / R.tex[1] / R.color[3]);

  /* 準備時是靜音、之後才打開音效：這時才下載音軌，備妥後自當下的時間點接上 */
  if (!S.buf && !S.lateAudio && !isMuted() && !D.step) {
    S.lateAudio = true;
    fetch(`assets/intro/intro-${kind}.m4a?v=${VER}`).then((r) => (r.ok ? r.arrayBuffer() : null)).then(decodeTrack).then((b) => { if (b) S.buf = b; }).catch(() => {});
  }
  root.classList.add('intro-v6');
  const me = { t: -1, f: -1, done: false, raf: 0, vfc: 0, trk: null, shown: false, onPage: false, onHome: false, t0: 0, n: 0, lastAdv: 0, lastT: -1, resync: 0 };
  run = me;

  function draw(t) {
    const M = overlayMap(t, kind, W, H, G, GR), gv = 1 - sm(cl((t - TL.tp - 0.15) / 0.6));
    gl.uniform4f(uni.m, W / (M.s * R.W), H / (M.s * R.H), -M.ox / (M.s * R.W), -M.oy / (M.s * R.H));
    gl.uniform3f(uni.g, 0.0245 * gv, (Math.round(t * FPS) * 17.13) % 289, 1);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, v); } catch (e) { return false; }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return true;
  }
  function pose(t) {
    if (t < PAGE_ON - 0.04) { if (me.onPage) { me.onPage = false; root.classList.remove('intro-v6-page'); } return; }
    if (!me.onPage) { me.onPage = true; root.classList.add('intro-v6-page'); }
    const h = homeAff(t, G), zf = pushIn(t);
    let a = h.a, bx = h.bx, by = h.by;
    if (zf > 1.0005) {
      const M = overlayMap(t, kind, W, H, G, GR), e = EC[kind][cl(Math.round(t * FPS) - EC0, 0, EC[kind].length - 1)];
      const ex = M.s * e[0] + M.ox, ey = M.s * e[1] + M.oy;
      a *= zf; bx = zf * (bx - ex) + ex; by = zf * (by - ey) + ey;
    }
    page.style.transform = `translate(${(bx + (a - 1) * P.left).toFixed(3)}px,${(by + (a - 1) * P.top).toFixed(3)}px) scale(${a.toFixed(5)})`;
    /* 景深：穿過開口前首頁在焦外，穿過後 0.2 秒內對焦；高速逼近時再多一點動態模糊 */
    let sig = t <= TL.tp ? 2.6 : 2.6 * Math.exp(-(t - TL.tp) / 0.09);
    if (t < TL.tp + 0.6) { const s1 = 1 / hdist(t + 1 / FPS, G.x0); sig += 40 * Math.min(0.1, (Math.abs(s1 - h.sc) / h.sc) * 0.6); }
    page.style.filter = sig > 0.3 ? `blur(${(sig / a).toFixed(2)}px)` : '';
    feather.style.opacity = cl((1 - h.a) / 0.06).toFixed(3);
    const hd = 1 / h.sc, cx = W / 2, cy = H / 2;
    for (const it of items) {
      const st = TL.tp - 0.1 + it.k * R.st, e = 0.25 * Math.pow(1 - cl((t - st) / 0.6), 3);
      if (e < 0.0004) { if (it.on) { it.on = false; it.n.style.transform = ''; } continue; }
      const r = hd / (hd - e);
      it.on = true;
      it.n.style.transform = `translate(${((1 - r) * (cx - it.x)).toFixed(3)}px,${((1 - r) * (cy - it.y)).toFixed(3)}px) scale(${r.toFixed(5)})`;
    }
    if (head) head.style.opacity = sm(cl((t - TL.swap) / 0.3)).toFixed(3);
    const home = t > TL.tp && h.a > 0.9;                         /* 首頁已蓋到右上角：SKIP 轉深色 */
    if (home !== me.onHome) { me.onHome = home; root.classList.toggle('intro-v6-home', home); }
  }
  function frame(t) {
    if (me.done) return;
    t = cl(t, 0, DUR);
    me.t = t;
    if (!draw(t)) { finish('gl'); return; }
    pose(t);
    if (!me.shown && t >= 0.3) { me.shown = true; root.classList.add('intro-v6-on'); if (o.onShow) o.onShow(); }   /* 畫布已淡入蓋滿：撤掉待機畫面 */
  }
  function teardown() {
    me.done = true; run = null;
    if (me.raf) cancelAnimationFrame(me.raf);
    if (me.vfc && v.cancelVideoFrameCallback) v.cancelVideoFrameCallback(me.vfc);
    clearInterval(me.wd);
    v.removeEventListener('ended', onEnded); cv.removeEventListener('webglcontextlost', onLost);
    removeEventListener('resize', onResize);
    try { v.pause(); } catch (e) { /* 已停止 */ }
    hushTrack();
    plate.remove(); feather.remove();
    page.style.cssText = pageCss;
    root.style.overflowX = ovf[0]; root.style.overflowY = ovf[1]; body.style.overflow = ovf[2];
    items.forEach((it) => { it.n.style.cssText = it.css; });
    if (head) head.style.cssText = headCss;
    root.classList.remove('intro-v6', 'intro-v6-on', 'intro-v6-page', 'intro-v6-home');
    try { gl.clear(gl.COLOR_BUFFER_BIT); } catch (e) { /* 已失效 */ }
    if (D.step) { delete D.seek; delete D.end; }
  }
  function finish(reason) {
    if (me.done) return;
    teardown();
    if (o.onEnd) o.onEnd(reason);
  }
  const onEnded = () => finish('end');
  const onLost = (e) => { e.preventDefault(); finish('gl'); };
  const onResize = () => finish('resize');
  v.addEventListener('ended', onEnded); cv.addEventListener('webglcontextlost', onLost);
  addEventListener('resize', onResize);
  me.stop = () => { if (!me.done) teardown(); };
  /* SKIP：200ms 交叉淡化到活的首頁——疊層淡出，首頁同時由目前的鏡頭位置回到原位；結束後才還原樣式 */
  me.leave = (cb) => {
    if (me.done || me.leaving) return;
    me.leaving = true;
    if (me.raf) cancelAnimationFrame(me.raf);
    if (me.vfc && v.cancelVideoFrameCallback) v.cancelVideoFrameCallback(me.vfc);
    clearInterval(me.wd); me.raf = me.vfc = 0;
    try { v.pause(); } catch (e) { /* 已停止 */ }
    hushTrack();
    const end = () => { if (me.done) return; teardown(); if (cb) cb(); };
    const EASE = 'cubic-bezier(0.23, 1, 0.32, 1)', from = page.style.transform || 'translate(0px,0px) scale(1)', blur = page.style.filter || 'blur(0px)';
    items.forEach((it) => { it.n.style.transform = ''; });
    if (head) head.style.opacity = '1';
    root.classList.add('intro-v6-on', 'intro-v6-page');
    if (o.onShow && !me.shown) { me.shown = true; o.onShow(); }
    if (!me.onPage) { page.style.transform = 'translate(0px,0px) scale(1)'; page.style.filter = ''; }
    feather.style.opacity = '0';
    try {
      const a = cv.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: EASE, fill: 'forwards' });
      if (me.onPage) page.animate([{ transform: from, filter: blur }, { transform: 'translate(0px,0px) scale(1)', filter: 'blur(0px)' }], { duration: 200, easing: EASE, fill: 'forwards' });
      a.finished.then(() => { end(); a.cancel(); page.getAnimations().forEach((x) => x.cancel()); }, end);
      setTimeout(end, 400);
    } catch (e) { end(); }
  };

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
      const tv = Math.min(DUR - 0.01, t + 0.4 / FPS);            /* 落在該格中間，避免捨入到前一格 */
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
    const nowMs = performance.now();
    if (t !== me.lastT) { me.lastT = t; me.lastAdv = nowMs; me.n++; }
    if (!me.trk && S.buf && t < DUR - 0.3 && !v.paused) { me.trk = playTrack(S.buf, t); me.resync = nowMs; }
    else if (me.trk && nowMs - me.resync > 1000) {
      me.resync = nowMs;
      if (Math.abs(me.trk.pos() - v.currentTime) > 0.09) me.trk = playTrack(S.buf, v.currentTime);
    }
    frame(t);
    if (t >= DUR - 0.5 / FPS) finish('end');
  };
  const loop = () => {
    if (me.done) return;
    if (v.requestVideoFrameCallback) me.vfc = v.requestVideoFrameCallback((_, md) => { tick(md.mediaTime); loop(); });
    else me.raf = requestAnimationFrame(() => { tick(v.currentTime); loop(); });
  };
  try { v.currentTime = 0; } catch (e) { /* 尚未可定位 */ }
  me.t0 = performance.now(); me.lastAdv = me.t0;
  let pr;
  try { pr = v.play(); } catch (e) { teardown(); return false; }
  if (pr && pr.catch) pr.catch(() => finish('play'));
  loop();
  /* 看門狗：影片卡住超過 0.9 秒，或前 2 秒出格不到一半 → 直接收尾，露出首頁 */
  if (!D.nowd) {
    me.wd = setInterval(() => {
      if (me.done) return;
      const nowMs = performance.now();
      if (nowMs - me.lastAdv > 900) { finish('stall'); return; }
      if (!me.chk && nowMs - me.t0 > 2000) { me.chk = true; if (me.n < 26) finish('slow'); }
    }, 150);
  }
  return me;
}
/** 立即停止並還原；不觸發 onEnd */
export function stop() { if (run) run.stop(); }
/** SKIP：200ms 交叉淡化到首頁，完成後呼叫 cb；不觸發 onEnd */
export function leave(cb) { if (run) run.leave(cb); else if (cb) cb(); }
