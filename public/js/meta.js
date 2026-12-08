/* meta.js — مكتبة البيانات الوصفية: التصنيفات، الفنانين، قوالب القوائم، وتطبيع البحث العربي.
   الملف ده مابيشيلش أي صوت. كل اللي فيه أوصاف: اسم التصنيف، اسم الفنان، قاعدة القائمة. */

/* ---------------- تطبيع البحث العربي ----------------
   ١ حذف التشكيل والتطويل
   ٢ توحيد الألف (أ إ آ ٱ ← ا)
   ٣ توحيد الياء (ى ← ي)
   ٤ التاء المربوطة (ة ← ه)
   ٥ الواو والياء المهموزة (ؤ ← و، ئ ← ي)
   ٦ حذف علامات الترقيم والمسافات الزايدة
   ٧ تحويل الأرقام العربية-الهندية لاتينية */

const TASHKEEL = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

export function norm(input) {
  let s = String(input == null ? '' : input);
  s = s.replace(TASHKEEL, '');
  s = s.replace(/[أإآٱ]/g, 'ا');
  s = s.replace(/ى/g, 'ي');
  s = s.replace(/ة/g, 'ه');
  s = s.replace(/ؤ/g, 'و');
  s = s.replace(/ئ/g, 'ي');
  for (let i = 0; i < 10; i++) {
    s = s.split(AR_DIGITS[i]).join(String(i));
    s = s.split(FA_DIGITS[i]).join(String(i));
  }
  s = s.replace(/[^\p{L}\p{N}\s]/gu, ' ');
  s = s.replace(/[_\u0640]/g, ' ');
  return s.replace(/\s+/g, ' ').trim().toLowerCase();
}

/* العربيزي: 3←ع 7←ح 5←خ 2←ء 8←غ 9←ق
   في البحث اللاتيني بنحوّلها للحرف اللاتيني المكافئ عشان «3amr diab» توصل لـ«Amr Diab». */
const ARABIZI_LATIN = { 3: 'a', 7: 'h', 5: 'kh', 2: 'a', 8: 'gh', 9: 'q' };

export function latinKey(input) {
  let s = String(input == null ? '' : input)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '');
  s = s.replace(/[235789]/g, (d) => ARABIZI_LATIN[d] || '');
  s = s.replace(/[^a-z\s]/g, ' ');
  return s.replace(/\s+/g, ' ').trim();
}

/* نسخة تانية بتشيل الأرقام بدل ما تحوّلها: «3amr» ← «amr» */
export function latinBare(input) {
  let s = String(input == null ? '' : input).toLowerCase();
  s = s.replace(/[^a-z\s]/g, ' ');
  return s.replace(/\s+/g, ' ').trim();
}

/* ---------------- البيانات ---------------- */

export const state = {
  ready: false,
  genres: [],
  moods: [],
  artists: [],
  templates: [],
  byId: new Map(),
  byNorm: new Map(),
  byLatin: new Map(),
};

function addLatin(map, key, artist) {
  if (!key) return;
  const k = latinKey(key);
  if (!k) return;
  if (!map.has(k)) map.set(k, artist);
}

export async function load() {
  if (state.ready) return true;
  try {
    const [g, a, t] = await Promise.all([
      fetch('./data/genres.json').then((r) => (r.ok ? r.json() : null)),
      fetch('./data/artists.json').then((r) => (r.ok ? r.json() : null)),
      fetch('./data/playlist_templates.json').then((r) => (r.ok ? r.json() : null)),
    ]);
    state.genres = (g && g.genres) || [];
    state.moods = (g && g.moods) || [];
    state.artists = (a && a.artists) || [];
    state.templates = (t && t.templates) || [];
    rebuildIndexes();
    state.ready = true;
    return true;
  } catch (err) {
    state.ready = false;
    return false;
  }
}

export function rebuildIndexes() {
  state.byId = new Map(state.genres.map((x) => [x.code, x]));
  state.byNorm = new Map();
  state.byLatin = new Map();
  for (const art of state.artists) {
    const keys = [art.name_search, norm(art.name_ar), ...(art.aliases_search || []), ...(art.aliases || []).map(norm)];
    for (const k of keys) {
      if (!k) continue;
      if (!state.byNorm.has(k)) state.byNorm.set(k, art);
    }
    addLatin(state.byLatin, art.name_latin, art);
    for (const al of art.aliases || []) addLatin(state.byLatin, al, art);
  }
}

export const genreById = (code) => state.byId.get(code) || null;
export const genreLabel = (code) => (state.byId.get(code) || {}).ar || '';
export const genreShort = (code) => (state.byId.get(code) || {}).short || genreLabel(code);
export const genreColor = (code) => (state.byId.get(code) || {}).color || '#6366f1';
export const genreIcon = (code) => (state.byId.get(code) || {}).icon || 'music';
export const moodLabel = (code) => (state.moods.find((m) => m.code === code) || {}).ar || '';
export const genreMoods = (code) => (state.byId.get(code) || {}).moods || [];

/* ---------------- مطابقة الفنان ---------------- */

