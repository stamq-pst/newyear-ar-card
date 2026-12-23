// การ์ดรุ่นที่ 3: ภาพการ์ดสลายเป็นประกาย แล้วชิ้นกระดาษวางราบลงบนหน้าการ์ดทีละชิ้น เด็กหล่นลงกองยีนส์เป็นอย่างสุดท้ายพร้อมเพลง
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { BEATS } from './beats.js';

const CW = 2172, CH = 2896;            // ขนาดภาพต้นฉบับ (พิกเซล)
export const CARD_H = CH / CW;         // การ์ดกว้าง 1 หน่วย สูง 1.333
const S = CONFIG.stageScale;
const TILT = CONFIG.standAngle * Math.PI / 180;
export const FLAT = CONFIG.standAngle === 0;   // ฉากวางราบบนหน้าการ์ด
const HINGE_Y = FLAT ? -CARD_H * S / 2 : -CARD_H / 2 + 0.6;   // ขอบล่างของฉาก
const P = S / CW;                      // 1 พิกเซลภาพ = กี่หน่วยในฉาก
const sx = (px) => (px - CW / 2) * P;
const sy = (py) => (CH - py) * P;

const deg = (d) => d * Math.PI / 180;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
const easeInQuad = (t) => t * t;
const easeOutBack = (t, s = 1.70158) => 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2);
function easeOutBounce(t) {
  const n1 = 7.5625, d1 = 2.75;
  if (t < 1 / d1) return n1 * t * t;
  if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75;
  if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375;
  return n1 * (t -= 2.625 / d1) * t + 0.984375;
}
const dampedSwing = (dt, amp, freq, decay) => dt < 0 ? 0 : amp * Math.exp(-decay * dt) * Math.sin(2 * Math.PI * freq * dt);
const smoothNoise = (t, s) => 0.5 * Math.sin(t * 7.1 + s) + 0.3 * Math.sin(t * 13.7 + s * 2.3) + 0.2 * Math.sin(t * 23.3 + s * 0.7);

// ---------- ลำดับเวลา (วินาทีนับจากกล้องเจอการ์ด) ----------
export const TIMES = {
  dissolveDur: 2.5,     // ภาพการ์ดสลายเป็นประกาย 2.5 วิ
  lightOn: 5.52,        // ไฟโคมเปิด (ก่อนเด็กมา)
  boyAt: 7.45,          // เด็กเริ่มหล่น เป็นอย่างสุดท้าย
  boyLand: 8.2,         // เด็กแตะกองยีนส์ = เพลงเริ่ม = คำอวยพรขึ้น
  blinkFrom: 8.7,
  greet: 8.2,
};
export const SONG_AT = TIMES.boyLand;

