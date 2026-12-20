// ฉากการ์ด: วางชิ้น paper craft ทั้งหมดและกำหนดท่าของแต่ละชิ้นตามเวลา
import * as THREE from 'three';
import { CONFIG } from './config.js';

const CW = 2172, CH = 2896;           // ขนาดภาพต้นฉบับ (พิกเซล)
const U = 1 / CW;                     // 1 พิกเซล = กี่หน่วย (การ์ดกว้าง 1 หน่วย)
export const CARD_H = CH / CW;        // ความสูงการ์ด = 1.333

const px2x = (px) => px * U - 0.5;
const px2y = (py) => CARD_H / 2 - py * U;
const deg = (d) => d * Math.PI / 180;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const lerp = (a, b, t) => a + (b - a) * t;

// ---------- easing ----------
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
const easeInCubic = (t) => t * t * t;
const easeInQuad = (t) => t * t;
const easeOutBack = (t, s = 1.70158) => 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2);
function easeOutBounce(t) {
  const n1 = 7.5625, d1 = 2.75;
  if (t < 1 / d1) return n1 * t * t;
  if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75;
  if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375;
  return n1 * (t -= 2.625 / d1) * t + 0.984375;
}
// เด้งเบา ๆ ครั้งเดียว (สำหรับแถบสี่เหลี่ยม)
function easeOutOneBounce(t) {
  if (t < 0.7) { const q = t / 0.7; return q * q; }
  const q = (t - 0.7) / 0.3;                  // 0..1
  return 1 - 0.06 * Math.sin(Math.PI * q);
}
// แกว่งแล้วค่อย ๆ หยุด
const dampedSwing = (dt, amp, freq, decay) => dt < 0 ? 0 : amp * Math.exp(-decay * dt) * Math.sin(2 * Math.PI * freq * dt);

// สัญญาณสุ่มนุ่ม ๆ สำหรับไฟวูบ
function smoothNoise(t, seed) {
  return 0.5 * Math.sin(t * 7.1 + seed) + 0.3 * Math.sin(t * 13.7 + seed * 2.3) + 0.2 * Math.sin(t * 23.3 + seed * 0.7);
}

