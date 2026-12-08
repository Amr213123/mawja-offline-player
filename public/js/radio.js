/* radio.js — راديو مباشر من دليل radio-browser.info المفتوح.
   مفيش مفتاح ومفيش حساب. البث محتاج نت: القائمة والمفضلة بتفضل ظاهرة أوفلاين،
   لكن التشغيل نفسه لازم اتصال. بنستبعد أي محطة على http لأن النشر على https بيمنعها. */

const BASE = 'https://de1.api.radio-browser.info/json';
const FAVS = 'mawja.radio.favs';

export const TABS = [
  { id: 'fav', ar: 'المفضلة', en: 'Favourites' },
  { id: 'eg', ar: 'مصر', en: 'Egypt' },
  { id: 'ar', ar: 'عربي', en: 'Arabic' },
  { id: 'quran', ar: 'قرآن', en: 'Quran' },
  { id: 'news', ar: 'أخبار', en: 'News' },
  { id: 'music', ar: 'موسيقى', en: 'Music' },
];

function clean(st) {
  const url = st.url_resolved || st.url || '';
  if (!/^https:\/\//i.test(url)) return null;
  const tags = String(st.tags || '')
    .split(',')
    .filter(Boolean)
    .slice(0, 3)
    .join(' · ');
  return {
    id: 'radio:' + (st.stationuuid || url),
    stationId: st.stationuuid || '',
    name: String(st.name || '').trim() || 'محطة',
    artist: [st.country || st.countrycode || '', tags].filter(Boolean).join(' · '),
    kind: 'audio',
    remote: true,
    url,
    cover: /^https:\/\//i.test(st.favicon || '') ? st.favicon : '',
    isRadio: true,
    codec: st.codec || '',
    bitrate: st.bitrate || 0,
    votes: st.votes || 0,
    clicks: st.clickcount || 0,
  };
}

async function getJSON(path) {
  const res = await fetch(BASE + path, { headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error('radio-' + res.status);
  return res.json();
}

function order(list) {
  return list
    .map(clean)
    .filter(Boolean)
    .sort((a, b) => (b.clicks || 0) - (a.clicks || 0));
}

export async function stationsFor(tab, { limit = 40, query = '' } = {}) {
  if (tab === 'fav') return favourites();
  if (query) {
    const list = await getJSON('/stations/search?name=' + encodeURIComponent(query) + '&limit=' + limit + '&order=clickcount&reverse=true&hidebroken=true');
    return order(list);
  }
  if (tab === 'eg') return order(await getJSON('/stations/bycountry/Egypt?limit=' + limit + '&order=clickcount&reverse=true&hidebroken=true'));
  if (tab === 'ar') return order(await getJSON('/stations/bylanguage/arabic?limit=' + limit + '&order=clickcount&reverse=true&hidebroken=true'));
  if (tab === 'quran') return order(await getJSON('/stations/search?tag=quran&limit=' + limit + '&order=clickcount&reverse=true&hidebroken=true'));
  if (tab === 'news') return order(await getJSON('/stations/search?tag=news&limit=' + limit + '&order=clickcount&reverse=true&hidebroken=true'));
  if (tab === 'music') return order(await getJSON('/stations/search?tag=music&limit=' + limit + '&order=clickcount&reverse=true&hidebroken=true'));
  return [];
}

export function favourites() {
  try {
    const rows = JSON.parse(localStorage.getItem(FAVS) || '[]');
    return Array.isArray(rows) ? rows : [];
  } catch (e) {
    return [];
  }
}

export function isFavourite(id) {
  return favourites().some((x) => x.id === id);
}

export function toggleFavourite(station) {
  const rows = favourites();
  const i = rows.findIndex((x) => x.id === station.id);
  if (i >= 0) {
    rows.splice(i, 1);
    localStorage.setItem(FAVS, JSON.stringify(rows));
    return false;
  }
  rows.unshift({
    id: station.id,
    stationId: station.stationId || '',
    name: station.name,
    artist: station.artist || '',
    kind: 'audio',
    remote: true,
    url: station.url,
    cover: station.cover || '',
    isRadio: true,
  });
  localStorage.setItem(FAVS, JSON.stringify(rows.slice(0, 60)));
  return true;
}
