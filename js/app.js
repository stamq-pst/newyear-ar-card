// ตัวควบคุมหลัก: หน้าเริ่ม เปิดกล้อง จับการ์ด แล้วเล่นแอนิเมชันกับเสียง
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { loadAssets, buildCard, applyState, SFX_EVENTS, CARD_H, viewInfo, SONG_AT } from './scene.js';
import { CardAudio } from './audio.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const DEBUG_T = params.has('t') ? parseFloat(params.get('t')) : null;   // ?t=8 เริ่มที่วินาทีที่ 8
const FREEZE = params.has('freeze');                                     // ?freeze หยุดภาพไว้ (ใช้ทดสอบ)

const audio = new CardAudio();
let assets = null;
let card = null;
let t0 = null;            // เวลาที่เริ่มเล่น (ms)
let firedUpTo = -1;       // เสียงประกอบที่เล่นไปแล้ว
let songStarted = false;

function show(el, on) { $(el).classList.toggle('hidden', !on); }

function currentT() {
  if (t0 === null) return 0;
  if (FREEZE && DEBUG_T !== null) return DEBUG_T;
  return (performance.now() - t0) / 1000;
}

function startTimeline() {
  t0 = performance.now() - (DEBUG_T || 0) * 1000;
  firedUpTo = DEBUG_T ? DEBUG_T : -1;
  songStarted = false;
  audio.stopSong();
}

function tick() {
  if (!card) return;
  const t = currentT();
  if (t0 !== null && !FREEZE) {
    for (const e of SFX_EVENTS) if (e.t > firedUpTo && e.t <= t) audio.play(e.name);
    firedUpTo = t;
    // เพลงเริ่มตอนเด็กลงยืนบนกองยีนส์
    if (!songStarted && t >= SONG_AT && t < SONG_AT + 1) { songStarted = true; audio.startSong(); }
  }
  applyState(card, t, songStarted ? audio.songTime() : null);
}

// ---------- โหมด AR ----------
async function startAR() {
  audio.unlock();
  show('start', false);
  show('scan', true);
  let MindARThree;
  try {
    ({ MindARThree } = await import('mindar-image-three'));
  } catch (e) { return fail('โหลดตัวอ่านภาพไม่สำเร็จ ลองโหลดหน้านี้ใหม่'); }

  const mindar = new MindARThree({
    container: $('ar-container'),
    imageTargetSrc: CONFIG.targetSrc,
    uiLoading: 'no', uiScanning: 'no', uiError: 'no',
    filterMinCF: 0.0001, filterBeta: 0.01,      // ลดการสั่นของภาพ
    missTolerance: 8, warmupTolerance: 3,
  });
  const { renderer, scene, camera } = mindar;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const anchor = mindar.addAnchor(0);
  // ฉากไม่ได้ผูกกับตัวจับการ์ดตรง ๆ แต่คัดลอกตำแหน่งมาทุกภาพ
  // ถ้ากล้องหลุดการ์ดแวบเดียว ฉากจะค้างอยู่ที่เดิมอีกราว 1 วินาทีก่อนหาย
  const holder = new THREE.Group();
  holder.matrixAutoUpdate = false;
  holder.visible = false;
  holder.add(card.root);
  scene.add(holder);
  const HOLD_MS = 1000;
  let lastSeen = -1e9, hasPose = false;
  const follow = () => {
    const now = performance.now();
    if (anchor.visible) {
      holder.matrix.copy(anchor.group.matrix);
      holder.matrixWorldNeedsUpdate = true;
      lastSeen = now; hasPose = true;
    }
    holder.visible = hasPose && now - lastSeen < HOLD_MS;
    show('scan', !holder.visible);
  };

  anchor.onTargetFound = () => {
    show('controls', true);
    if (t0 === null) {
      startTimeline();
      // ฉากตั้งเกือบตรง แนะนำให้เอียงมือถือมองจากด้านหน้าการ์ด
      setTimeout(() => show('tilt-hint', true), 3000);
      setTimeout(() => show('tilt-hint', false), 10000);
    }
  };

  try {
    await mindar.start();
  } catch (e) {
    console.error(e);
    return fail('ไม่ได้รับอนุญาตให้ใช้กล้อง หรือเบราว์เซอร์นี้เปิดกล้องไม่ได้');
  }
  improveCamera(mindar);
  renderer.setAnimationLoop(() => { follow(); tick(); renderer.render(scene, camera); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) audio.ctx && audio.ctx.suspend();
    else audio.ctx && audio.ctx.resume();
  });
}

