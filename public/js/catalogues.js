/* catalogues.js — مكتبات حرة بتتحدث لوحدها.
   كل مصدر هنا متحقَّق منه بطلب حقيقي من المتصفح:
   - archive.org: advancedsearch + metadata بيفتحوا CORS (اتجرّب).
   - ويكيميديا كومنز: API بـ origin=* (اتجرّب).
   - ccMixter و Free Music Archive: بيقفلوا CORS / الـ API اتقفل، فبيفتحوا في تاب جديد بس.
   مفيش أي استخراج من منصات تجارية هنا. */

const IA_COLLECTIONS = {
  netlabels: { ar: 'نتلابيلز', en: 'Netlabels', coll: 'netlabels' },
  audio_music: { ar: 'صوت وموسيقى', en: 'Audio & music', coll: 'audio_music' },
  rpm78: { ar: 'أسطوانات ٧٨', en: '78 rpm', coll: '78rpm' },
  live: { ar: 'حفلات مباشرة', en: 'Live shows', coll: 'etree' },
};

const AR_BEST =
  'mediatype:audio AND (subject:"تسجيلات زمان" OR subject:"طرب" OR subject:"زمن الفن الجميل" OR subject:"Arabic music")';
const AR_NEW =
  'mediatype:audio AND language:Arabic AND (subject:"Arabic music" OR subject:"Popular music" OR subject:"Folk music")';

export const LIBRARIES = [
  {
    id: 'arabic',
    kind: 'ia',
    ar: 'عربي وشعبي',
    en: 'Arabic & folk',
    queries: [AR_BEST, AR_NEW],
    sort: 'downloads desc',
    searchable: true,
    arabicOnly: true,
    covers: false,
  },
  { id: 'netlabels', kind: 'ia', ar: 'نتلابيلز', en: 'Netlabels', coll: 'netlabels', covers: true },
  { id: 'audio_music', kind: 'ia', ar: 'صوت وموسيقى', en: 'Audio & music', coll: 'audio_music' },
  { id: 'rpm78', kind: 'ia', ar: 'أسطوانات ٧٨', en: '78 rpm', coll: '78rpm' },
  { id: 'live', kind: 'ia', ar: 'حفلات مباشرة', en: 'Live shows', coll: 'etree' },
  { id: 'commons', kind: 'commons', ar: 'ويكيميديا كومنز', en: 'Wikimedia Commons' },
];

export const OPEN_ONLY = [
  { id: 'ccmixter', ar: 'ccMixter', en: 'ccMixter', url: 'https://ccmixter.org/view/media/home', why: 'cors' },
  { id: 'fma', ar: 'Free Music Archive', en: 'Free Music Archive', url: 'https://freemusicarchive.org/', why: 'api' },
  { id: 'jamendo', ar: 'Jamendo', en: 'Jamendo', url: 'https://www.jamendo.com/', why: 'key' },
  { id: 'pixabay', ar: 'Pixabay Music', en: 'Pixabay Music', url: 'https://pixabay.com/music/', why: 'key' },
];

const CACHE_KEY = 'mawja.libs.v2';

function readCache() {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
  } catch (e) {
    return {};
  }
}

function writeCache(obj) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(obj));
  } catch (e) {}
}

export function cachedLibrary(id) {
  const all = readCache();
  return all[id] || null;
}

function saveLibrary(id, items) {
  const all = readCache();
  all[id] = { at: Date.now(), items };
  writeCache(all);
}

function archiveQueryUrl(query, rows, page, sort) {
  return (
    'https://archive.org/advancedsearch.php?q=' +
    encodeURIComponent(query) +
    '&fl%5B%5D=identifier&fl%5B%5D=title&fl%5B%5D=creator&fl%5B%5D=date&fl%5B%5D=addeddate&fl%5B%5D=mediatype' +
    '&rows=' + rows +
    '&page=' + (page || 1) +
    '&sort%5B%5D=' + encodeURIComponent(sort || 'addeddate desc') +
    '&output=json'
  );
}

function archiveSearchUrl(coll, rows) {
  return (
    'https://archive.org/advancedsearch.php?q=' +
    encodeURIComponent('collection:' + coll) +
    '&fl%5B%5D=identifier&fl%5B%5D=title&fl%5B%5D=creator&fl%5B%5D=date&fl%5B%5D=addeddate&fl%5B%5D=mediatype' +
    '&rows=' + rows +
    '&page=1&sort%5B%5D=addeddate+desc&output=json'
  );
}

/* علامات مواقع تحميل/تقطيع الفيديو والصوت: مش بنعرضها خالص */
const JUNK = /(onlymp|olymp|y2mate|ytmp3|yt5s|mp3juice|320kbps|ssyoutube|savefrom|clipconverter|youtube-?dl|yt-?dl|online ?video|mp3 ?converter|ripped from|تحميل|تنزيل|download)/i;

export function isJunk(item) {
  return JUNK.test(String(item.title || '')) || JUNK.test(String(item.artist || ''));
}