// in: ท่าเข้า, at: วินาทีเริ่ม, dur: ยาว, depth: ห่างจากแผ่นหลังมาข้างหน้า, pivot: จุดหมุน (พิกเซล)
const SPEC = {
  // 1) กองยีนส์หล่นลงมาทีละชั้น
  PL1: { in: 'pile', at: 2.50, dur: 0.5, depth: 0.36 },
  PL2: { in: 'pile', at: 2.95, dur: 0.5, depth: 0.47 },
  PL3: { in: 'pile', at: 3.40, dur: 0.5, depth: 0.56 },
  // 2) เมฆเฟดเข้าจากด้านข้าง
  CL1: { in: 'slideL', at: 3.70, dur: 0.7, depth: 0.18, idle: 'drift' },
  CL2: { in: 'slideR', at: 3.80, dur: 0.7, depth: 0.18, idle: 'drift' },
  CF1: { in: 'slideL', at: 3.92, dur: 0.7, depth: 0.30, idle: 'drift' },
  CF2: { in: 'slideR', at: 4.00, dur: 0.7, depth: 0.30, idle: 'drift' },
  // 3) เด็ก
  B:   { in: 'boy', at: TIMES.boyAt, dur: 0.75, depth: 0.42, pivot: [1097, 2240], idle: 'boy' },
  SK:  { in: 'pop', at: 8.60, dur: 0.7, depth: 0.43, idle: 'breathe' },
  // 4) ดาวและชิ้นอื่น ๆ แบบรุ่นแรก
  LA:  { in: 'swingDrop', at: 4.90, dur: 0.72, depth: 0.00, pivot: [1055, 132] },
  LB:  { in: 'swingDrop', at: 4.90, dur: 0.72, depth: 0.012, pivot: [1055, 132] },
  D3:  { in: 'unfurl', at: 5.09, dur: 0.72, depth: 0.04, pivot: [0, 104], idle: 'cloth' },
  D4:  { in: 'unfurl', at: 5.27, dur: 0.72, depth: 0.04, pivot: [2172, 644], idle: 'cloth' },
  D1:  { in: 'unfurl', at: 5.18, dur: 0.72, depth: 0.07, pivot: [0, 0], idle: 'cloth' },
  D1B: { in: 'unfurl', at: 5.36, dur: 0.72, depth: 0.06, pivot: [433, 0], idle: 'cloth' },
  D2T: { in: 'unfurl', at: 5.45, dur: 0.64, depth: 0.04, pivot: [1594, 0], idle: 'cloth' },
  D2C: { in: 'unfurl', at: 5.36, dur: 0.72, depth: 0.03, pivot: [2172, 0], idle: 'cloth' },
  D2B: { in: 'unfurl', at: 5.54, dur: 0.72, depth: 0.05, pivot: [2003, 100], idle: 'cloth' },
  D2:  { in: 'unfurl', at: 5.63, dur: 0.72, depth: 0.07, pivot: [1821, 0], idle: 'cloth' },
  PK:  { in: 'hang', at: 5.82, dur: 0.96, depth: 0.10, pivot: [219, 236], idle: 'swing' },
  S1:  { in: 'twinkleIn', at: 6.00, dur: 0.64, depth: 0.09, idle: 'twinkle' },
  S2:  { in: 'twinkleIn', at: 6.15, dur: 0.64, depth: 0.13, idle: 'twinkle' },
  S3:  { in: 'twinkleIn', at: 6.29, dur: 0.64, depth: 0.15, idle: 'twinkle' },
  S4:  { in: 'hang', at: 6.19, dur: 0.96, depth: 0.11, pivot: [1690, 330], idle: 'swingSmall' },
  S5:  { in: 'twinkleIn', at: 6.44, dur: 0.64, depth: 0.32, idle: 'twinkle' },
  S6:  { in: 'twinkleIn', at: 6.59, dur: 0.64, depth: 0.32, idle: 'twinkle' },
  CR:  { in: 'pop', at: 8.45, dur: 0.72, depth: 0.42, idle: 'breathe', onBoy: [1260, 825], size: 0.75 },
};
const SKIP = new Set(['W', 'T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'CR']);   // ไม่มีผนัง แถบสี่เหลี่ยม และมงกุฎ

export const SFX_EVENTS = [
  { t: 0.05, name: 'dissolve' },
  { t: 2.80, name: 'cloth' }, { t: 3.25, name: 'cloth' }, { t: 3.70, name: 'cloth' },
  { t: 3.70, name: 'wind' },
  // หลังเพลงเริ่ม ไม่มีเสียงระยิบระยับ เหลือแค่เสียงเด็กลงกับเสียงไฟเปิด
  { t: TIMES.boyLand, name: 'softthud' },
  { t: TIMES.lightOn, name: 'click' },
];

// ---------- โหลดภาพ ----------
export async function loadAssets(base = 'assets/') {
  const manifest = await (await fetch(base + 'layers.json')).json();
  const loader = new THREE.TextureLoader();
  const load = (f) => new Promise((res, rej) => loader.load(base + f, (t) => {
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; res(t);
  }, undefined, rej));
  const tex = {};
  const files = manifest.layers.filter((l) => !SKIP.has(l.code)).map((l) => 'layers/' + l.file)
    .concat(['layers/B_half.webp', 'layers/B_closed.webp', 'layers/shadow.webp', 'layers/sparkle.webp', 'card_front.webp']);
  await Promise.all(files.map(async (f) => { tex[f] = await load(f); }));
  await document.fonts.load('80px "Sriracha"', 'สวัสดีปีใหม่ 2570').catch(() => {});
  return { manifest, tex };
}

const basicMat = (map, extra = {}) => new THREE.MeshBasicMaterial({ map, transparent: true, depthTest: false, depthWrite: false, ...extra });

// ---------- สร้างฉาก ----------
export function buildCard({ manifest, tex }) {
  const root = new THREE.Group();

  // พื้นการ์ดเรียบ โผล่ขึ้นมาเมื่อภาพการ์ดสลาย (ปิดภาพที่พิมพ์ไว้)
  const base = new THREE.Mesh(new THREE.PlaneGeometry(1, CARD_H), basicMat(makeBaseTexture(), { transparent: false }));
  base.position.z = 0.0005; base.renderOrder = 1;
  root.add(base);

  const dissolveMat = makeDissolveMaterial(tex['card_front.webp']);
  const cardImg = new THREE.Mesh(new THREE.PlaneGeometry(1, CARD_H), dissolveMat);
  cardImg.position.z = 0.001; cardImg.renderOrder = 2;
  root.add(cardImg);

  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 0.6), basicMat(tex['layers/shadow.webp'], { opacity: 0 }));
  shadow.position.set(0, HINGE_Y - 0.28, 0.002); shadow.renderOrder = 3;
  root.add(shadow);
  const boyShadow = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.12), basicMat(tex['layers/shadow.webp'], { opacity: 0 }));
  boyShadow.renderOrder = 4;
  root.add(boyShadow);

  const stage = new THREE.Group();
  stage.position.set(0, HINGE_Y, FLAT ? 0.002 : 0);
  stage.rotation.x = TILT;
  root.add(stage);

  const D = CONFIG.depthScale;
  const layers = {};
  for (const l of manifest.layers) {
    if (SKIP.has(l.code)) continue;
    const spec = SPEC[l.code] || { in: 'twinkleIn', at: 7.0, dur: 0.4, depth: 0.1 };
    const pivot = spec.pivot || [l.x + l.w / 2, l.y + l.h / 2];
    const g = new THREE.Group();
    g.position.set(sx(pivot[0]), sy(pivot[1]), (FLAT ? CONFIG.floatBase : 0) + spec.depth * D);   // วางราบ: ลอยเหนือการ์ด ชั้นหน้าสูงกว่า
    const m = new THREE.Mesh(new THREE.PlaneGeometry(l.w * P, l.h * P), basicMat(tex['layers/' + l.file]));
    m.position.set((l.x + l.w / 2 - pivot[0]) * P, -(l.y + l.h / 2 - pivot[1]) * P, 0);
    m.renderOrder = 10 + Math.round(spec.depth * 1000);
    g.add(m);
    stage.add(g);
    layers[l.code] = { ...l, spec, g, m, base: g.position.clone(), phase: (l.z * 1.618) % (Math.PI * 2) };
  }
  const boy = layers.B;
  boy.texOpen = boy.m.material.map; boy.texHalf = tex['layers/B_half.webp']; boy.texClosed = tex['layers/B_closed.webp'];
  // มงกุฎลอยเหนือหัวเด็ก เยื้องขวา โยกไปพร้อมตัวเด็ก
  const cr = layers.CR, B0 = layers.B;
  if (cr && cr.spec.onBoy) {
    const [cx, cy] = cr.spec.onBoy;
    stage.remove(cr.g); B0.g.add(cr.g);
    cr.g.position.set(sx(cx) - sx(1097), sy(cy) - sy(2240), 0.006);
    cr.base = cr.g.position.clone();
    cr.m.position.set(0, 0, 0);
    cr.m.rotation.z = deg(-24);
    cr.m.scale.setScalar(cr.spec.size || 1);
    cr.m.renderOrder = B0.m.renderOrder + 10;
  }

  const glow = new THREE.Mesh(new THREE.PlaneGeometry(S, CARD_H * S), basicMat(makeLightCone(), { opacity: 0 }));
  glow.position.set(0, CARD_H * S / 2, FLAT ? CONFIG.floatBase + 0.004 : 0.02 * D);
  if (FLAT) glow.scale.setScalar(CONFIG.floatGrow);   // ขยายพร้อมโคมไฟ
  glow.renderOrder = 10 + 20;
  stage.add(glow);

  const greet = makeGreeting(tex['layers/sparkle.webp']);
  greet.group.position.set(0, sy(FLAT ? 700 : 650), 0.22 * D);
  greet.baseY = greet.group.position.y;
  stage.add(greet.group);

  const sparks = makeDissolveSparks(tex['layers/sparkle.webp']);
  root.add(sparks.group);

  return { root, stage, base, cardImg, dissolveMat, shadow, boyShadow, layers, glow, greet, sparks };
}