// ---------- ท่าของแต่ละชิ้น ----------
// in: ท่าเข้า, at: เวลาเริ่ม (วินาที), dur: ยาวกี่วินาที, pivot: จุดหมุน (พิกเซลบนการ์ด), depth: ลอยห่างจากผนังเท่าไร
const SPEC = {
  W:   { in: 'none', depth: 0 },
  T1:  { in: 'drop1', at: 1.50, dur: 0.5, depth: 0.006 },
  T2:  { in: 'drop1', at: 1.65, dur: 0.5, depth: 0.006 },
  T3:  { in: 'drop1', at: 1.80, dur: 0.5, depth: 0.006 },
  T4:  { in: 'drop1', at: 1.95, dur: 0.5, depth: 0.006 },
  T5:  { in: 'drop1', at: 2.10, dur: 0.5, depth: 0.006 },
  T6:  { in: 'drop1', at: 2.25, dur: 0.5, depth: 0.006 },
  CR:  { in: 'pop', at: 6.60, dur: 0.45, depth: 0.010, idle: 'breathe' },
  SK:  { in: 'pop', at: 6.75, dur: 0.45, depth: 0.010, idle: 'breathe' },
  S2:  { in: 'drop', at: 6.12, dur: 0.5, depth: 0.010, idle: 'twinkle' },
  S3:  { in: 'drop', at: 6.24, dur: 0.5, depth: 0.010, idle: 'twinkle' },
  S4:  { in: 'hang', at: 6.30, dur: 0.6, depth: 0.012, pivot: [1690, 330], idle: 'swingSmall' },
  LA:  { in: 'swingDrop', at: 2.50, dur: 0.45, depth: 0.014, pivot: [1055, 132] },
  LB:  { in: 'swingDrop', at: 2.50, dur: 0.45, depth: 0.016, pivot: [1055, 132], idle: 'lamp' },
  D3:  { in: 'unfurl', at: 3.20, dur: 0.5, depth: 0.022, pivot: [0, 104], idle: 'cloth' },
  D4:  { in: 'unfurl', at: 3.35, dur: 0.5, depth: 0.022, pivot: [2172, 644], idle: 'cloth' },
  PK:  { in: 'hang', at: 4.40, dur: 0.6, depth: 0.026, pivot: [219, 236], idle: 'swing' },
  D1B: { in: 'unfurl', at: 3.60, dur: 0.5, depth: 0.024, pivot: [433, 0], idle: 'cloth' },
  D1:  { in: 'unfurl', at: 3.50, dur: 0.5, depth: 0.026, pivot: [0, 0], idle: 'cloth' },
  S1:  { in: 'drop', at: 6.00, dur: 0.5, depth: 0.028, idle: 'twinkle' },
  D2T: { in: 'unfurl', at: 3.70, dur: 0.45, depth: 0.022, pivot: [1594, 0], idle: 'cloth' },
  D2C: { in: 'unfurl', at: 3.80, dur: 0.5, depth: 0.022, pivot: [2172, 0], idle: 'cloth' },
  D2B: { in: 'unfurl', at: 3.95, dur: 0.5, depth: 0.024, pivot: [2003, 100], idle: 'cloth' },
  D2:  { in: 'unfurl', at: 4.05, dur: 0.5, depth: 0.026, pivot: [1821, 0], idle: 'cloth' },
  CL1: { in: 'slideL', at: 5.00, dur: 0.7, depth: 0.030, idle: 'drift' },
  CL2: { in: 'slideR', at: 5.15, dur: 0.7, depth: 0.030, idle: 'drift' },
  CF1: { in: 'slideL', at: 5.45, dur: 0.7, depth: 0.038, idle: 'drift' },
  S5:  { in: 'drop', at: 6.36, dur: 0.5, depth: 0.040, idle: 'twinkle' },
  CF2: { in: 'slideR', at: 5.60, dur: 0.7, depth: 0.038, idle: 'drift' },
  S6:  { in: 'drop', at: 6.48, dur: 0.5, depth: 0.040, idle: 'twinkle' },
  PL1: { in: 'pile', at: 7.00, dur: 0.5, depth: 0.044 },
  B:   { in: 'boy', at: 8.00, dur: 0.45, depth: 0.050, pivot: [1097, 2240], idle: 'boy' },
  PL2: { in: 'pile', at: 7.30, dur: 0.5, depth: 0.056 },
  PL3: { in: 'pile', at: 7.60, dur: 0.5, depth: 0.064 },
};

export const TIMES = {
  flyOutStart: 1.0, flyOutEnd: 1.5,
  lightOn: 2.85,
  greeting: 10.0,
};

// เสียงประกอบตามเวลา (เล่นครั้งเดียวต่อรอบ)
export const SFX_EVENTS = [
  { t: 1.0, name: 'whoosh' },
  ...[0, 1, 2, 3, 4, 5].map((i) => ({ t: 1.5 + i * 0.15 + 0.35, name: 'tok' })),
  { t: 2.85, name: 'click' },
  { t: 3.2, name: 'flap' }, { t: 3.6, name: 'flap' }, { t: 3.95, name: 'flap' },
  ...[6.0, 6.12, 6.24, 6.36, 6.48].map((t) => ({ t: t + 0.35, name: 'ting' })),
  { t: 6.6, name: 'ting' },
  { t: 7.35, name: 'thud' }, { t: 7.65, name: 'thud' }, { t: 7.95, name: 'thud' },
  { t: 8.45, name: 'softthud' },
  { t: 10.0, name: 'sparkle' },
];

// ---------- โหลดภาพ ----------
export async function loadAssets(base = 'assets/') {
  const manifest = await (await fetch(base + 'layers.json')).json();
  const loader = new THREE.TextureLoader();
  const load = (f) => new Promise((res, rej) => loader.load(base + 'layers/' + f, (t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.anisotropy = 4;
    res(t);
  }, undefined, rej));
  const tex = {};
  const files = manifest.layers.map((l) => l.file).concat(['B_half.webp', 'B_closed.webp', 'glow.webp', 'shadow.webp', 'sparkle.webp']);
  await Promise.all(files.map(async (f) => { tex[f] = await load(f); }));
  await document.fonts.load('80px "Sriracha"', 'ขอให้').catch(() => {});
  return { manifest, tex };
}

