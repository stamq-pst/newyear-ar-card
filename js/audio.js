// เสียงทั้งหมดของการ์ด สร้างด้วย Web Audio ในเบราว์เซอร์ ไม่ต้องใช้ไฟล์เสียง
// เพลง: Auld Lang Syne (เพลงพื้นบ้านสกอตแลนด์ เป็นสาธารณสมบัติ) เรียบเรียงเป็นกล่องดนตรีเอง
import { CONFIG } from './config.js';

const BPM = 96;
const BEAT = 60 / BPM;

// [จังหวะเริ่ม, โน้ต MIDI, ยาวกี่จังหวะ] ทำนองในคีย์ F
function melody() {
  const C5 = 72, D5 = 74, F5 = 77, G5 = 79, A5 = 81, C6 = 84, D6 = 86;
  const lines = [
    [[C5, 1], [F5, 1.5], [F5, .5], [F5, 1], [A5, 1], [G5, 1.5], [F5, .5], [G5, 1], [A5, 1], [F5, 1.5], [F5, .5], [A5, 1], [C6, 1], [D6, 3]],
    [[D6, 1], [C6, 1.5], [A5, .5], [A5, 1], [F5, 1], [G5, 1.5], [F5, .5], [G5, 1], [A5, 1], [F5, 1.5], [D5, .5], [D5, 1], [C5, 1], [F5, 3]],
    [[D6, 1], [C6, 1.5], [A5, .5], [A5, 1], [F5, 1], [G5, 1.5], [F5, .5], [G5, 1], [D6, 1], [C6, 1.5], [A5, .5], [A5, 1], [C6, 1], [D6, 3]],
    [[D6, 1], [C6, 1.5], [A5, .5], [A5, 1], [F5, 1], [G5, 1.5], [F5, .5], [G5, 1], [A5, 1], [F5, 1.5], [D5, .5], [D5, 1], [C5, 1], [F5, 3]],
  ];
  const ev = [];
  let beat = 0;
  for (const line of lines) for (const [n, d] of line) { ev.push({ beat, midi: n, dur: d, kind: 'mel' }); beat += d; }
  // เบส: โน้ตต้นห้องและโน้ตห้าในจังหวะที่ 3
  const roots = [[53, 48, 53, 46], [53, 48, 46, 53], [53, 48, 53, 46], [53, 48, 46, 53]];
  roots.forEach((bars, li) => bars.forEach((r, bi) => {
    const b = li * 16 + 1 + bi * 4;
    ev.push({ beat: b, midi: r - 12, dur: 2, kind: 'bass' });
    ev.push({ beat: b + 2, midi: r - 5, dur: 2, kind: 'bass2' });
  }));
  ev.sort((a, b) => a.beat - b.beat);
  return { ev, length: beat };
}
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