function makeLightCone() {
  const W = 512, H = Math.round(512 * CARD_H);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  c.filter = 'blur(16px)';
  const g = c.createLinearGradient(0, H * 0.14, 0, H * 0.62);
  g.addColorStop(0, 'rgba(255,236,190,0.42)'); g.addColorStop(0.5, 'rgba(255,232,185,0.14)'); g.addColorStop(1, 'rgba(255,240,205,0)');
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(W * 0.22, H * 0.14); c.lineTo(W * 0.78, H * 0.14); c.lineTo(W * 0.92, H * 0.62); c.lineTo(W * 0.08, H * 0.62);
  c.closePath(); c.fill();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// พื้นการ์ดสีกรมท่า มีตะเข็บเย็บแบบยีนส์รอบขอบ
function makeBaseTexture() {
  const W = 512, H = Math.round(512 * CARD_H);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  const g = c.createRadialGradient(W / 2, H * 0.42, 20, W / 2, H / 2, H * 0.75);
  g.addColorStop(0, '#2b4f84'); g.addColorStop(1, '#0d1d38');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 2600; i++) {
    c.fillStyle = `rgba(255,255,255,${Math.random() * 0.035})`;
    c.fillRect(Math.random() * W, Math.random() * H, 1.5, 1.5);
  }
  c.setLineDash([10, 7]); c.lineWidth = 3; c.strokeStyle = 'rgba(214,170,96,0.75)';
  c.strokeRect(16, 16, W - 32, H - 32);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeDissolveMaterial(map) {
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, progress: { value: 0 } },
    transparent: true, depthTest: false, depthWrite: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform sampler2D map; uniform float progress; varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        float a = hash(i), b = hash(i + vec2(1.0, 0.0)), c = hash(i + vec2(0.0, 1.0)), d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }
      void main(){
        vec4 c = texture2D(map, vUv);
        float n = 0.6 * vnoise(vUv * vec2(8.0, 11.0)) + 0.4 * vnoise(vUv * vec2(29.0, 39.0));
        n = n * 0.8 + vUv.y * 0.2;
        float thr = progress * 1.25 - 0.12;
        float e = smoothstep(thr, thr + 0.08, n);
        if (e <= 0.002) discard;
        float glow = (1.0 - e) * step(0.0001, progress);
        vec3 col = mix(c.rgb, vec3(1.0, 0.93, 0.75) * 1.4, glow);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

function dotTexture() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const c = cv.getContext('2d');
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,250,230,1)'); g.addColorStop(0.35, 'rgba(255,235,190,0.6)'); g.addColorStop(1, 'rgba(255,230,180,0)');
  c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
}

