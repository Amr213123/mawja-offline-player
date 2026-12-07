/* save.js — حفظ الملفات على جهاز المستخدم (خارج التطبيق)
   ثلاث طرق: رابط تنزيل عادي (كل المنصات)، File System Access API (كروم)،
   ومشاركة الملفات عبر navigator.share (آيفون/أندرويد حيث مدعومة). */

import * as db from './db.js';
import { t, fmtSize } from './i18n.js';

export const canFSFile = () => typeof window.showSaveFilePicker === 'function';
export const canFSDir = () => typeof window.showDirectoryPicker === 'function';
export const canShareFiles = (files) => {
  try {
    return !!navigator.canShare && !!files && navigator.canShare({ files });
  } catch (e) {
    return false;
  }
};

export async function blobFor(track) {
  const rec = await db.blobs.get(track.id);
  if (!rec || !rec.blob) throw new Error('missing-blob');
  return rec.blob;
}

export function fileNameFor(track) {
  return track.fileName || `${track.name}.${track.ext || 'bin'}`;
}

export function fileFor(track, blob) {
  return new File([blob], fileNameFor(track), { type: track.mime || blob.type || 'application/octet-stream' });
}

/* رابط تنزيل عادي: بينزل في مجلد التنزيلات وبانل في تطبيق الملفات */
export function anchorDownload(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 4000);
}

export async function saveViaPicker(track) {
  const blob = await blobFor(track);
  const handle = await window.showSaveFilePicker({
    suggestedName: fileNameFor(track),
    types: [
      {
        description: track.kind === 'video' ? 'Video' : 'Audio',
        accept: { [track.mime || (track.kind === 'video' ? 'video/mp4' : 'audio/mpeg')]: ['.' + (track.ext || 'mp3')] },
      },
    ],
  });
  const w = await handle.createWritable();
  await w.write(blob);
  await w.close();
}

export async function shareFiles(tracks) {
  const files = [];
  for (const tr of tracks) files.push(fileFor(tr, await blobFor(tr)));
  if (!canShareFiles(files)) throw new Error('share-unsupported');
  await navigator.share({ files, title: tracks.length === 1 ? tracks[0].name : t('save_many_title') });
}

/* حفظ مجموعة: مجلد يختاره المستخدم (كروم) */
export async function saveManyToDirectory(tracks, onProgress) {
  const dir = await window.showDirectoryPicker({ mode: 'readwrite' });
  const used = new Set();
  let ok = 0;
  const failed = [];
  for (let i = 0; i < tracks.length; i++) {
    const tr = tracks[i];
    if (onProgress) onProgress(i, tracks.length, tr.name);
    try {
      const blob = await blobFor(tr);
      let name = fileNameFor(tr);
      if (used.has(name)) {
        const dot = name.lastIndexOf('.');
        const base = dot > 0 ? name.slice(0, dot) : name;
        const ext = dot > 0 ? name.slice(dot) : '';
        let n = 2;
        while (used.has(`${base} (${n})${ext}`)) n++;
        name = `${base} (${n})${ext}`;
      }
      used.add(name);
      const fh = await dir.getFileHandle(name, { create: true });
      const w = await fh.createWritable();
      await w.write(blob);
      await w.close();
      ok++;
    } catch (e) {
      failed.push(tr.name);
    }
  }
  if (onProgress) onProgress(tracks.length, tracks.length, '');
  return { ok, failed };
}

/* حفظ مجموعة: روابط تنزيل متتابعة (كل المنصات) */
export async function saveManyByDownload(tracks, onProgress) {
  let ok = 0;
  const failed = [];
  for (let i = 0; i < tracks.length; i++) {
    const tr = tracks[i];
    if (onProgress) onProgress(i, tracks.length, tr.name);
    try {
      const blob = await blobFor(tr);
      anchorDownload(blob, fileNameFor(tr));
      ok++;
    } catch (e) {
      failed.push(tr.name);
    }
    await new Promise((r) => setTimeout(r, 450));
  }
  if (onProgress) onProgress(tracks.length, tracks.length, '');
  return { ok, failed };
}

/* حفظ مجموعة: مشاركة على دفعات (آيفون/أندرويد) */
export async function shareMany(tracks, onProgress) {
  const BATCH = 8;
  let ok = 0;
  const failed = [];
  for (let i = 0; i < tracks.length; i += BATCH) {
    const chunk = tracks.slice(i, i + BATCH);
    if (onProgress) onProgress(i, tracks.length, chunk[0] ? chunk[0].name : '');
    try {
      await shareFiles(chunk);
      ok += chunk.length;
    } catch (e) {
      if (e && e.name === 'AbortError') {
        // المستخدم قفل نافذة المشاركة
        break;
      }
      failed.push(...chunk.map((c) => c.name));
    }
    await new Promise((r) => setTimeout(r, 350));
  }
  if (onProgress) onProgress(tracks.length, tracks.length, '');
  return { ok, failed };
}

export function totalSizeOf(tracks) {
  return tracks.reduce((s, tr) => s + (tr.size || 0), 0);
}

export { fmtSize };
