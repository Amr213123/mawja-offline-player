/* updates.js — تحديث الكتالوج من غير ما نلمس الكود.
   التطبيق بيقرا ملف صغير (data/catalog-updates.json) فيه نسخة وتاريخ وإضافات:
   فنانين جداد، تصحيحات سنين، وقوالب قوائم جديدة. الملف بيتحفظ على الجهاز،
   وبيتطبّق كل مرة من غير نت، والطلب بيتبعت بس لما النسخة اللي على السيرفر تكون أحدث.
   مفيش سيرفر: ده ملف ثابت في الريبو، تحديثه = استبداله. */

import * as meta from './meta.js';

const KEY = 'mawja.catalog.delta';
const VKEY = 'mawja.catalog.version';

export const state = { version: 0, updated: '', applied: false, checked: false, error: '' };

function readStored() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || 'null');
  } catch (e) {
    return null;
  }
}

function writeStored(delta) {
  try {
    localStorage.setItem(KEY, JSON.stringify(delta));
    localStorage.setItem(VKEY, String(delta.version || 0));
  } catch (e) {}
}

export function storedVersion() {
  try {
    return Number(localStorage.getItem(VKEY) || 0);
  } catch (e) {
    return 0;
  }
}

/* دمج الإضافات فوق البيانات المدمجة في التطبيق */
export function apply(delta) {
  if (!delta || !meta.state.ready) return false;
  let artistsChanged = false;
  for (const art of delta.artists || []) {
    if (!art || !art.name_ar) continue;
    const key = meta.norm(art.name_ar);
    const existing = meta.state.artists.find((a) => (art.id && a.id === art.id) || meta.norm(a.name_ar) === key);
    if (existing) {
      Object.assign(existing, art);
      existing.name_search = existing.name_search || key;
      existing.aliases_search = (existing.aliases || []).map(meta.norm);
      artistsChanged = true;
    } else {
      meta.state.artists.push({
        id: art.id || 'art_upd_' + meta.state.artists.length,
        aliases: [],
        aliases_search: [],
        genres: [],
        ...art,
        name_search: art.name_search || key,
      });
      artistsChanged = true;
    }
  }
  if (artistsChanged) meta.rebuildIndexes();

  for (const tpl of delta.templates || []) {
    if (!tpl || !tpl.id || !tpl.name) continue;
    const i = meta.state.templates.findIndex((x) => x.id === tpl.id);
    if (i >= 0) meta.state.templates[i] = tpl;
    else meta.state.templates.push(tpl);
  }

  state.version = Number(delta.version || 0);
  state.updated = delta.updated || '';
  state.applied = true;
  return true;
}

/* تصحيحات السنين على الملفات اللي عند المستخدم */
export function applyYearFixes(tracks) {
  const fixes = (readStored() || {}).yearFixes || [];
  if (!fixes.length || !tracks) return 0;
  let changed = 0;
  for (const tr of tracks) {
    for (const fix of fixes) {
      if (!fix || !fix.year) continue;
      const artistOk = !fix.artist || meta.norm(tr.artist || '') === meta.norm(fix.artist);
      const nameOk = !fix.track || meta.norm(tr.name || '').includes(meta.norm(fix.track));
      if (artistOk && nameOk && tr.year !== fix.year) {
        tr.year = fix.year;
        changed++;
      }
    }
  }
  return changed;
}

export async function init() {
  const stored = readStored();
  if (stored) apply(stored);
  state.checked = true;
  try {
    // revalidate بس: لو الملف ما اتغيرش، المتصفح بيرجّع 304 ومفيش تحميل تاني
    const res = await fetch('./data/catalog-updates.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error('http-' + res.status);
    const delta = await res.json();
    const current = stored ? Number(stored.version || 0) : 0;
    if (Number(delta.version || 0) > current) {
      writeStored(delta);
      apply(delta);
    }
  } catch (e) {
    state.error = 'offline';
  }
  return state;
}