function makeDissolveSparks(sparkTex) {
  const group = new THREE.Group();
  const dot = dotTexture();
  const list = [];
  const span = TIMES.dissolveDur;
  for (let i = 0; i < 180; i++) {
    const star = i % 3 === 0;
    const mat = new THREE.SpriteMaterial({ map: star ? sparkTex : dot, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
    const s = new THREE.Sprite(mat);
    s.renderOrder = 900;
    const x = (Math.random() - 0.5) * 0.96, y = (Math.random() - 0.5) * CARD_H * 0.96;
    // ประกายเกิดตามแนวที่ภาพกำลังสลาย (ล่างขึ้นบน) กระจายตลอด 3-4 วิ
    const start = clamp01(0.05 + (y / CARD_H + 0.5) * 0.7 + (Math.random() - 0.5) * 0.25) * span * 0.92;
    list.push({ s, x, y, start, life: 1.4 + Math.random() * 1.0, rise: 0.3 + Math.random() * 0.5,
      dx: (Math.random() - 0.5) * 0.14, size: (star ? 0.05 : 0.03) * (0.6 + Math.random() * 0.8), ph: Math.random() * 6.28 });
    group.add(s);
  }
  return { group, list };
}

// วาดหัวใจสีฟ้า (แทนอีโมจิ 💙 ให้เหมือนกันทุกเครื่อง)
function drawHeart(c, cx, cy, size) {
  c.save();
  c.translate(cx, cy); c.scale(size / 100, size / 100);
  c.beginPath();
  c.moveTo(0, 30);
  c.bezierCurveTo(-55, -5, -45, -60, 0, -32);
  c.bezierCurveTo(45, -60, 55, -5, 0, 30);
  c.closePath();
  const g = c.createLinearGradient(0, -50, 0, 30);
  g.addColorStop(0, '#7cc4ff'); g.addColorStop(1, '#2f7fe0');
  c.shadowColor = 'rgba(6,18,45,0.9)'; c.shadowBlur = 18;
  c.fillStyle = g; c.fill();
  c.shadowBlur = 0;
  c.fillStyle = 'rgba(255,255,255,0.55)';
  c.beginPath(); c.ellipse(-18, -22, 9, 6, -0.6, 0, Math.PI * 2); c.fill();
  c.restore();
}

function makeGreeting(sparkleTex) {
  const W = 2048, lineH = 230, H = lineH * 2 + 120;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  c.textAlign = 'center'; c.textBaseline = 'middle';
  const lines = [CONFIG.greetingLine1, CONFIG.greetingLine2];
  const heartW = CONFIG.blueHeart ? 150 : 0;
  let size = 160;
  c.font = `${size}px "Sriracha", sans-serif`;
  lines.forEach((s, i) => { const w = c.measureText(s).width + (i === 1 ? heartW : 0); if (w > W * 0.92) size = Math.min(size, 160 * W * 0.92 / w); });
  c.font = `${Math.floor(size)}px "Sriracha", sans-serif`;
  lines.forEach((s, i) => {
    const y = 60 + lineH * (i + 0.5);
    const w = c.measureText(s).width;
    const x = W / 2 - (i === 1 ? heartW / 2 : 0);
    c.fillStyle = '#ffffff';
    c.shadowColor = 'rgba(6,18,45,0.95)'; c.shadowBlur = 36; c.fillText(s, x, y);
    c.shadowBlur = 10; c.fillText(s, x, y);
    c.shadowBlur = 0; c.fillText(s, x, y);
    if (i === 1 && CONFIG.blueHeart) drawHeart(c, x + w / 2 + heartW * 0.55, y + 4, size * 0.95);
  });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const planeW = 1.15 * S, planeH = planeW * H / W;
  const group = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(planeW, planeH), basicMat(t, { opacity: 0 }));
  mesh.renderOrder = 800;
  group.add(mesh);
  const sparks = [];
  [[-0.47, 0.06], [-0.41, -0.1], [0.45, 0.09], [0.48, -0.06], [-0.22, 0.17], [0.2, 0.18], [0.02, -0.19], [-0.3, -0.2], [0.33, -0.19]].forEach(([x, y], i) => {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(0.045, 0.045), basicMat(sparkleTex, { opacity: 0, blending: THREE.AdditiveBlending }));
    s.position.set(x * planeW, y * planeH / 0.45, 0.002); s.renderOrder = 801;
    group.add(s); sparks.push({ s, ph: i * 0.77, sz: 0.7 + (i % 3) * 0.25 });
  });
  group.visible = false;
  return { group, mesh, sparks };
}