function mapArchive(doc, withCover = true) {
  const creator = Array.isArray(doc.creator) ? doc.creator[0] : doc.creator || '';
  return {
    id: 'ia:' + doc.identifier,
    identifier: doc.identifier,
    kind: 'ia',
    title: doc.title || doc.identifier,
    artist: creator,
    date: doc.date || doc.addeddate || '',
    addedAt: doc.addeddate ? Date.parse(doc.addeddate) : 0,
    cover: withCover ? 'https://archive.org/services/img/' + encodeURIComponent(doc.identifier) : '',
  };
}

export async function fetchLibrary(id, { rows = 24, page = 1, query = '' } = {}) {
  const lib = LIBRARIES.find((l) => l.id === id);
  if (!lib) throw new Error('unknown-library');
  if (lib.kind === 'ia') {
    let items;
    if (query) {
      const q =
        'mediatype:audio AND (title:("' + query + '") OR creator:("' + query + '") OR subject:("' + query + '"))';
      const res = await fetch(archiveQueryUrl(q, rows, page, 'downloads desc'));
      if (!res.ok) throw new Error('archive-' + res.status);
      const json = await res.json();
      items = ((json.response && json.response.docs) || []).filter((d) => d.identifier).map((d) => mapArchive(d, !!lib.covers));
    } else if (lib.queries) {
      const all = await Promise.all(
        lib.queries.map(async (q) => {
          const res = await fetch(archiveQueryUrl(q, rows, page, lib.sort));
          if (!res.ok) return [];
          const json = await res.json();
          return ((json.response && json.response.docs) || []).filter((d) => d.identifier).map((d) => mapArchive(d, !!lib.covers));
        })
      );
      const seen = new Set();
      items = [];
      for (const list of all) {
        for (const it of list) {
          if (seen.has(it.identifier)) continue;
          seen.add(it.identifier);
          items.push(it);
        }
      }
      // العربي الأول: العنوان أو اسم الفنان بحروف عربية يطلع قبل غيره
      const hasArabic = (v) => /[\u0600-\u06FF]/.test(String(v || ''));
      items.sort((a, b) => Number(hasArabic(b.title) || hasArabic(b.artist)) - Number(hasArabic(a.title) || hasArabic(a.artist)));
    } else {
      const res = await fetch(archiveSearchUrl(lib.coll, rows));
      if (!res.ok) throw new Error('archive-' + res.status);
      const json = await res.json();
      items = ((json.response && json.response.docs) || []).filter((d) => d.identifier).map((d) => mapArchive(d, !!lib.covers));
    }
    if (lib.arabicOnly && !query) {
      items = items.filter((it) => /[\u0600-\u06FF]/.test(String(it.title || '')));
    }
    items = items.filter((it) => !isJunk(it));
    if (!query && page === 1) saveLibrary(id, items);
    return items;
  }
  // كومنز: بنقصر البحث على ملفات الموسيقى بس (تصنيف "Audio files of music")
  // وبنستبعد تسجيلات النطق (Lingua Libre) والكلام المنطوق.
  const base = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*';
  const searchUrl =
    base +
    '&generator=search&gsrnamespace=6&gsrlimit=' + rows +
    '&gsrsort=create_timestamp_desc' +
    '&gsrsearch=' + encodeURIComponent('filemime:audio incategory:"Audio files of music"') +
    '&prop=imageinfo&iiprop=url%7Csize%7Cmime%7Cextmetadata';
  const res = await fetch(searchUrl);
  if (!res.ok) throw new Error('commons-' + res.status);
  const json = await res.json();
  let pages = Object.values((json.query && json.query.pages) || {});

  if (pages.length < 5) {
    const fallback =
      base +
      '&generator=search&gsrnamespace=6&gsrlimit=' + rows +
      '&gsrsort=create_timestamp_desc' +
      '&gsrsearch=' + encodeURIComponent('filemime:audio music -intitle:LL-Q -incategory:"Lingua Libre pronunciation"') +
      '&prop=imageinfo&iiprop=url%7Csize%7Cmime%7Cextmetadata';
    const res2 = await fetch(fallback);
    if (res2.ok) {
      const j2 = await res2.json();
      const more = Object.values((j2.query && j2.query.pages) || {});
      const seen = new Set(pages.map((p) => p.pageid));
      pages = pages.concat(more.filter((p) => !seen.has(p.pageid)));
    }
  }

  const cleanArtist = (v) => {
    if (!v) return '';
    return String(v)
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 80);
  };

  const items = pages
    .map((p) => {
      const info = (p.imageinfo && p.imageinfo[0]) || {};
      if (!info.url) return null;
      const title = String(p.title || '').replace(/^File:/, '');
      if (/^LL-Q/i.test(title) || /pronunciation/i.test(title)) return null;
      let cleanUrl = info.url;
      try {
        const u = new URL(info.url);
        u.search = '';
        cleanUrl = u.toString();
      } catch (e) {}
      const meta = info.extmetadata || {};
      return {
        id: 'wc:' + p.pageid,
        kind: 'commons',
        title: title.replace(/\.[a-z0-9]+$/i, ''),
        artist: cleanArtist(meta.Artist && meta.Artist.value) || 'Wikimedia Commons',
        date: (meta.DateTimeOriginal && meta.DateTimeOriginal.value) || '',
        addedAt: 0,
        cover: '', // كومنز بيرجّع أيقونة مكبر الصوت كصورة مصغّرة للملفات الصوتية، فبنستخدم التدرّج بدالها
        url: cleanUrl,
        size: Number(info.size || 0),
      };
    })
    .filter(Boolean)
    .filter((it) => !isJunk(it));
  saveLibrary(id, items);
  return items;
}

