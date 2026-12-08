/* player.js — محرّك التشغيل: قائمة انتظار، تكرار، عشوائي، سرعة، مؤقّت نوم،
   وأزرار شاشة القفل عبر Media Session API. */

import { blobs } from './db.js';

const AUDIO_EXT = ['mp3', 'm4a', 'aac', 'wav', 'flac', 'ogg', 'oga', 'opus', 'weba'];

export function extOf(name = '') {
  const m = /\.([a-z0-9]+)$/i.exec(name.trim());
  return m ? m[1].toLowerCase() : '';
}

export function kindOf(name = '', mime = '') {
  const ext = extOf(name);
  if (AUDIO_EXT.includes(ext)) return 'audio';
  if (['mp4', 'mov', 'webm', 'm4v', 'ogv', 'mkv'].includes(ext)) return 'video';
  if (mime.startsWith('audio/')) return 'audio';
  if (mime.startsWith('video/')) return 'video';
  return null;
}

export class Player {
  constructor({ onState, onTrack, onQueue, onToast }) {
    this.onState = onState || (() => {});
    this.onTrack = onTrack || (() => {});
    this.onQueue = onQueue || (() => {});
    this.onToast = onToast || (() => {});

    this.audio = document.getElementById('audioEl');
    this.video = document.getElementById('videoEl');

    this.queue = [];
    this.playOrder = [];
    this.orderPos = -1;
    this.repeat = 'off'; // off | all | one
    this.shuffleOn = false;
    this.speed = 1;
    this.el = null;
    this.currentUrl = null;
    this.loadingId = null;
    this.sleepEndsAt = 0;
    this.sleepEndOfTrack = false;
    this.sleepInterval = null;
    this.artCache = new Map();

    for (const el of [this.audio, this.video]) {
      el.addEventListener('play', () => this.emit());
      el.addEventListener('pause', () => this.emit());
      el.addEventListener('timeupdate', () => this.tick());
      el.addEventListener('durationchange', () => this.emit());
      el.addEventListener('loadedmetadata', () => this.emit());
      el.addEventListener('ended', () => this.handleEnded());
      el.addEventListener('error', () => {
        if (el === this.el && this.currentTrack) {
          this.onToast('تعذّر تشغيل الملف', 'error');
          this.next(true);
        }
      });
    }

    this.setupMediaSession();
  }

  /* ---------- state ---------- */

  get currentTrack() {
    if (this.orderPos < 0 || !this.playOrder.length) return null;
    return this.queue[this.playOrder[this.orderPos]] || null;
  }

  get currentIndex() {
    if (this.orderPos < 0 || !this.playOrder.length) return -1;
    return this.playOrder[this.orderPos];
  }

  get playing() {
    return !!this.el && !this.el.paused && !this.el.ended;
  }

  get duration() {
    if (!this.el) return 0;
    const d = this.el.duration;
    return isFinite(d) ? d : (this.currentTrack?.duration || 0);
  }

  get currentTime() {
    return this.el ? this.el.currentTime || 0 : 0;
  }

  get sleepRemaining() {
    if (!this.sleepEndsAt) return 0;
    return Math.max(0, Math.round((this.sleepEndsAt - Date.now()) / 1000));
  }

  state() {
    return {
      playing: this.playing,
      currentTime: this.currentTime,
      duration: this.duration,
      track: this.currentTrack,
      queueLength: this.queue.length,
      repeat: this.repeat,
      shuffle: this.shuffleOn,
      speed: this.speed,
      sleepRemaining: this.sleepRemaining,
      sleepEndOfTrack: this.sleepEndOfTrack,
      loading: !!this.loadingId,
      live: !!(this.currentTrack && this.currentTrack.remote),
    };
  }

  emit() {
    this.onState(this.state());
    const st = this.playing ? 'playing' : 'paused';
    if (this._lastMediaState !== st) {
      this._lastMediaState = st;
      this.setMediaState(st);
    }
  }