export function findArtist(name) {
  const raw = String(name || '').trim();
  if (!raw) return null;
  const n = norm(raw);
  if (n && state.byNorm.has(n)) return state.byNorm.get(n);
  // مطابقة جزئية: «أم كلثوم - حفلة» أو «Om Kalsoum live»
  for (const [k, art] of state.byNorm) {
    if (k.length >= 4 && n.includes(k)) return art;
  }
  const lk = latinKey(raw);
  const lb = latinBare(raw);
  if (lk && state.byLatin.has(lk)) return state.byLatin.get(lk);
  if (lb && state.byLatin.has(lb)) return state.byLatin.get(lb);
  for (const [k, art] of state.byLatin) {
    if (k.length >= 5 && (lk.includes(k) || lb.includes(k))) return art;
  }
  return null;
}

/* كل الأسماء اللاتينية للفنان (الاسم + المرادفات) عشان البحث اللاتيني يوصل لأي كتابة */
function latinBundle(art) {
  return [art.name_latin, ...(art.aliases || [])].filter(Boolean).join(' | ');
}

/* «الفنان - الأغنية.mp3» ← فنان + عنوان */
export function splitName(fileName) {
  const base = String(fileName || '').replace(/\.[a-z0-9]{2,5}$/i, '').replace(/_/g, ' ').trim();
  const parts = base.split(/\s+[-–—]\s+/);
  if (parts.length >= 2) {
    const a = findArtist(parts[0]);
    const b = findArtist(parts[1]);
    if (a && !b) return { artist: a, title: parts.slice(1).join(' - ') };
    if (b && !a) return { artist: b, title: parts[0] };
    if (parts[0].length <= 28) return { artistName: parts[0], title: parts.slice(1).join(' - ') };
  }
  return { title: base };
}

/* بيظبط الفنان والتصنيف على التراك لو لسه مفيهوش */
export function classify(track) {
  if (!state.ready || !track) return track;
  if (!track.artist) {
    const guess = splitName(track.fileName || track.name);
    if (guess.artistName) track.artist = guess.artistName;
    if (guess.artist) {
      track.artist = guess.artist.name_ar;
      track.artistId = guess.artist.id;
      track.artistLatin = latinBundle(guess.artist);
      if (!track.genre && guess.artist.genres && guess.artist.genres.length) track.genre = guess.artist.genres[0];
      if (!track.moods || !track.moods.length) track.moods = genreMoods(track.genre);
      if (guess.title && guess.title !== track.name) track.titleGuess = guess.title;
      return track;
    }
  }
  const art = findArtist(track.artist);
  if (art) {
    track.artistId = art.id;
    track.artistLatin = latinBundle(art);
    track.artist = art.name_ar;
    if (!track.genre && art.genres && art.genres.length) track.genre = art.genres[0];
  }
  if (track.genre && (!track.moods || !track.moods.length)) track.moods = genreMoods(track.genre);
  return track;
}

/* ---------------- البحث ---------------- */

function haystack(track) {
  if (track.__si) return track.__si;
  const arParts = [track.name, track.artist, track.album, genreLabel(track.genre), (track.moods || []).map(moodLabel).join(' ')];
  const laParts = [track.artistLatin, track.nameLatin, track.albumLatin];
  const si = { ar: norm(arParts.filter(Boolean).join(' | ')), la: laParts.filter(Boolean).map(latinKey).join(' | ') };
  try {
    Object.defineProperty(track, '__si', { value: si, configurable: true, writable: true, enumerable: false });
  } catch (e) {
    /* ignore */
  }
  return si;
}

export function invalidate(track) {
  if (track) delete track.__si;
}

export function matchQuery(track, rawQuery) {
  const q = String(rawQuery || '').trim();
  if (!q) return true;
  const si = haystack(track);
  const nq = norm(q);
  if (nq && si.ar.includes(nq)) return true;
  const l1 = latinKey(q);
  const l2 = latinBare(q);
  for (const cand of [l1, l2]) {
    if (cand && cand.length >= 2 && si.la.includes(cand)) return true;
  }
  return false;
}

/* ---------------- قوالب القوائم ----------------
   القائمة بتظهر لما المكتبة فيها ٥ تراكات على الأقل مطابقة لقاعدتها. */

export function tracksForRule(rule, tracks) {
  if (!rule) return [];
  let list = tracks.slice();
  if (rule.dynamic === 'most_played') {
    list = list.filter((tr) => tr.playCount).sort((a, b) => (b.playCount || 0) - (a.playCount || 0));
    return list.slice(0, rule.size || 50);
  }
  if (rule.genres && rule.genres.length) list = list.filter((tr) => rule.genres.includes(tr.genre));
  if (rule.artist) {
    const art = findArtist(rule.artist);
    const key = art ? art.id : null;
    list = list.filter((tr) => (key && tr.artistId === key) || norm(tr.artist || '') === norm(rule.artist));
  }
  if (rule.moods && rule.moods.length) {
    const withMood = list.filter((tr) => (tr.moods || []).some((m) => rule.moods.includes(m)));
    if (withMood.length >= (rule.min_tracks || 5)) list = withMood;
  }
  list.sort((a, b) => (b.playCount || 0) - (a.playCount || 0) || String(a.name).localeCompare(String(b.name), 'ar'));
  return list.slice(0, rule.size || 50);
}

export function availableTemplates(tracks) {
  const out = [];
  for (const tpl of state.templates) {
    const list = tracksForRule(tpl.rule, tracks);
    const min = (tpl.rule && tpl.rule.min_tracks) || 5;
    if (list.length >= min) out.push({ tpl, count: list.length, tracks: list });
  }
  return out;
}

export function artistCount() {
  return state.artists.length;
}