export class CardAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.song = melody();
    this.timer = null;
  }

  // ต้องเรียกตอนผู้ใช้แตะจอ (กฎของมือถือ)
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0;
      this.musicGain.connect(this.master);
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = CONFIG.sfxVolume;
      this.sfxGain.connect(this.master);
      // เสียงก้องเบา ๆ ให้เหมือนกล่องดนตรี
      this.delay = this.ctx.createDelay(1);
      this.delay.delayTime.value = BEAT * 0.75;
      const fb = this.ctx.createGain(); fb.gain.value = 0.22;
      const wet = this.ctx.createGain(); wet.gain.value = 0.18;
      this.delay.connect(fb); fb.connect(this.delay); this.delay.connect(wet); wet.connect(this.musicGain);
      const len = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      // เล่นเสียงเงียบสั้น ๆ เพื่อปลดล็อกเสียงบน iPhone
      const b = this.ctx.createBuffer(1, 1, 22050);
      const s = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.ctx.destination); s.start(0);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 1, this.ctx.currentTime, 0.05);
  }

  // ---------- เพลง ----------
  async startMusic() {
    if (!this.ctx) return;
    this.stopMusic();
    const now = this.ctx.currentTime;
    this.musicGain.gain.cancelScheduledValues(now);
    this.musicGain.gain.setValueAtTime(0.0001, now);
    this.musicGain.gain.exponentialRampToValueAtTime(CONFIG.musicVolume, now + 2.0);   // เริ่มเบา ๆ

    if (CONFIG.musicUrl) {
      try {
        if (!this.fileBuffer) {
          const ab = await (await fetch(CONFIG.musicUrl)).arrayBuffer();
          this.fileBuffer = await new Promise((res, rej) => this.ctx.decodeAudioData(ab, res, rej));
        }
        const src = this.ctx.createBufferSource();
        src.buffer = this.fileBuffer; src.loop = true;
        src.connect(this.musicGain); src.start();
        this.fileSrc = src;
        return;
      } catch (e) { console.warn('เล่นไฟล์เพลงไม่ได้ ใช้เพลงกล่องดนตรีแทน', e); }
    }
    this.songStart = now + 0.15;
    this.loopIndex = 0; this.evIndex = 0;
    this.timer = setInterval(() => this._schedule(), 30);
    this._schedule();
  }

  stopMusic() {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    if (this.fileSrc) { try { this.fileSrc.stop(); } catch (e) {} this.fileSrc = null; }
  }

  _schedule() {
    const ahead = this.ctx.currentTime + 0.2;
    const { ev, length } = this.song;
    for (;;) {
      const e = ev[this.evIndex];
      const t = this.songStart + (this.loopIndex * length + e.beat) * BEAT;
      if (t > ahead) break;
      if (t > this.ctx.currentTime - 0.05) this._note(e, t);
      this.evIndex++;
      if (this.evIndex >= ev.length) { this.evIndex = 0; this.loopIndex++; }
    }
  }

  _note(e, t) {
    const c = this.ctx;
    const f = mtof(e.midi);
    const out = c.createGain();
    out.connect(this.musicGain);
    if (e.kind === 'mel') out.connect(this.delay);
    const partials = e.kind === 'mel' ? [[1, 0.5], [2, 0.16], [4.07, 0.06]] : [[1, e.kind === 'bass' ? 0.32 : 0.18], [2, 0.05]];
    const decay = e.kind === 'mel' ? Math.max(0.6, 1.8 - (e.midi - 70) * 0.06) : 1.6;
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(1, t + 0.006);
    out.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    for (const [mul, amp] of partials) {
      const o = c.createOscillator();
      o.type = 'sine';
      o.frequency.value = f * mul;
      const g = c.createGain(); g.gain.value = amp;
      o.connect(g); g.connect(out);
      o.start(t); o.stop(t + decay + 0.05);
    }
  }

  // ---------- เสียงประกอบ ----------
  play(name) {
    if (!this.ctx || this.muted) return;
    const c = this.ctx, t = c.currentTime + 0.01, out = this.sfxGain;
    const env = (g, peak, a, d) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
    const osc = (type, f0, f1, dur, peak, a = 0.004) => {
      const o = c.createOscillator(); o.type = type;
      o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      const g = c.createGain(); env(g, peak, a, dur); o.connect(g); g.connect(out); o.start(t); o.stop(t + a + dur + 0.05);
    };
    const noise = (filterType, f0, f1, q, dur, peak, a = 0.01, lfo = 0) => {
      const s = c.createBufferSource(); s.buffer = this.noise;
      const fl = c.createBiquadFilter(); fl.type = filterType; fl.Q.value = q;
      fl.frequency.setValueAtTime(f0, t); if (f1) fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
      const g = c.createGain(); env(g, peak, a, dur);
      s.connect(fl); fl.connect(g);
      if (lfo) {
        const am = c.createGain(); am.gain.value = 0.5;
        const l = c.createOscillator(); l.frequency.value = lfo; const lg = c.createGain(); lg.gain.value = 0.5;
        l.connect(lg); lg.connect(am.gain); g.connect(am); am.connect(out); l.start(t); l.stop(t + dur + 0.1);
      } else g.connect(out);
      s.start(t, Math.random() * 0.5); s.stop(t + a + dur + 0.05);
    };
    switch (name) {
      case 'whoosh': noise('bandpass', 300, 2400, 1.2, 0.45, 0.6, 0.08); break;
      case 'tok': osc('sine', 620, 320, 0.09, 0.35); osc('triangle', 1240, 600, 0.04, 0.08); break;
      case 'click': noise('highpass', 2500, 0, 0.7, 0.025, 0.5, 0.002); osc('square', 1800, 900, 0.02, 0.06, 0.001); break;
      case 'flap': noise('bandpass', 700, 1300, 0.9, 0.32, 0.45, 0.02, 22); break;
      case 'ting': osc('sine', 2093, 0, 0.6, 0.18); osc('sine', 3136, 0, 0.35, 0.07); break;
      case 'thud': osc('sine', 110, 48, 0.28, 0.6, 0.005); noise('lowpass', 400, 120, 0.7, 0.18, 0.25, 0.005); break;
      case 'softthud': osc('sine', 150, 70, 0.22, 0.4, 0.008); noise('lowpass', 500, 150, 0.7, 0.12, 0.12, 0.005); break;
      case 'sparkle': {
        [2637, 3136, 3520, 4186].forEach((f, i) => {
          const tt = t + i * 0.07;
          const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f;
          const g = c.createGain(); g.gain.setValueAtTime(0.0001, tt); g.gain.exponentialRampToValueAtTime(0.12, tt + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.5);
          o.connect(g); g.connect(out); o.start(tt); o.stop(tt + 0.55);
        });
        break;
      }
      default: break;
    }
  }
}
