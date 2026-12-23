// เสียงของการ์ด: เพลงจากคลิปของคุณ และเสียงประกอบที่สร้างด้วย Web Audio (ไม่ใช้ไฟล์เสียงอื่น)
import { CONFIG } from './config.js';

export class CardAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.songBuffer = null;
    this.songSrc = null;
    this.songStart = null;
  }

  // ต้องเรียกตอนผู้ใช้แตะจอ (กฎของมือถือ)
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      this.songGain = this.ctx.createGain();
      this.songGain.gain.value = CONFIG.songVolume;
      this.songGain.connect(this.master);
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = CONFIG.sfxVolume;
      this.sfxGain.connect(this.master);
      const len = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      // เสียงเงียบสั้น ๆ เพื่อปลดล็อกเสียงบน iPhone
      const b = this.ctx.createBuffer(1, 1, 22050);
      const s = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.ctx.destination); s.start(0);
      this.loadSong();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  loadSong() {
    if (this._loading) return this._loading;
    this._loading = (async () => {
      try {
        const ab = await (await fetch(CONFIG.songUrl)).arrayBuffer();
        this.songBuffer = await new Promise((res, rej) => this.ctx.decodeAudioData(ab, res, rej));
      } catch (e) { console.warn('โหลดเพลงไม่สำเร็จ', e); }
    })();
    return this._loading;
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 1, this.ctx.currentTime, 0.05);
  }

  // เริ่มเพลงตั้งแต่ต้น (เล่นครั้งเดียว ไม่วน)
  async startSong() {
    if (!this.ctx) return;
    this.stopSong();
    await this.loadSong();
    if (!this.songBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.songBuffer;
    src.connect(this.songGain);
    const at = this.ctx.currentTime + 0.03;
    src.start(at);
    this.songSrc = src;
    this.songStart = at;
  }

  stopSong() {
    if (this.songSrc) { try { this.songSrc.stop(); } catch (e) {} this.songSrc = null; }
    this.songStart = null;
  }

  // ตำแหน่งในเพลงตอนนี้ (วินาที) ตามนาฬิกาเสียงจริง เพื่อให้ท่าเต้นตรงจังหวะ
  songTime() {
    if (!this.ctx || this.songStart === null) return null;
    const lat = this.ctx.outputLatency || this.ctx.baseLatency || 0;
    return this.ctx.currentTime - this.songStart - lat;
  }

  // ---------- เสียงประกอบ ----------
  play(name) {
    if (!this.ctx || this.muted) return;
    const c = this.ctx, t = c.currentTime + 0.01, out = this.sfxGain;
    const env = (g, peak, a, d, tt = t) => { g.gain.setValueAtTime(0.0001, tt); g.gain.exponentialRampToValueAtTime(peak, tt + a); g.gain.exponentialRampToValueAtTime(0.0001, tt + a + d); };
    const osc = (type, f0, f1, dur, peak, a = 0.004, tt = t) => {
      const o = c.createOscillator(); o.type = type;
      o.frequency.setValueAtTime(f0, tt); if (f1) o.frequency.exponentialRampToValueAtTime(f1, tt + dur);
      const g = c.createGain(); env(g, peak, a, dur, tt); o.connect(g); g.connect(out); o.start(tt); o.stop(tt + a + dur + 0.05);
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
      case 'dissolve': {   // ประกายระยิบระยับตอนภาพสลาย ยาวราว 2.4 วิ
        noise('highpass', 3500, 9000, 0.6, 2.4, 0.10, 0.4);
        const notes = [2093, 2349, 2637, 3136, 3520, 4186, 4699, 5274];
        for (let i = 0; i < 23; i++) {
          const tt = t + i * 0.105 + Math.random() * 0.06;
          const f = notes[Math.floor(Math.random() * notes.length)];
          osc('sine', f, 0, 0.4, 0.05 + 0.03 * Math.sin(i / 23 * Math.PI), 0.004, tt);
        }
        break;
      }
      case 'wind': {        // เสียงลมตอนเมฆลอยเข้า
        const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true;
        const fl = c.createBiquadFilter(); fl.type = 'bandpass'; fl.Q.value = 1.2;
        fl.frequency.setValueAtTime(300, t); fl.frequency.linearRampToValueAtTime(850, t + 0.8); fl.frequency.linearRampToValueAtTime(420, t + 1.8);
        const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.5, t + 0.6); g.gain.linearRampToValueAtTime(0.0001, t + 1.8);
        s.connect(fl); fl.connect(g); g.connect(out); s.start(t); s.stop(t + 1.9);
        break;
      }
      case 'softthud': osc('sine', 150, 70, 0.22, 0.4, 0.008); noise('lowpass', 500, 150, 0.7, 0.12, 0.12, 0.005); break;
      case 'cloth': noise('bandpass', 600, 1400, 0.9, 0.36, 0.55, 0.02, 22); noise('lowpass', 500, 200, 0.7, 0.2, 0.15, 0.01); break;
      case 'tok': osc('sine', 620, 320, 0.09, 0.3); break;
      case 'click': noise('highpass', 2500, 0, 0.7, 0.025, 0.45, 0.002); break;
      case 'ting': osc('sine', 2093, 0, 0.5, 0.12); osc('sine', 3136, 0, 0.3, 0.05); break;
      case 'pop': osc('sine', 300, 900, 0.12, 0.3, 0.005); break;
      case 'sparkle': [2637, 3136, 3520, 4186].forEach((f, i) => osc('sine', f, 0, 0.45, 0.08, 0.004, t + i * 0.07)); break;
      default: break;
    }
  }
}