  tick() {
    if (this.sleepEndsAt && Date.now() >= this.sleepEndsAt) {
      this.clearSleep();
      this.pause();
      this.onToast('خلص مؤقّت النوم', 'info');
    }
    this.updatePositionState();
    this.onState(this.state());
  }

  /* ---------- queue ---------- */

  buildOrder(keepCurrent = true) {
    const n = this.queue.length;
    const idxs = Array.from({ length: n }, (_, i) => i);
    if (this.shuffleOn) {
      for (let i = idxs.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [idxs[i], idxs[j]] = [idxs[j], idxs[i]];
      }
      if (keepCurrent && this.currentTrack) {
        const cur = this.currentIndex;
        const p = idxs.indexOf(cur);
        if (p > 0) {
          idxs.splice(p, 1);
          idxs.unshift(cur);
        }
      }
    }
    this.playOrder = idxs;
    if (keepCurrent && this.currentTrack) {
      this.orderPos = Math.max(0, idxs.indexOf(this.currentIndex));
    }
    this.onQueue();
  }

  setQueue(list, startIndex = 0, { autoplay = true } = {}) {
    this.queue = list.slice();
    this.shuffleOn = false;
    this.buildOrder(false);
    this.orderPos = Math.min(Math.max(0, startIndex), Math.max(0, this.queue.length - 1));
    if (!this.queue.length) {
      this.stop();
      return;
    }
    this.loadCurrent(autoplay);
  }

  enqueueNext(track) {
    const at = this.currentIndex;
    const insertAt = at >= 0 ? at + 1 : this.queue.length;
    this.queue.splice(insertAt, 0, track);
    const cur = this.currentTrack;
    this.buildOrder(false);
    if (cur) {
      this.orderPos = this.playOrder.findIndex((i) => this.queue[i] === cur);
      if (this.orderPos < 0) this.orderPos = 0;
    }
    this.onQueue();
    this.onToast('هيتشغل بعد كده', 'info');
  }

  addToQueue(track, playIfEmpty = true) {
    this.queue.push(track);
    const wasEmpty = this.queue.length === 1;
    this.buildOrder(true);
    this.onQueue();
    if (wasEmpty && playIfEmpty) {
      this.orderPos = 0;
      this.loadCurrent(true);
    }
  }

  removeFromQueue(index) {
    const isCurrent = index === this.currentIndex;
    this.queue.splice(index, 1);
    if (!this.queue.length) {
      this.stop();
      return;
    }
    const cur = isCurrent ? null : this.currentTrack;
    this.buildOrder(false);
    if (cur) {
      this.orderPos = Math.max(0, this.playOrder.findIndex((i) => this.queue[i] === cur));
    } else {
      this.orderPos = Math.min(this.orderPos, this.playOrder.length - 1);
      if (this.orderPos < 0) this.orderPos = 0;
    }
    this.onQueue();
    if (isCurrent) this.loadCurrent(this.playing);
  }

  clearQueue() {
    this.stop();
  }

  /* ---------- transport ---------- */

  async loadCurrent(autoplay = true) {
    const track = this.currentTrack;
    if (!track) return;
    const el = track.kind === 'video' ? this.video : this.audio;
    const other = el === this.audio ? this.video : this.audio;
    other.pause();
    if (other !== el) {
      other.removeAttribute('src');
      other.load();
    }
    if (this.el && this.el !== el) this.el.pause();

    this.loadingId = track.id;
    this.onState(this.state());
    try {
      let srcUrl;
      if (track.remote && track.url) {
        srcUrl = track.url;
        el.removeAttribute('crossorigin');
      } else {
        const rec = await blobs.get(track.id);
        if (!rec || !rec.blob) throw new Error('missing-blob');
        if (this.currentUrl) URL.revokeObjectURL(this.currentUrl);
        this.currentUrl = URL.createObjectURL(rec.blob);
        srcUrl = this.currentUrl;
        el.removeAttribute('crossorigin');
      }
      this.el = el;
      el.src = srcUrl;
      el.playbackRate = this.speed;
      el.load();
      this.loadingId = null;
      this.updateMediaSession(track);
      this.onTrack(track);
      this.onState(this.state());
      if (autoplay) {
        try {
          await el.play();
        } catch (e) {
          this.onState(this.state());
        }
      }
    } catch (e) {
      this.loadingId = null;
      this.onState(this.state());
      if (String(e.message) === 'missing-blob') {
        this.onToast('الملف مش محفوظ على الجهاز — استورده تاني', 'error');
      } else {
        this.onToast('تعذّر تحميل الملف', 'error');
      }
      // نتخطى الملف التالف بدل ما نقف
      setTimeout(() => this.next(true), 400);
    }
  }