// จังหวะเพลง: หาว่าอยู่ช่วงจังหวะไหน
function beatPhase(st) {
  if (st === null || st < BEATS[0]) return null;
  let lo = 0, hi = BEATS.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (BEATS[mid] <= st) lo = mid; else hi = mid - 1; }
  const b0 = BEATS[lo], b1 = BEATS[lo + 1] || b0 + 0.418;
  return { i: lo, ph: clamp01((st - b0) / (b1 - b0)) };
}

// ---------- คำนวณท่าตามเวลา ----------
// t = วินาทีนับจากเจอการ์ด, songT = ตำแหน่งในเพลงตามนาฬิกาเสียง (ถ้ามี)
export function applyState(card, t, songT = null) {
  const { cardImg, dissolveMat, shadow, boyShadow, layers, glow, greet, sparks } = card;

  // 1) ภาพการ์ดสลายเป็นประกายลอยขึ้น 3-4 วิ
  const dp = clamp01(t / TIMES.dissolveDur);
  dissolveMat.uniforms.progress.value = dp;
  cardImg.visible = dp < 1;
  for (const p of sparks.list) {
    const lt = t - p.start;
    if (t === 0 || lt <= 0 || lt > p.life) { p.s.visible = false; continue; }
    const q = lt / p.life;
    p.s.visible = true;
    p.s.position.set(p.x + p.dx * q + 0.01 * Math.sin(lt * 5 + p.ph), p.y + 0.05 * q, 0.004 + p.rise * easeOutCubic(q));
    const tw = 0.6 + 0.4 * Math.sin(lt * 18 + p.ph);
    p.s.material.opacity = Math.min(1, q * 8) * (1 - q) * tw;
    p.s.scale.setScalar(p.size * (1 - 0.4 * q) * (0.8 + 0.3 * tw));
  }
  shadow.material.opacity = FLAT ? 0 : 0.5 * clamp01((t - 2.5) / 1.2);

  // ตำแหน่งในเพลง (ใช้โยกตัวตามจังหวะ)
  const st = songT !== null ? songT : (t >= SONG_AT ? t - SONG_AT : null);
  const bp = beatPhase(st);

  // 2) ชิ้นกระดาษ
  for (const code in layers) {
    const L = layers[code], sp = L.spec, g = L.g, m = L.m;
    let dx = 0, dy = 0, rot = 0, scx = 1, scy = 1, op = 0;
    if (code !== 'LB') m.material.color.setScalar(1);
    if (t >= sp.at) {
      const p = clamp01((t - sp.at) / sp.dur), dt = t - sp.at;
      op = 1;
      switch (sp.in) {
        case 'pile': dy = (1 - easeOutBounce(p)) * (FLAT ? 0.15 : 0.55) * S; op = clamp01(p * 5); break;   // หล่นลงมาเด้งเบา ๆ
        case 'swingDrop': dy = (1 - easeOutCubic(p)) * (FLAT ? 0.12 : 0.45) * S; op = clamp01(p * 4); rot = p < 1 ? 0 : dampedSwing(dt - sp.dur, deg(3.5), 1.1, 2.2); break;
        case 'hang': dy = (1 - easeOutBack(p, 2.2)) * (FLAT ? 0.12 : 0.3) * S; op = clamp01(p * 4); rot = dampedSwing(dt, deg(code === 'PK' ? 12 : 9), 0.8, 1.2); break;
        case 'unfurl': { const e = easeOutBack(p, 1.4); scy = Math.max(0.02, e); op = clamp01(p * 4); rot = deg(8 * (1 - p)); break; }
        case 'slideL': dx = -(1 - easeOutCubic(p)) * 0.6 * S; op = easeOutCubic(p); break;
        case 'slideR': dx = (1 - easeOutCubic(p)) * 0.6 * S; op = easeOutCubic(p); break;
        case 'pop': { const e = p === 0 ? 0 : easeOutBack(p, 2.5); scx = scy = Math.max(0.001, e); op = clamp01(p * 4); break; }
        case 'twinkleIn': {
          const e = p === 0 ? 0 : easeOutBack(p, 3); scx = scy = Math.max(0.001, e); op = clamp01(p * 3);
          rot = deg(90 * (1 - easeOutCubic(p))); m.material.color.setScalar(1 + 0.6 * (1 - p)); break;
        }
        case 'boy': {
          if (p < 1) { dy = FLAT ? 0 : (1 - easeInQuad(p)) * 0.9 * S; op = clamp01(p * (FLAT ? 2.5 : 6)); }
          else {   // ย่อตัวตอนแตะพื้นแล้วยืดกลับ แบบรุ่นแรก
            const q = clamp01((dt - sp.dur) / 0.6), sq = Math.sin(Math.PI * q) * (1 - q * 0.3);
            scy = 1 - 0.09 * sq; scx = 1 + 0.06 * sq;
          }
          break;
        }
        default: break;
      }
      const it = t - (sp.at + sp.dur);
      if (it > 0) {
        const r = clamp01(it / 1.0);
        switch (sp.idle) {
          case 'twinkle': {
            const w = Math.sin(2 * Math.PI * t / 2.6 + L.phase);
            scx *= 1 + 0.06 * w * r; scy *= 1 + 0.06 * w * r;
            m.material.color.setScalar(lerp(1, 0.88 + 0.12 * (0.5 + 0.5 * Math.sin(2 * Math.PI * t / 2.0 + L.phase * 2)), r));
            break;
          }
          case 'breathe': { const w = 1 + 0.05 * Math.sin(2 * Math.PI * t / 2.2 + L.phase) * r; scx *= w; scy *= w; break; }
          case 'swing': rot += deg(4) * Math.sin(2 * Math.PI * (t - sp.at) / 3.2) * r; break;
          case 'swingSmall': rot += deg(2.5) * Math.sin(2 * Math.PI * (t - sp.at) / 2.6) * r; break;
          case 'cloth': rot += deg(1.5) * Math.sin(2 * Math.PI * t / 3.8 + L.phase) * r; break;
          case 'drift': dx += 12 * P * Math.sin(2 * Math.PI * t / 4 + L.phase) * r; break;
          case 'boy': {
            // โยกตัวเบา ๆ ตามจังหวะเพลง (ซ้าย-ขวา ทุก 4 จังหวะ)
            const r2 = clamp01((t - TIMES.boyLand - 0.6) / 1.5);
            if (bp) rot += deg(1.6) * Math.sin(Math.PI * ((bp.i % 4) + bp.ph) / 2) * r2;
            else rot += deg(1.2) * Math.sin(2 * Math.PI * t / 2.5) * r2;
            break;
          }
          default: break;
        }
      }
    }
    // ลอยขึ้นจากผิวการ์ดตอนเข้าฉาก แล้วขยับขึ้นลงเบา ๆ
    let z = L.base.z, k = 1;
    if (FLAT && t >= sp.at) {
      const rp = easeOutCubic(clamp01((t - sp.at) / Math.max(sp.dur, 0.6)));
      z = L.base.z * rp + 0.006 * Math.sin(2 * Math.PI * t / 3.4 + L.phase) * clamp01((t - sp.at - sp.dur) / 1.0);
      k = 1 + (CONFIG.floatGrow - 1) * rp;   // ขยายขึ้นขณะลอย (นับจากกลางการ์ด)
    }
    const cy = CARD_H * S / 2;
    g.position.set((L.base.x + dx) * k, cy + (L.base.y + dy - cy) * k, z);
    g.rotation.set(0, 0, rot);
    g.scale.set(scx * k, scy * k, 1);
    m.material.opacity = op;
    g.visible = op > 0.001;
  }

  // เด็กกะพริบตาทุก 4 วิ
  const B = layers.B;
  let map = B.texOpen;
  if (t >= TIMES.blinkFrom) {
    const bt = (t - TIMES.blinkFrom) % 4.0;
    if (bt < 0.06) map = B.texHalf; else if (bt < 0.16) map = B.texClosed; else if (bt < 0.24) map = B.texHalf;
  }
  if (B.m.material.map !== map) { B.m.material.map = map; B.m.material.needsUpdate = true; }
  // เงาใต้เด็กบนพื้นการ์ด
  const lift = B.g.position.y - B.base.y;
  const fy = HINGE_Y + B.base.y * Math.cos(TILT) - B.base.z * Math.sin(TILT);
  boyShadow.position.set(B.base.x, fy, 0.003);
  boyShadow.material.opacity = 0.5 * B.m.material.opacity * clamp01(1 - lift * 3);
  boyShadow.scale.setScalar(clamp01(1 - lift * 1.5) * 0.6 + 0.4);

  // ไฟในโคม
  let gl = 0;
  if (t >= TIMES.lightOn) {
    const lt = t - TIMES.lightOn;
    gl = lt < 0.35 ? ((lt < 0.07 || (lt > 0.15 && lt < 0.22)) ? 1 : 0.15) : 0.9 + 0.1 * smoothNoise(t, 1.3);
  }
  glow.material.opacity = 0.85 * gl; glow.visible = gl > 0.001;
  if (layers.LB) layers.LB.m.material.color.setScalar(t >= TIMES.lightOn ? 0.88 + 0.12 * gl : 0.7);

  // คำอวยพร
  const gt = t - TIMES.greet;
  if (gt > 0) {
    greet.group.visible = true;
    const p = clamp01(gt / 1.2);
    const s = Math.max(0.001, easeOutBack(p, 1.4));
    const gs = FLAT ? 0.56 : 1;   // วางราบ: ย่อให้พอดีช่องระหว่างโคมไฟกับหัวเด็ก
    const gk = FLAT ? 1 + (CONFIG.floatGrow - 1) * easeOutCubic(clamp01(gt / 1.2)) : 1;
    greet.group.scale.set(s * gs * gk, s * gs * gk, 1);
    if (FLAT) greet.group.position.y = CARD_H * S / 2 + (greet.baseY - CARD_H * S / 2) * gk;
    greet.mesh.material.opacity = clamp01(p * 2.5);
    greet.group.position.z = (FLAT ? CONFIG.greetFloat * easeOutCubic(clamp01(gt / 1.2)) : 0.22 * CONFIG.depthScale) + 0.004 * Math.sin(2 * Math.PI * gt / 3);
    greet.sparks.forEach(({ s: sm, ph, sz }) => {
      const w = Math.max(0, Math.sin(2 * Math.PI * gt / 1.6 + ph)), k = clamp01((gt - 0.3) / 0.6);
      sm.scale.setScalar(Math.max(0.001, w * sz * k)); sm.rotation.z = gt * 1.5 + ph; sm.material.opacity = w * k;
    });
  } else greet.group.visible = false;
}

// มุมมองสำหรับโหมดดูตัวอย่าง: มองตั้งฉากกับฉากป็อปอัพ เห็นการ์ดด้านล่าง
export function viewInfo() {
  if (FLAT) {   // มองลงมาจากด้านบนการ์ด เอียงเล็กน้อย เหมือนถือมือถือเหนือการ์ด
    const a2 = deg(12);
    return { center: new THREE.Vector3(0, 0, 0), normal: new THREE.Vector3(0, -Math.sin(a2), Math.cos(a2)), up: new THREE.Vector3(0, 1, 0), height: CARD_H * 1.2 };
  }
  const h = CARD_H * S, d = 0.25;
  const center = new THREE.Vector3(0, HINGE_Y + (h / 2) * Math.cos(TILT) - d * Math.sin(TILT), (h / 2) * Math.sin(TILT) + d * Math.cos(TILT));
  // มองลงมาเฉียงเล็กน้อยจากด้านหน้า (ประมาณ 25 องศาเหนือแนวตั้งฉาก) ให้เห็นพื้นการ์ด
  const a = TILT - deg(25);
  const normal = new THREE.Vector3(0, -Math.sin(a), Math.cos(a));
  return { center, normal, height: h * 1.35 };
}