const resolved = new Map();

/* آيتم أرشيف بيتحوّل لملف صوت واحد عند الطلب (ميتادتا) */
export async function resolveItem(item) {
  if (item.url) return item;
  if (resolved.has(item.identifier)) return resolved.get(item.identifier);
  const res = await fetch('https://archive.org/metadata/' + encodeURIComponent(item.identifier));
  if (!res.ok) throw new Error('metadata-' + res.status);
  const json = await res.json();
  const files = (json.files || []).filter((f) => /\.(mp3|ogg|m4a|flac)$/i.test(f.name || ''));
  const audio = files
    .filter((f) => /\.mp3$/i.test(f.name))
    .sort((a, b) => Number(a.size || 0) - Number(b.size || 0))[0] || files[0];
  if (!audio) throw new Error('no-audio');
  const out = {
    ...item,
    url: 'https://archive.org/download/' + encodeURIComponent(item.identifier) + '/' + encodeURIComponent(audio.name),
    size: Number(audio.size || 0),
    trackTitle: (json.metadata && json.metadata.title) || item.title,
  };
  resolved.set(item.identifier, out);
  return out;
}

/* أحدث اللي ظهر في المكتبات الحرة — بيغذّي تبويب «جديد».
   كل المصادر دي بترجع الأحدث الأول، فبناخد أول صفحة ونفلتر آخر ٧ أيام. */
export async function fetchRecent({ days = 7, rows = 12 } = {}) {
  const since = Date.now() - days * 86400000;
  const out = [];
  const hasArabic = (v) => /[\u0600-\u06FF]/.test(String(v || ''));
  const queries = [
    { q: 'mediatype:audio AND language:Arabic AND (subject:"Arabic music" OR subject:"طرب" OR subject:"Folk music")', arabic: true },
    { q: 'mediatype:audio AND collection:netlabels', arabic: false },
    { q: 'mediatype:audio AND collection:audio_music', arabic: false },
  ];
  await Promise.all(
    queries.map(async ({ q, arabic }) => {
      try {
        const res = await fetch(archiveQueryUrl(q, rows, 1, 'addeddate desc'));
        if (!res.ok) return;
        const json = await res.json();
        for (const doc of (json.response && json.response.docs) || []) {
          if (!doc.identifier) continue;
          const it = mapArchive(doc, true);
          if (arabic && !hasArabic(it.title) && !hasArabic(it.artist)) continue;
          it.source = 'archive.org';
          it.sourcePage = 'https://archive.org/details/' + encodeURIComponent(doc.identifier);
          if (it.addedAt) out.push(it);
        }
      } catch (e) {}
    })
  );
  try {
    const url =
      'https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*' +
      '&generator=search&gsrnamespace=6&gsrlimit=' + rows +
      '&gsrsort=create_timestamp_desc' +
      '&gsrsearch=' + encodeURIComponent('filemime:audio incategory:"Audio files of music"') +
      '&prop=imageinfo&iiprop=url%7Csize%7Cmime%7Ctimestamp';
    const res = await fetch(url);
    if (res.ok) {
      const json = await res.json();
      for (const p of Object.values((json.query && json.query.pages) || {})) {
        const info = (p.imageinfo && p.imageinfo[0]) || {};
        const title = String(p.title || '').replace(/^File:/, '');
        if (!info.url || /^LL-Q/i.test(title) || /pronunciation/i.test(title)) continue;
        let cleanUrl = info.url;
        try {
          const u = new URL(info.url);
          u.search = '';
          cleanUrl = u.toString();
        } catch (e) {}
        out.push({
          id: 'wc:' + p.pageid,
          kind: 'commons',
          title: title.replace(/\.[a-z0-9]+$/i, ''),
          artist: 'Wikimedia Commons',
          date: '',
          addedAt: Date.parse(info.timestamp || '') || 0,
          cover: '',
          url: cleanUrl,
          size: Number(info.size || 0),
          source: 'commons.wikimedia.org',
          sourcePage: 'https://commons.wikimedia.org/?curid=' + p.pageid,
        });
      }
    }
  } catch (e) {}
  const seen = new Set();
  const arabicScore = (it) => Number(hasArabic(it.title)) + Number(hasArabic(it.artist));
  return out
    .filter((it) => !isJunk(it))
    .filter((it) => it.addedAt && it.addedAt >= since)
    .sort((a, b) => arabicScore(b) - arabicScore(a) || b.addedAt - a.addedAt)
    .filter((it) => {
      if (seen.has(it.id)) return false;
      seen.add(it.id);
      return true;
    });
}