  setMediaState(state) {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.playbackState = state;
    } catch (e) {}
  }

  async play() {
    if (!this.currentTrack) return;
    if (!this.el || !this.el.src) return this.loadCurrent(true);
    try {
      await this.el.play();
    } catch (e) {
      /* المتصفح ممكن يرفض بدون تفاعل */
    }
    this.emit();
  }

  pause() {
    if (this.el) this.el.pause();
    this.emit();
  }

  toggle() {
    if (this.playing) this.pause();
    else this.play();
  }

  next(auto = false) {
    if (!this.playOrder.length) return;
    if (auto && this.repeat === 'one' && this.el) {
      this.el.currentTime = 0;
      this.el.play().catch(() => {});
      return;
    }
    if (this.orderPos >= this.playOrder.length - 1) {
      if (this.repeat === 'all' || !auto) {
        this.orderPos = 0;
        this.loadCurrent(true);
      } else {
        this.pause();
        this.emit();
      }
      return;
    }
    this.orderPos += 1;
    this.loadCurrent(true);
  }

  prev() {
    if (!this.playOrder.length) return;
    if (this.currentTime > 3) {
      this.seek(0);
      return;
    }
    if (this.orderPos <= 0) {
      this.orderPos = this.repeat === 'all' ? this.playOrder.length - 1 : 0;
    } else {
      this.orderPos -= 1;
    }
    this.loadCurrent(true);
  }

  handleEnded() {
    if (this.sleepEndOfTrack) {
      this.clearSleep();
      this.pause();
      return;
    }
    this.next(true);
  }

  seek(sec) {
    if (this.currentTrack && this.currentTrack.remote) return; // البث المباشر مالوش تقديم/تأخير
    if (!this.el || !isFinite(this.el.duration)) return;
    this.el.currentTime = Math.max(0, Math.min(this.el.duration - 0.05, sec));
    this.emit();
  }

  seekBy(delta) {
    this.seek(this.currentTime + delta);
  }

  setSpeed(v) {
    this.speed = v;
    if (this.el) this.el.playbackRate = v;
    this.emit();
  }

  cycleRepeat() {
    this.repeat = this.repeat === 'off' ? 'all' : this.repeat === 'all' ? 'one' : 'off';
    this.emit();
    return this.repeat;
  }

  setShuffle(on) {
    this.shuffleOn = typeof on === 'boolean' ? on : !this.shuffleOn;
    this.buildOrder(true);
    this.emit();
    return this.shuffleOn;
  }

  stop() {
    if (this.el) {
      this.el.pause();
      this.el.removeAttribute('src');
      this.el.load();
    }
    if (this.currentUrl) {
      URL.revokeObjectURL(this.currentUrl);
      this.currentUrl = null;
    }
    this.queue = [];
    this.playOrder = [];
    this.orderPos = -1;
    this.el = null;
    this.clearSleep();
    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = null;
      navigator.mediaSession.playbackState = 'none';
    }
    this.onQueue();
    this.emit();
  }

  /* ---------- sleep timer ---------- */

  setSleep(minutes) {
    this.clearSleep();
    if (!minutes) {
      this.emit();
      return;
    }
    if (minutes === 'end') {
      this.sleepEndOfTrack = true;
      this.emit();
      return;
    }
    this.sleepEndsAt = Date.now() + minutes * 60 * 1000;
    this.sleepInterval = setInterval(() => {
      if (Date.now() >= this.sleepEndsAt) {
        this.clearSleep();
        this.pause();
        this.onToast('خلص مؤقّت النوم', 'info');
      } else {
        this.emit();
      }
    }, 1000);
    this.emit();
  }

  clearSleep() {
    if (this.sleepInterval) clearInterval(this.sleepInterval);
    this.sleepInterval = null;
    this.sleepEndsAt = 0;
    this.sleepEndOfTrack = false;
  }

  /* ---------- media session ---------- */

  artworkFor(track) {
    if (!track) return [];
    if (track.cover) return [{ src: track.cover, sizes: '512x512', type: 'image/png' }];
    if (this.artCache.has(track.id)) return this.artCache.get(track.id);
    const size = 512;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const [c1, c2] = gradientFor(track);
    const g = ctx.createLinearGradient(0, 0, size, size);
    g.addColorStop(0, c1);
    g.addColorStop(1, c2);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = `700 ${size * 0.42}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const letter = (track.name || '?').trim().charAt(0).toUpperCase();
    ctx.fillText(letter, size / 2, size / 2 + size * 0.02);
    let urls = [];
    try {
      const data = c.toDataURL('image/png');
      urls = [{ src: data, sizes: `${size}x${size}`, type: 'image/png' }];
    } catch (e) {
      urls = [];
    }
    this.artCache.set(track.id, urls);
    if (this.artCache.size > 40) {
      const first = this.artCache.keys().next().value;
      this.artCache.delete(first);
    }
    return urls;
  }

  setupMediaSession() {
    if (!('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    const safe = (action, fn) => {
      try {
        ms.setActionHandler(action, fn);
      } catch (e) {}
    };
    safe('play', () => this.play());
    safe('pause', () => this.pause());
    safe('previoustrack', () => this.prev());
    safe('nexttrack', () => this.next());
    safe('seekbackward', (d) => this.seekBy(-(d.seekOffset || 10)));
    safe('seekforward', (d) => this.seekBy(d.seekOffset || 10));
    safe('seekto', (d) => {
      if (typeof d.seekTime === 'number') this.seek(d.seekTime);
    });
    safe('stop', () => {
      this.pause();
      this.seek(0);
    });
  }

  updateMediaSession(track) {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.name,
        artist: track.artist || track.folderName || 'موجة',
        album: track.album || track.folderName || 'موجة',
        artwork: this.artworkFor(track),
      });
      navigator.mediaSession.playbackState = this.playing ? 'playing' : 'paused';
    } catch (e) {}
  }

  updatePositionState() {
    if (!('mediaSession' in navigator) || !navigator.mediaSession.setPositionState) return;
    if (this.currentTrack && this.currentTrack.remote) return;
    const d = this.duration;
    if (!d || !isFinite(d) || d <= 0) return;
    try {
      navigator.mediaSession.setPositionState({
        duration: d,
        playbackRate: this.speed,
        position: Math.min(this.currentTime, d),
      });
    } catch (e) {}
  }
}

/* لون ثابت لكل ملف مشتق من اسمه — بيدّي شكل حلو للمكتبة بدون صور */
export function gradientFor(track) {
  const name = (track && (track.name || track.fileName)) || '';
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
  const pairs = [
    ['#6366f1', '#8b5cf6'],
    ['#0ea5e9', '#6366f1'],
    ['#f59e0b', '#ef4444'],
    ['#10b981', '#0ea5e9'],
    ['#ec4899', '#8b5cf6'],
    ['#f97316', '#f43f5e'],
    ['#14b8a6', '#22c55e'],
    ['#7c3aed', '#2563eb'],
  ];
  return pairs[h % pairs.length];
}