// ---------- สร้างฉาก ----------
export function buildCard({ manifest, tex }) {
  const root = new THREE.Group();      // วางบนการ์ดจริง (ตรงกับภาพที่พิมพ์)
  const float = new THREE.Group();     // กลุ่มที่ยกลอยขึ้น
  root.add(float);

  const mat = (map, extra = {}) => new THREE.MeshBasicMaterial({
    map, transparent: true, depthTest: false, depthWrite: false, ...extra,
  });

  // เงาบนการ์ด
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.22, CARD_H * 1.18), mat(tex['shadow.webp'], { opacity: 0 }));
  shadow.position.set(0.02, -0.03, 0.001);
  shadow.renderOrder = 0;
  root.add(shadow);

  const layers = {};
  for (const l of manifest.layers) {
    const spec = SPEC[l.code] || { in: 'drop', at: 6, dur: 0.5, depth: 0.02 };
    const pivot = spec.pivot || [l.x + l.w / 2, l.y + l.h / 2];
    const g = new THREE.Group();
    g.position.set(px2x(pivot[0]), px2y(pivot[1]), 0);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(l.w * U, l.h * U), mat(tex[l.file]));
    m.position.set((l.x + l.w / 2 - pivot[0]) * U, -(l.y + l.h / 2 - pivot[1]) * U, 0);
    m.renderOrder = 10 + l.z * 2;
    g.add(m);
    float.add(g);
    layers[l.code] = { ...l, spec, g, m, base: g.position.clone(), phase: (l.z * 1.618) % (Math.PI * 2) };
  }
  // ภาพกะพริบตาของเด็ก
  const boy = layers.B;
  boy.texOpen = boy.m.material.map;
  boy.texHalf = tex['B_half.webp'];
  boy.texClosed = tex['B_closed.webp'];

  // แสงนวลใต้โคม (อยู่เหนือแถบสี่เหลี่ยม ใต้โคม)
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(1, CARD_H), mat(tex['glow.webp'], { opacity: 0, blending: THREE.AdditiveBlending }));
  glow.renderOrder = 10 + 7.5 * 2;
  glow.position.z = 0.008;
  float.add(glow);

  // คำอวยพร
  const greet = makeGreeting(tex['sparkle.webp']);
  greet.group.position.set(0, px2y(590), 0.09);
  float.add(greet.group);

  return { root, float, shadow, layers, glow, greet };
}

function makeGreeting(sparkleTex) {
  const lines = CONFIG.greeting;
  const W = 2048, lineH = 220, H = lineH * lines.length + 120;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '150px "Sriracha", sans-serif';
  // ปรับขนาดถ้าบรรทัดยาวเกิน
  let size = 150;
  const maxW = W * 0.94;
  for (const s of lines) { const w = ctx.measureText(s).width; if (w > maxW) size = Math.min(size, 150 * maxW / w); }
  ctx.font = `${Math.floor(size)}px "Sriracha", sans-serif`;
  lines.forEach((s, i) => {
    const y = 60 + lineH * (i + 0.5);
    ctx.shadowColor = 'rgba(6, 18, 45, 0.95)';
    ctx.shadowBlur = 36;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(s, W / 2, y);
    ctx.shadowBlur = 10;
    ctx.fillText(s, W / 2, y);
    ctx.shadowBlur = 0;
    ctx.fillText(s, W / 2, y);
  });
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  const planeW = 0.9, planeH = planeW * H / W;
  const group = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(planeW, planeH),
    new THREE.MeshBasicMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, opacity: 0 }));
  mesh.renderOrder = 200;
  group.add(mesh);
  // ประกายรอบตัวอักษร
  const sparks = [];
  const spots = [[-0.46, 0.06], [-0.40, -0.10], [0.44, 0.09], [0.47, -0.06], [-0.22, 0.15], [0.20, 0.16], [0.02, -0.17], [-0.30, -0.18], [0.33, -0.17], [0.0, 0.19]];
  spots.forEach(([x, y], i) => {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.05),
      new THREE.MeshBasicMaterial({ map: sparkleTex, transparent: true, depthTest: false, depthWrite: false, opacity: 0, blending: THREE.AdditiveBlending }));
    s.position.set(x, y * planeH / 0.4, 0.002);
    s.renderOrder = 201;
    group.add(s);
    sparks.push({ s, ph: i * 0.77, sz: 0.7 + (i % 3) * 0.25 });
  });
  group.visible = false;
  return { group, mesh, sparks };
}

