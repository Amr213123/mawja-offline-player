/* sources.js — مصادر التنزيل: تحويل روابط المشاركة + بحث في مصادر مجانية قانونية.
   كل ما هنا متحقَّق منه في المتصفح: اللي بيرجع CORS مفتوح بيشتغل مباشرة،
   واللي بيقفل بيظهر للمستخدم إنه يفتحه في تاب جديد. */

export function detectService(url) {
  try {
    const h = new URL(url).hostname.replace(/^www\./, '').toLowerCase();
    if (h.endsWith('drive.google.com') || h === 'docs.google.com') return 'drive';
    if (h.endsWith('dropbox.com')) return 'dropbox';
    if (h === '1drv.ms' || h.endsWith('onedrive.live.com') || h.endsWith('sharepoint.com')) return 'onedrive';
    if (h.endsWith('archive.org')) return 'archive';
    if (h.endsWith('wikimedia.org') || h.endsWith('wikipedia.org')) return 'commons';
    return null;
  } catch (e) {
    return null;
  }
}

export function driveFileId(url) {
  const m1 = /\/file\/d\/([A-Za-z0-9_-]{10,})/.exec(url);
  if (m1) return m1[1];
  const m2 = /[?&]id=([A-Za-z0-9_-]{10,})/.exec(url);
  if (m2) return m2[1];
  return null;
}

/* Google Drive: رابط تنزيل مباشر مع توكن تأكيد الملفات الكبيرة */
export function driveDirect(url) {
  const id = driveFileId(url);
  if (!id) return null;
  return `https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`;
}

/* Dropbox: dl=0 → dl=1 على الهوست المباشر */
export function dropboxDirect(url) {
  try {
    const u = new URL(url);
    if (!u.hostname.endsWith('dropbox.com')) return null;
    u.hostname = 'dl.dropboxusercontent.com';
    u.searchParams.set('dl', '1');
    return u.toString();
  } catch (e) {
    return null;
  }
}

/* OneDrive: روابط download المباشرة بتتحول، والروابط المختصرة محتاجة فتح في المتصفح */
export function oneDriveDirect(url) {
  try {
    const u = new URL(url);
    if (u.hostname === '1drv.ms') return null; // رابط مختصر: لازم يفتح في المتصفح الأول
    const resid = u.searchParams.get('resid') || u.searchParams.get('id');
    const authkey = u.searchParams.get('authkey');
    if (!resid) return null;
    const d = new URL('https://onedrive.live.com/download');
    d.searchParams.set('resid', resid);
    if (authkey) d.searchParams.set('authkey', authkey);
    return d.toString();
  } catch (e) {
    return null;
  }
}

export function convertShareLink(url) {
  const service = detectService(url);
  if (service === 'drive') {
    // متحقَّق في المتصفح: drive.usercontent.google.com بيرفض CORS، فالتنزيل جوه التطبيق مستحيل
    return { service, direct: driveDirect(url), needsTab: true, reason: 'cors' };
  }
  if (service === 'dropbox') {
    const direct = dropboxDirect(url);
    return { service, direct, needsTab: false };
  }
  if (service === 'onedrive') {
    // متحقَّق: onedrive.live.com/download بيرفض CORS كذلك
    return { service, direct: oneDriveDirect(url), needsTab: true, reason: 'cors' };
  }
  return { service, direct: url, needsTab: false };
}

/* ---------- Internet Archive ---------- */

const AUDIO_EXT = ['mp3', 'ogg', 'm4a', 'flac', 'opus', 'wav'];

export async function searchArchive(query, limit = 8) {
  const q = `(${query}) AND mediatype:(audio)`;
  const url =
    'https://archive.org/advancedsearch.php?q=' +
    encodeURIComponent(q) +
    '&fl%5B%5D=identifier&fl%5B%5D=title&fl%5B%5D=creator&rows=' +
    limit +
    '&page=1&output=json';
  const res = await fetch(url);
  if (!res.ok) throw new Error('archive-search');
  const json = await res.json();
  const docs = (json.response && json.response.docs) || [];
  const items = await Promise.all(
    docs.slice(0, limit).map(async (doc) => {
      try {
        const meta = await fetch(`https://archive.org/metadata/${encodeURIComponent(doc.identifier)}`).then((r) => r.json());
        const files = (meta.files || []).filter((f) => AUDIO_EXT.includes(String(f.name).split('.').pop().toLowerCase()));
        if (!files.length) return null;
        const file = files.sort((a, b) => Number(a.size || 0) - Number(b.size || 0))[0];
        return {
          title: doc.title || doc.identifier,
          artist: (Array.isArray(doc.creator) ? doc.creator[0] : doc.creator) || 'Internet Archive',
          url: `https://archive.org/download/${encodeURIComponent(doc.identifier)}/${encodeURIComponent(file.name)}`,
          size: Number(file.size || 0),
          source: 'archive',
        };
      } catch (e) {
        return null;
      }
    })
  );
  return items.filter(Boolean);
}

/* ---------- Wikimedia Commons ---------- */

export async function searchCommons(query, limit = 8) {
  const url =
    'https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*' +
    '&generator=search&gsrnamespace=6&gsrlimit=' +
    limit +
    '&gsrsearch=' +
    encodeURIComponent('filemime:audio ' + query) +
    '&prop=imageinfo&iiprop=url%7Cmime%7Csize%7Cextmetadata';
  const res = await fetch(url);
  if (!res.ok) throw new Error('commons-search');
  const json = await res.json();
  const pages = Object.values((json.query && json.query.pages) || {});
  return pages
    .map((p) => {
      const info = (p.imageinfo && p.imageinfo[0]) || {};
      if (!info.url) return null;
      let cleanUrl = info.url;
      try {
        const cu = new URL(info.url);
        cu.search = '';
        cleanUrl = cu.toString();
      } catch (e) {}
      return {
        title: String(p.title || '').replace(/^File:/, '').replace(/\.[a-z0-9]+$/i, ''),
        artist: 'Wikimedia Commons',
        url: cleanUrl,
        size: Number(info.size || 0),
        source: 'commons',
      };
    })
    .filter(Boolean);
}

/* مصادر بتفتح في تاب جديد بس (بتقفل CORS أو محتاجة مفتاح API) */
export const OPEN_ONLY = [
  {
    id: 'jamendo',
    name: 'Jamendo Music',
    url: 'https://www.jamendo.com/search/tracks?q=',
    note: 'بحث وموسيقى مجانية برخصة Creative Commons. التنزيل من الموقع نفسه بعد فتح التاب.',
  },
  {
    id: 'pixabay',
    name: 'Pixabay Music',
    url: 'https://pixabay.com/music/search/',
    note: 'موسيقى مجانية بدون حقوق. التنزيل من الموقع نفسه بعد فتح التاب.',
  },
];

export function openInNewTab(url) {
  const w = window.open(url, '_blank', 'noopener,noreferrer');
  if (!w) {
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
}
