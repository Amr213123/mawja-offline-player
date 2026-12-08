/* visualizer.js — رسوم من الصوت نفسه عن طريق Web Audio analyser.
   الأنماط: أعمدة الطيف، موجة، نقاط دائرية. مع ثلاث لوحات ألوان. */

import { audioFX } from './audio-fx.js';

export const LOOKS = [
  { id: 'bars', ar: 'أعمدة الطيف', en: 'Spectrum bars' },
  { id: 'wave', ar: 'موجة الصوت', en: 'Waveform' },
  { id: 'orbit', ar: 'نقاط دائرية', en: 'Orbiting dots' },
];

export const PALETTES = [
  { id: 'indigo', ar: 'بنفسجي', en: 'Indigo', colors: ['#6366f1', '#8b5cf6', '#ec4899'] },
  { id: 'sunset', ar: 'غروب', en: 'Sunset', colors: ['#f59e0b', '#ef4444', '#f97316'] },
  { id: 'mint', ar: 'نعناع', en: 'Mint', colors: ['#06b6d4', '#10b981', '#84cc16'] },
];

const BARS = 48;

export class Visualizer {
  constructor() {
    this.canvas = null;
    this.g = null;
    this.look = 'off';
    this.palette = 'indigo';
    this.raf = 0;
    this.freq = null;
    this.time = null;
  }

  mount(canvas) {
    if (!canvas) return;
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.start();
  }

  start() {
    if (this.raf || !this.canvas || !this.g) return;
    const loop = () => {
      this.raf = requestAnimationFrame(loop);
      this.draw();
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  setLook(id) {
    this.look = id || 'off';
  }

  setPalette(id) {
    this.palette = id || 'indigo';
  }

  colors() {
    return (PALETTES.find((p) => p.id === this.palette) || PALETTES[0]).colors;
  }

  size() {
    const c = this.canvas;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(c.clientWidth * dpr));
    const h = Math.max(1, Math.round(c.clientHeight * dpr));
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    return { w, h, dpr };
  }

  data() {
    const an = audioFX.analyser;
    if (!an) return null;
    if (!this.freq || this.freq.length !== an.frequencyBinCount) this.freq = new Uint8Array(an.frequencyBinCount);
    an.getByteFrequencyData(this.freq);
    return this.freq;
  }

  binIndex(i, total, maxBin) {
    const t = i / Math.max(1, total - 1);
    return Math.min(maxBin - 1, Math.max(0, Math.floor(Math.pow(maxBin, t)) - 1));
  }

  draw() {
    const c = this.canvas;
    if (!c || !this.g || !c.isConnected || !c.clientWidth) return;
    const { w, h, dpr } = this.size();
    const g = this.g;
    const [c1, c2, c3] = this.colors();
    const now = performance.now();
    const bins = this.data();
    const maxBin = bins ? Math.min(bins.length, 512) : 0;
    const level = (idx) => Math.pow((bins ? bins[idx] : 0) / 255, 0.7);
    g.clearRect(0, 0, w, h);

    if (this.look === 'wave') {
      const an = audioFX.analyser;
      let pts;
      if (an) {
        if (!this.time || this.time.length !== an.fftSize) this.time = new Uint8Array(an.fftSize);
        an.getByteTimeDomainData(this.time);
        let peak = 1;
        for (let i = 0; i < this.time.length; i += 4) peak = Math.max(peak, Math.abs(this.time[i] - 128));
        const gain = Math.min(14, Math.max(1, 70 / peak));
        pts = [];
        for (let i = 0; i < this.time.length; i += 2) pts.push((this.time[i] - 128) * gain);
      } else {
        pts = [];
        for (let i = 0; i <= 128; i++) pts.push(Math.sin(i / 8 + now / 700) * 70);
      }
      g.lineWidth = 3 * dpr;
      g.strokeStyle = c1;
      g.lineJoin = 'round';
      g.beginPath();
      pts.forEach((p, i) => {
        const x = (i / (pts.length - 1)) * w;
        const y = h / 2 + (p / 128) * (h / 2 - 6 * dpr);
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      });
      g.stroke();
      return;
    }

    if (this.look === 'orbit') {
      const cx = w / 2;
      const cy = h / 2;
      const R = Math.min(w, h) / 2 - 9 * dpr;
      const N = 26;
      for (let i = 0; i < N; i++) {
        const a = (i / N) * Math.PI * 2 + now / 9000;
        const v = bins ? Math.max(0.05, level(this.binIndex(i, N, maxBin))) : 0.35 + 0.3 * Math.sin(now / 620 + i);
        const r = R * (0.5 + v * 0.5);
        g.fillStyle = [c1, c2, c3][i % 3];
        g.beginPath();
        g.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, (2.2 + v * 4) * dpr, 0, Math.PI * 2);
        g.fill();
      }
      g.strokeStyle = 'rgba(120, 120, 160, .28)';
      g.lineWidth = 1.4 * dpr;
      g.beginPath();
      g.arc(cx, cy, R * 0.5, 0, Math.PI * 2);
      g.stroke();
      return;
    }

    /* bars */
    const grad = g.createLinearGradient(0, h, 0, 0);
    grad.addColorStop(0, c1);
    grad.addColorStop(0.6, c2);
    grad.addColorStop(1, c3);
    g.fillStyle = grad;
    const gap = 2.2 * dpr;
    const bw = Math.max(2 * dpr, (w - gap * (BARS - 1)) / BARS);
    const radius = Math.min(bw / 2, 3 * dpr);
    for (let i = 0; i < BARS; i++) {
      let v;
      if (bins) {
        const idx = this.binIndex(i, BARS, maxBin);
        const peak = Math.max(bins[idx] || 0, bins[idx - 1] || 0, bins[idx + 1] || 0, bins[idx + 2] || 0);
        v = Math.max(0.07, Math.pow(peak / 255, 0.7));
      } else {
        v = 0.18 + 0.16 * (1 + Math.sin(now / 520 + i / 2.4));
      }
      const bh = Math.max(3 * dpr, v * (h - 6 * dpr));
      const x = i * (bw + gap);
      const y = h - bh;
      g.beginPath();
      if (g.roundRect) g.roundRect(x, y, bw, bh, radius);
      else g.rect(x, y, bw, bh);
      g.fill();
    }
  }
}

export const visualizer = new Visualizer();