// ขอให้กล้องโฟกัสเองตลอด (ถ้ามือถือรองรับ)
function improveCamera(mindar) {
  try {
    const track = mindar.video && mindar.video.srcObject && mindar.video.srcObject.getVideoTracks()[0];
    if (!track || !track.getCapabilities) return;
    const cap = track.getCapabilities();
    if (cap.focusMode && cap.focusMode.includes('continuous')) track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
  } catch (e) { /* มือถือบางรุ่นไม่รองรับ ข้ามไป */ }
}

function fail(msg) {
  show('scan', false);
  $('error-text').textContent = msg;
  show('error', true);
}

// ---------- โหมดดูตัวอย่าง (ไม่ใช้กล้อง) ----------
async function startPreview(withSound = true) {
  if (withSound) audio.unlock();
  show('start', false); show('error', false); show('scan', false);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: FREEZE });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x2a3140);
  renderer.domElement.id = 'preview-canvas';
  document.body.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.01, 50);
  const fit = () => {
    const aspect = window.innerWidth / window.innerHeight;
    camera.aspect = aspect;
    const v = viewInfo();
    const needH = v.height * 1.15, needW = 1.2;
    const fov = camera.fov * Math.PI / 180;
    const dist = Math.max(needH / 2 / Math.tan(fov / 2), needW / 2 / Math.tan(fov / 2) / aspect);
    camera.position.copy(v.center).addScaledVector(v.normal, dist);
    camera.up.copy(v.up || new THREE.Vector3(0, 0, 1));
    camera.lookAt(v.center);
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  };
  fit();
  window.addEventListener('resize', fit);

  // โต๊ะและการ์ดจริง (ในโหมด AR ส่วนนี้คือการ์ดที่พิมพ์ออกมา)
  const desk = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshBasicMaterial({ color: 0x3a3f4b }));
  desk.position.z = -0.002; scene.add(desk);
  const tex = await new Promise((r) => new THREE.TextureLoader().load('assets/card_front.webp', r));
  tex.colorSpace = THREE.SRGBColorSpace;
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(1, CARD_H), new THREE.MeshBasicMaterial({ map: tex }));
  paper.position.z = -0.001; scene.add(paper);

  const tiltGroup = new THREE.Group();
  tiltGroup.add(desk); tiltGroup.add(paper); tiltGroup.add(card.root);
  scene.add(tiltGroup);
  // ลากนิ้ว/เมาส์เพื่อเอียงดูมิติ
  let dragging = false, lx = 0, ly = 0, rx = 0, ry = 0;
  const el = renderer.domElement;
  el.addEventListener('pointerdown', (e) => { dragging = true; lx = e.clientX; ly = e.clientY; });
  window.addEventListener('pointerup', () => { dragging = false; });
  window.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    ry = Math.max(-0.6, Math.min(0.6, ry + (e.clientX - lx) * 0.004));
    rx = Math.max(-0.5, Math.min(0.4, rx + (e.clientY - ly) * 0.004));
    lx = e.clientX; ly = e.clientY;
  });

  show('controls', true);
  startTimeline();
  // โยกมุมมองช้า ๆ เหมือนขยับมือถือนิดหน่อย ให้เห็นชั้นที่ลอยเหลื่อมกัน
  const sway = (tt) => tiltGroup.rotation.set(rx + 0.07 * Math.sin(tt * 0.9), 0, ry + 0.12 * Math.sin(tt * 0.6));
  const loop = () => {
    sway(currentT());
    tick();
    renderer.render(scene, camera);
    if (!FREEZE) requestAnimationFrame(loop);
    else window.__frameReady = true;
  };
  if (FREEZE) {
    // สำหรับทดสอบ: วาดภาพที่วินาทีใดก็ได้
    window.__render = (tt) => { sway(tt); applyState(card, tt, null); renderer.render(scene, camera); };
    setTimeout(loop, 50);
  } else loop();
}

// ---------- ปุ่ม ----------
$('btn-start').addEventListener('click', startAR);
$('btn-preview').addEventListener('click', () => startPreview(true));
$('btn-error-preview').addEventListener('click', () => { location.search = '?preview'; });
$('btn-replay').addEventListener('click', () => { audio.unlock(); startTimeline(); });
$('btn-sound').addEventListener('click', (e) => {
  audio.unlock();
  audio.setMuted(!audio.muted);
  e.currentTarget.classList.toggle('off', audio.muted);
});

// ---------- โหลด ----------
(async () => {
  try {
    assets = await loadAssets();
    card = buildCard(assets);
    applyState(card, 0);
    const b = $('btn-start');
    b.disabled = false; b.textContent = 'แตะเพื่อเริ่ม';
    if (params.has('preview')) startPreview(!FREEZE);
  } catch (e) {
    console.error(e);
    $('btn-start').textContent = 'โหลดไม่สำเร็จ ลองใหม่';
  }
})();