// ---------- คำนวณท่าตามเวลา t (วินาทีนับจากเริ่ม) ----------
export function applyState(card, t) {
  const { root, float, shadow, layers, glow, greet } = card;

  // 0–1 วิ: ยกลอยขึ้นและขยาย
  const lift = easeOutCubic(clamp01(t / 1.0));
  const bob = t > 1 ? 0.008 * Math.sin(2 * Math.PI * (t - 1) / 4) : 0;
  float.position.z = CONFIG.floatHeight * lift + bob;
  const sc = lerp(1, CONFIG.floatScale, lift);
  float.scale.set(sc, sc, sc);
  shadow.material.opacity = 0.6 * lift;
  shadow.scale.setScalar(lerp(0.85, 1.05, lift));
  const spread = lift;   // ระยะห่างระหว่างชั้น (มิติลึก)

  for (const code in layers) {
    const L = layers[code];
    const sp = L.spec;
    const g = L.g, m = L.m;
    let dx = 0, dy = 0, rot = 0, sx = 1, sy = 1, op = 1;
    const z = sp.depth * spread;
    if (code !== 'LB') m.material.color.setScalar(1);

    if (code !== 'W') {
      if (t < TIMES.flyOutStart) {
        // อยู่ตำแหน่งเดิมตรงกับภาพการ์ด
      } else if (t < sp.at) {
        // 1–1.5 วิ: ปลิวขึ้นหายไป แล้วรอจังหวะเข้า
        const k = clamp01((t - TIMES.flyOutStart - (L.z % 5) * 0.02) / 0.42);
        const e = easeInCubic(k);
        dy = e * 1.2;
        rot = deg((L.z % 2 ? 1 : -1) * 18 * e);
        op = 1 - k;
        if (t >= TIMES.flyOutEnd) op = 0;
      } else {
        const p = clamp01((t - sp.at) / sp.dur);
        const dt = t - sp.at;
        switch (sp.in) {
          case 'drop1': dy = (1 - easeOutOneBounce(p)) * 1.0; op = clamp01(p * 5); break;
          case 'drop': dy = (1 - easeOutBounce(p)) * 0.8; rot = deg(25 * (1 - p)); op = clamp01(p * 5); break;
          case 'pile': dy = (1 - easeOutBounce(p)) * 0.5; op = clamp01(p * 5); break;
          case 'swingDrop':
            dy = (1 - easeOutCubic(p)) * 0.55; op = clamp01(p * 4);
            rot = p < 1 ? 0 : dampedSwing(dt - sp.dur, deg(3.5), 1.1, 2.2);
            break;
          case 'hang':
            dy = (1 - easeOutBack(p, 2.2)) * 0.35; op = clamp01(p * 4);
            rot = dampedSwing(dt, deg(code === 'PK' ? 12 : 9), 0.8, 1.2);
            break;
          case 'unfurl': {
            const e = easeOutBack(p, 1.4);
            sy = Math.max(0.02, e); op = clamp01(p * 4);
            rot = deg(8 * (1 - p));
            break;
          }
          case 'slideL': dx = -(1 - easeOutCubic(p)) * 0.8; op = clamp01(p * 3); break;
          case 'slideR': dx = (1 - easeOutCubic(p)) * 0.8; op = clamp01(p * 3); break;
          case 'pop': { const e = p === 0 ? 0 : easeOutBack(p, 2.5); sx = sy = Math.max(0.001, e); op = clamp01(p * 4); break; }
          case 'boy': {
            if (p < 1) { dy = (1 - easeInQuad(p)) * 1.1; op = clamp01(p * 6); }
            else {
              // ย่อตัวตอนแตะพื้นแล้วยืดกลับ
              const q = clamp01((dt - sp.dur) / 0.4);
              const squash = Math.sin(Math.PI * q) * (1 - q * 0.3);
              sy = 1 - 0.09 * squash; sx = 1 + 0.06 * squash;
            }
            break;
          }
          default: break;
        }

        // ท่าวนซ้ำหลังเข้าที่แล้ว
        const it = t - (sp.at + sp.dur);
        if (it > 0) {
          const ramp = clamp01(it / 1.0);
          switch (sp.idle) {
            case 'twinkle': {
              const w = Math.sin(2 * Math.PI * t / 1.7 + L.phase);
              sx *= 1 + 0.05 * w * ramp; sy *= 1 + 0.05 * w * ramp;
              const c = 0.9 + 0.1 * (0.5 + 0.5 * Math.sin(2 * Math.PI * t / 1.3 + L.phase * 2));
              m.material.color.setScalar(lerp(1, c, ramp));
              break;
            }
            case 'breathe': { const w = 1 + 0.04 * Math.sin(2 * Math.PI * t / 1.4 + L.phase) * ramp; sx *= w; sy *= w; break; }
            case 'swing': rot += deg(4) * Math.sin(2 * Math.PI * (t - sp.at) / 3.2) * ramp; break;
            case 'swingSmall': rot += deg(2.5) * Math.sin(2 * Math.PI * (t - sp.at) / 2.6) * ramp; break;
            case 'cloth': rot += deg(1.5) * Math.sin(2 * Math.PI * t / 3.8 + L.phase) * ramp; break;
            case 'drift': dx += (12 * U) * Math.sin(2 * Math.PI * t / 4 + L.phase) * ramp; break;
            default: break;
          }
        }
      }
    }

    // เด็ก: กะพริบตา กระโดดทักทาย และโยกตัวตามจังหวะเพลง
    if (code === 'B') {
      let map = L.texOpen;
      if (t >= 9.0) {
        const bt = (t - 9.0) % 3.0;          // กะพริบทุก 3 วิ
        if (bt < 0.06) map = L.texHalf;
        else if (bt < 0.16) map = L.texClosed;
        else if (bt < 0.24) map = L.texHalf;
      }
      if (m.material.map !== map) { m.material.map = map; m.material.needsUpdate = true; }

      if (t >= 9.3) {
        // กระโดดดีใจ 2 ครั้ง ตอน 9.3 วิ แล้วทุก 6 วิ (แทนท่าโบกมือ จนกว่าจะวาดแขนเพิ่ม)
        const ht = (t - 9.3) % 6.0;
        if (ht < 1.0) {
          const h = Math.abs(Math.sin(Math.PI * ht / 0.5));
          dy += 0.022 * h;
          const land = 1 - h;
          sy *= 1 - 0.03 * land * (ht > 0.05 ? 1 : 0);
        }
        const ramp = clamp01((t - 9.3) / 1.0);
        rot += deg(1.4) * Math.sin(2 * Math.PI * (t - 9.3) / 2.5) * ramp;   // 96 จังหวะต่อนาที ≈ 4 จังหวะ 2.5 วิ
      }
    }

    g.position.set(L.base.x + dx, L.base.y + dy, z);
    g.rotation.z = rot;
    g.scale.set(sx, sy, 1);
    m.material.opacity = op;
    g.visible = op > 0.001;
  }

  // ไฟในโคม: ติดตอน 2.85 วิ วูบ 2 ครั้ง แล้ววูบเบา ๆ แบบสุ่ม
  let gl = 0;
  if (t < TIMES.flyOutStart) gl = 0.0;
  else if (t >= TIMES.lightOn) {
    const lt = t - TIMES.lightOn;
    if (lt < 0.35) gl = (lt < 0.07 || (lt > 0.15 && lt < 0.22)) ? 1 : 0.15;
    else gl = 0.9 + 0.1 * smoothNoise(t, 1.3);
  }
  glow.material.opacity = 0.85 * gl;
  glow.visible = gl > 0.001;
  glow.position.z = 0.008 * spread;
  const lb = layers.LB;
  if (lb && t >= TIMES.lightOn) lb.m.material.color.setScalar(0.88 + 0.12 * gl);
  else if (lb && t >= TIMES.flyOutStart) lb.m.material.color.setScalar(0.7);
  else if (lb) lb.m.material.color.setScalar(1);

  // คำอวยพร
  const gt = t - TIMES.greeting;
  if (gt > 0) {
    greet.group.visible = true;
    const p = clamp01(gt / 0.8);
    const s = Math.max(0.001, easeOutBack(p, 1.8));
    greet.group.scale.set(s, s, 1);
    greet.mesh.material.opacity = clamp01(p * 2.5);
    greet.group.position.z = 0.09 + 0.004 * Math.sin(2 * Math.PI * gt / 3);
    greet.sparks.forEach(({ s: sm, ph, sz }) => {
      const w = Math.max(0, Math.sin(2 * Math.PI * gt / 1.6 + ph));
      const k = clamp01((gt - 0.3) / 0.6);
      sm.scale.setScalar(Math.max(0.001, w * sz * k));
      sm.rotation.z = gt * 1.5 + ph;
      sm.material.opacity = w * k;
    });
  } else {
    greet.group.visible = false;
  }
}
