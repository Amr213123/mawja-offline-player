/* audio-fx.js — معادل صوتي عبر Web Audio + باس بوست + خفض تدريجي لمؤقّت النوم */

const PRESETS = {
  flat: { label_ar: 'بدون تعديل', label_en: 'Flat', bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  bass: { label_ar: 'باس', label_en: 'Bass', bands: [8, 7, 5, 2, 0, 0, 0, 0, 0, 0] },
  vocal: { label_ar: 'صوت', label_en: 'Vocal', bands: [-2, -1, 2, 5, 6, 4, 1, 0, -1, -2] },
  rock: { label_ar: 'روك', label_en: 'Rock', bands: [5, 4, 1, -1, -1, 1, 3, 4, 4, 3] },
  pop: { label_ar: 'بوب', label_en: 'Pop', bands: [2, 3, 2, 0, 1, 2, 3, 2, 2, 1] },
  classical: { label_ar: 'كلاسيك', label_en: 'Classical', bands: [4, 3, 2, 1, 0, 0, -1, -1, 2, 3] },
  podcast: { label_ar: 'بودكاست', label_en: 'Podcast', bands: [-3, -2, 1, 4, 5, 5, 3, 1, -1, -2] },
};

export const FREQS = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];

export class AudioFX {
  constructor() {
    this.ctx = null;
    this.sources = new WeakMap();
    this.filters = [];
    this.gain = null;
    this.bass = null;
    this.preset = 'flat';
    this.bassBoost = 0;
    this.enabled = false;
    this.fadeTimer = null;
    this.analyser = null;
  }

  get ready() {
    return !!this.ctx;
  }

  init() {
    if (this.ctx) return this.ctx;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    try {
      this.ctx = new Ctx();
    } catch (e) {
      return null;
    }
    this.gain = this.ctx.createGain();
    this.bass = this.ctx.createBiquadFilter();
    this.bass.type = 'lowshelf';
    this.bass.frequency.value = 200;
    this.bass.gain.value = 0;
    let node = this.bass;
    this.filters = FREQS.map((f, i) => {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'peaking';
      filter.frequency.value = f;
      filter.Q.value = 1.1;
      filter.gain.value = 0;
      node.connect(filter);
      node = filter;
      return filter;
    });
    node.connect(this.gain);
    /* analyser في نفس المسار: بيمرر الصوت زي ما هو وبيغذّي الفيجوالايزر */
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.8;
    this.gain.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);
    return this.ctx;
  }

  attach(el) {
    if (!el) return;
    if (!this.init()) return;
    try {
      let src = this.sources.get(el);
      if (!src) {
        src = this.ctx.createMediaElementSource(el);
        this.sources.set(el, src);
      }
      try {
        src.disconnect();
      } catch (e) {}
      src.connect(this.bass);
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    } catch (e) {
      /* لو فشل الربط، الصوت يفضل شغال عادي بدون معادل */
    }
  }

  setPreset(name) {
    this.preset = name;
    const bands = (PRESETS[name] || PRESETS.flat).bands;
    this.filters.forEach((f, i) => {
      if (f) f.gain.value = bands[i] || 0;
    });
  }

  setBassBoost(db) {
    this.bassBoost = db;
    if (this.bass) this.bass.gain.value = db;
  }

  presets() {
    return Object.entries(PRESETS).map(([id, p]) => ({ id, ar: p.label_ar, en: p.label_en }));
  }

  /* خفض تدريجي للصوت قبل قفل مؤقّت النوم */
  fadeOut(seconds = 8, onDone) {
    if (!this.ctx || !this.gain) {
      if (onDone) onDone();
      return;
    }
    const now = this.ctx.currentTime;
    const base = this.bassBoost >= 0 ? 1 : 1;
    try {
      this.gain.gain.cancelScheduledValues(now);
      this.gain.gain.setValueAtTime(this.gain.gain.value || base, now);
      this.gain.gain.linearRampToValueAtTime(0.0001, now + seconds);
    } catch (e) {}
    clearTimeout(this.fadeTimer);
    this.fadeTimer = setTimeout(() => {
      if (onDone) onDone();
      this.resetGain();
    }, seconds * 1000 + 150);
  }

  resetGain() {
    if (!this.ctx || !this.gain) return;
    try {
      const now = this.ctx.currentTime;
      this.gain.gain.cancelScheduledValues(now);
      this.gain.gain.setValueAtTime(1, now);
    } catch (e) {}
  }
}

export const audioFX = new AudioFX();
