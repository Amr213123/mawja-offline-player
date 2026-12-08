/* app.js — موجة | Mawja
   تطبيق مشغّل وسائط يعمل بدون إنترنت. كل البيانات على الجهاز (IndexedDB). */

import * as db from './db.js';
import { t, setLang, getLang, applyStaticI18n, fmtDuration, fmtSize, fmtCountdown } from './i18n.js';
import { Player, kindOf, extOf, gradientFor } from './player.js';
import * as saveApi from './save.js';
import * as sourcesApi from './sources.js';
import * as catalogues from './catalogues.js';
import * as meta from './meta.js';
import * as updates from './updates.js';
import * as radio from './radio.js';
import { audioFX } from './audio-fx.js';
import { visualizer, LOOKS, PALETTES } from './visualizer.js';

/* ---------------- state ---------------- */

const S = {
  view: 'library',
  tracks: [],
  folders: [],
  playlists: [],
  settings: { theme: 'light', lang: 'ar', pin: null, sort: 'name', sortDir: 1 },
  search: '',
  folderFilter: 'all',
  genre: 'all',
  mood: 'all',
  filesFolder: null,
  openPlaylistId: null,
  downloads: [],
  smart: 'all',
  select: { on: false, ids: [] },
  bulk: { active: false, done: 0, total: 0, label: '', stop: false },
  libs: { source: 'arabic', items: [], loading: false, at: 0, err: '', cached: false, query: '', page: 1, more: false },
  srcResults: [],
  srcQuery: '',
  new: { items: [], loading: false, err: '', at: 0 },
  radio: { tab: 'eg', items: [], loading: false, err: '', q: '' },
  installPrompt: null,
  installed: false,
  importing: false,
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

const els = {};

/* ---------------- icons ---------------- */

const ICONS = {
  play: '<svg viewBox="0 0 24 24"><path d="M8 5.2c0-.8.9-1.3 1.6-.9l9 6.1c.6.4.6 1.3 0 1.7l-9 6.1c-.7.4-1.6-.1-1.6-.9V5.2Z"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M7 4.5h3.2v15H7zM13.8 4.5H17v15h-3.2z"/></svg>',
  next: '<svg viewBox="0 0 24 24"><path d="M6 5.5c0-.7.8-1.2 1.4-.8l7.6 5.4c.5.4.5 1.2 0 1.6L7.4 17c-.6.4-1.4 0-1.4-.8V5.5ZM17 4.5h2.2v15H17z"/></svg>',
  prev: '<svg viewBox="0 0 24 24"><path d="M18 5.5c0-.7-.8-1.2-1.4-.8L9 10.1c-.5.4-.5 1.2 0 1.6l7.6 5.3c.6.4 1.4 0 1.4-.8V5.5ZM4.8 4.5H7v15H4.8z"/></svg>',
  more: '<svg viewBox="0 0 24 24"><circle cx="12" cy="5.5" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="12" cy="18.5" r="1.9"/></svg>',
  folder: '<svg viewBox="0 0 24 24"><path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h3.2c.5 0 1 .24 1.33.65l.86 1.1c.13.16.33.25.54.25h7.07A2.5 2.5 0 0 1 21 9.5v7A2.5 2.5 0 0 1 18.5 19h-13A2.5 2.5 0 0 1 3 16.5v-9Z"/></svg>',
  music: '<svg viewBox="0 0 24 24"><path d="M9 18.5a2.75 2.75 0 1 1-1.5-2.45V6.4c0-.5.34-.93.83-1.04l8-1.8c.7-.16 1.37.38 1.37 1.1v10.2a2.75 2.75 0 1 1-1.5-2.45V6.9l-5.7 1.28v10.3Z"/></svg>',
  video: '<svg viewBox="0 0 24 24"><path d="M4 7a3 3 0 0 1 3-3h7a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7Zm14.2 2.6 2.3-1.6c.6-.4 1.5 0 1.5.8v6.4c0 .8-.9 1.2-1.5.8l-2.3-1.6V9.6Z"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M11 4.5h2v6.5h6.5v2H13v6.5h-2V13H4.5v-2H11V4.5Z"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M9 3.5h6l.6 1.5H20v2H4V5h4.4L9 3.5ZM6 8h12l-.8 11.2c-.06.9-.8 1.6-1.7 1.6H8.5c-.9 0-1.64-.7-1.7-1.6L6 8Z"/></svg>',
  edit: '<svg viewBox="0 0 24 24"><path d="M4 16.9 15.6 5.3l3.1 3.1L7.1 20H4v-3.1ZM17 3.9l1.4-1.4a1.6 1.6 0 0 1 2.3 0l.8.8a1.6 1.6 0 0 1 0 2.3L20.1 7 17 3.9Z"/></svg>',
  link: '<svg viewBox="0 0 24 24"><path d="M10.6 13.4a4 4 0 0 1 0-5.7l2.8-2.8a4 4 0 1 1 5.7 5.7l-1.4 1.4-1.4-1.4 1.4-1.4a2 2 0 1 0-2.9-2.9l-2.8 2.8a2 2 0 0 0 0 2.9l-1.4 1.4Zm2.8-2.8a4 4 0 0 1 0 5.7l-2.8 2.8a4 4 0 1 1-5.7-5.7l1.4-1.4 1.4 1.4-1.4 1.4a2 2 0 1 0 2.9 2.9l2.8-2.8a2 2 0 0 0 0-2.9l1.4-1.4Z"/></svg>',
  upload: '<svg viewBox="0 0 24 24"><path d="M12 3 6.5 8.5 8 10l3-3v9h2V7l3 3 1.5-1.5L12 3ZM5 18v2h14v-2H5Z"/></svg>',
  shuffle: '<svg viewBox="0 0 24 24"><path d="M16.5 4 21 8.5 16.5 13l-1.4-1.4 2-2.1H15c-1 0-1.6.4-2.4 1.4l-1 1.2-1.3-1.6.9-1.1C12.3 7.1 13.3 6.5 15 6.5h2.1l-2-2.1L16.5 4ZM3 6.5h3.6c1.7 0 2.7.6 3.8 2l4.1 5c.8 1 1.4 1.4 2.4 1.4h2.1l-2-2.1 1.4-1.4L21 16l-4.5 4.5-1.4-1.4 2-2.1H17c-1.7 0-2.7-.6-3.8-2l-4.1-5C8.3 8.9 7.7 8.5 6.6 8.5H3v-2ZM3 15.5h3.6c.7 0 1.2.1 1.7.5l1.2 1.4 1.3-1.6-1-1.2c-.9-1-1.9-1.1-3.2-1.1H3v2Z"/></svg>',
  repeat: '<svg viewBox="0 0 24 24"><path d="M7 5h10a4 4 0 0 1 4 4v1h-2V9a2 2 0 0 0-2-2H7V4.5L3.5 7.5 7 10.5V5Zm10 14H7a4 4 0 0 1-4-4v-1h2v1a2 2 0 0 0 2 2h10v2.5l3.5-3-3.5-3V19Z"/></svg>',
  repeat1: '<svg viewBox="0 0 24 24"><path d="M7 5h10a4 4 0 0 1 4 4v1h-2V9a2 2 0 0 0-2-2H7V4.5L3.5 7.5 7 10.5V5Zm10 14H7a4 4 0 0 1-4-4v-1h2v1a2 2 0 0 0 2 2h10v2.5l3.5-3-3.5-3V19Z"/><text x="10.2" y="15.6" font-size="8" font-weight="700" fill="currentColor" stroke="none">1</text></svg>',
  queue: '<svg viewBox="0 0 24 24"><path d="M4 5.5h11v2H4v-2Zm0 5h11v2H4v-2Zm0 5h7v2H4v-2ZM17.5 9.5 21 12l-3.5 2.5v-5Z"/></svg>',
  timer: '<svg viewBox="0 0 24 24"><path d="M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16Zm1 4v4.3l3 1.7-1 1.7-4-2.3V8h2Z"/></svg>',
  speed: '<svg viewBox="0 0 24 24"><path d="M12 4a9 9 0 0 1 7.5 13.9l-1.6-1.1A7 7 0 1 0 5 16.8l-1.6 1.1A9 9 0 0 1 12 4Zm4.3 4.1 1.4 1.4-4.2 4.2a2 2 0 1 1-1.4-1.4l4.2-4.2Z"/></svg>',
  heart: '<svg viewBox="0 0 24 24"><path d="M12 20.3 4.9 13.4A4.4 4.4 0 0 1 12 7.5a4.4 4.4 0 0 1 7.1 5.9L12 20.3Z"/></svg>',
  heartOn: '<svg viewBox="0 0 24 24"><path d="M12 20.3 4.9 13.4A4.4 4.4 0 0 1 12 7.5a4.4 4.4 0 0 1 7.1 5.9L12 20.3Z"/></svg>',
  chevronDown: '<svg viewBox="0 0 24 24"><path d="M12 15.5 5.5 9 7 7.5l5 5 5-5L18.5 9 12 15.5Z"/></svg>',
  chevronStart: '<svg viewBox="0 0 24 24"><path d="M15.5 5 9 11.5l6.5 6.5 1.4-1.4-5-5.1 5-5.1L15.5 5Z"/></svg>',
  chevronEnd: '<svg viewBox="0 0 24 24"><path d="M8.5 5 15 11.5 8.5 18l-1.4-1.4 5-5.1-5-5.1L8.5 5Z"/></svg>',
  download: '<svg viewBox="0 0 24 24"><path d="M11 3h2v10.2l3.1-3.1 1.4 1.4L12 17 6.5 11.5l1.4-1.4L11 13.2V3ZM5 19h14v2H5v-2Z"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M9.6 16.2 5.4 12l-1.4 1.4 5.6 5.6L20.5 8 19.1 6.6 9.6 16.2Z"/></svg>',
  lock: '<svg viewBox="0 0 24 24"><path d="M12 2.5a4.5 4.5 0 0 0-4.5 4.5V10H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1.5V7A4.5 4.5 0 0 0 12 2.5Zm-2.5 4.5a2.5 2.5 0 0 1 5 0V10h-5V7Z"/></svg>',
  globe: '<svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm6.9 8h-3a13 13 0 0 0-1.6-5.5A7 7 0 0 1 18.9 11ZM12 5.2c.9 1.3 1.7 3.3 1.8 5.8h-3.6c.1-2.5.9-4.5 1.8-5.8ZM5.1 11a7 7 0 0 1 4.6-5.5A13 13 0 0 0 8.1 11h-3Zm0 2h3c.1 2.2.6 4 1.6 5.5A7 7 0 0 1 5.1 13Zm5 0h3.8c-.1 2.5-.9 4.5-1.9 5.8-.9-1.3-1.7-3.3-1.9-5.8Zm4.2 5.5c1-1.5 1.5-3.3 1.6-5.5h3a7 7 0 0 1-4.6 5.5Z"/></svg>',
  moon: '<svg viewBox="0 0 24 24"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z"/></svg>',
  sun: '<svg viewBox="0 0 24 24"><path d="M12 6.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11ZM11 1.5h2v3h-2v-3Zm0 18h2v3h-2v-3Zm8.5-8.5v2h3v-2h-3Zm-18 0v2h3v-2h-3Zm14.6-6.1 1.4 1.4 2.1-2.1-1.4-1.4-2.1 2.1ZM4.4 18.2l1.4 1.4 2.1-2.1-1.4-1.4-2.1 2.1Zm13.3 1.4 1.4-1.4-2.1-2.1-1.4 1.4 2.1 2.1ZM4.4 5.8l2.1 2.1 1.4-1.4-2.1-2.1-1.4 1.4Z"/></svg>',
  info: '<svg viewBox="0 0 24 24"><path d="M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19Zm1 14h-2v-6h2v6Zm0-8h-2v-2h2v2Z"/></svg>',
  storage: '<svg viewBox="0 0 24 24"><path d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3H4V6Zm0 6h16v3H4v-3Zm0 6h16v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2Z"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12 19 17.6 17.6 19 12 13.4 6.4 19 5 17.6 10.6 12 5 6.4 6.4 5Z"/></svg>',
  arrowUp: '<svg viewBox="0 0 24 24"><path d="M12 4 5.5 10.5 7 12l4-4v12h2V8l4 4 1.5-1.5L12 4Z"/></svg>',
  arrowDown: '<svg viewBox="0 0 24 24"><path d="M12 20 18.5 13.5 17 12l-4 4V4h-2v12l-4-4-1.5 1.5L12 20Z"/></svg>',
  list: '<svg viewBox="0 0 24 24"><path d="M4 5.5h16v2H4v-2Zm0 5.5h16v2H4v-2Zm0 5.5h16v2H4v-2Z"/></svg>',
  search: '<svg viewBox="0 0 24 24"><path d="M10.5 3a7.5 7.5 0 1 0 4.7 13.4l4.2 4.2 1.4-1.4-4.2-4.2A7.5 7.5 0 0 0 10.5 3Zm0 2a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11Z"/></svg>',
  move: '<svg viewBox="0 0 24 24"><path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h3.2c.5 0 1 .24 1.33.65l.86 1.1c.13.16.33.25.54.25h7.07A2.5 2.5 0 0 1 21 9.5v7A2.5 2.5 0 0 1 18.5 19h-13A2.5 2.5 0 0 1 3 16.5v-9Z"/></svg>',
  install: '<svg viewBox="0 0 24 24"><path d="M11 3h2v8.2l2.6-2.6 1.4 1.4-5 5-5-5 1.4-1.4L11 11.2V3ZM5 17h14v2H5v-2Z"/></svg>',
  wave: '<svg viewBox="0 0 24 24"><path d="M3 12h2v0h-2Zm4-4h2v8H7v-8Zm4-3h2v14h-2V5Zm4 4h2v6h-2V9Zm4 2h2v2h-2v-2Z"/></svg>',
  star: '<svg viewBox="0 0 24 24"><path d="M12 3.2 14.6 9l6.3.6-4.8 4.2 1.4 6.2L12 16.8 6.5 20l1.4-6.2L3.1 9.6 9.4 9 12 3.2Z"/></svg>',
  disc: '<svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 6.4a2.6 2.6 0 1 0 0 5.2 2.6 2.6 0 0 0 0-5.2Z"/></svg>',
  spark: '<svg viewBox="0 0 24 24"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z"/></svg>',
  bolt: '<svg viewBox="0 0 24 24"><path d="M13 2 5 13h5l-1 9 8-11h-5l1-9Z"/></svg>',
  mic: '<svg viewBox="0 0 24 24"><path d="M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Zm-6 8h2a4 4 0 0 0 8 0h2a6 6 0 0 1-5 5.9V20h3v2H8v-2h3v-3.1A6 6 0 0 1 6 11Z"/></svg>',
  film: '<svg viewBox="0 0 24 24"><path d="M3 5h18v14H3V5Zm2 2v2h2V7H5Zm12 0v2h2V7h-2ZM5 11v2h2v-2H5Zm12 0v2h2v-2h-2ZM5 15v2h2v-2H5Zm12 0v2h2v-2h-2ZM9 7v10h6V7H9Z"/></svg>',
  flag: '<svg viewBox="0 0 24 24"><path d="M6 3h2v18H6V3Zm3 1h10l-2 4 2 4H9V4Z"/></svg>',
  speaker: '<svg viewBox="0 0 24 24"><path d="M4 9h3l4-3.5v13L7 15H4V9Zm11-1.6a5 5 0 0 1 0 9.2v-2.2a3 3 0 0 0 0-4.8V7.4Zm0-3.4a8.5 8.5 0 0 1 0 16v-2.2a6.3 6.3 0 0 0 0-11.6V4Z"/></svg>',
};

const icon = (name) => ICONS[name] || '';

/* ---------------- helpers ---------------- */

function esc(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function toast(message, kind = 'info', ms = 2600) {
  const wrap = els.toastWrap;
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = message;
  wrap.appendChild(el);
  setTimeout(() => {
    el.style.transition = 'opacity .2s';
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 220);
  }, ms);
}

/* ---------------- modals ---------------- */

function closeOverlay() {
  els.overlayRoot.innerHTML = '';
  els.overlayRoot.dataset.open = '';
}

function openSheet(html, { onMount, dismissable = true } = {}) {
  els.overlayRoot.innerHTML = `<div class="overlay" data-overlay="1"><div class="sheet" role="dialog">${html}</div></div>`;
  const overlay = els.overlayRoot.querySelector('.overlay');
  if (dismissable) {
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeOverlay();
    });
  }
  const sheet = els.overlayRoot.querySelector('.sheet');
  if (onMount) onMount(sheet);
  return sheet;
}

function openPrompt({ title, label, value = '', placeholder = '', confirmText, onConfirm, type = 'text' }) {
  const sheet = openSheet(
    `<div class="sheet-grip"></div>
     <div class="sheet-title">${esc(title)}</div>
     ${label ? `<label class="row-sub" style="display:block;margin-bottom:8px">${esc(label)}</label>` : ''}
     <input class="text-input" id="promptInput" type="${type}" value="${esc(value)}" placeholder="${esc(placeholder)}" inputmode="${type === 'number' ? 'numeric' : 'text'}" />
     <div class="sheet-actions">
       <button class="btn" data-act="cancel">${esc(t('cancel'))}</button>
       <button class="btn primary" data-act="ok">${esc(confirmText || t('save'))}</button>
     </div>`,
    {
      onMount(sheet) {
        const input = sheet.querySelector('#promptInput');
        setTimeout(() => input.focus(), 60);
        const submit = () => {
          const v = input.value.trim();
          if (!v) return;
          closeOverlay();
          onConfirm(v);
        };
        sheet.querySelector('[data-act="ok"]').addEventListener('click', submit);
        sheet.querySelector('[data-act="cancel"]').addEventListener('click', closeOverlay);
        input.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') submit();
        });
      },
    }
  );
  return sheet;
}

function openConfirm({ title, body, confirmText, danger = false, onConfirm }) {
  return openSheet(
    `<div class="sheet-grip"></div>
     <div class="sheet-title">${esc(title)}</div>
     <p class="sheet-text">${esc(body)}</p>
     <div class="sheet-actions">
       <button class="btn" data-act="cancel">${esc(t('cancel'))}</button>
       <button class="btn ${danger ? 'danger' : 'primary'}" data-act="ok">${esc(confirmText || t('ok'))}</button>
     </div>`,
    {
      onMount(sheet) {
        sheet.querySelector('[data-act="cancel"]').addEventListener('click', closeOverlay);
        sheet.querySelector('[data-act="ok"]').addEventListener('click', () => {
          closeOverlay();
          onConfirm();
        });
      },
    }
  );
}

function openMenu(title, items) {
  const rows = items
    .map(
      (it, i) =>
        `<button class="menu-item ${it.danger ? 'danger' : ''}" data-mi="${i}">${icon(it.icon || 'chevronEnd')}<span>${esc(it.label)}</span></button>`
    )
    .join('');
  return openSheet(
    `<div class="sheet-grip"></div><div class="sheet-title">${esc(title)}</div><div class="menu-list">${rows}</div>`,
    {
      onMount(sheet) {
        sheet.querySelectorAll('[data-mi]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const item = items[Number(btn.dataset.mi)];
            closeOverlay();
            setTimeout(() => item.onSelect && item.onSelect(), 30);
          });
        });
      },
    }
  );
}

/* ---------------- theme + language ---------------- */

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#0d1017' : '#f4f5f8');
}

async function setTheme(theme) {
  S.settings.theme = theme;
  applyTheme(theme);
  await db.settings.set('theme', theme);
  renderCurrentView();
}

async function setLanguage(lang) {
  S.settings.lang = lang;
  setLang(lang);
  await db.settings.set('lang', lang);
  applyStaticI18n();
  renderNowPlayingSkeleton();
  renderCurrentView();
  updateNowPlaying(player.state());
  renderTabbar();
}

const ACCENTS = {
  indigo: ['#4f46e5', '#7c3aed'],
  teal: ['#0f766e', '#0ea5e9'],
  amber: ['#b45309', '#f59e0b'],
  rose: ['#be123c', '#f43f5e'],
  green: ['#15803d', '#22c55e'],
};

function applyLook() {
  const root = document.documentElement;
  const pair = ACCENTS[S.settings.accent] || ACCENTS.indigo;
  root.style.setProperty('--accent', pair[0]);
  root.style.setProperty('--accent-2', pair[1]);
  root.dataset.accent = S.settings.accent;
  root.dataset.amoled = S.settings.amoled ? '1' : '0';
  root.dataset.numerals = S.settings.numerals ? 'western' : 'arabic';
  root.dataset.motion = S.settings.reduceMotion ? 'reduced' : 'full';
}

function renderTabbar() {
  $$('#tabbar .tab').forEach((tab) => {
    const name = tab.dataset.tab;
    const map = { library: ['library', 'files', 'playlist'], new: ['new'], libs: ['libs'], downloads: ['downloads'], settings: ['settings'] };
    tab.classList.toggle('active', (map[name] || [name]).includes(S.view));
  });
}

/* ---------------- routing ---------------- */

function setView(view, opts = {}) {
  S.view = view;
  if (opts.playlistId !== undefined) S.openPlaylistId = opts.playlistId;
  $$('.view').forEach((v) => v.classList.toggle('active', v.dataset.view === view));
  renderTabbar();
  renderCurrentView();
  if (view === 'libs') loadLibs(false);
  if (view === 'new') loadNew(false);
  if (view === 'radio') loadRadio(false);
  window.scrollTo({ top: 0 });
}

function renderCurrentView() {
  switch (S.view) {
    case 'library':
      renderLibrary();
      break;
    case 'playlists':
      renderPlaylists();
      break;
    case 'playlist':
      renderPlaylistDetail();
      break;
    case 'files':
      renderFiles();
      break;
    case 'libs':
      renderLibs();
      break;
    case 'new':
      renderNew();
      break;
    case 'radio':
      renderRadio();
      break;
    case 'downloads':
      renderDownloads();
      break;
    case 'settings':
      renderSettings();
      break;
    default:
      break;
  }
}

/* ---------------- data helpers ---------------- */

async function classifyLibrary() {
  if (!meta.state.ready) return;
  let changed = 0;
  for (const tr of S.tracks) {
    const key = (x) => `${x.genre}|${x.artistId || ''}|${(x.moods || []).join(',')}`;
    const before = key(tr);
    meta.classify(tr);
    if (key(tr) !== before) {
      changed++;
      await db.tracks.save(tr);
    }
  }
  const years = updates.applyYearFixes(S.tracks);
  if (years) {
    for (const tr of S.tracks) if (tr.year) await db.tracks.save(tr);
    changed += years;
  }
  if (changed) renderCurrentView();
}

async function reloadData() {
  const [tracks, folders, playlists] = await Promise.all([db.tracks.all(), db.folders.all(), db.playlists.all()]);
  S.tracks = tracks.sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  S.folders = folders.sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  S.playlists = playlists.sort((a, b) => (a.order || 0) - (b.order || 0));
}

function folderById(id) {
  return S.folders.find((f) => f.id === id) || null;
}

function folderPath(id) {
  const out = [];
  let cur = folderById(id);
  let guard = 0;
  while (cur && guard++ < 20) {
    out.unshift(cur);
    cur = cur.parentId ? folderById(cur.parentId) : null;
  }
  return out;
}

function folderLabel(id) {
  if (!id) return t('root');
  const p = folderPath(id);
  return p.map((f) => f.name).join(' / ');
}

function descendantFolderIds(id) {
  const ids = [id];
  const walk = (parent) => {
    S.folders.filter((f) => f.parentId === parent).forEach((f) => {
      ids.push(f.id);
      walk(f.id);
    });
  };
  walk(id);
  return ids;
}

function trackKindIcon(track) {
  return track.kind === 'video' ? 'video' : 'music';
}

function prettyName(fileName) {
  return fileName.replace(/\.[a-z0-9]+$/i, '').replace(/[_]+/g, ' ').trim();
}

function sortList(list, key, dir = 1) {
  const cmp = {
    name: (a, b) => a.name.localeCompare(b.name, 'ar'),
    date: (a, b) => (b.addedAt || 0) - (a.addedAt || 0),
    size: (a, b) => (b.size || 0) - (a.size || 0),
    type: (a, b) => (a.kind || '').localeCompare(b.kind || '') || (a.ext || '').localeCompare(b.ext || ''),
  }[key] || ((a, b) => a.name.localeCompare(b.name, 'ar'));
  const out = list.slice().sort(cmp);
  return dir === -1 ? out.reverse() : out;
}

function visibleTracks() {
  let list = S.tracks;
  if (S.smart === 'favorites') list = list.filter((tr) => tr.favorite);
  else if (S.smart === 'recent') list = list.filter((tr) => tr.lastPlayedAt).sort((a, b) => b.lastPlayedAt - a.lastPlayedAt);
  else if (S.smart === 'added') list = list.slice().sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
  else if (S.smart === 'most') list = list.filter((tr) => tr.playCount).sort((a, b) => (b.playCount || 0) - (a.playCount || 0));
  else if (S.smart === 'never') list = list.filter((tr) => !tr.playCount);
  if (S.folderFilter !== 'all') {
    const ids = descendantFolderIds(S.folderFilter);
    list = list.filter((tr) => ids.includes(tr.folderId));
  }
  if (S.settings.hideExplicit) list = list.filter((tr) => !tr.explicit);
  if (S.genre && S.genre !== 'all') list = list.filter((tr) => tr.genre === S.genre);
  if (S.mood && S.mood !== 'all') list = list.filter((tr) => (tr.moods || []).includes(S.mood));
  const q = S.search.trim();
  if (q) {
    const lq = q.toLowerCase();
    list = list.filter((tr) => meta.matchQuery(tr, q) || (tr.fileName || '').toLowerCase().includes(lq));
  }
  return sortList(list, S.settings.sort, S.settings.sortDir);
}

function totalDuration(list) {
  return list.reduce((sum, tr) => sum + (tr.duration || 0), 0);
}

function totalSize(list) {
  return list.reduce((sum, tr) => sum + (tr.size || 0), 0);
}

async function storageInfo() {
  let usage = 0;
  let quota = 0;
  try {
    const est = await navigator.storage.estimate();
    usage = est.usage || 0;
    quota = est.quota || 0;
  } catch (e) {}
  return { usage, quota, library: totalSize(S.tracks) };
}

/* ---------------- boot ---------------- */

async function boot() {
  els.views = $('#views');
  els.miniPlayer = $('#miniPlayer');
  els.miniArt = $('#miniArt');
  els.miniTitle = $('#miniTitle');
  els.miniSub = $('#miniSub');
  els.miniToggle = $('#miniToggle');
  els.miniProgress = $('#miniProgress');
  els.nowPlaying = $('#nowPlaying');
  els.overlayRoot = $('#overlayRoot');
  els.toastWrap = $('#toastWrap');
  els.importPanel = $('#importPanel');
  els.importLabel = $('#importLabel');
  els.importCount = $('#importCount');
  els.importBar = $('#importBar');
  els.dropOverlay = $('#dropOverlay');
  els.lockScreen = $('#lockScreen');
  els.filePicker = $('#filePicker');
  els.folderPicker = $('#folderPicker');
  els.audioEl = $('#audioEl');
  els.videoEl = $('#videoEl');

  const saved = await db.settings.all();
  S.settings = {
    theme: saved.theme || 'light',
    lang: saved.lang || 'ar',
    pin: saved.pin || null,
    sort: saved.sort || 'name',
    sortDir: saved.sortDir || 1,
    accent: saved.accent || 'indigo',
    amoled: !!saved.amoled,
    numerals: saved.numerals !== false,
    reduceMotion: !!saved.reduceMotion,
    eqPreset: saved.eqPreset || 'flat',
    eqBass: saved.eqBass || 0,
    layout: saved.layout || 'list',
    aspect: saved.aspect || 'fit',
    hideExplicit: !!saved.hideExplicit,
    viz: saved.viz || 'off',
    vizPalette: saved.vizPalette || 'indigo',
    recovery: saved.recovery || null,
  };
  S.downloads = Array.isArray(saved.downloads) ? saved.downloads : [];

  setLang(S.settings.lang);
  applyTheme(S.settings.theme);
  applyLook();
  applyStaticI18n();
  await meta.load();
  await updates.init();
  await reloadData();
  await classifyLibrary();

  player = new Player({
    onState: (st) => updateNowPlaying(st),
    onTrack: () => {
      handleTrackStarted();
      renderCurrentView();
    },
    onQueue: () => {},
    onToast: (msg, kind) => toast(msg, kind),
  });
  renderNowPlayingSkeleton();
  renderCarMode();
  bindEvents();
  try {
    await restoreResume(saved.resume);
  } catch (e) {
    /* استرجاع آخر قائمة اختياري: لو فشل، التطبيق يفتح عادي */
  }
  audioFX.setPreset(S.settings.eqPreset);
  audioFX.setBassBoost(Number(S.settings.eqBass) || 0);
  S.storage = await storageInfo();
  const wanted = new URLSearchParams(location.search).get('view');
  if (wanted === 'player' && player.currentTrack) {
    setView('library');
    openNowPlaying();
  } else if (wanted && ['library', 'downloads', 'settings', 'files'].includes(wanted)) {
    setView(wanted);
  } else {
    setView('library');
  }
  renderTabbar();
  if (S.settings.pin) showLockScreen();
  registerServiceWorker();
  window.__mawjaReady = true;
}

/* ---------------- render: shared pieces ---------------- */

function storageHTML(compact = false) {
  const st = S.storage;
  const used = st ? st.library : totalSize(S.tracks);
  const quota = st ? st.quota : 0;
  const origin = st ? st.usage : 0;
  const pct = quota ? Math.min(100, Math.round((origin / quota) * 100)) : 0;
  return `<div class="card card-pad">
    <div class="card-title">${icon('storage')}<span>${esc(t('storage_used'))}</span></div>
    <div class="storage-line"><span class="storage-num">${esc(fmtSize(used))}</span>
      <span>${quota ? `${esc(t('storage_of'))} ${esc(fmtSize(quota))} · ${esc(t('storage_free'))} ${esc(fmtSize(Math.max(0, quota - origin)))}` : ''}</span></div>
    <div class="storage-bar"><span style="width:${pct}%"></span></div>
    <div class="storage-line"><span>${esc(t('storage_library'))}</span><span>${quota ? pct + '%' : ''}</span></div>
    ${compact ? '' : `<p class="row-sub" style="margin-top:10px">${esc(t('storage_hint'))}</p>
    <button class="btn sm soft" style="margin-top:12px" data-action="persist-storage">${icon('lock')}<span>${esc(t('persist_storage'))}</span></button>`}
  </div>`;
}

function trackMeta(track) {
  const parts = [];
  if (track.artist) parts.push(track.artist);
  if (track.album) parts.push(track.album);
  if (track.year) parts.push(String(track.year));
  if (track.folderId) parts.push(folderLabel(track.folderId));
  if (track.kind === 'video') parts.push(t('video'));
  if (track.duration) parts.push(fmtDuration(track.duration));
  if (track.size) parts.push(fmtSize(track.size));
  return parts.join(' · ');
}

function trackRowHTML(track, { queueIndex = -1, playlistMode = false } = {}) {
  /* المكتبة بتترسم أثناء الإقلاع قبل ما المشغّل يتولد، فلازم حماية */
  const cur = player ? player.currentTrack : null;
  const isPlaying = cur && cur.id === track.id;
  const [c1, c2] = gradientFor(track);
  const letter = esc((track.name || '?').trim().charAt(0));
  const playingArt = `<span class="eq"><span></span><span></span><span></span><span></span></span>`;
  const artInner = isPlaying
    ? playingArt
    : `<span class="art-icon">${icon(trackKindIcon(track))}</span>`;
  const selOn = S.select.on && !playlistMode;
  const selPick = selOn && S.select.ids.includes(track.id);
  const coverStyle = track.cover ? `background-image:url('${track.cover}');background-size:cover;background-position:center;` : '';
  return `<div class="track-row ${isPlaying ? 'playing' : ''} ${selPick ? 'sel' : ''}" data-action="${
    selOn ? 'toggle-select' : 'play-track'
  }" data-id="${track.id}" ${playlistMode ? 'data-playlist="1"' : ''} data-queue-index="${queueIndex}">
    ${selOn ? `<span class="sel-box">${selPick ? icon('check') : ''}</span>` : ''}
    <span class="art ${isPlaying ? 'playing' : ''} ${track.cover ? 'has-cover' : ''}" style="--c1:${c1};--c2:${c2};${coverStyle}">${
      track.cover ? '' : letter + artInner
    }</span>
    <span class="track-main">
      <span class="track-name">${esc(track.name)}</span>
      <span class="track-meta">${track.genre ? `<span class="genre-pill" style="--g:${meta.genreColor(track.genre)}">${esc(meta.genreShort(track.genre))}</span>` : ''}${esc(trackMeta(track))}</span>
    </span>
    ${track.status === 'missing' ? `<span class="track-badge warn">${esc(t('missing_blob'))}</span>` : ''}
    <button class="row-menu" data-action="${playlistMode ? 'playlist-track-menu' : 'track-menu'}" data-id="${track.id}" aria-label="${esc(t('menu'))}">${icon('more')}</button>
  </div>`;
}

function emptyHTML({ title, body, actions = '' }) {
  return `<div class="empty">
    <div class="empty-art">${icon('wave')}</div>
    <h3>${esc(title)}</h3>
    <p>${esc(body)}</p>
    ${actions ? `<div class="btn-row">${actions}</div>` : ''}
  </div>`;
}

function continueRowHTML() {
  const list = S.tracks
    .filter((tr) => tr.resumeAt > 15 && (!tr.duration || tr.resumeAt < tr.duration - 15))
    .sort((a, b) => (b.resumeAtAt || 0) - (a.resumeAtAt || 0))
    .slice(0, 4);
  if (!list.length) return '';
  return `<div class="section-title">${esc(t('continue_listening'))}</div>
    <div class="pl-strip">${list
      .map((tr) => {
        const [c1, c2] = gradientFor(tr);
        const pct = tr.duration ? Math.round((tr.resumeAt / tr.duration) * 100) : 0;
        return `<div class="pl-card" data-action="play-track" data-id="${tr.id}" style="--c1:${c1};--c2:${c2}">
          <div class="pl-cover" style="height:58px">${icon(tr.kind === 'video' ? 'video' : 'music')}</div>
          <div class="pl-name">${esc(tr.name)}</div>
          <div class="pl-sub">${esc(fmtDuration(tr.resumeAt))} · ${pct}%</div>
        </div>`;
      })
      .join('')}</div>`;
}

let lastSeekTrackId = null;
let progressSaver = 0;

function handleTrackStarted() {
  const tr = player.currentTrack;
  if (!tr) return;
  if (!tr.remote) audioFX.attach(player.el);
  applyAspect();
  applySubtitle(tr);
  if (lastSeekTrackId !== tr.id) {
    lastSeekTrackId = tr.id;
    if (tr.resumeAt && tr.resumeAt > 5) {
      const el = player.el;
      const go = () => {
        if (el && Math.abs(el.currentTime - tr.resumeAt) > 3) el.currentTime = tr.resumeAt;
        if (el) el.removeEventListener('loadedmetadata', go);
      };
      if (el && el.readyState >= 1) setTimeout(go, 60);
      else if (el) el.addEventListener('loadedmetadata', go);
    }
    if (!tr.remote) {
      tr.playCount = (tr.playCount || 0) + 1;
      tr.lastPlayedAt = Date.now();
      db.tracks.save(tr);
    }
  }
}

/* ---------------- render: library ---------------- */

function genreChipsHTML() {
  if (!meta.state.ready || !S.tracks.some((tr) => tr.genre)) return '';
  const active = S.genre && S.genre !== 'all';
  const activeMood = S.mood && S.mood !== 'all';
  return `<div class="chips genre-row">
    <button class="chip ${active || activeMood ? '' : 'active'}" data-action="open-genres">${icon('list')}<span>${esc(t('genres_title'))}</span></button>
    ${active ? `<button class="chip active genre-active" data-action="pick-genre" data-id="all" style="--g:${meta.genreColor(S.genre)}"><span class="genre-dot"></span><span>${esc(meta.genreShort(S.genre))}</span>${icon('x')}</button>` : ''}
    ${activeMood ? `<button class="chip active genre-active" data-action="pick-mood" data-id="all" style="--g:#0ea5e9"><span class="genre-dot"></span><span>${esc(meta.moodLabel(S.mood))}</span>${icon('x')}</button>` : ''}
  </div>`;
}

function openGenresSheet() {
  const counts = new Map();
  for (const tr of S.tracks) if (tr.genre) counts.set(tr.genre, (counts.get(tr.genre) || 0) + 1);
  const tiles = meta.state.genres
    .map((g) => {
      const n = counts.get(g.code) || 0;
      return `<button class="genre-tile ${S.genre === g.code ? 'active' : ''} ${n ? '' : 'empty'}" data-action="pick-genre" data-id="${g.code}" style="--g:${g.color}">
        <span class="genre-tile-icon">${icon(g.icon)}</span>
        <span class="genre-tile-name">${esc(g.ar)}</span>
        <span class="genre-tile-n">${n} ${esc(t('tracks_short'))}</span>
      </button>`;
    })
    .join('');
  openSheet(
    `<div class="sheet-grip"></div>
     <div class="sheet-title">${esc(t('genres_title'))}</div>
     <p class="page-sub" style="margin:0 0 12px">${esc(t('genres_sub'))}</p>
     <div class="genre-grid">${tiles}</div>
     <div class="section-title" style="font-size:15px;margin:4px 2px 8px">${esc(t('moods_title'))}</div>
     <div class="chips" style="padding-bottom:14px">
       ${meta.state.moods
         .filter((m) => S.tracks.some((tr) => (tr.moods || []).includes(m.code)))
         .map((m) => `<button class="chip ${S.mood === m.code ? 'active' : ''}" data-action="pick-mood" data-id="${m.code}">${esc(m.ar)}</button>`)
         .join('')}
     </div>
     <div class="sheet-actions"><button class="btn" data-act="cancel">${esc(t('cancel'))}</button>
       <button class="btn primary" data-action="pick-genre" data-id="all">${esc(t('genre_all'))}</button></div>`,
    { onMount(sheet) { sheet.querySelector('[data-act="cancel"]').addEventListener('click', closeOverlay); } }
  );
}

function renderLibrary() {
  const el = $('#view-library');
  const list = visibleTracks();
  const chips = [{ id: 'all', label: t('all_files') }, ...S.folders.map((f) => ({ id: f.id, label: folderLabel(f.id) }))];
  const chipsHTML = chips
    .map(
      (c) =>
        `<button class="chip ${S.folderFilter === c.id ? 'active' : ''}" data-action="filter-folder" data-id="${c.id}">${esc(c.label)}</button>`
    )
    .join('');

  el.innerHTML = `
    <div class="page-head">
      <div>
        <h1 class="page-title">${esc(t('lib_title'))}</h1>
        <p class="page-sub">${esc(t('count_tracks', S.tracks.length))} · ${esc(fmtSize(totalSize(S.tracks)))}</p>
      </div>
      <div class="page-actions">
        <button class="icon-btn" data-action="save-visible" aria-label="${esc(t('save_all'))}" title="${esc(t('save_all'))}">${icon('download')}</button>
        <button class="icon-btn" data-action="tab" data-tab="files" aria-label="${esc(t('files_title'))}" title="${esc(t('files_title'))}">${icon('folder')}</button>
        <button class="icon-btn" data-action="open-url" aria-label="${esc(t('add_from_url'))}" title="${esc(t('add_from_url'))}">${icon('link')}</button>
        <button class="icon-btn accent" data-action="import-files" aria-label="${esc(t('import_files'))}" title="${esc(t('import_files'))}">${icon('upload')}</button>
      </div>
    </div>
    <div class="search-wrap">${icon('search')}<input id="searchInput" class="search-input" type="search" placeholder="${esc(t('search_placeholder'))}" value="${esc(S.search)}" /></div>
    ${S.folders.length ? `<div class="chips">${chipsHTML}</div>` : ''}
    ${genreChipsHTML()}
    <div class="chips" style="padding-top:2px">
      ${['all', 'favorites', 'recent', 'added', 'most', 'never']
        .map((id) => `<button class="chip ${S.smart === id ? 'active' : ''}" data-action="smart-filter" data-id="${id}">${esc(t('smart_' + id))}</button>`)
        .join('')}
      <button class="chip" data-action="toggle-layout">${esc(S.settings.layout === 'grid' ? t('view_list') : t('view_grid'))}</button>
      <button class="chip ${S.select.on ? 'active' : ''}" data-action="toggle-select-mode">${esc(t('select'))}</button>
    </div>
    ${S.select.on ? `<div class="batch-bar">
      <span class="batch-count">${S.select.ids.length} ${esc(t('selected_n'))}</span>
      <div class="batch-actions">
        <button class="btn sm" data-action="batch-move">${esc(t('batch_move'))}</button>
        <button class="btn sm" data-action="batch-add">${esc(t('batch_add'))}</button>
        <button class="btn sm" data-action="batch-save">${esc(t('batch_save'))}</button>
        <button class="btn sm danger" data-action="batch-delete">${esc(t('batch_delete'))}</button>
        <button class="btn sm ghost" data-action="batch-exit">${esc(t('batch_exit'))}</button>
      </div>
    </div>` : ''}
    ${continueRowHTML()}
    <div class="toolbar"><button class="section-title section-link" data-action="tab" data-tab="playlists" style="margin:6px 2px 0">${esc(t('tab_playlists'))}${icon('chevronStart')}</button><button class="btn sm soft" data-action="new-playlist">${icon('plus')}<span>${esc(t('new_playlist'))}</span></button></div>
    ${S.playlists.length ? `<div class="pl-strip">${S.playlists.map((p, i) => { const [c1, c2] = PL_COLORS[i % PL_COLORS.length]; return `<div class="pl-card" data-action="open-playlist" data-id="${p.id}" style="--c1:${c1};--c2:${c2}"><div class="pl-cover" style="height:58px">${icon('list')}</div><div class="pl-name">${esc(p.name)}</div><div class="pl-sub">${esc(t('playlist_count', (p.trackIds || []).length))}</div></div>`; }).join('')}</div>` : ''}
    <div class="toolbar">
      <span class="toolbar-label">${esc(t('count_tracks', list.length))}</span>
      <select class="sort-select" id="sortSelect" aria-label="${esc(t('sort_by'))}">
        <option value="name" ${S.settings.sort === 'name' ? 'selected' : ''}>${esc(t('sort_name'))}</option>
        <option value="date" ${S.settings.sort === 'date' ? 'selected' : ''}>${esc(t('sort_date'))}</option>
        <option value="type" ${S.settings.sort === 'type' ? 'selected' : ''}>${esc(t('sort_type'))}</option>
        <option value="size" ${S.settings.sort === 'size' ? 'selected' : ''}>${esc(t('sort_size'))}</option>
      </select>
    </div>
    ${list.length ? `<div class="track-list ${S.settings.layout === 'grid' ? 'grid' : ''}">${list.map((tr) => trackRowHTML(tr)).join('')}</div>` : S.tracks.length ? emptyHTML({ title: t('no_results'), body: t('search_placeholder') }) : emptyHTML({ title: t('no_tracks_title'), body: t('no_tracks_body'), actions: `<button class="btn primary" data-action="import-files">${icon('upload')}<span>${esc(t('import_files'))}</span></button><button class="btn" data-action="import-folder">${icon('folder')}<span>${esc(t('import_folder'))}</span></button>` })}
    <div class="footer-note">${esc(t('offline_ready'))} · ${esc(t('wake_lock_hint'))}</div>
  `;

  const search = el.querySelector('#searchInput');
  if (search) {
    search.addEventListener('input', () => {
      S.search = search.value;
      const pos = search.selectionStart;
      renderLibrary();
      const next = $('#searchInput');
      if (next) {
        next.focus();
        next.setSelectionRange(pos, pos);
      }
    });
  }
  const sortSel = el.querySelector('#sortSelect');
  if (sortSel)
    sortSel.addEventListener('change', async () => {
      S.settings.sort = sortSel.value;
      S.settings.sortDir = 1;
      await db.settings.set('sort', sortSel.value);
      renderCurrentView();
    });
}

/* ---------------- render: playlists ---------------- */

const PL_COLORS = [
  ['#6366f1', '#8b5cf6'],
  ['#0ea5e9', '#22d3ee'],
  ['#f59e0b', '#f97316'],
  ['#ec4899', '#f43f5e'],
  ['#10b981', '#14b8a6'],
];

function renderPlaylists() {
  const el = $('#view-playlists');
  const avail = meta.availableTemplates(S.tracks);
  const cards = S.playlists
    .map((p, i) => {
      const [c1, c2] = PL_COLORS[i % PL_COLORS.length];
      const count = (p.trackIds || []).length;
      return `<div class="pl-card" data-action="open-playlist" data-id="${p.id}" style="--c1:${c1};--c2:${c2}">
        <div class="pl-cover">${icon('list')}</div>
        <div class="pl-name">${esc(p.name)}</div>
        <div class="pl-sub">${esc(t('playlist_count', count))}</div>
      </div>`;
    })
    .join('');

  el.innerHTML = `
    <div class="page-head">
      <div><h1 class="page-title">${esc(t('playlists_title'))}</h1><p class="page-sub">${esc(t('playlists_sub'))}</p></div>
      <div class="page-actions"><button class="icon-btn accent" data-action="new-playlist" aria-label="${esc(t('new_playlist'))}">${icon('plus')}</button></div>
    </div>
    ${
      S.playlists.length
        ? `<div class="pl-grid">${cards}</div>`
        : avail.length
          ? `<p class="page-sub" style="margin:0 2px 10px">${esc(t('playlist_empty_body'))}</p>`
          : emptyHTML({ title: t('playlists_title'), body: t('playlist_empty_body'), actions: `<button class="btn primary" data-action="new-playlist">${icon('plus')}<span>${esc(t('new_playlist'))}</span></button>` })
    }
    ${templatesHTML()}
  `;
}

function templatesHTML() {
  const avail = meta.availableTemplates(S.tracks);
  if (!avail.length) return '';
  return `<div class="toolbar" style="margin-top:16px"><span class="section-title" style="margin:6px 2px 0">${esc(t('tpl_title'))}</span></div>
    <p class="page-sub" style="margin:0 2px 10px">${esc(t('tpl_sub'))}</p>
    <div class="tpl-list">${avail
      .map(({ tpl, count }) => {
        const g = meta.genreById((tpl.rule.genres || [])[0]);
        const color = g ? g.color : '#6366f1';
        return `<div class="tpl-card" style="--g:${color}">
          <span class="tpl-icon">${icon(g ? g.icon : 'list')}</span>
          <span class="tpl-main"><span class="tpl-name">${esc(tpl.name)}</span>
          <span class="tpl-sub">${esc(t('tpl_tracks', count))}${g ? ' · ' + esc(g.ar) : ''}</span></span>
          <button class="btn sm soft" data-action="use-template" data-id="${tpl.id}">${esc(t('tpl_add'))}</button>
        </div>`;
      })
      .join('')}</div>`;
}

function playlistTracks(pl) {
  if (!pl) return [];
  if (pl.rule) return meta.tracksForRule(pl.rule, S.tracks);
  return (pl.trackIds || []).map((id) => S.tracks.find((tr) => tr.id === id)).filter(Boolean);
}

async function useTemplate(id) {
  const tpl = meta.state.templates.find((x) => x.id === id);
  if (!tpl) return;
  const list = meta.tracksForRule(tpl.rule, S.tracks);
  const min = (tpl.rule && tpl.rule.min_tracks) || 5;
  if (list.length < min) {
    toast(t('tpl_not_enough'), 'error');
    return;
  }
  const pl = { id: db.newId('pl'), name: tpl.name, trackIds: list.map((tr) => tr.id), rule: tpl.rule, order: S.playlists.length, createdAt: Date.now() };
  await db.playlists.save(pl);
  S.playlists.push(pl);
  toast(t('tpl_added'), 'ok');
  setView('playlist', { playlistId: pl.id });
}

function renderPlaylistDetail() {
  const el = $('#view-playlist');
  const pl = S.playlists.find((p) => p.id === S.openPlaylistId);
  if (!pl) {
    setView('playlists');
    return;
  }
  const list = playlistTracks(pl);
  el.innerHTML = `
    <div class="page-head">
      <div style="display:flex;gap:8px;align-items:center">
        <button class="icon-btn ghost" data-action="tab" data-tab="playlists" aria-label="${esc(t('tab_playlists'))}">${icon('chevronStart')}</button>
        <div><h1 class="page-title" style="font-size:23px">${esc(pl.name)}</h1><p class="page-sub">${esc(t('playlist_count', list.length))}</p></div>
      </div>
      <div class="page-actions">
        <button class="icon-btn" data-action="save-playlist" data-id="${pl.id}" aria-label="${esc(t('save_device'))}">${icon('download')}</button>
        <button class="icon-btn" data-action="playlist-menu" data-id="${pl.id}" aria-label="${esc(t('menu'))}">${icon('more')}</button>
        <button class="icon-btn accent" data-action="play-playlist" data-id="${pl.id}" aria-label="${esc(t('play_all'))}">${icon('play')}</button>
      </div>
    </div>
    ${list.length ? `<div class="track-list">${list.map((tr, i) => trackRowHTML(tr, { playlistMode: true, queueIndex: i })).join('')}</div>` : emptyHTML({ title: t('playlist_empty'), body: t('playlist_empty_body') })}
  `;
}

/* ---------------- render: files ---------------- */

function renderFiles() {
  const el = $('#view-files');
  const cur = S.filesFolder;
  const subFolders = S.folders.filter((f) => (f.parentId || null) === (cur || null));
  const files = sortList(
    S.tracks.filter((tr) => (tr.folderId || null) === (cur || null)),
    S.settings.sort,
    S.settings.sortDir
  );
  const path = cur ? folderPath(cur) : [];
  const crumbs = [
    `<button class="crumb ${path.length ? '' : 'current'}" data-action="open-folder" data-id="">${esc(t('root'))}</button>`,
    ...path.map(
      (f, i) =>
        `<span class="crumb-sep">${getLang() === 'ar' ? '‹' : '›'}</span><button class="crumb ${i === path.length - 1 ? 'current' : ''}" data-action="open-folder" data-id="${f.id}">${esc(f.name)}</button>`
    ),
  ].join('');

  el.innerHTML = `
    <div class="page-head">
      <div><h1 class="page-title">${esc(t('files_title'))}</h1><p class="page-sub">${esc(t('files_sub'))}</p></div>
      <div class="page-actions">
        <button class="icon-btn" data-action="save-folder" aria-label="${esc(t('save_all'))}" title="${esc(t('save_all'))}">${icon('download')}</button>
        <button class="icon-btn" data-action="new-folder" aria-label="${esc(t('new_folder'))}">${icon('folder')}</button>
        <button class="icon-btn accent" data-action="import-here" aria-label="${esc(t('import_here'))}">${icon('upload')}</button>
      </div>
    </div>
    ${storageHTML()}
    <div style="height:14px"></div>
    <div class="crumbs">${crumbs}</div>
    <div class="toolbar">
      <span class="toolbar-label">${esc(t('items'))}: ${subFolders.length + files.length}</span>
      <select class="sort-select" id="fileSort" aria-label="${esc(t('sort_by'))}">
        <option value="name" ${S.settings.sort === 'name' ? 'selected' : ''}>${esc(t('sort_name'))}</option>
        <option value="date" ${S.settings.sort === 'date' ? 'selected' : ''}>${esc(t('sort_date'))}</option>
        <option value="type" ${S.settings.sort === 'type' ? 'selected' : ''}>${esc(t('sort_type'))}</option>
        <option value="size" ${S.settings.sort === 'size' ? 'selected' : ''}>${esc(t('sort_size'))}</option>
      </select>
    </div>
    <div class="track-list">
      ${subFolders
        .map(
          (f) => `<div class="folder-row" data-action="open-folder" data-id="${f.id}">
            <span class="folder-icon">${icon('folder')}</span>
            <span class="track-main"><span class="folder-name">${esc(f.name)}</span>
              <span class="folder-sub">${esc(t('playlist_count', S.tracks.filter((tr) => tr.folderId === f.id).length))}</span></span>
            <button class="row-menu" data-action="folder-menu" data-id="${f.id}" aria-label="${esc(t('menu'))}">${icon('more')}</button>
          </div>`
        )
        .join('')}
      ${files.map((tr) => trackRowHTML(tr)).join('')}
    </div>
    ${!subFolders.length && !files.length ? emptyHTML({ title: t('empty_folder'), body: t('files_sub'), actions: `<button class="btn primary" data-action="import-here">${icon('upload')}<span>${esc(t('import_here'))}</span></button><button class="btn" data-action="new-folder">${icon('folder')}<span>${esc(t('new_folder'))}</span></button>` }) : ''}
  `;

  const sortSel = el.querySelector('#fileSort');
  if (sortSel)
    sortSel.addEventListener('change', async () => {
      S.settings.sort = sortSel.value;
      await db.settings.set('sort', sortSel.value);
      renderFiles();
    });
}

/* ---------------- render: downloads ---------------- */

function dlLabel(d) {
  if (d.status === 'queued') return t('dl_queued');
  if (d.status === 'active') {
    const pct = d.size ? Math.round((d.received / d.size) * 100) : null;
    return pct === null ? t('dl_active') : `${pct}%`;
  }
  if (d.status === 'done') return t('dl_done');
  if (d.status === 'canceled') return t('dl_cancel');
  return t('dl_failed');
}

function renderDownloads() {
  const el = $('#view-downloads');
  if (!el) return;
  const list = S.downloads.slice().sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0));
  const rows = list
    .map((d) => {
      const pct = d.size ? Math.min(100, Math.round((d.received / d.size) * 100)) : d.status === 'done' ? 100 : 0;
      const showBar = d.status === 'active' || d.status === 'queued';
      const actions = [];
      if (d.status === 'failed' || d.status === 'canceled') actions.push(`<button class="btn sm soft" data-action="dl-retry" data-id="${d.id}">${esc(t('dl_retry'))}</button>`);
      if (d.status === 'active' || d.status === 'queued') actions.push(`<button class="btn sm" data-action="dl-cancel" data-id="${d.id}">${esc(t('dl_cancel'))}</button>`);
      if (d.status === 'done' && d.trackId) actions.push(`<button class="btn sm primary" data-action="dl-open" data-id="${d.id}">${esc(t('play'))}</button>`);
      if (d.status === 'failed') actions.push(`<button class="btn sm" data-action="src-open-tab" data-url="${esc(d.url)}">${esc(t('src_open_tab'))}</button>`);
      actions.push(`<button class="icon-btn ghost" data-action="dl-remove" data-id="${d.id}" aria-label="${esc(t('delete'))}">${icon('x')}</button>`);
      return `<div class="dl-row">
        <div class="dl-main">
          <div class="dl-name">${esc(d.name || nameFromUrl(d.url))}</div>
          <div class="dl-url">${esc(d.url)}</div>
          <div class="dl-meta">${d.size ? `${esc(fmtSize(d.received || 0))} / ${esc(fmtSize(d.size))}` : d.received ? esc(fmtSize(d.received)) : ''}
            ${d.error ? ` · ${esc(t(d.error))}` : ''}</div>
          ${showBar ? `<div class="dl-bar"><span style="width:${pct}%"></span></div>` : ''}
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;align-items:flex-end">
          <span class="dl-state ${d.status}">${esc(dlLabel(d))}</span>
          <div class="dl-actions">${actions.join('')}</div>
        </div>
      </div>`;
    })
    .join('');

  el.innerHTML = `
    <div class="page-head">
      <div><h1 class="page-title">${esc(t('downloads_title'))}</h1><p class="page-sub">${esc(t('downloads_sub'))}</p></div>
    </div>
    <div class="card card-pad">
      <div class="dl-form">
        <input class="text-input" id="dlUrl" type="url" inputmode="url" dir="ltr" placeholder="${esc(t('url_placeholder'))}" />
        <button class="btn primary" data-action="add-download">${icon('download')}<span>${esc(t('download'))}</span></button>
      </div>
      <p class="row-sub" style="margin:10px 0 0">${esc(t('dl_hint'))}</p>
    </div>
    <div class="card card-pad" style="margin-top:14px">
      <div class="card-title">${icon('link')}<span>${esc(t('sources_title'))}</span></div>
      <div class="dl-form">
        <input class="text-input" id="srcUrl" dir="ltr" placeholder="https://drive.google.com/file/d/…  ·  https://www.dropbox.com/s/…" />
        <button class="btn" data-action="src-convert">${esc(t('src_convert'))}</button>
      </div>
      <p class="row-sub" style="margin:10px 0 0">${esc(t('sources_hint'))}</p>
      <div id="srcNoteWrap"></div>
      <div class="section-title" style="margin:16px 0 8px;font-size:16px">${esc(t('sources_free'))}</div>
      <div class="dl-form">
        <input class="text-input" id="srcQuery" placeholder="${esc(t('src_search_ph'))}" value="${esc(S.srcQuery)}" />
      </div>
      <div class="chips" style="padding-top:10px">
        <button class="chip" data-src-search="archive">${esc(t('src_archive'))}</button>
        <button class="chip" data-src-search="commons">${esc(t('src_commons'))}</button>
        <button class="chip" data-src-open="https://www.jamendo.com/search/tracks?q=">${esc(t('src_jamendo'))}</button>
        <button class="chip" data-src-open="https://pixabay.com/music/search/">${esc(t('src_pixabay'))}</button>
      </div>
      <p class="row-sub" style="margin:8px 0 0">${esc(t('src_open_only'))}</p>
      ${S.srcResults.length ? `<div class="track-list" style="margin-top:10px">${S.srcResults
        .map(
          (r) => `<div class="dl-row" style="padding:10px 0">
            <div class="dl-main"><div class="dl-name">${esc(r.title)}</div>
            <div class="dl-url">${esc(r.url)}</div>
            <div class="dl-meta">${esc(r.artist || '')}${r.size ? ' · ' + esc(fmtSize(r.size)) : ''}</div></div>
            <button class="btn sm primary" data-src-dl="${esc(r.url)}">${esc(t('download'))}</button>
          </div>`
        )
        .join('')}</div>` : ''}
    </div>
    <div style="height:14px"></div>
    ${list.length ? `<div class="card">${rows}</div>` : emptyHTML({ title: t('dl_empty_title'), body: t('dl_empty_body') })}
    <div class="footer-note">${esc(t('dl_bg_note'))}</div>
  `;

  const srcUrl = el.querySelector('#srcUrl');
  const convertBtn = el.querySelector('[data-action="src-convert"]');
  if (convertBtn) convertBtn.addEventListener('click', () => handleConvert(srcUrl.value.trim()));
  const srcQuery = el.querySelector('#srcQuery');
  el.querySelectorAll('[data-src-search]').forEach((b) =>
    b.addEventListener('click', () => runSourceSearch(b.dataset.srcSearch, (srcQuery.value || '').trim()))
  );
  el.querySelectorAll('[data-src-open]').forEach((b) => b.addEventListener('click', () => sourcesApi.openInNewTab(b.dataset.url)));
  el.querySelectorAll('[data-src-dl]').forEach((b) => b.addEventListener('click', () => addDownload(b.dataset.srcDl)));
  const noteWrap = el.querySelector('#srcNoteWrap');
  if (noteWrap && S.srcNote) noteWrap.innerHTML = S.srcNote;

  const input = el.querySelector('#dlUrl');
  if (input) {
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addDownload(input.value.trim());
        input.value = '';
      }
    });
  }
}

async function saveDownloads() {
  await db.settings.set('downloads', S.downloads.map((d) => ({ ...d })));
}

function renderDownloadsIfActive() {
  if (S.view === 'downloads') renderDownloads();
}

let dlRunning = false;

function addDownload(url) {
  if (!url) return;
  const isLocalDev = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//i.test(url);
  if (!/^https:\/\//i.test(url) && !isLocalDev) {
    toast(t('err_https'), 'error', 5000);
    return;
  }
  if (isProtectedHost(url)) {
    toast(t('err_protected'), 'error', 7000);
    return;
  }
  const job = {
    id: db.newId('dl'),
    url,
    name: nameFromUrl(url),
    size: 0,
    received: 0,
    status: 'queued',
    error: '',
    trackId: null,
    startedAt: Date.now(),
  };
  S.downloads.push(job);
  saveDownloads();
  renderDownloadsIfActive();
  processDownloads();
}

async function processDownloads() {
  if (dlRunning) return;
  dlRunning = true;
  try {
    for (;;) {
      const job = S.downloads.find((d) => d.status === 'queued');
      if (!job) break;
      await runDownload(job);
    }
  } finally {
    dlRunning = false;
    renderDownloadsIfActive();
  }
}

async function runDownload(job) {
  job.status = 'active';
  job.received = 0;
  job.error = '';
  job.startedAt = Date.now();
  await saveDownloads();
  renderDownloadsIfActive();
  try {
    const res = await fetch(job.url, { mode: 'cors', credentials: 'omit' });
    if (!res.ok) throw new Error('http-' + res.status);
    const ctype = res.headers.get('content-type') || '';
    if (ctype.includes('text/html')) throw new Error('html');
    const total = Number(res.headers.get('content-length') || 0);
    job.size = total;
    const chunks = [];
    let received = 0;
    let lastPaint = 0;
    if (res.body && res.body.getReader) {
      const reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        received += value.length;
        job.received = received;
        const now = Date.now();
        if (now - lastPaint > 300) {
          lastPaint = now;
          saveDownloads();
          renderDownloadsIfActive();
        }
      }
    } else {
      const buf = await res.arrayBuffer();
      chunks.push(new Uint8Array(buf));
      job.received = buf.byteLength;
      job.size = buf.byteLength;
    }
    const blob = new Blob(chunks, { type: ctype || 'application/octet-stream' });
    const name = nameFromUrl(job.url, ctype);
    if (!kindOf(name, blob.type)) throw new Error('type');
    job.name = name;
    const file = new File([blob], name, { type: blob.type });
    const saved = await importOne(file, null);
    if (!saved.ok) throw new Error('storage');
    job.status = 'done';
    job.trackId = saved.track.id;
    job.size = blob.size;
    job.received = blob.size;
    job.finishedAt = Date.now();
    await reloadData();
    refreshStorage();
  } catch (err) {
    const msg = String(err.message || '');
    job.status = 'failed';
    job.error = msg === 'html' ? 'err_html' : msg === 'type' ? 'err_type' : msg === 'storage' ? 'import_failed' : err instanceof TypeError ? 'err_cors' : 'err_net';
  }
  await saveDownloads();
  renderDownloadsIfActive();
}

async function clearCache() {
  try {
    const keys = await caches.keys();
    await Promise.all(keys.map((k) => caches.delete(k)));
    toast(t('cache_cleared'), 'ok', 4000);
  } catch (e) {
    toast(t('error'), 'error');
  }
}

/* ---------------- render: settings ---------------- */

function renderSettings() {
  const el = $('#view-settings');
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  el.innerHTML = `
    <div class="page-head"><div><h1 class="page-title">${esc(t('settings_title'))}</h1><p class="page-sub">${esc(t('app_tagline'))}</p></div></div>

    <div class="card">
      <div class="row">
        <div class="row-main"><div class="row-title">${esc(t('theme'))}</div></div>
        <div class="seg">
          <button class="${S.settings.theme === 'light' ? 'on' : ''}" data-action="set-theme" data-theme="light">${esc(t('theme_light'))}</button>
          <button class="${S.settings.theme === 'dark' ? 'on' : ''}" data-action="set-theme" data-theme="dark">${esc(t('theme_dark'))}</button>
        </div>
      </div>
      <div class="row">
        <div class="row-main"><div class="row-title">${esc(t('language'))}</div></div>
        <div class="seg">
          <button class="${S.settings.lang === 'ar' ? 'on' : ''}" data-action="set-lang" data-lang="ar">${esc(t('arabic'))}</button>
          <button class="${S.settings.lang === 'en' ? 'on' : ''}" data-action="set-lang" data-lang="en">${esc(t('english'))}</button>
        </div>
      </div>
    </div>

    <div class="card" style="margin-top:14px">
      <div class="row">
        <div class="row-main"><div class="row-title">${esc(t('accent'))}</div></div>
        <div class="accent-row">${Object.keys(ACCENTS)
          .map((k) => `<button class="accent-dot ${S.settings.accent === k ? 'on' : ''}" data-action="set-accent" data-accent="${k}" style="background:linear-gradient(135deg,${ACCENTS[k][0]},${ACCENTS[k][1]})" aria-label="${k}"></button>`)
          .join('')}</div>
      </div>
      <div class="row"><div class="row-main"><div class="row-title">${esc(t('amoled'))}</div><div class="row-sub">${esc(t('theme_dark'))}</div></div>
        <button class="btn sm ${S.settings.amoled ? 'soft' : ''}" data-action="toggle-amoled">${esc(S.settings.amoled ? t('toggle_on') : t('toggle_off'))}</button></div>
      <div class="row"><div class="row-main"><div class="row-title">${esc(t('numerals'))}</div></div>
        <button class="btn sm ${S.settings.numerals ? 'soft' : ''}" data-action="toggle-numerals">${esc(S.settings.numerals ? t('toggle_on') : t('toggle_off'))}</button></div>
      <div class="row"><div class="row-main"><div class="row-title">${esc(t('reduce_motion'))}</div></div>
        <button class="btn sm ${S.settings.reduceMotion ? 'soft' : ''}" data-action="toggle-motion">${esc(S.settings.reduceMotion ? t('toggle_on') : t('toggle_off'))}</button></div>
      <div class="row"><div class="row-main"><div class="row-title">${esc(t('hide_explicit'))}</div><div class="row-sub">${esc(t('hide_explicit_desc'))}</div></div>
        <button class="btn sm ${S.settings.hideExplicit ? 'soft' : ''}" data-action="toggle-explicit">${esc(S.settings.hideExplicit ? t('toggle_on') : t('toggle_off'))}</button></div>
    </div>

    <div class="card" style="margin-top:14px">
      <div class="row"><div class="row-main"><div class="row-title">${esc(t('stats'))}</div>
        <div class="row-sub">${esc(t('stats_body', S.tracks.length, S.tracks.reduce((a, b) => a + (b.playCount || 0), 0), Math.round(S.tracks.reduce((a, b) => a + ((b.resumeAt || 0) + (b.duration || 0) * (b.playCount || 0)), 0) / 60)))}</div></div></div>
      <div class="row"><div class="row-main"><div class="row-title">${esc(t('catalog_version', updates.state.version || 1))}</div>
        <div class="row-sub">${esc(t('catalog_body', updates.state.updated || '—', meta.artistCount(), meta.state.templates.length))}</div></div></div>
      <div class="row"><div class="row-main"><div class="row-title">${esc(t('backup'))}</div><div class="row-sub">${esc(t('backup_desc'))}</div></div>
        <div class="dl-actions"><button class="btn sm" data-action="backup-export">${esc(t('backup_export'))}</button>
        <button class="btn sm soft" data-action="backup-import">${esc(t('backup_import'))}</button></div></div>
    </div>

    <div class="card" style="margin-top:14px">
      <div class="row"><div class="row-main"><div class="row-title">${esc(t('history'))}</div><div class="row-sub">${esc(t('history_body'))}</div></div></div>
      ${
        S.tracks.filter((tr) => tr.lastPlayedAt).length
          ? S.tracks
              .filter((tr) => tr.lastPlayedAt)
              .sort((a, b) => b.lastPlayedAt - a.lastPlayedAt)
              .slice(0, 6)
              .map(
                (tr) => `<div class="row"><div class="row-main"><div class="row-title">${esc(tr.name)}</div>
                  <div class="row-sub">${esc(new Date(tr.lastPlayedAt).toLocaleString(getLang() === 'ar' ? 'ar-EG' : 'en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }))} · ${esc(t('plays_n', tr.playCount || 1))}</div></div></div>`
              )
              .join('')
          : `<div class="row"><div class="row-main"><div class="row-sub">${esc(t('history_empty'))}</div></div></div>`
      }
    </div>

    <div class="card" style="margin-top:14px">
      <div class="row">
        <div class="row-main"><div class="row-title">${esc(t('app_lock'))}</div><div class="row-sub">${esc(t('app_lock_desc'))}</div></div>
        <span class="pill ${S.settings.pin ? 'on' : ''}">${esc(S.settings.pin ? t('lock_on') : t('lock_off'))}</span>
      </div>
      <div class="row">
        <div class="row-main"><div class="row-title">${esc(S.settings.pin ? t('change_pin') : t('set_pin'))}</div></div>
        <button class="btn sm soft" data-action="set-pin">${icon('lock')}<span>${esc(S.settings.pin ? t('change_pin') : t('set_pin'))}</span></button>
      </div>
      ${S.settings.pin ? `<div class="row"><div class="row-main"><div class="row-title">${esc(t('remove_pin'))}</div></div><button class="btn sm danger" data-action="remove-pin">${esc(t('remove_pin'))}</button></div>` : ''}
    </div>

    <div style="height:14px"></div>
    ${storageHTML()}

    <div class="card" style="margin-top:14px">
      <div class="row">
        <div class="row-main"><div class="row-title">${esc(t('install'))}</div><div class="row-sub">${esc(isIOS ? t('install_ios_body') : t('install_android_body'))}</div></div>
        ${S.installed ? `<span class="pill on">${esc(t('installed'))}</span>` : `<button class="btn sm primary" data-action="install">${icon('install')}<span>${esc(t('install_btn'))}</span></button>`}
      </div>
      ${isIOS ? `<div class="row"><div class="row-main"><div class="row-sub">${esc(t('install_ios_title'))}: ${esc(t('install_ios_body'))}</div></div></div>` : ''}
    </div>

    <div class="card card-pad" style="margin-top:14px">
      <div class="card-title">${icon('info')}<span>${esc(t('save_note_title'))}</span></div>
      <p class="row-sub" style="margin:0">${esc(t('save_note_body'))}</p>
    </div>

    <div class="card" style="margin-top:14px">
      <div class="row"><div class="row-main"><div class="row-title">${esc(t('about'))}</div><div class="row-sub">${esc(t('about_body'))}</div></div></div>
      <div class="row"><div class="row-main"><div class="row-title">${esc(t('version'))}</div></div><span class="muted small">1.0.0</span></div>
    </div>

    <div class="card" style="margin-top:14px">
      <div class="row">
        <div class="row-main"><div class="row-title">${esc(t('clear_cache'))}</div><div class="row-sub">${esc(t('clear_cache_desc'))}</div></div>
        <button class="btn sm" data-action="clear-cache">${esc(t('clear_cache'))}</button>
      </div>
    </div>

    <div class="card" style="margin-top:14px">
      <div class="row">
        <div class="row-main"><div class="row-title" style="color:var(--danger)">${esc(t('clear_all'))}</div><div class="row-sub">${esc(t('clear_all_desc'))}</div></div>
        <button class="btn sm danger" data-action="clear-all">${icon('trash')}<span>${esc(t('delete'))}</span></button>
      </div>
    </div>
    <div class="footer-note">موجة · Mawja</div>
  `;
}

/* ---------------- now playing + mini player ---------------- */

let player = null;
let seekDragging = false;

function renderNowPlayingSkeleton() {
  els.nowPlaying.innerHTML = `
    <div class="np-top">
      <button class="icon-btn ghost" data-action="close-now-playing" aria-label="${esc(t('close'))}">${icon('chevronDown')}</button>
      <span class="np-label" id="npLabel">${esc(t('now_playing'))}</span>
      <button class="icon-btn ghost" data-action="open-queue" aria-label="${esc(t('queue'))}">${icon('queue')}</button>
    </div>
    <div class="np-body">
      <div class="np-art" id="npArt"><span class="np-art-glyph" id="npGlyph">${icon('music')}</span><span class="np-art-note" id="npNote">MAWJA</span></div>
      <div class="np-video" id="npVideoSlot"></div>
      <div class="np-aspect" id="npAspect" hidden>${['fit', 'fill', '16:9', '4:3']
        .map((a) => `<button class="chip ${S.settings.aspect === a ? 'active' : ''}" data-action="aspect" data-aspect="${a}">${esc(t('aspect_' + a.replace(':', '_')))}</button>`)
        .join('')}</div>
      <div class="np-titles">
        <div class="np-title" id="npTitle">—</div>
        <div class="np-sub" id="npSub"></div>
      </div>
      <div class="np-lyrics" id="npLyrics" hidden></div>
      <div class="np-viz" id="npVizWrap" hidden>
        <canvas id="npViz"></canvas>
        <div class="viz-note" id="npVizNote" hidden>${esc(t('viz_radio_note'))}</div>
      </div>
      <div class="np-seek">
        <input type="range" id="npSeek" min="0" max="100" step="0.1" value="0" aria-label="${esc(t('play'))}" />
        <div class="np-times"><span id="npCur">0:00</span><span id="npDur">0:00</span></div>
      </div>
      <div class="np-controls">
        <button class="np-btn small" id="npShuffle" data-action="toggle-shuffle" aria-label="${esc(t('shuffle'))}">${icon('shuffle')}</button>
        <button class="np-btn" data-action="prev" aria-label="${esc(t('prev'))}">${icon('prev')}</button>
        <button class="np-play" id="npPlay" data-action="toggle-play" aria-label="${esc(t('play'))}">${icon('play')}</button>
        <button class="np-btn" data-action="next" aria-label="${esc(t('next'))}">${icon('next')}</button>
        <button class="np-btn small" id="npRepeat" data-action="cycle-repeat" aria-label="${esc(t('repeat'))}">${icon('repeat')}</button>
      </div>
      <div class="np-extra">
        <button class="pill-btn" id="npSpeed" data-action="open-speed">${icon('speed')}<span>1×</span></button>
        <button class="pill-btn" id="npSleep" data-action="open-sleep">${icon('timer')}<span>${esc(t('sleep_timer'))}</span></button>
        <button class="pill-btn" id="npPip" data-action="pip" hidden>${icon('video')}<span>${esc(t('pip'))}</span></button>
        <button class="pill-btn" id="npEq" data-action="open-eq">${icon('speed')}<span>${esc(t('eq_title'))}</span></button>
        <button class="pill-btn" id="npFav" data-action="toggle-favorite">${icon('heart')}<span>${esc(t('favorite'))}</span></button>
        <button class="pill-btn" id="npVizBtn" data-action="open-viz">${icon('wave')}<span>${esc(t('viz'))}</span></button>
        <button class="pill-btn" id="npCarBtn" data-action="open-car">${icon('speaker')}<span>${esc(t('car_mode'))}</span></button>
      </div>
    </div>`;
  const slot = els.nowPlaying.querySelector('#npVideoSlot');
  if (slot && els.videoEl.parentElement !== slot) slot.appendChild(els.videoEl);

  const seek = els.nowPlaying.querySelector('#npSeek');
  if (seek) {
    seek.addEventListener('input', () => {
      seekDragging = true;
      const v = Number(seek.value);
      const cur = els.nowPlaying.querySelector('#npCur');
      if (cur) cur.textContent = fmtDuration(v);
    });
    seek.addEventListener('change', () => {
      player.seek(Number(seek.value));
      seekDragging = false;
    });
  }
}

function updateNowPlaying(st) {
  if (!st) st = player.state();
  const track = st.track;
  const q = (id) => els.nowPlaying.querySelector(id);
  const live = !!st.live;
  els.nowPlaying.classList.toggle('live', live);
  els.miniPlayer.classList.toggle('live', live);
  syncVisualizer(st);
  syncCarMode(st);
  saveResume(st);

  if (track && !track.remote && st.playing && st.currentTime > 5) {
    const now = Date.now();
    if (now - progressSaver > 4000) {
      progressSaver = now;
      track.resumeAt = Math.round(st.currentTime);
      track.resumeAtAt = now;
      db.tracks.save(track);
    }
  }

  /* mini player */
  const has = !!track;
  els.miniPlayer.hidden = !has;
  els.views.classList.toggle('has-mini', has);
  if (has) {
    const [c1, c2] = gradientFor(track);
    els.miniArt.style.setProperty('--c1', c1);
    els.miniArt.style.setProperty('--c2', c2);
    els.miniArt.textContent = (track.name || '?').trim().charAt(0);
    els.miniTitle.textContent = track.name;
    els.miniSub.textContent = st.playing ? t('now_playing') : t('pause');
    els.miniToggle.innerHTML = st.playing ? icon('pause') : icon('play');
    els.miniToggle.setAttribute('aria-label', st.playing ? t('pause') : t('play'));
    const pct = st.duration ? Math.min(100, (st.currentTime / st.duration) * 100) : 0;
    els.miniProgress.style.width = `${pct}%`;
  }

  if (els.nowPlaying.hidden) return;
  if (!track) return;

  const [c1, c2] = gradientFor(track);
  const art = q('#npArt');
  if (art) {
    art.style.setProperty('--c1', c1);
    art.style.setProperty('--c2', c2);
    const glyph = q('#npGlyph');
    if (glyph) glyph.innerHTML = track.kind === 'video' ? icon('video') : icon('music');
    const note = q('#npNote');
    if (note) note.textContent = track.kind === 'video' ? t('video') : 'MAWJA';
    art.classList.toggle('hide', track.kind === 'video');
    if (track.cover) {
      art.style.backgroundImage = `url('${track.cover}')`;
      art.classList.add('has-cover');
    } else {
      art.style.backgroundImage = '';
      art.classList.remove('has-cover');
    }
  }
  const vid = q('#npVideoSlot');
  if (vid) vid.classList.toggle('on', track.kind === 'video');
  const aspRow = q('#npAspect');
  if (aspRow) aspRow.hidden = track.kind !== 'video';
  const pipBtn = q('#npPip');
  if (pipBtn) pipBtn.hidden = !(track.kind === 'video' && document.pictureInPictureEnabled);
  /* lyrics */
  const lyBox = q('#npLyrics');
  if (lyBox) {
    const ly = track.lyrics;
    if (!ly || !ly.lines || !ly.lines.length) {
      lyBox.hidden = true;
      lyBox.innerHTML = '';
      lyBox.dataset.trackId = '';
    } else {
      if (lyBox.dataset.trackId !== track.id) {
        lyBox.dataset.trackId = track.id;
        lyBox.innerHTML = ly.lines
          .map((l, i) => `<div class="ly-line" data-i="${i}" ${l.t !== null ? `data-t="${l.t}"` : ''}>${esc(l.text)}</div>`)
          .join('');
      }
      lyBox.hidden = false;
      const timed = ly.lines.some((l) => l.t !== null);
      if (timed) {
        let active = -1;
        ly.lines.forEach((l, i) => {
          if (l.t !== null && l.t <= st.currentTime + 0.2) active = i;
        });
        lyBox.querySelectorAll('.ly-line').forEach((el) => el.classList.toggle('on', Number(el.dataset.i) === active));
        const on = lyBox.querySelector('.ly-line.on');
        if (on && !lyBox.dataset.userScroll) on.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    }
  }

  q('#npTitle').textContent = track.name;
  q('#npSub').textContent = [st.live ? t('radio_live') : '', track.folderId ? folderLabel(track.folderId) : '', track.kind === 'video' ? t('video') : t('audio')]
    .filter(Boolean)
    .join(' · ');

  const seek = q('#npSeek');
  if (seek && !seekDragging) {
    seek.max = String(st.duration || 0);
    seek.value = String(Math.min(st.currentTime || 0, st.duration || 0));
  }
  q('#npCur').textContent = fmtDuration(st.currentTime);
  q('#npDur').textContent = fmtDuration(st.duration);

  const playBtn = q('#npPlay');
  playBtn.innerHTML = st.playing ? icon('pause') : icon('play');
  playBtn.setAttribute('aria-label', st.playing ? t('pause') : t('play'));

  const sh = q('#npShuffle');
  sh.classList.toggle('on', st.shuffle);
  const rp = q('#npRepeat');
  rp.classList.toggle('on', st.repeat !== 'off');
  rp.innerHTML = st.repeat === 'one' ? icon('repeat1') : icon('repeat');
  q('#npSpeed').querySelector('span').textContent = `${st.speed}×`;
  if (st.sleepRemaining && st.sleepRemaining <= 8 && !window.__fadeStarted) {
    window.__fadeStarted = true;
    audioFX.fadeOut(st.sleepRemaining, () => {});
  }
  if (!st.sleepRemaining) window.__fadeStarted = false;
  const sleepBtn = q('#npSleep');
  if (st.sleepRemaining) {
    sleepBtn.classList.add('on');
    sleepBtn.querySelector('span').textContent = t('sleep_remaining', fmtCountdown(st.sleepRemaining));
  } else if (st.sleepEndOfTrack) {
    sleepBtn.classList.add('on');
    sleepBtn.querySelector('span').textContent = t('sleep_end_of_track');
  } else {
    sleepBtn.classList.remove('on');
    sleepBtn.querySelector('span').textContent = t('sleep_timer');
  }
  const fav = q('#npFav');
  fav.classList.toggle('on', !!track.favorite);
  fav.innerHTML = `${icon(track.favorite ? 'heartOn' : 'heart')}<span>${esc(track.favorite ? t('unfavorite') : t('favorite'))}</span>`;
}

function openNowPlaying() {
  if (!player.currentTrack) return;
  els.nowPlaying.hidden = false;
  updateNowPlaying(player.state());
  document.body.style.overflow = 'hidden';
}

function closeNowPlaying() {
  els.nowPlaying.hidden = true;
  document.body.style.overflow = '';
  visualizer.stop();
}

/* ---------------- visualizer ---------------- */

function vizLook() {
  return S.settings.viz && S.settings.viz !== 'off' ? S.settings.viz : 'off';
}

function syncVisualizer(st) {
  const wrap = els.nowPlaying && els.nowPlaying.querySelector('#npVizWrap');
  if (!wrap) return;
  const look = vizLook();
  const on = look !== 'off';
  wrap.hidden = !on;
  const note = wrap.querySelector('#npVizNote');
  if (note) note.hidden = !(on && st && st.live);
  const btn = els.nowPlaying.querySelector('#npVizBtn');
  if (btn) btn.classList.toggle('on', on);
  visualizer.setLook(look);
  visualizer.setPalette(S.settings.vizPalette);
  const canvas = wrap.querySelector('#npViz');
  if (on && !els.nowPlaying.hidden) {
    if (visualizer.canvas !== canvas) visualizer.mount(canvas);
    else visualizer.start();
  } else {
    visualizer.stop();
  }
}

function openVizSheet() {
  const looks = [{ id: 'off' }].concat(LOOKS);
  const cur = vizLook();
  openSheet(
    `<div class="sheet-grip"></div>
     <div class="sheet-title">${esc(t('viz_title'))}</div>
     <p class="sheet-text">${esc(t('viz_body'))}</p>
     <div class="chips wrap">
       ${looks
         .map(
           (l) =>
             `<button class="chip ${cur === l.id ? 'active' : ''}" data-look="${l.id}">${esc(
               l.id === 'off' ? t('viz_off') : getLang() === 'ar' ? l.ar : l.en
             )}</button>`
         )
         .join('')}
     </div>
     <div class="sheet-title" style="font-size:14px;margin-top:16px">${esc(t('viz_palette'))}</div>
     <div class="chips wrap">
       ${PALETTES.map(
         (p) => `<button class="chip ${S.settings.vizPalette === p.id ? 'active' : ''}" data-pal="${p.id}">${esc(getLang() === 'ar' ? p.ar : p.en)}</button>`
       ).join('')}
     </div>
     <div class="sheet-actions"><button class="btn primary" data-act="ok">${esc(t('done'))}</button></div>`,
    {
      onMount(sheet) {
        sheet.querySelectorAll('[data-look]').forEach((b) =>
          b.addEventListener('click', async () => {
            S.settings.viz = b.dataset.look;
            await db.settings.set('viz', S.settings.viz);
            sheet.querySelectorAll('[data-look]').forEach((x) => x.classList.toggle('active', x === b));
            syncVisualizer(player.state());
          })
        );
        sheet.querySelectorAll('[data-pal]').forEach((b) =>
          b.addEventListener('click', async () => {
            S.settings.vizPalette = b.dataset.pal;
            await db.settings.set('vizPalette', S.settings.vizPalette);
            sheet.querySelectorAll('[data-pal]').forEach((x) => x.classList.toggle('active', x === b));
            syncVisualizer(player.state());
          })
        );
        sheet.querySelector('[data-act="ok"]').addEventListener('click', closeOverlay);
      },
    }
  );
}

/* ---------------- car mode ---------------- */

function renderCarMode() {
  const el = document.getElementById('carMode');
  if (!el) return;
  el.innerHTML = `
    <div class="car-head">
      <div class="car-label">${esc(t('car_mode'))}</div>
      <button class="car-exit" data-action="close-car">${icon('x')}<span>${esc(t('car_exit'))}</span></button>
    </div>
    <div class="car-main">
      <div class="car-art" id="carArt">${icon('music')}</div>
      <div class="car-title" id="carTitle">—</div>
      <div class="car-sub" id="carSub"></div>
    </div>
    <div class="car-controls">
      <button class="car-btn" data-action="car-prev" aria-label="${esc(t('prev'))}">${icon('prev')}</button>
      <button class="car-btn main" id="carPlay" data-action="car-play" aria-label="${esc(t('play'))}">${icon('play')}</button>
      <button class="car-btn" data-action="car-next" aria-label="${esc(t('next'))}">${icon('next')}</button>
    </div>
    <div class="car-hint">${esc(t('car_hint'))}</div>`;
}

function openCar() {
  const el = document.getElementById('carMode');
  if (!el) return;
  el.hidden = false;
  document.body.classList.add('car-open');
  syncCarMode(player.state());
}

function closeCar() {
  const el = document.getElementById('carMode');
  if (!el) return;
  el.hidden = true;
  document.body.classList.remove('car-open');
}

function syncCarMode(st) {
  const el = document.getElementById('carMode');
  if (!el || el.hidden) return;
  const track = st && st.track;
  const title = el.querySelector('#carTitle');
  if (title) title.textContent = track ? track.name : t('nothing_playing');
  const sub = el.querySelector('#carSub');
  if (sub) sub.textContent = track ? [track.artist || '', st.live ? t('radio_live') : ''].filter(Boolean).join(' · ') : '';
  const play = el.querySelector('#carPlay');
  if (play) {
    play.innerHTML = st && st.playing ? icon('pause') : icon('play');
    play.setAttribute('aria-label', st && st.playing ? t('pause') : t('play'));
  }
  const prev = el.querySelector('[data-action="car-prev"]');
  const next = el.querySelector('[data-action="car-next"]');
  if (prev) prev.hidden = !!(st && st.live);
  if (next) next.hidden = !!(st && st.live);
}

/* ---------------- resume on launch ---------------- */

let lastResumeSave = 0;

function saveResume(st) {
  const track = st && st.track;
  if (!track || track.remote) return;
  const now = Date.now();
  if (st.playing && now - lastResumeSave < 5000) return;
  lastResumeSave = now;
  db.settings
    .set('resume', {
      ids: player.queue.map((x) => x.id),
      index: player.currentIndex,
      position: Math.round(st.currentTime || 0),
      at: now,
    })
    .catch(() => {});
}

async function restoreResume(savedResume) {
  if (!savedResume || !Array.isArray(savedResume.ids) || !savedResume.ids.length) return false;
  const byId = new Map(S.tracks.map((x) => [x.id, x]));
  const list = savedResume.ids.map((id) => byId.get(id)).filter(Boolean);
  if (!list.length) return false;
  const idx = Math.min(Math.max(0, Number(savedResume.index) || 0), list.length - 1);
  const pos = Number(savedResume.position) || 0;
  player.setQueue(list, idx, { autoplay: false });
  player.pause();
  if (pos > 1) {
    const el = player.audio;
    const apply = () => {
      try {
        el.currentTime = Math.min(pos, Math.max(0, (el.duration || pos) - 0.5));
      } catch (e) {}
      el.pause();
      updateNowPlaying(player.state());
    };
    if (el.readyState >= 1) apply();
    else el.addEventListener('loadedmetadata', apply, { once: true });
  }
  return true;
}

/* ---------------- sheets: queue, speed, sleep ---------------- */

function openQueueSheet() {
  const st = player.state();
  const items = player.queue
    .map((tr, i) => ({ tr, i }))
    .filter(({ tr }) => tr);
  const rows = items
    .map(({ tr, i }) => {
      const isCur = i === player.currentIndex;
      return `<div class="track-row ${isCur ? 'playing' : ''}" data-action="play-queue-index" data-index="${i}">
        <span class="art" style="--c1:${gradientFor(tr)[0]};--c2:${gradientFor(tr)[1]};width:42px;height:42px;border-radius:12px;font-size:16px">${esc((tr.name || '?').charAt(0))}</span>
        <span class="track-main"><span class="track-name">${esc(tr.name)}</span><span class="track-meta">${esc(fmtDuration(tr.duration))}</span></span>
        <button class="row-menu" data-action="queue-remove" data-index="${i}" aria-label="${esc(t('remove_from_queue'))}">${icon('x')}</button>
      </div>`;
    })
    .join('');
  openSheet(`
    <div class="sheet-grip"></div>
    <div class="sheet-title">${esc(t('queue'))}</div>
    ${items.length ? `<div class="track-list" style="max-height:52vh;overflow:auto">${rows}</div>` : `<p class="sheet-text">${esc(t('empty_queue'))}</p>`}
    ${items.length ? `<div class="sheet-actions"><button class="btn danger" data-act="clear">${esc(t('clear_queue'))}</button></div>` : ''}
  `, {
    onMount(sheet) {
      const clear = sheet.querySelector('[data-act="clear"]');
      if (clear)
        clear.addEventListener('click', () => {
          closeOverlay();
          player.clearQueue();
        });
    },
  });
}

function openSpeedSheet() {
  const speeds = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
  const rows = speeds
    .map(
      (v) => `<button class="menu-item" data-speed="${v}">${icon(player.speed === v ? 'check' : 'speed')}<span>${v}×${v === 1 ? ` · ${esc(t('total'))}` : ''}</span></button>`
    )
    .join('');
  openSheet(`<div class="sheet-grip"></div><div class="sheet-title">${esc(t('speed'))}</div><div class="menu-list">${rows}</div>`, {
    onMount(sheet) {
      sheet.querySelectorAll('[data-speed]').forEach((b) =>
        b.addEventListener('click', () => {
          player.setSpeed(Number(b.dataset.speed));
          closeOverlay();
        })
      );
    },
  });
}

function openSleepSheet() {
  const opts = [
    { v: 0, label: t('sleep_off'), icon: 'x' },
    { v: 5, label: t('sleep_minutes', 5), icon: 'timer' },
    { v: 10, label: t('sleep_minutes', 10), icon: 'timer' },
    { v: 15, label: t('sleep_minutes', 15), icon: 'timer' },
    { v: 30, label: t('sleep_minutes', 30), icon: 'timer' },
    { v: 45, label: t('sleep_minutes', 45), icon: 'timer' },
    { v: 60, label: t('sleep_minutes', 60), icon: 'timer' },
    { v: 'end', label: t('sleep_end_of_track'), icon: 'queue' },
  ];
  const rows = opts
    .map((o) => `<button class="menu-item" data-sleep="${o.v}">${icon(o.icon)}<span>${esc(o.label)}</span></button>`)
    .join('');
  openSheet(`<div class="sheet-grip"></div><div class="sheet-title">${esc(t('sleep_timer'))}</div><div class="menu-list">${rows}</div>`, {
    onMount(sheet) {
      sheet.querySelectorAll('[data-sleep]').forEach((b) =>
        b.addEventListener('click', () => {
          const v = b.dataset.sleep;
          player.setSleep(v === 'end' ? 'end' : Number(v));
          closeOverlay();
        })
      );
    },
  });
}

/* ---------------- track / folder / playlist menus ---------------- */

function openTrackMenu(id) {
  const track = S.tracks.find((tr) => tr.id === id);
  if (!track) return;
  const items = [
    { label: t('play_next'), icon: 'next', onSelect: () => player.enqueueNext(track) },
    { label: t('add_to_playlist'), icon: 'list', onSelect: () => openAddToPlaylist(track) },
    { label: t('favorite'), icon: 'heart', onSelect: () => toggleFavorite(track) },
    { label: t('rename_item'), icon: 'edit', onSelect: () => renameTrack(track) },
    { label: t('edit_info'), icon: 'edit', onSelect: () => editTags(track) },
    { label: t('add_lyrics'), icon: 'list', onSelect: () => pickLyrics(track) },
    { label: t('save_device'), icon: 'download', onSelect: () => saveSheet([track]) },
    { label: t('move_to'), icon: 'move', onSelect: () => moveTrackDialog(track) },
    { label: t('delete_item'), icon: 'trash', danger: true, onSelect: () => deleteTrack(track) },
  ];
  if (track.lyrics)
    items.splice(6, 0, {
      label: t('remove_lyrics'),
      icon: 'x',
      onSelect: async () => {
        delete track.lyrics;
        await db.tracks.save(track);
        updateNowPlaying(player.state());
        toast(t('batch_done'), 'ok');
      },
    });
  if (track.kind === 'video') {
    items.splice(4, 0, { label: t('add_subtitle'), icon: 'video', onSelect: () => pickSubtitle(track) });
    if (track.subtitle)
      items.splice(5, 0, {
        label: t('remove_subtitle'),
        icon: 'x',
        onSelect: async () => {
          delete track.subtitle;
          await db.tracks.save(track);
          if (player.currentTrack && player.currentTrack.id === track.id) applySubtitle(track);
          toast(t('subtitle_removed'), 'ok');
        },
      });
  }
  openMenu(track.name, items);
}

function openPlaylistTrackMenu(id) {
  const pl = S.playlists.find((p) => p.id === S.openPlaylistId);
  const track = S.tracks.find((tr) => tr.id === id);
  if (!pl || !track) return;
  const idx = (pl.trackIds || []).indexOf(id);
  openMenu(track.name, [
    { label: t('move_up'), icon: 'arrowUp', onSelect: () => movePlaylistTrack(pl, idx, -1) },
    { label: t('move_down'), icon: 'arrowDown', onSelect: () => movePlaylistTrack(pl, idx, 1) },
    { label: t('remove_from_playlist'), icon: 'x', danger: true, onSelect: () => removePlaylistTrack(pl, id) },
    { label: t('play_next'), icon: 'next', onSelect: () => player.enqueueNext(track) },
    { label: t('favorite'), icon: 'heart', onSelect: () => toggleFavorite(track) },
  ]);
}

async function movePlaylistTrack(pl, idx, dir) {
  const j = idx + dir;
  const ids = (pl.trackIds || []).slice();
  if (j < 0 || j >= ids.length) return;
  [ids[idx], ids[j]] = [ids[j], ids[idx]];
  pl.trackIds = ids;
  await db.playlists.save(pl);
  await reloadData();
  renderCurrentView();
}

async function removePlaylistTrack(pl, id) {
  pl.trackIds = (pl.trackIds || []).filter((x) => x !== id);
  await db.playlists.save(pl);
  await reloadData();
  renderCurrentView();
}

function openFolderMenu(id) {
  const folder = folderById(id);
  if (!folder) return;
  openMenu(folder.name, [
    { label: t('rename_item'), icon: 'edit', onSelect: () => renameFolder(folder) },
    { label: t('delete_item'), icon: 'trash', danger: true, onSelect: () => deleteFolder(folder) },
  ]);
}

function openPlaylistMenu(id) {
  const pl = S.playlists.find((p) => p.id === id);
  if (!pl) return;
  openMenu(pl.name, [
    { label: t('rename'), icon: 'edit', onSelect: () => renamePlaylist(pl) },
    { label: t('save_device'), icon: 'download', onSelect: () => savePlaylist(pl.id) },
    { label: t('move_up'), icon: 'arrowUp', onSelect: () => reorderPlaylist(pl, -1) },
    { label: t('move_down'), icon: 'arrowDown', onSelect: () => reorderPlaylist(pl, 1) },
    { label: t('delete'), icon: 'trash', danger: true, onSelect: () => deletePlaylist(pl) },
  ]);
}

function openAddToPlaylist(track) {
  if (!S.playlists.length) {
    toast(t('no_playlists'), 'error');
    return;
  }
  openSheet(
    `<div class="sheet-grip"></div><div class="sheet-title">${esc(t('choose_playlist'))}</div>
     <div class="menu-list">${S.playlists
       .map((p) => `<button class="menu-item" data-pl="${p.id}">${icon('list')}<span>${esc(p.name)}</span></button>`)
       .join('')}</div>`,
    {
      onMount(sheet) {
        sheet.querySelectorAll('[data-pl]').forEach((b) =>
          b.addEventListener('click', async () => {
            const pl = S.playlists.find((p) => p.id === b.dataset.pl);
            if (pl && !(pl.trackIds || []).includes(track.id)) {
              pl.trackIds = [...(pl.trackIds || []), track.id];
              await db.playlists.save(pl);
              toast(t('done'), 'ok');
            }
            closeOverlay();
            renderCurrentView();
          })
        );
      },
    }
  );
}

/* ---------------- player touch gestures ---------------- */

function bindPlayerGestures() {
  const stage = els.nowPlaying && els.nowPlaying.querySelector('.np-body');
  if (!stage || stage.dataset.gestures === '1') return;
  stage.dataset.gestures = '1';
  let lastTap = 0;
  let sx = 0;
  let sy = 0;
  let startedAt = 0;
  stage.addEventListener(
    'touchstart',
    (e) => {
      const t = e.touches[0];
      sx = t.clientX;
      sy = t.clientY;
      startedAt = Date.now();
    },
    { passive: true }
  );
  stage.addEventListener(
    'touchend',
    (e) => {
      const t = e.changedTouches[0];
      if (!t) return;
      const dx = t.clientX - sx;
      const dy = t.clientY - sy;
      const now = Date.now();
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.4 && now - startedAt < 700) {
        if (dx < 0) player.next();
        else player.prev();
        lastTap = 0;
        return;
      }
      if (Math.abs(dx) < 24 && Math.abs(dy) < 24) {
        if (now - lastTap < 320) {
          const box = stage.getBoundingClientRect();
          const forward = t.clientX > box.left + box.width / 2;
          player.seekBy(forward ? 10 : -10);
          toast((forward ? '+' : '-') + '10s', 'info', 900);
          lastTap = 0;
          return;
        }
        lastTap = now;
      }
    },
    { passive: true }
  );
}

/* ---------------- bulk download / save with progress ---------------- */

function bulkRoot() {
  let root = document.getElementById('bulkRoot');
  if (!root) {
    root = document.createElement('div');
    root.id = 'bulkRoot';
    document.body.appendChild(root);
  }
  return root;
}

function renderBulkBar() {
  const root = bulkRoot();
  const b = S.bulk;
  if (!b.active) {
    root.innerHTML = '';
    return;
  }
  const pct = b.total ? Math.round((b.done / b.total) * 100) : 0;
  root.innerHTML = `<div class="bulk-bar">
    <div class="bulk-info">
      <div class="bulk-title">${esc(b.label)}</div>
      <div class="bulk-sub">${esc(t('bulk_progress'))} ${b.done} ${esc(t('bulk_of'))} ${b.total}</div>
      <div class="bulk-track"><span style="width:${pct}%"></span></div>
    </div>
    <button class="btn sm danger" data-action="bulk-stop">${esc(t('bulk_stop'))}</button>
  </div>`;
}

function stopBulk() {
  if (!S.bulk.active) return;
  S.bulk.stop = true;
  renderBulkBar();
}

async function bulkDownloadRemote(items, label) {
  if (S.bulk.active || !items.length) return;
  S.bulk = { active: true, done: 0, total: items.length, label, stop: false };
  renderBulkBar();
  for (const item of items) {
    if (S.bulk.stop) break;
    try {
      const full = await catalogues.resolveItem(item);
      if (full && full.url) addDownload(full.url);
    } catch (e) {}
    S.bulk.done++;
    renderBulkBar();
    await new Promise((r) => setTimeout(r, 150));
  }
  const stopped = S.bulk.stop;
  S.bulk.active = false;
  renderBulkBar();
  toast(stopped ? t('bulk_stopped') : t('bulk_finished'), stopped ? 'info' : 'ok');
}

async function bulkSaveLocal(tracks, label) {
  if (S.bulk.active || !tracks.length) return;
  S.bulk = { active: true, done: 0, total: tracks.length, label, stop: false };
  renderBulkBar();
  for (const track of tracks) {
    if (S.bulk.stop) break;
    try {
      const rec = await db.blobs.get(track.id);
      if (rec && rec.blob) saveApi.anchorDownload(rec.blob, track.fileName || track.name);
    } catch (e) {}
    S.bulk.done++;
    renderBulkBar();
    await new Promise((r) => setTimeout(r, 250));
  }
  const stopped = S.bulk.stop;
  S.bulk.active = false;
  renderBulkBar();
  toast(stopped ? t('bulk_stopped') : t('bulk_saved'), stopped ? 'info' : 'ok');
}

/* ---------------- libraries (auto-updating catalogues) ---------------- */

function libItemById(id) {
  return S.libs.items.find((it) => it.id === id);
}

async function loadLibs(force = false) {
  const id = S.libs.source;
  const cached = catalogues.cachedLibrary(id);
  if (cached && cached.items && cached.items.length) {
    S.libs.items = cached.items;
    S.libs.at = cached.at;
    S.libs.cached = true;
    renderLibs();
    if (!force && !S.libs.query && Date.now() - cached.at < 5 * 60 * 1000) return;
  }
  S.libs.loading = true;
  S.libs.err = '';
  renderLibs();
  try {
    S.libs.items = await catalogues.fetchLibrary(id, { query: S.libs.query, page: 1 });
    S.libs.page = 1;
    S.libs.cached = false;
    S.libs.at = Date.now();
  } catch (e) {
    S.libs.err = t('libs_error');
  }
  S.libs.loading = false;
  renderLibs();
}

function libsCardHTML(item) {
  const isNew = item.addedAt && Date.now() - item.addedAt < 7 * 24 * 3600 * 1000;
  const sub = [item.artist, item.date ? String(item.date).slice(0, 10) : ''].filter(Boolean).join(' · ');
  return `<div class="lib-card">
    <div class="lib-cover" style="${item.cover ? `background-image:url('${item.cover}')` : ''}">${item.cover ? '' : icon('music')}</div>
    <div class="lib-main">
      <div class="lib-title" dir="auto">${esc(item.title)}</div>
      <div class="lib-sub" dir="auto">${isNew ? `<span class="badge-new">${esc(t('libs_new'))}</span>` : ''}<span>${esc(sub)}</span></div>
      <div class="lib-actions">
        <button class="btn sm" data-action="libs-preview" data-id="${esc(item.id)}">${esc(t('libs_preview'))}</button>
        <button class="btn sm primary" data-action="libs-download" data-id="${esc(item.id)}">${esc(t('libs_download'))}</button>
      </div>
    </div>
  </div>`;
}

async function loadMoreLibs() {
  if (S.libs.more || S.libs.loading) return;
  S.libs.more = true;
  renderLibs();
  try {
    const next = (S.libs.page || 1) + 1;
    const more = await catalogues.fetchLibrary(S.libs.source, { page: next, query: S.libs.query });
    const seen = new Set(S.libs.items.map((it) => it.id));
    S.libs.items = S.libs.items.concat(more.filter((it) => !seen.has(it.id)));
    S.libs.page = next;
  } catch (e) {
    toast(t('libs_error'), 'error');
  }
  S.libs.more = false;
  renderLibs();
}

function radioRowHTML(st) {
  const fav = radio.isFavourite(st.id);
  const [c1, c2] = gradientFor({ name: st.name });
  const sub = [st.artist, st.bitrate ? st.bitrate + ' kbps' : ''].filter(Boolean).join(' · ');
  return `<div class="radio-row">
    <button class="radio-play" data-action="radio-play" data-id="${esc(st.id)}" aria-label="${esc(t('play'))}">
      <span class="radio-art" style="--c1:${c1};--c2:${c2}">${esc((st.name || '?').trim().charAt(0))}</span>
      <span class="radio-main">
        <span class="radio-name" dir="auto">${esc(st.name)}</span>
        <span class="radio-sub" dir="auto">${esc(sub)}</span>
      </span>
    </button>
    <button class="icon-btn ${fav ? 'accent' : ''}" data-action="radio-fav" data-id="${esc(st.id)}" aria-label="${esc(t('favorite'))}">${icon(fav ? 'heartOn' : 'heart')}</button>
  </div>`;
}

function renderRadio() {
  const el = $('#view-radio');
  if (!el) return;
  const R = S.radio;
  const tabs = radio.TABS.map(
    (x) => `<button class="chip ${R.tab === x.id ? 'active' : ''}" data-action="radio-tab" data-id="${x.id}">${esc(getLang() === 'ar' ? x.ar : x.en)}</button>`
  ).join('');
  el.innerHTML = `
    <div class="page-head">
      <div><h1 class="page-title">${esc(t('radio_title'))}</h1><p class="page-sub">${esc(t('radio_sub'))}</p></div>
      <div class="page-actions">
        <button class="icon-btn ghost" data-action="tab" data-tab="libs" aria-label="${esc(t('tab_libs'))}">${icon('chevronStart')}</button>
        <button class="icon-btn accent" data-action="radio-refresh" aria-label="${esc(t('new_refresh'))}">${icon('spark')}</button>
      </div>
    </div>
    <div class="search-wrap">${icon('search')}<input id="radioSearch" class="search-input" type="search" placeholder="${esc(t('radio_search_ph'))}" value="${esc(R.q)}" /></div>
    <div class="chips">${tabs}</div>
    ${R.loading && !R.items.length ? `<div class="libs-loading">${esc(t('radio_loading'))}</div>` : ''}
    ${R.err && !R.items.length ? emptyHTML({ title: t('radio_error'), body: t('radio_error_body'), actions: `<button class="btn" data-action="radio-refresh">${esc(t('new_refresh'))}</button>` }) : ''}
    ${!R.loading && !R.err && !R.items.length ? emptyHTML({ title: t('radio_empty'), body: t('radio_empty_body') }) : ''}
    <div class="radio-list">${R.items.map(radioRowHTML).join('')}</div>
    <div class="footer-note">${esc(t('radio_footer'))}</div>
  `;
  const input = el.querySelector('#radioSearch');
  if (input) {
    input.addEventListener('input', () => {
      S.radio.q = input.value;
      clearTimeout(S.radio.timer);
      S.radio.timer = setTimeout(() => loadRadio(true), 450);
    });
  }
}

async function loadRadio(force = false) {
  const R = S.radio;
  if (R.loading) return;
  if (!force && R.items.length && !R.q) return;
  R.loading = true;
  R.err = '';
  if (S.view === 'radio') renderRadio();
  try {
    R.items = await radio.stationsFor(R.tab, { query: R.q.trim(), limit: 40 });
    /* نحتفظ بكل محطة ظهرت، عشان لمسة على صف أثناء تحديث القائمة ما تضيعش */
    R.known = R.known || {};
    R.items.forEach((x) => (R.known[x.id] = x));
  } catch (e) {
    R.err = 'net';
    R.items = R.tab === 'fav' ? radio.favourites() : [];
  }
  R.loading = false;
  if (S.view === 'radio') renderRadio();
}

function playRadio(id) {
  const st = S.radio.items.find((x) => x.id === id) || (S.radio.known || {})[id] || radio.favourites().find((x) => x.id === id);
  if (!st) return;
  if (!navigator.onLine) {
    toast(t('radio_offline'), 'error');
    return;
  }
  player.setQueue([st], 0, { autoplay: true });
  updateNowPlaying(player.state());
}

function coverTile(item) {
  const [c1, c2] = gradientFor({ name: item.title || item.name || '' });
  const ch = esc(String(item.title || item.name || '?').trim().charAt(0));
  const img = item.cover ? `<img class="new-cover-img" src="${esc(item.cover)}" alt="" loading="lazy" onerror="this.remove()" />` : '';
  return `<div class="new-cover" style="--c1:${c1};--c2:${c2}">${ch}${img}</div>`;
}

function shortDate(ms) {
  if (!ms) return '';
  return new Date(ms).toLocaleDateString(getLang() === 'ar' ? 'ar-EG' : 'en-GB', { day: '2-digit', month: 'short' });
}

function newCardHTML(item, { quiet = false } = {}) {
  const isCommons = item.kind === 'commons';
  const sub = [item.artist, shortDate(item.addedAt)].filter(Boolean).join(' · ');
  return `<div class="new-card ${quiet ? 'quiet' : ''}">
    ${coverTile(item)}
    <div class="new-main">
      <button class="new-title clamp2" data-action="new-info" data-id="${esc(item.id)}" dir="auto">${esc(item.title)}</button>
      <div class="new-sub" dir="auto"><span class="src-badge ${isCommons ? 'commons' : 'archive'}">${esc(
    isCommons ? t('new_src_commons') : t('new_src_archive')
  )}</span><span class="new-sub-text">${esc(sub)}</span></div>
    </div>
    <div class="new-card-actions">
      ${
        quiet
          ? `<button class="icon-btn" data-action="new-download" data-id="${esc(item.id)}" aria-label="${esc(t('libs_download'))}">${icon('download')}</button>`
          : `<button class="btn sm primary" data-action="new-download" data-id="${esc(item.id)}">${icon('download')}<span>${esc(t('libs_download'))}</span></button>`
      }
      <button class="icon-btn" data-action="new-menu" data-id="${esc(item.id)}" aria-label="${esc(t('menu'))}">${icon('more')}</button>
    </div>
  </div>`;
}

function mineCardHTML(track) {
  const sub = [track.artist, shortDate(track.addedAt), track.duration ? fmtDuration(track.duration) : ''].filter(Boolean).join(' · ');
  return `<div class="new-card mine">
    ${coverTile(track)}
    <div class="new-main">
      <button class="new-title clamp2" data-action="play-track" data-id="${track.id}" dir="auto">${esc(track.name)}</button>
      <div class="new-sub" dir="auto">${esc(sub)}</div>
    </div>
    <div class="new-card-actions">
      <button class="icon-btn accent" data-action="play-track" data-id="${track.id}" aria-label="${esc(t('play'))}">${icon('play')}</button>
      <button class="icon-btn" data-action="track-menu" data-id="${track.id}" aria-label="${esc(t('menu'))}">${icon('more')}</button>
    </div>
  </div>`;
}

function newSection(title, sub, body) {
  if (!body) return '';
  return `<div class="new-section">
    <div class="new-sec-head"><h2 class="new-sec-title">${esc(title)}</h2>${sub ? `<span class="new-sec-sub">${esc(sub)}</span>` : ''}</div>
    ${body}
  </div>`;
}

function renderNew() {
  const el = $('#view-new');
  if (!el) return;
  const st = S.new;
  const mine = S.tracks
    .slice()
    .sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0))
    .slice(0, 6);
  const hasArabic = (it) => /[\u0600-\u06FF]/.test(String(it.title || '') + String(it.artist || ''));
  const arItems = st.items.filter(hasArabic);
  const rest = st.items.filter((it) => !hasArabic(it));

  const mineBody = mine.length
    ? `<div class="new-list">${mine.map(mineCardHTML).join('')}</div>`
    : `<div class="new-card empty-card"><div class="new-main"><div class="row-sub">${esc(t('new_mine_empty'))}</div></div>
        <button class="btn sm soft" data-action="import-files">${icon('upload')}<span>${esc(t('import_files'))}</span></button></div>`;

  el.innerHTML = `
    <div class="page-head">
      <div><h1 class="page-title">${esc(t('new_title'))}</h1><p class="page-sub">${esc(t('new_sub'))}</p></div>
      <div class="page-actions"><button class="icon-btn accent" data-action="new-refresh" aria-label="${esc(t('new_refresh'))}" title="${esc(
    t('new_refresh')
  )}">${icon('spark')}</button></div>
    </div>
    ${st.loading && !st.items.length ? `<div class="libs-loading">${esc(t('new_loading'))}</div>` : ''}
    ${
      st.err && !st.items.length
        ? emptyHTML({ title: t('new_error'), body: t('new_error_body'), actions: `<button class="btn" data-action="new-refresh">${esc(t('new_refresh'))}</button>` })
        : ''
    }
    ${newSection(t('new_sec_mine'), t('new_sec_mine_sub'), mineBody)}
    ${newSection(t('new_sec_ar'), arItems.length ? t('new_sec_count', arItems.length) : '', arItems.length ? `<div class="new-list">${arItems.map((it) => newCardHTML(it)).join('')}</div>` : '')}
    ${newSection(t('new_sec_free'), '', rest.length ? `<div class="new-list">${rest.map((it) => newCardHTML(it, { quiet: true })).join('')}</div>` : '')}
    ${!st.loading && !st.err && !st.items.length ? emptyHTML({ title: t('new_empty'), body: t('new_empty_body') }) : ''}
    <div class="footer-note">${esc(t('new_footer'))}</div>
  `;
}

function openNewItem(id) {
  const item = S.new.items.find((x) => x.id === id);
  if (!item) return;
  const isCommons = item.kind === 'commons';
  const meta = [item.artist, shortDate(item.addedAt), isCommons ? t('new_src_commons') : t('new_src_archive')].filter(Boolean).join(' · ');
  openSheet(
    `<div class="sheet-grip"></div>
     <div class="sheet-title" style="font-size:18px;line-height:1.45" dir="auto">${esc(item.title)}</div>
     <p class="page-sub" dir="auto" style="margin:0 0 14px">${esc(meta)}</p>
     <div class="menu-list">
       <button class="menu-item" data-ni="search">${icon('search')}<span>${esc(t('new_search_mine'))}</span></button>
       <button class="menu-item" data-ni="source">${icon('globe')}<span>${esc(t('new_open_source'))}</span></button>
       <button class="menu-item" data-ni="download">${icon('download')}<span>${esc(t('libs_download'))}</span></button>
     </div>`,
    {
      onMount(sheet) {
        sheet.querySelectorAll('[data-ni]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const kind = btn.dataset.ni;
            closeOverlay();
            if (kind === 'search') searchMyFiles(item.title);
            else if (kind === 'source' && item.sourcePage) window.open(item.sourcePage, '_blank', 'noopener');
            else if (kind === 'download') newDownload(item.id);
          });
        });
      },
    }
  );
}

function openNewMenu(id) {
  const item = S.new.items.find((x) => x.id === id);
  if (!item) return;
  openMenu(item.title, [
    { label: t('new_search_mine'), icon: 'search', onSelect: () => searchMyFiles(item.title) },
    { label: t('new_open_source'), icon: 'globe', onSelect: () => item.sourcePage && window.open(item.sourcePage, '_blank', 'noopener') },
    { label: t('libs_download'), icon: 'download', onSelect: () => newDownload(item.id) },
  ]);
}

function searchMyFiles(title) {
  S.search = title || '';
  S.genre = 'all';
  S.mood = 'all';
  S.smart = 'all';
  setView('library');
}

async function loadNew(force = false) {
  if (S.new.loading) return;
  if (!force && S.new.items.length) return;
  S.new.loading = true;
  S.new.err = '';
  if (S.view === 'new') renderNew();
  try {
    S.new.items = await catalogues.fetchRecent({ days: 7, rows: 12 });
    S.new.at = Date.now();
  } catch (e) {
    S.new.err = 'net';
  }
  S.new.loading = false;
  if (S.view === 'new') renderNew();
}

async function newDownload(id) {
  const item = S.new.items.find((x) => x.id === id);
  if (!item) return;
  try {
    const full = await catalogues.resolveItem(item);
    if (!full.url) throw new Error('no-url');
    addDownload(full.url);
    toast(t('libs_added'), 'ok');
  } catch (e) {
    toast(t('libs_error'), 'error');
  }
}

function renderLibs() {
  const root = document.querySelector('#view-libs');
  if (!root) return;
  const lang = getLang();
  const cur = catalogues.LIBRARIES.find((l) => l.id === S.libs.source) || catalogues.LIBRARIES[0];
  const items = S.libs.items || [];
  const when = S.libs.at
    ? new Date(S.libs.at).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
    : '';
  root.innerHTML = `
    <div class="radio-banner" data-action="open-radio">
      ${icon('mic')}
      <div class="radio-banner-main"><strong>${esc(t('radio_title'))}</strong><small>${esc(t('radio_banner'))}</small></div>
      <span class="radio-live">${esc(t('radio_live'))}</span>
    </div>
    <div class="view-head">
      <h1 class="h1">${esc(t('tab_libs'))}</h1>
      <p class="sub">${esc(t('libs_sub'))}</p>
    </div>
    <div class="card card-pad">
      <p class="libs-note">${esc(t('libs_note'))}</p>
    </div>
    <div class="chips" style="padding-top:12px">
      ${catalogues.LIBRARIES.map(
        (l) => `<button class="chip ${S.libs.source === l.id ? 'active' : ''}" data-action="libs-source" data-id="${l.id}">${esc(lang === 'ar' ? l.ar : l.en)}</button>`
      ).join('')}
    </div>
    ${
      cur.searchable
        ? `<div class="dl-form" style="margin-bottom:6px">
            <input class="text-input" id="libsQuery" dir="auto" placeholder="${esc(t('libs_search_ph'))}" value="${esc(S.libs.query)}" />
            <button class="btn" data-action="libs-search">${esc(t('libs_search'))}</button>
          </div>
          ${S.libs.query ? `<div class="chips"><span class="row-sub" style="padding:6px 2px">${esc(t('libs_search_for'))}: ${esc(S.libs.query)}</span><button class="chip" data-action="libs-clear">${esc(t('libs_clear'))}</button></div>` : ''}`
        : ''
    }
    <div class="toolbar">
      <span class="section-title">${esc(lang === 'ar' ? cur.ar : cur.en)}</span>
      <div class="dl-actions">
        ${items.length ? `<button class="btn sm primary" data-action="bulk-download-libs">${esc(t('bulk_download_all'))}</button>` : ''}
        <button class="btn sm" data-action="libs-refresh">${esc(t('libs_refresh'))}</button>
      </div>
    </div>
    ${S.libs.loading ? `<p class="row-sub" style="padding:0 4px 10px">${esc(t('libs_loading'))}</p>` : ''}
    ${S.libs.err ? `<p class="row-sub" style="padding:0 4px 10px;color:var(--danger)">${esc(S.libs.err)}</p>` : ''}
    ${S.libs.cached && when ? `<p class="row-sub" style="padding:0 4px 10px">${esc(t('libs_offline'))} · ${esc(when)}</p>` : ''}
    ${
      items.length
        ? `<div class="lib-list">${items.map(libsCardHTML).join('')}</div>
           <div style="text-align:center;padding:14px 0">
             <button class="btn" data-action="libs-more">${esc(S.libs.more ? t('libs_loading') : t('libs_more'))}</button>
           </div>`
        : S.libs.loading
        ? ''
        : emptyHTML({ title: t('libs_empty'), body: t('libs_sub') })
    }
    <div class="section-title" style="margin-top:18px">${esc(t('libs_open_only'))}</div>
    <div class="card">
      ${catalogues.OPEN_ONLY.map(
        (o) => `<div class="row"><div class="row-main"><div class="row-title">${esc(lang === 'ar' ? o.ar : o.en)}</div>
          <div class="row-sub">${esc(t(o.why === 'cors' ? 'libs_why_cors' : o.why === 'api' ? 'libs_why_api' : 'libs_why_key'))}</div></div>
          <button class="btn sm" data-action="src-open-tab" data-url="${esc(o.url)}">${esc(t('src_open_tab'))}</button></div>`
      ).join('')}
    </div>
    <div style="height:18px"></div>`;
  bindLibsPull();
}

function bindLibsPull() {
  const root = document.querySelector('#view-libs');
  if (!root || root.dataset.pull === '1') return;
  root.dataset.pull = '1';
  let startY = 0;
  let pulling = false;
  root.addEventListener(
    'touchstart',
    (e) => {
      if (window.scrollY > 4 || !e.touches[0]) return;
      startY = e.touches[0].clientY;
      pulling = true;
    },
    { passive: true }
  );
  root.addEventListener(
    'touchmove',
    (e) => {
      if (!pulling || !e.touches[0]) return;
      if (e.touches[0].clientY - startY > 90) {
        pulling = false;
        loadLibs(true);
      }
    },
    { passive: true }
  );
  root.addEventListener('touchend', () => { pulling = false; }, { passive: true });
}

async function libsPreview(id) {
  const item = libItemById(id);
  if (!item) return;
  try {
    const full = await catalogues.resolveItem(item);
    if (!full.url) throw new Error('no-url');
    player.setQueue(
      [{ id: 'remote:' + full.id, name: full.trackTitle || full.title, artist: full.artist || '', kind: 'audio', remote: true, url: full.url, size: full.size || 0 }],
      0
    );
    openNowPlaying();
  } catch (e) {
    toast(t('libs_error'), 'error');
  }
}

async function libsDownload(id) {
  const item = libItemById(id);
  if (!item) return;
  try {
    const full = await catalogues.resolveItem(item);
    if (!full.url) throw new Error('no-url');
    addDownload(full.url);
    toast(t('libs_added'), 'ok');
  } catch (e) {
    toast(t('libs_error'), 'error');
  }
}

/* ---------------- tags, cover, lyrics, multi-select ---------------- */

function editTags(track) {
  openSheet(
    `<div class="sheet-grip"></div>
     <div class="sheet-title">${esc(t('edit_info'))}</div>
     <label class="field"><span>${esc(t('tag_title'))}</span><input class="text-input" id="tgTitle" value="${esc(track.name)}" /></label>
     <label class="field"><span>${esc(t('tag_artist'))}</span><input class="text-input" id="tgArtist" value="${esc(track.artist || '')}" /></label>
     <label class="field"><span>${esc(t('tag_album'))}</span><input class="text-input" id="tgAlbum" value="${esc(track.album || '')}" /></label>
     <label class="field"><span>${esc(t('genre_label'))}</span><select class="text-input" id="tgGenre">
       <option value="">${esc(t('genre_none'))}</option>
       ${meta.state.genres.map((g) => `<option value="${g.code}" ${track.genre === g.code ? 'selected' : ''}>${esc(g.ar)}</option>`).join('')}
     </select></label>
     <div class="row"><div class="row-main"><div class="row-title">${esc(t('explicit_label'))}</div><div class="row-sub">${esc(t('explicit_desc'))}</div></div>
       <button class="btn sm ${track.explicit ? 'soft' : ''}" id="tgExplicit">${esc(track.explicit ? t('toggle_on') : t('toggle_off'))}</button></div>
     <div class="row" style="border:0;padding:6px 0">
       <div class="row-main"><div class="row-title">${esc(t('cover'))}</div></div>
       <div class="dl-actions">
         <button class="btn sm" id="tgCover">${esc(t('cover_pick'))}</button>
         <button class="btn sm ghost" id="tgCoverClear">${esc(t('cover_clear'))}</button>
       </div>
     </div>
     <div class="cover-preview" id="tgCoverPreview" style="${track.cover ? `background-image:url('${track.cover}')` : ''}"></div>
     <div class="sheet-actions">
       <button class="btn" data-act="cancel">${esc(t('cancel'))}</button>
       <button class="btn primary" id="tgSave">${esc(t('save'))}</button>
     </div>`,
    {
      onMount(sheet) {
        let cover = track.cover || null;
        let explicit = !!track.explicit;
        const exBtn = sheet.querySelector('#tgExplicit');
        exBtn.addEventListener('click', () => {
          explicit = !explicit;
          exBtn.classList.toggle('soft', explicit);
          exBtn.textContent = explicit ? t('toggle_on') : t('toggle_off');
        });
        sheet.querySelector('[data-act="cancel"]').addEventListener('click', closeOverlay);
        sheet.querySelector('#tgCover').addEventListener('click', () => {
          const inp = document.createElement('input');
          inp.type = 'file';
          inp.accept = 'image/*';
          inp.onchange = () => {
            const f = inp.files && inp.files[0];
            if (!f) return;
            if (f.size > 2 * 1024 * 1024) {
              toast(t('file_too_big') || 'max 2MB', 'error');
              return;
            }
            const fr = new FileReader();
            fr.onload = () => {
              cover = String(fr.result);
              sheet.querySelector('#tgCoverPreview').style.backgroundImage = `url('${cover}')`;
            };
            fr.readAsDataURL(f);
          };
          inp.click();
        });
        sheet.querySelector('#tgCoverClear').addEventListener('click', () => {
          cover = null;
          sheet.querySelector('#tgCoverPreview').style.backgroundImage = 'none';
        });
        sheet.querySelector('#tgSave').addEventListener('click', async () => {
          const name = sheet.querySelector('#tgTitle').value.trim();
          track.name = name || track.name;
          track.artist = sheet.querySelector('#tgArtist').value.trim();
          track.album = sheet.querySelector('#tgAlbum').value.trim();
          track.cover = cover;
          track.genre = sheet.querySelector('#tgGenre').value || null;
          track.explicit = explicit;
          meta.invalidate(track);
          await db.tracks.save(track);
          closeOverlay();
          toast(t('tags_saved'), 'ok');
          renderCurrentView();
          updateNowPlaying(player.state());
        });
      },
    }
  );
}

function parseLrc(text) {
  const out = [];
  const rows = String(text).replace(/\r/g, '').split('\n');
  for (const raw of rows) {
    if (!raw.trim()) continue;
    const m = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]\s*(.*)$/.exec(raw);
    if (m) {
      const sec = Number(m[1]) * 60 + Number(m[2]) + (m[3] ? Number('0.' + m[3]) : 0);
      if ((m[4] || '').trim()) out.push({ t: sec, text: m[4].trim() });
    } else if (!/^\[[a-z]+:/i.test(raw)) {
      out.push({ t: null, text: raw.trim() });
    }
  }
  return out;
}

function pickLyrics(track) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.lrc,.txt,text/plain';
  input.onchange = async () => {
    const f = input.files && input.files[0];
    if (!f) return;
    try {
      const lines = parseLrc(await f.text());
      if (!lines.length) throw new Error('empty');
      track.lyrics = { name: f.name, lines };
      await db.tracks.save(track);
      toast(t('lyrics_added'), 'ok');
      if (player.currentTrack && player.currentTrack.id === track.id) updateNowPlaying(player.state());
    } catch (e) {
      toast(t('lyrics_none'), 'error');
    }
  };
  input.click();
}

function toggleSelectMode() {
  S.select.on = !S.select.on;
  S.select.ids = [];
  renderCurrentView();
}

function batchTracks() {
  return S.select.ids.map((id) => S.tracks.find((tr) => tr.id === id)).filter(Boolean);
}

function batchMoveSheet() {
  const list = [{ id: '', name: t('root_library') || '—' }].concat(S.folders.map((f) => ({ id: f.id, name: f.name })));
  openSheet(
    `<div class="sheet-grip"></div><div class="sheet-title">${esc(t('batch_move'))}</div>
     <div class="menu-list">${list
       .map((f) => `<button class="menu-item" data-fid="${f.id}">${icon('folder')}<span>${esc(f.name)}</span></button>`)
       .join('')}</div>`,
    {
      onMount(sheet) {
        sheet.querySelectorAll('[data-fid]').forEach((b) =>
          b.addEventListener('click', async () => {
            const fid = b.dataset.fid || null;
            for (const tr of batchTracks()) {
              tr.folderId = fid;
              await db.tracks.save(tr);
            }
            await reloadData();
            closeOverlay();
            S.select.ids = [];
            renderCurrentView();
            toast(t('batch_done'), 'ok');
          })
        );
      },
    }
  );
}

function batchAddSheet() {
  if (!S.playlists.length) {
    toast(t('playlist_empty'), 'info');
    return;
  }
  openSheet(
    `<div class="sheet-grip"></div><div class="sheet-title">${esc(t('batch_add'))}</div>
     <div class="menu-list">${S.playlists
       .map((p) => `<button class="menu-item" data-pid="${p.id}">${icon('list')}<span>${esc(p.name)}</span></button>`)
       .join('')}</div>`,
    {
      onMount(sheet) {
        sheet.querySelectorAll('[data-pid]').forEach((b) =>
          b.addEventListener('click', async () => {
            const pl = S.playlists.find((p) => p.id === b.dataset.pid);
            if (!pl) return;
            pl.trackIds = pl.trackIds || [];
            for (const id of S.select.ids) if (!pl.trackIds.includes(id)) pl.trackIds.push(id);
            await db.playlists.save(pl);
            await reloadData();
            closeOverlay();
            S.select.ids = [];
            renderCurrentView();
            toast(t('batch_done'), 'ok');
          })
        );
      },
    }
  );
}

function batchDelete() {
  const tracks = batchTracks();
  if (!tracks.length) return;
  openConfirm({
    title: t('batch_delete'),
    body: `${tracks.length} ${t('selected_n')}\n${t('confirm_delete_track')}`,
    confirmText: t('delete'),
    danger: true,
    onConfirm: async () => {
      for (const tr of tracks) {
        if (player.currentTrack && player.currentTrack.id === tr.id) player.stop();
        await db.blobs.remove(tr.id);
        await db.tracks.remove(tr.id);
        for (const pl of S.playlists) {
          if ((pl.trackIds || []).includes(tr.id)) {
            pl.trackIds = pl.trackIds.filter((x) => x !== tr.id);
            await db.playlists.save(pl);
          }
        }
      }
      await reloadData();
      refreshStorage();
      S.select.ids = [];
      renderCurrentView();
      toast(t('deleted'), 'ok');
    },
  });
}

/* ---------------- subtitles + aspect ratio ---------------- */

function srtToVtt(text) {
  const body = String(text).replace(/\r+/g, '').replace(/^\uFEFF/, '').trim();
  const dotted = body.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
  const noIndex = dotted.replace(/^\d+\s*$/gm, '').replace(/\n{3,}/g, '\n\n');
  return 'WEBVTT\n\n' + noIndex + '\n';
}

function applySubtitle(track) {
  const el = els.videoEl;
  if (!el) return;
  el.querySelectorAll('track').forEach((tEl) => {
    if (tEl.src && tEl.src.startsWith('blob:')) URL.revokeObjectURL(tEl.src);
    tEl.remove();
  });
  if (!track || !track.subtitle || !track.subtitle.vtt) return;
  const url = URL.createObjectURL(new Blob([track.subtitle.vtt], { type: 'text/vtt' }));
  const tEl = document.createElement('track');
  tEl.kind = 'subtitles';
  tEl.label = track.subtitle.name || 'subtitles';
  tEl.srclang = 'ar';
  tEl.src = url;
  tEl.default = true;
  tEl.addEventListener('load', () => {
    try {
      tEl.track.mode = 'showing';
    } catch (e) {}
  });
  el.appendChild(tEl);
}

function pickSubtitle(track) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.srt,.vtt,text/vtt,application/x-subrip';
  input.onchange = async () => {
    const f = input.files && input.files[0];
    if (!f) return;
    try {
      const raw = await f.text();
      const isVtt = /\.vtt$/i.test(f.name) || /^WEBVTT/.test(raw.trim());
      const vtt = isVtt ? (/^WEBVTT/.test(raw.trim()) ? raw : 'WEBVTT\n\n' + raw) : srtToVtt(raw);
      if (!/-->/.test(vtt)) throw new Error('no cues');
      track.subtitle = { name: f.name, vtt };
      await db.tracks.save(track);
      if (player.currentTrack && player.currentTrack.id === track.id) applySubtitle(track);
      toast(t('subtitle_added'), 'ok');
    } catch (e) {
      toast(t('subtitle_failed'), 'error');
    }
  };
  input.click();
}

function applyAspect() {
  const el = els.videoEl;
  if (!el) return;
  const a = S.settings.aspect || 'fit';
  el.style.width = '100%';
  el.style.objectFit = a === 'fill' ? 'cover' : 'contain';
  el.style.aspectRatio = a === '16:9' ? '16 / 9' : a === '4:3' ? '4 / 3' : '';
}

/* ---------------- equalizer ---------------- */

function openEqSheet() {
  const presets = audioFX.presets();
  const rows = presets
    .map(
      (pr) => `<button class="menu-item" data-eq="${pr.id}">${icon(audioFX.preset === pr.id ? 'check' : 'speed')}<span>${esc(getLang() === 'ar' ? pr.ar : pr.en)}</span></button>`
    )
    .join('');
  openSheet(
    `<div class="sheet-grip"></div>
     <div class="sheet-title">${esc(t('eq_title'))}</div>
     <div class="menu-list">${rows}</div>
     <div class="row" style="border:0;padding:12px 2px">
       <div class="row-main"><div class="row-title">${esc(t('eq_bass'))}</div><div class="row-sub" id="eqBassVal">${S.settings.eqBass} dB</div></div>
     </div>
     <input type="range" id="eqBass" min="-6" max="12" step="1" value="${Number(S.settings.eqBass) || 0}" />
     <p class="row-sub" style="margin-top:12px">${esc(t('eq_note'))}</p>`,
    {
      onMount(sheet) {
        sheet.querySelectorAll('[data-eq]').forEach((b) =>
          b.addEventListener('click', async () => {
            audioFX.setPreset(b.dataset.eq);
            S.settings.eqPreset = b.dataset.eq;
            await db.settings.set('eqPreset', b.dataset.eq);
            closeOverlay();
            toast(t('eq_title') + ': ' + b.textContent.trim(), 'ok', 1800);
          })
        );
        const bass = sheet.querySelector('#eqBass');
        bass.addEventListener('input', () => {
          const v = Number(bass.value);
          sheet.querySelector('#eqBassVal').textContent = v + ' dB';
          audioFX.setBassBoost(v);
        });
        bass.addEventListener('change', async () => {
          S.settings.eqBass = Number(bass.value);
          await db.settings.set('eqBass', S.settings.eqBass);
        });
      },
    }
  );
}

/* ---------------- backup / restore ---------------- */

async function exportBackup() {
  const data = {
    app: 'mawja',
    version: 1,
    exportedAt: new Date().toISOString(),
    tracks: S.tracks,
    folders: S.folders,
    playlists: S.playlists,
  };
  const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
  saveApi.anchorDownload(blob, 'mawja-backup-' + new Date().toISOString().slice(0, 10) + '.json');
  toast(t('backup_done'), 'ok');
}

function importBackup() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'application/json,.json';
  input.onchange = async () => {
    const file = input.files && input.files[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!data || data.app !== 'mawja' || !Array.isArray(data.tracks)) throw new Error('bad');
      const byId = new Map(S.tracks.map((tr) => [tr.id, tr]));
      for (const tr of data.tracks) {
        const cur = byId.get(tr.id);
        if (cur) {
          Object.assign(cur, {
            name: tr.name,
            favorite: tr.favorite,
            folderId: tr.folderId || null,
            playCount: tr.playCount || 0,
            lastPlayedAt: tr.lastPlayedAt || 0,
            resumeAt: tr.resumeAt || 0,
            resumeAtAt: tr.resumeAtAt || 0,
          });
          await db.tracks.save(cur);
        } else {
          await db.tracks.save({ ...tr, status: 'missing' });
        }
      }
      for (const f of data.folders || []) await db.folders.save(f);
      for (const pl of data.playlists || []) await db.playlists.save(pl);
      await reloadData();
      refreshStorage();
      renderCurrentView();
      toast(t('backup_restored'), 'ok');
    } catch (e) {
      toast(t('backup_bad'), 'error');
    }
  };
  input.click();
}

/* ---------------- sources ---------------- */

function srcNoteHTML(text, url) {
  return `<div class="save-note" id="srcNote">${esc(text)}
    ${url ? `<div style="margin-top:10px"><button class="btn sm primary" data-action="src-open-tab" data-url="${esc(url)}">${esc(t('src_open_tab'))}</button></div>` : ''}</div>`;
}

function handleConvert(rawUrl) {
  if (!rawUrl) return;
  const conv = sourcesApi.convertShareLink(rawUrl);
  const wrap = document.getElementById('srcNoteWrap');
  const paint = (html) => {
    if (wrap) wrap.innerHTML = html;
  };
  if (!conv.direct || conv.needsTab) {
    paint(srcNoteHTML(t('src_blocked'), rawUrl));
    return;
  }
  addDownload(conv.direct);
  paint(`<div class="save-note" id="srcNote">${esc(t('src_converted'))}: <span dir="ltr" style="word-break:break-all">${esc(conv.direct)}</span></div>`);
}

async function runSourceSearch(source, query) {
  if (!query) return;
  S.srcQuery = query;
  S.srcResults = [];
  renderDownloads();
  try {
    const res =
      source === 'archive' ? await sourcesApi.searchArchive(query, 6) : await sourcesApi.searchCommons(query, 6);
    S.srcResults = res;
  } catch (e) {
    S.srcResults = [];
    toast(t('src_no_results'), 'error');
  }
  renderDownloads();
}

/* ---------------- save to device ---------------- */

function saveSheet(tracks) {
  const list = (tracks || []).filter(Boolean);
  if (!list.length) {
    toast(t('nothing_to_save'), 'error');
    return;
  }
  const size = saveApi.totalSizeOf(list);
  const probe = [new File([new Blob(['x'])], 'probe.mp3', { type: 'audio/mpeg' })];
  const shareOk = saveApi.canShareFiles(probe);
  const pickFileOk = list.length === 1 && saveApi.canFSFile();
  const pickDirOk = list.length > 1 && saveApi.canFSDir();

  const options = [
    { mode: 'download', icon: 'download', label: t('save_download'), desc: t('save_download_desc') },
  ];
  if (pickFileOk) options.push({ mode: 'picker', icon: 'folder', label: t('save_pick_file'), desc: t('save_pick_file_desc') });
  if (pickDirOk) options.push({ mode: 'dir', icon: 'folder', label: t('save_pick_dir'), desc: t('save_pick_dir_desc') });
  if (shareOk) options.push({ mode: 'share', icon: 'upload', label: t('save_share'), desc: t('save_share_desc') });

  const rows = options
    .map(
      (o, i) => `<button class="menu-item" data-save="${o.mode}" style="align-items:flex-start">
        <span style="padding-top:2px">${icon(o.icon)}</span>
        <span><span style="display:block">${esc(o.label)}</span>
        <span style="display:block;font-size:13px;font-weight:500;color:var(--muted);margin-top:2px">${esc(o.desc)}</span></span>
      </button>`
    )
    .join('');

  openSheet(
    `<div class="sheet-grip"></div>
     <div class="sheet-title">${esc(t('save_device'))}</div>
     <div class="row-sub" style="margin:-6px 0 10px">${esc(t('save_sheet_sub', list.length, fmtSize(size)))}</div>
     <div class="menu-list">${rows}</div>
     <div class="save-note">${esc(t('save_note_body'))}</div>`,
    {
      onMount(sheet) {
        sheet.querySelectorAll('[data-save]').forEach((b) =>
          b.addEventListener('click', () => {
            const mode = b.dataset.save;
            closeOverlay();
            setTimeout(() => runSave(list, mode), 40);
          })
        );
      },
    }
  );
}

async function runSave(tracks, mode) {
  const panel = els.importPanel;
  const result = document.getElementById('importResult');
  panel.hidden = false;
  els.importLabel.textContent = t('saving_to_device');
  els.importCount.textContent = `0 / ${tracks.length}`;
  els.importBar.style.width = '0%';
  if (result) result.textContent = '';

  const onProgress = (i, n, name) => {
    els.importLabel.textContent = name ? name : t('saving_to_device');
    els.importCount.textContent = `${Math.min(i + 1, n)} / ${n}`;
    els.importBar.style.width = `${Math.round((Math.min(i, n) / Math.max(1, n)) * 100)}%`;
  };

  let out = { ok: 0, failed: [] };
  try {
    if (mode === 'picker') {
      await saveApi.saveViaPicker(tracks[0]);
      out = { ok: 1, failed: [] };
    } else if (mode === 'dir') {
      out = await saveApi.saveManyToDirectory(tracks, onProgress);
    } else if (mode === 'share') {
      out = await saveApi.shareMany(tracks, onProgress);
    } else {
      out = await saveApi.saveManyByDownload(tracks, onProgress);
    }
  } catch (e) {
    panel.hidden = true;
    els.importBar.style.width = '0%';
    const aborted = e && (e.name === 'AbortError' || e.name === 'NotAllowedError');
    toast(aborted ? t('save_canceled') : t('save_error'), 'error', 4500);
    return;
  }

  els.importBar.style.width = '100%';
  els.importLabel.textContent = t('save_done_title');
  els.importCount.textContent = `${out.ok} / ${tracks.length}`;
  if (result) {
    result.textContent = `${t('save_result', out.ok, tracks.length)}${out.failed.length ? ' · ' + t('save_failed_n', out.failed.length) : ''}`;
  }
  toast(`${t('save_result', out.ok, tracks.length)}${out.failed.length ? ' · ' + t('save_failed_n', out.failed.length) : ''}`, out.failed.length ? 'error' : 'ok', 5000);
  setTimeout(() => {
    panel.hidden = true;
    els.importBar.style.width = '0%';
    if (result) result.textContent = '';
  }, 5000);
}

function saveVisible() {
  saveSheet(visibleTracks());
}

function saveFolderContents() {
  const cur = S.filesFolder;
  saveSheet(S.tracks.filter((tr) => (tr.folderId || null) === (cur || null)));
}

function savePlaylist(id) {
  const pl = S.playlists.find((p) => p.id === id);
  const list = ((pl && pl.trackIds) || []).map((tid) => S.tracks.find((tr) => tr.id === tid)).filter(Boolean);
  saveSheet(list);
}

/* ---------------- CRUD: tracks, folders, playlists ---------------- */

async function refreshStorage() {
  S.storage = await storageInfo();
  if (S.view === 'files' || S.view === 'settings') renderCurrentView();
}

async function toggleFavorite(track) {
  track.favorite = !track.favorite;
  await db.tracks.save(track);
  updateNowPlaying(player.state());
  renderCurrentView();
}

function renameTrack(track) {
  openPrompt({
    title: t('rename_item'),
    label: t('playlist_name'),
    value: track.name,
    onConfirm: async (v) => {
      track.name = v;
      await db.tracks.save(track);
      toast(t('renamed'), 'ok');
      renderCurrentView();
      updateNowPlaying(player.state());
    },
  });
}

function deleteTrack(track) {
  openConfirm({
    title: t('delete_item'),
    body: `${track.name}\n${t('confirm_delete_track')}`,
    confirmText: t('delete'),
    danger: true,
    onConfirm: async () => {
      if (player.currentTrack && player.currentTrack.id === track.id) player.stop();
      await db.blobs.remove(track.id);
      await db.tracks.remove(track.id);
      for (const pl of S.playlists) {
        if ((pl.trackIds || []).includes(track.id)) {
          pl.trackIds = pl.trackIds.filter((x) => x !== track.id);
          await db.playlists.save(pl);
        }
      }
      await reloadData();
      refreshStorage();
      toast(t('deleted'), 'ok');
      renderCurrentView();
    },
  });
}

function moveTrackDialog(track) {
  const options = [{ id: '', label: t('root') }, ...S.folders.map((f) => ({ id: f.id, label: folderLabel(f.id) }))];
  openSheet(
    `<div class="sheet-grip"></div><div class="sheet-title">${esc(t('move_to'))}</div>
     <div class="menu-list">${options
       .map((o) => `<button class="menu-item" data-folder="${o.id}">${icon('folder')}<span>${esc(o.label)}</span></button>`)
       .join('')}</div>`,
    {
      onMount(sheet) {
        sheet.querySelectorAll('[data-folder]').forEach((b) =>
          b.addEventListener('click', async () => {
            track.folderId = b.dataset.folder || null;
            await db.tracks.save(track);
            closeOverlay();
            toast(t('moved'), 'ok');
            renderCurrentView();
          })
        );
      },
    }
  );
}

async function newFolder() {
  openPrompt({
    title: t('new_folder'),
    label: t('folder_name'),
    onConfirm: async (v) => {
      const folder = { id: db.newId('fld'), name: v, parentId: S.filesFolder || null, createdAt: Date.now() };
      await db.folders.save(folder);
      await reloadData();
      toast(t('folder_created'), 'ok');
      renderCurrentView();
    },
  });
}

function renameFolder(folder) {
  openPrompt({
    title: t('rename_item'),
    label: t('folder_name'),
    value: folder.name,
    onConfirm: async (v) => {
      folder.name = v;
      await db.folders.save(folder);
      await reloadData();
      toast(t('renamed'), 'ok');
      renderCurrentView();
    },
  });
}

function deleteFolder(folder) {
  openConfirm({
    title: t('delete_item'),
    body: `${folder.name}\n${t('confirm_delete_folder')}`,
    confirmText: t('delete'),
    danger: true,
    onConfirm: async () => {
      for (const tr of S.tracks.filter((x) => x.folderId === folder.id)) {
        tr.folderId = folder.parentId || null;
        await db.tracks.save(tr);
      }
      for (const f of S.folders.filter((x) => x.parentId === folder.id)) {
        f.parentId = folder.parentId || null;
        await db.folders.save(f);
      }
      await db.folders.remove(folder.id);
      if (S.filesFolder === folder.id) S.filesFolder = folder.parentId || null;
      await reloadData();
      toast(t('deleted'), 'ok');
      renderCurrentView();
    },
  });
}

function newPlaylist() {
  openPrompt({
    title: t('new_playlist'),
    label: t('playlist_name'),
    onConfirm: async (v) => {
      const pl = {
        id: db.newId('pl'),
        name: v,
        trackIds: [],
        order: S.playlists.length,
        createdAt: Date.now(),
      };
      await db.playlists.save(pl);
      await reloadData();
      renderCurrentView();
    },
  });
}

function renamePlaylist(pl) {
  openPrompt({
    title: t('rename'),
    label: t('playlist_name'),
    value: pl.name,
    onConfirm: async (v) => {
      pl.name = v;
      await db.playlists.save(pl);
      await reloadData();
      renderCurrentView();
    },
  });
}

function deletePlaylist(pl) {
  openConfirm({
    title: t('delete'),
    body: pl.name,
    confirmText: t('delete'),
    danger: true,
    onConfirm: async () => {
      await db.playlists.remove(pl.id);
      await reloadData();
      if (S.view === 'playlist') setView('playlists');
      else renderCurrentView();
      toast(t('playlist_deleted'), 'ok');
    },
  });
}

async function reorderPlaylist(pl, dir) {
  const list = S.playlists.slice().sort((a, b) => (a.order || 0) - (b.order || 0));
  const i = list.findIndex((p) => p.id === pl.id);
  const j = i + dir;
  if (j < 0 || j >= list.length) return;
  const other = list[j];
  const tmp = pl.order || 0;
  pl.order = other.order || 0;
  other.order = tmp;
  if (pl.order === other.order) {
    pl.order = j;
    other.order = i;
  }
  await db.playlists.save(pl);
  await db.playlists.save(other);
  await reloadData();
  renderCurrentView();
}

/* ---------------- playback entry points ---------------- */

function playFromList(list, trackId) {
  const idx = list.findIndex((tr) => tr.id === trackId);
  if (idx < 0) return;
  player.setQueue(list, idx, { autoplay: true });
  if (list[idx].kind === 'video') openNowPlaying();
  updateNowPlaying(player.state());
  renderCurrentView();
}

function playTrack(id, fromPlaylist = false) {
  if (fromPlaylist && S.openPlaylistId) {
    const pl = S.playlists.find((p) => p.id === S.openPlaylistId);
    playFromList(playlistTracks(pl), id);
    return;
  }
  const list = visibleTracks();
  playFromList(list, id);
}

function playPlaylist(id) {
  const pl = S.playlists.find((p) => p.id === id);
  const list = playlistTracks(pl);
  if (!list.length) {
    toast(t('playlist_empty'), 'error');
    return;
  }
  player.setQueue(list, 0, { autoplay: true });
  if (list[0].kind === 'video') openNowPlaying();
  updateNowPlaying(player.state());
  renderCurrentView();
}

/* ---------------- import ---------------- */

function probeDuration(blob) {
  return new Promise((resolve) => {
    const el = document.createElement('video');
    el.preload = 'metadata';
    const url = URL.createObjectURL(blob);
    let done = false;
    const finish = (d) => {
      if (done) return;
      done = true;
      URL.revokeObjectURL(url);
      el.removeAttribute('src');
      resolve(d || 0);
    };
    el.onloadedmetadata = () => finish(el.duration);
    el.onerror = () => finish(0);
    setTimeout(() => finish(0), 9000);
    el.src = url;
  });
}

function askContinue(title, body, confirmText) {
  return new Promise((resolve) => {
    openSheet(
      `<div class="sheet-grip"></div><div class="sheet-title">${esc(title)}</div>
       <p class="sheet-text">${esc(body)}</p>
       <div class="sheet-actions"><button class="btn" data-act="no">${esc(t('cancel'))}</button>
       <button class="btn primary" data-act="yes">${esc(confirmText || t('continue'))}</button></div>`,
      {
        onMount(sheet) {
          sheet.querySelector('[data-act="no"]').addEventListener('click', () => {
            closeOverlay();
            resolve(false);
          });
          sheet.querySelector('[data-act="yes"]').addEventListener('click', () => {
            closeOverlay();
            resolve(true);
          });
        },
      }
    );
  });
}

async function importOne(file, folderId) {
  const kind = kindOf(file.name, file.type) || 'audio';
  let track = S.tracks.find((tr) => tr.fileName === file.name && tr.size === file.size && tr.status === 'missing');
  if (!track) {
    track = {
      id: db.newId('trk'),
      name: prettyName(file.name),
      fileName: file.name,
      ext: extOf(file.name),
      mime: file.type || '',
      kind,
      size: file.size,
      duration: 0,
      folderId: folderId || null,
      addedAt: Date.now(),
      status: 'pending',
      favorite: false,
    };
    await db.tracks.save(track); // البيانات الوصفية أولاً
    S.tracks.push(track);
  } else {
    track.status = 'pending';
    track.folderId = folderId || track.folderId;
    await db.tracks.save(track);
  }
  try {
    await db.blobs.save(track.id, file);
    track.status = 'ready';
    if (!track.duration) track.duration = await probeDuration(file);
    meta.classify(track);
    await db.tracks.save(track);
    return { ok: true, track };
  } catch (err) {
    track.status = 'missing';
    await db.tracks.save(track);
    return { ok: false, track, error: err };
  }
}

async function importFiles(fileList, { folderId = null, resolveFolder = null } = {}) {
  const files = Array.from(fileList || []);
  if (!files.length) return;
  const supported = files.filter((f) => kindOf(f.name, f.type));
  const skipped = files.length - supported.length;
  if (!supported.length) {
    toast(t('unsupported'), 'error');
    return;
  }

  const need = supported.reduce((s, f) => s + f.size, 0);
  const st = await storageInfo();
  const free = st.quota ? Math.max(0, st.quota - st.usage) : 0;
  const tight = st.quota ? need > free * 0.9 : need + (st.usage || 0) > 700 * 1024 * 1024;
  if (tight) {
    const ok = await askContinue(t('low_space_title'), t('low_space_body', fmtSize(need), fmtSize(free)));
    if (!ok) return;
  }

  els.importPanel.hidden = false;
  els.importLabel.textContent = t('importing');
  let failed = 0;
  for (let i = 0; i < supported.length; i++) {
    const file = supported[i];
    els.importCount.textContent = `${i + 1} / ${supported.length}`;
    els.importBar.style.width = `${Math.round((i / supported.length) * 100)}%`;
    const target = resolveFolder ? resolveFolder(file) : folderId;
    const res = await importOne(file, target);
    if (!res.ok) failed++;
    await new Promise((r) => setTimeout(r, 0));
  }
  els.importBar.style.width = '100%';
  els.importLabel.textContent = t('import_done');
  await new Promise((r) => setTimeout(r, 400));
  els.importPanel.hidden = true;
  els.importBar.style.width = '0%';

  await reloadData();
  refreshStorage();
  renderCurrentView();

  if (failed) toast(`${t('import_failed')} ${failed} — ${t('import_partial')}`, 'error', 5000);
  else toast(`${t('import_done')} ${t('import_files_n', supported.length)}`, 'ok');
  if (skipped) toast(`${t('unsupported_skipped')}: ${skipped}`, 'info', 4000);
}

async function importFolderFiles(fileList) {
  const files = Array.from(fileList || []);
  if (!files.length) return;
  const cache = new Map();
  const resolveFolder = (file) => {
    const rel = file.webkitRelativePath || file.name;
    const parts = rel.split('/').slice(0, -1);
    let parentId = null;
    let key = '';
    for (const part of parts) {
      key += '/' + part;
      if (!cache.has(key)) {
        let f = S.folders.find((x) => (x.parentId || null) === (parentId || null) && x.name === part);
        if (!f) {
          f = { id: db.newId('fld'), name: part, parentId: parentId || null, createdAt: Date.now() };
          db.folders.save(f);
          S.folders.push(f);
        }
        cache.set(key, f.id);
      }
      parentId = cache.get(key);
    }
    return parentId;
  };
  await importFiles(files, { resolveFolder });
}

/* ---------------- download from URL ---------------- */

const BLOCKED_HOSTS = [
  'youtube.com',
  'youtu.be',
  'music.youtube.com',
  'spotify.com',
  'soundcloud.com',
  'deezer.com',
  'anghami.com',
  'tidal.com',
  'music.apple.com',
  'netflix.com',
  'shahid.net',
  'tiktok.com',
];

function isProtectedHost(url) {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '').toLowerCase();
    return BLOCKED_HOSTS.some((b) => host === b || host.endsWith('.' + b));
  } catch (e) {
    return false;
  }
}

function nameFromUrl(url, contentType = '') {
  let name = '';
  try {
    const u = new URL(url);
    name = decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() || '');
  } catch (e) {}
  if (!extOf(name)) {
    const map = { 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/aac': 'aac', 'audio/wav': 'wav', 'audio/flac': 'flac', 'video/mp4': 'mp4', 'video/webm': 'webm' };
    const ext = map[contentType.split(';')[0].trim()];
    if (ext) name = `${name || 'download'}.${ext}`;
  }
  return name || 'download';
}

function openUrlDialog() {
  openSheet(
    `<div class="sheet-grip"></div>
     <div class="sheet-title">${esc(t('url_title'))}</div>
     <p class="sheet-text">${esc(t('url_hint'))}</p>
     <input class="text-input" id="urlInput" type="url" inputmode="url" placeholder="${esc(t('url_placeholder'))}" dir="ltr" />
     <div class="sheet-actions">
       <button class="btn" data-act="cancel">${esc(t('cancel'))}</button>
       <button class="btn primary" data-act="go">${esc(t('download'))}</button>
     </div>`,
    {
      onMount(sheet) {
        const input = sheet.querySelector('#urlInput');
        setTimeout(() => input.focus(), 60);
        sheet.querySelector('[data-act="cancel"]').addEventListener('click', closeOverlay);
        sheet.querySelector('[data-act="go"]').addEventListener('click', () => {
          const url = input.value.trim();
          if (!url) return;
          closeOverlay();
          downloadFromUrl(url);
        });
        input.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') sheet.querySelector('[data-act="go"]').click();
        });
      },
    }
  );
}

async function downloadFromUrl(url) {
  if (!/^https?:\/\//i.test(url)) {
    toast(t('err_net'), 'error');
    return;
  }
  if (isProtectedHost(url)) {
    toast(t('err_protected'), 'error', 7000);
    return;
  }
  els.importPanel.hidden = false;
  els.importLabel.textContent = t('downloading');
  els.importCount.textContent = '0%';
  els.importBar.style.width = '0%';
  try {
    const res = await fetch(url, { mode: 'cors', credentials: 'omit' });
    if (!res.ok) throw new Error('http-' + res.status);
    const ctype = res.headers.get('content-type') || '';
    if (ctype.includes('text/html')) {
      throw new Error('html');
    }
    const total = Number(res.headers.get('content-length') || 0);
    let received = 0;
    const chunks = [];
    if (res.body && res.body.getReader) {
      const reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        received += value.length;
        const pct = total ? Math.round((received / total) * 100) : Math.min(95, Math.round(received / 50000));
        els.importCount.textContent = `${pct}%`;
        els.importBar.style.width = `${pct}%`;
      }
    } else {
      const buf = await res.arrayBuffer();
      chunks.push(new Uint8Array(buf));
    }
    const blob = new Blob(chunks, { type: ctype || 'application/octet-stream' });
    const name = nameFromUrl(url, ctype);
    if (!kindOf(name, blob.type)) throw new Error('type');
    els.importLabel.textContent = t('saving');
    const file = new File([blob], name, { type: blob.type });
    const targetFolder = S.view === 'files' ? S.filesFolder : null;
    const resImport = await importOne(file, targetFolder);
    els.importPanel.hidden = true;
    await reloadData();
    refreshStorage();
    renderCurrentView();
    if (resImport.ok) toast(`${t('download_ok')} · ${t('import_files_n', 1)}`, 'ok');
    else toast(t('import_failed'), 'error');
  } catch (err) {
    els.importPanel.hidden = true;
    const msg = String(err.message || '');
    if (msg === 'html') toast(t('err_html'), 'error', 6000);
    else if (msg === 'type') toast(t('err_type'), 'error', 5000);
    else if (err instanceof TypeError) toast(t('err_cors'), 'error', 7000);
    else toast(t('err_net'), 'error', 5000);
  }
}

/* ---------------- lock screen + PIN ---------------- */

async function hashPin(pin, saltB64) {
  const salt = Uint8Array.from(atob(saltB64), (c) => c.charCodeAt(0));
  if (crypto.subtle) {
    try {
      const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
      const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256' }, key, 256);
      return btoa(String.fromCharCode(...new Uint8Array(bits)));
    } catch (e) {}
  }
  let h = 0x811c9dc5;
  const s = pin + ':' + saltB64;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return 'fb:' + h.toString(16);
}

const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function makeRecoveryCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const raw = Array.from(bytes)
    .map((b) => RECOVERY_ALPHABET[b % RECOVERY_ALPHABET.length])
    .join('');
  return raw.slice(0, 4) + '-' + raw.slice(4);
}

function normalizeCode(v) {
  return String(v || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

function showRecoveryCode(code) {
  openSheet(
    `<div class="sheet-grip"></div>
     <div class="sheet-title">${esc(t('recovery_title'))}</div>
     <p class="sheet-text">${esc(t('recovery_body'))}</p>
     <div class="recovery-code" id="recCode" dir="ltr">${esc(code)}</div>
     <div class="sheet-actions">
       <button class="btn soft" data-act="copy">${esc(t('copy_code'))}</button>
       <button class="btn primary" data-act="ok">${esc(t('done'))}</button>
     </div>`,
    {
      onMount(sheet) {
        sheet.querySelector('[data-act="copy"]').addEventListener('click', async () => {
          try {
            await navigator.clipboard.writeText(code);
            toast(t('copied_ok'), 'ok');
          } catch (e) {
            toast(t('copy_failed'), 'error');
          }
        });
        sheet.querySelector('[data-act="ok"]').addEventListener('click', closeOverlay);
      },
    }
  );
}

function makeSalt() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes));
}

function setPinFlow() {
  openPrompt({
    title: t('set_pin'),
    label: t('app_lock_desc'),
    type: 'number',
    placeholder: '••••',
    onConfirm: (first) => {
      if (!/^\d{4,6}$/.test(first)) {
        toast(t('pin_too_short'), 'error');
        return;
      }
      openPrompt({
        title: t('confirm_pin'),
        type: 'number',
        placeholder: '••••',
        onConfirm: async (second) => {
          if (second !== first) {
            toast(t('pin_mismatch'), 'error');
            return;
          }
          const salt = makeSalt();
          const hash = await hashPin(first, salt);
          S.settings.pin = { salt, hash, len: first.length };
          await db.settings.set('pin', S.settings.pin);
          const code = makeRecoveryCode();
          const rSalt = makeSalt();
          S.settings.recovery = { salt: rSalt, hash: await hashPin(normalizeCode(code), rSalt) };
          await db.settings.set('recovery', S.settings.recovery);
          /* من غير توست هنا: شيت كود الاسترجاع هو التأكيد، والتوست كان بيغطي الكود */
          showRecoveryCode(code);
          renderCurrentView();
        },
      });
    },
  });
}

function removePinFlow() {
  openConfirm({
    title: t('remove_pin'),
    body: t('app_lock_desc'),
    confirmText: t('remove_pin'),
    danger: true,
    onConfirm: async () => {
      S.settings.pin = null;
      S.settings.recovery = null;
      await db.settings.set('pin', null);
      await db.settings.set('recovery', null);
      toast(t('pin_removed'), 'ok');
      renderCurrentView();
    },
  });
}

let pinBuffer = '';
let pinBusy = false;

function showLockScreen() {
  const len = (S.settings.pin && S.settings.pin.len) || 4;
  pinBuffer = '';
  els.lockScreen.hidden = false;
  els.lockScreen.innerHTML = `
    <div class="lock-logo">${icon('wave')}</div>
    <div class="lock-title">${esc(t('app_name'))}</div>
    <div class="lock-sub muted small">${esc(t('enter_pin'))}</div>
    <div class="lock-dots" id="lockDots">${Array.from({ length: len }, () => '<span class="lock-dot"></span>').join('')}</div>
    <div class="lock-err" id="lockErr"></div>
    <div class="keypad">
      ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button class="key" data-key="${n}">${n}</button>`).join('')}
      <button class="key fn" data-key="cancel">${esc(t('cancel'))}</button>
      <button class="key" data-key="0">0</button>
      <button class="key fn" data-key="del">⌫</button>
    </div>
    <button class="lock-forgot" id="lockForgot">${esc(t('forgot_pin'))}</button>
    <div class="lock-recovery" id="lockRecovery" hidden>
      <input class="text-input" id="lockRecoveryInput" placeholder="${esc(t('recovery_ph'))}" autocapitalize="characters" autocomplete="off" spellcheck="false" dir="ltr" />
      <button class="btn primary" id="lockRecoveryGo">${esc(t('unlock'))}</button>
    </div>`;
  els.lockScreen.querySelectorAll('[data-key]').forEach((btn) =>
    btn.addEventListener('click', () => onKey(btn.dataset.key, len))
  );
  const forgot = els.lockScreen.querySelector('#lockForgot');
  const box = els.lockScreen.querySelector('#lockRecovery');
  if (forgot && box) {
    forgot.addEventListener('click', () => {
      box.hidden = !box.hidden;
      if (!box.hidden) {
        const input = els.lockScreen.querySelector('#lockRecoveryInput');
        if (input) input.focus();
      }
    });
    const go = els.lockScreen.querySelector('#lockRecoveryGo');
    if (go) go.addEventListener('click', checkRecovery);
    const input = els.lockScreen.querySelector('#lockRecoveryInput');
    if (input)
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') checkRecovery();
      });
  }
}

async function checkRecovery() {
  const input = els.lockScreen.querySelector('#lockRecoveryInput');
  const err = els.lockScreen.querySelector('#lockErr');
  const rec = S.settings.recovery;
  const say = (msg) => {
    if (err) err.textContent = msg;
    setTimeout(() => {
      if (err) err.textContent = '';
    }, 2800);
  };
  if (!rec) return say(t('recovery_none'));
  const code = normalizeCode(input ? input.value : '');
  if (code.length < 6) return say(t('recovery_wrong'));
  const hash = await hashPin(code, rec.salt);
  if (hash !== rec.hash) return say(t('recovery_wrong'));
  S.settings.pin = null;
  S.settings.recovery = null;
  await db.settings.set('pin', null);
  await db.settings.set('recovery', null);
  els.lockScreen.hidden = true;
  els.lockScreen.innerHTML = '';
  pinBuffer = '';
  toast(t('recovery_ok'), 'ok', 7000);
  renderCurrentView();
}

async function onKey(key, len) {
  if (pinBusy) return;
  const dots = els.lockScreen.querySelector('#lockDots');
  const err = els.lockScreen.querySelector('#lockErr');
  if (key === 'del') pinBuffer = pinBuffer.slice(0, -1);
  else if (key === 'cancel') pinBuffer = '';
  else if (/^\d$/.test(key) && pinBuffer.length < len) pinBuffer += key;
  dots.querySelectorAll('.lock-dot').forEach((d, i) => d.classList.toggle('filled', i < pinBuffer.length));
  if (pinBuffer.length === len) {
    pinBusy = true;
    const hash = await hashPin(pinBuffer, S.settings.pin.salt);
    if (hash === S.settings.pin.hash) {
      els.lockScreen.hidden = true;
      els.lockScreen.innerHTML = '';
      pinBuffer = '';
      pinBusy = false;
    } else {
      pinBusy = false;
      pinBuffer = '';
      err.textContent = t('wrong_pin');
      dots.classList.add('shake');
      dots.querySelectorAll('.lock-dot').forEach((d) => d.classList.remove('filled'));
      setTimeout(() => dots.classList.remove('shake'), 420);
      setTimeout(() => (err.textContent = ''), 2400);
    }
  }
}

/* ---------------- install / storage / clear ---------------- */

async function doInstall() {
  if (S.installPrompt) {
    S.installPrompt.prompt();
    try {
      await S.installPrompt.userChoice;
    } catch (e) {}
    S.installPrompt = null;
    return;
  }
  const isIOS =
    /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  toast(isIOS ? t('install_ios_body') : t('install_android_body'), 'info', 7000);
}

async function persistStorage() {
  if (!navigator.storage || !navigator.storage.persist) {
    toast(t('persist_no'), 'error', 5000);
    return;
  }
  try {
    const ok = await navigator.storage.persist();
    toast(ok ? t('persist_ok') : t('persist_no'), ok ? 'ok' : 'error', 5000);
  } catch (e) {
    toast(t('persist_no'), 'error', 5000);
  }
}

function clearAll() {
  openConfirm({
    title: t('clear_all'),
    body: t('clear_all_confirm'),
    confirmText: t('delete'),
    danger: true,
    onConfirm: async () => {
      player.stop();
      await db.wipeAll();
      await reloadData();
      refreshStorage();
      toast(t('cleared'), 'ok');
      renderCurrentView();
    },
  });
}

/* ---------------- events ---------------- */

let pendingFolderId = null;
let dragDepth = 0;

const ACTIONS = {
  tab: (el) => setView(el.dataset.tab, { playlistId: null }),
  'play-track': (el) => playTrack(el.dataset.id, el.dataset.playlist === '1'),
  'toggle-play': () => player.toggle(),
  next: () => player.next(),
  prev: () => player.prev(),
  'cycle-repeat': () => player.cycleRepeat(),
  'toggle-shuffle': () => player.setShuffle(),
  'open-now-playing': () => openNowPlaying(),
  'close-now-playing': () => closeNowPlaying(),
  'open-queue': () => openQueueSheet(),
  'open-speed': () => openSpeedSheet(),
  'open-sleep': () => openSleepSheet(),
  'toggle-favorite': () => {
    if (player.currentTrack) toggleFavorite(player.currentTrack);
  },
  'track-menu': (el) => openTrackMenu(el.dataset.id),
  'folder-menu': (el) => openFolderMenu(el.dataset.id),
  'open-folder': (el) => {
    S.filesFolder = el.dataset.id || null;
    setView('files');
  },
  'new-folder': () => newFolder(),
  'import-files': () => {
    pendingFolderId = S.view === 'files' ? S.filesFolder : null;
    els.filePicker.click();
  },
  'import-here': () => {
    pendingFolderId = S.filesFolder || null;
    els.filePicker.click();
  },
  'import-folder': () => els.folderPicker.click(),
  'open-url': () => openUrlDialog(),
  'filter-folder': (el) => {
    S.folderFilter = el.dataset.id;
    renderLibrary();
  },
  'new-refresh': () => loadNew(true),
  'open-radio': () => setView('radio'),
  'radio-tab': (el) => {
    S.radio.tab = el.dataset.id;
    S.radio.q = '';
    S.radio.items = [];
    loadRadio(true);
  },
  'radio-refresh': () => loadRadio(true),
  'radio-play': (el) => playRadio(el.dataset.id),
  'radio-fav': (el) => {
    const id = el.dataset.id;
    const st =
      S.radio.items.find((x) => x.id === id) ||
      (S.radio.known || {})[id] ||
      radio.favourites().find((x) => x.id === id);
    if (!st) return;
    const on = radio.toggleFavourite(st);
    toast(on ? t('radio_faved') : t('radio_unfaved'), on ? 'ok' : 'info');
    if (S.radio.tab === 'fav') S.radio.items = radio.favourites();
    renderRadio();
  },
  'new-info': (el) => openNewItem(el.dataset.id),
  'new-menu': (el) => openNewMenu(el.dataset.id),
  'new-open-source': (el) => {
    const u = el.dataset.url;
    if (u) window.open(u, '_blank', 'noopener');
  },
  'new-download': (el) => newDownload(el.dataset.id),
  'open-genres': () => openGenresSheet(),
  'pick-genre': (el) => {
    S.genre = el.dataset.id || 'all';
    closeOverlay();
    renderLibrary();
  },
  'pick-mood': (el) => {
    S.mood = el.dataset.id || 'all';
    closeOverlay();
    renderLibrary();
  },
  'filter-genre': (el) => {
    S.genre = el.dataset.id || 'all';
    renderLibrary();
  },
  'use-template': (el) => useTemplate(el.dataset.id),
  'toggle-explicit': async () => {
    S.settings.hideExplicit = !S.settings.hideExplicit;
    await db.settings.set('hideExplicit', S.settings.hideExplicit);
    renderCurrentView();
  },
  'new-playlist': () => newPlaylist(),
  'open-playlist': (el) => setView('playlist', { playlistId: el.dataset.id }),
  'playlist-menu': (el) => openPlaylistMenu(el.dataset.id),
  'playlist-track-menu': (el) => openPlaylistTrackMenu(el.dataset.id),
  'play-playlist': (el) => playPlaylist(el.dataset.id),
  'set-theme': (el) => setTheme(el.dataset.theme),
  'set-lang': (el) => setLanguage(el.dataset.lang),
  'set-pin': () => setPinFlow(),
  'remove-pin': () => removePinFlow(),
  install: () => doInstall(),
  'persist-storage': () => persistStorage(),
  'clear-all': () => clearAll(),
  'clear-cache': () => clearCache(),
  'save-visible': () => saveVisible(),
  'smart-filter': (el) => {
    S.smart = el.dataset.id;
    renderLibrary();
  },
  'open-eq': () => openEqSheet(),
  'open-viz': () => openVizSheet(),
  'open-car': () => openCar(),
  'close-car': () => closeCar(),
  'car-play': () => player.toggle(),
  'car-next': () => player.next(),
  'car-prev': () => player.prev(),
  'toggle-select-mode': () => toggleSelectMode(),
  'toggle-select': (el) => {
    const id = el.dataset.id;
    const i = S.select.ids.indexOf(id);
    if (i >= 0) S.select.ids.splice(i, 1);
    else S.select.ids.push(id);
    renderCurrentView();
  },
  'batch-move': () => batchMoveSheet(),
  'batch-add': () => batchAddSheet(),
  'batch-save': () => {
    const list = batchTracks();
    if (list.length) saveSheet(list);
  },
  'batch-delete': () => batchDelete(),
  'batch-exit': () => {
    S.select.on = false;
    S.select.ids = [];
    renderCurrentView();
  },
  'toggle-layout': async () => {
    S.settings.layout = S.settings.layout === 'grid' ? 'list' : 'grid';
    await db.settings.set('layout', S.settings.layout);
    renderCurrentView();
  },
  aspect: async (el) => {
    S.settings.aspect = el.dataset.aspect;
    await db.settings.set('aspect', S.settings.aspect);
    applyAspect();
    document.querySelectorAll('#npAspect .chip').forEach((b) => b.classList.toggle('active', b.dataset.aspect === S.settings.aspect));
  },
  pip: async () => {
    try {
      const el = player.el;
      if (!el) return;
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else if (el.requestPictureInPicture) await el.requestPictureInPicture();
    } catch (e) {
      toast(t('error'), 'error');
    }
  },
  'set-accent': async (el) => {
    S.settings.accent = el.dataset.accent;
    await db.settings.set('accent', S.settings.accent);
    applyLook();
    renderCurrentView();
  },
  'toggle-amoled': async () => {
    S.settings.amoled = !S.settings.amoled;
    await db.settings.set('amoled', S.settings.amoled);
    applyLook();
    renderCurrentView();
  },
  'toggle-numerals': async () => {
    S.settings.numerals = !S.settings.numerals;
    await db.settings.set('numerals', S.settings.numerals);
    applyLook();
    renderCurrentView();
  },
  'toggle-motion': async () => {
    S.settings.reduceMotion = !S.settings.reduceMotion;
    await db.settings.set('reduceMotion', S.settings.reduceMotion);
    applyLook();
    renderCurrentView();
  },
  'backup-export': () => exportBackup(),
  'src-open-tab': (el) => sourcesApi.openInNewTab(el.dataset.url),
  'libs-source': (el) => {
    S.libs.source = el.dataset.id;
    S.libs.items = [];
    S.libs.at = 0;
    S.libs.query = '';
    S.libs.page = 1;
    renderLibs();
    loadLibs(false);
  },
  'libs-refresh': () => loadLibs(true),
  'libs-search': () => {
    const input = document.querySelector('#libsQuery');
    S.libs.query = (input && input.value.trim()) || '';
    S.libs.items = [];
    S.libs.page = 1;
    S.libs.cached = false;
    loadLibs(true);
  },
  'libs-clear': () => {
    S.libs.query = '';
    S.libs.items = [];
    S.libs.page = 1;
    loadLibs(true);
  },
  'libs-more': () => loadMoreLibs(),
  'bulk-download-libs': () => {
    const cur = catalogues.LIBRARIES.find((l) => l.id === S.libs.source);
    bulkDownloadRemote(S.libs.items, getLang() === 'ar' ? cur.ar : cur.en);
  },
  'bulk-save-playlist': () => {
    const pl = S.playlists.find((p) => p.id === S.openPlaylistId);
    if (!pl) return;
    const tracks = (pl.trackIds || []).map((id) => S.tracks.find((tr) => tr.id === id)).filter(Boolean);
    bulkSaveLocal(tracks, pl.name);
  },
  'bulk-stop': () => stopBulk(),
  'libs-preview': (el) => libsPreview(el.dataset.id),
  'libs-download': (el) => libsDownload(el.dataset.id),
  'backup-import': () => importBackup(),
  'save-folder': () => saveFolderContents(),
  'save-playlist': (el) => {
    const pl = S.playlists.find((p) => p.id === (el.dataset.id || S.openPlaylistId));
    if (!pl) return;
    const tracks = (pl.trackIds || []).map((id) => S.tracks.find((tr) => tr.id === id)).filter(Boolean);
    bulkSaveLocal(tracks, pl.name);
  },
  'add-download': () => {
    const input = document.getElementById('dlUrl');
    if (input) {
      addDownload(input.value.trim());
      input.value = '';
    }
  },
  'dl-retry': (el) => {
    const job = S.downloads.find((d) => d.id === el.dataset.id);
    if (!job) return;
    job.status = 'queued';
    job.error = '';
    job.received = 0;
    saveDownloads();
    renderDownloads();
    processDownloads();
  },
  'dl-cancel': (el) => {
    const job = S.downloads.find((d) => d.id === el.dataset.id);
    if (!job) return;
    job.status = 'canceled';
    saveDownloads();
    renderDownloads();
  },
  'dl-remove': (el) => {
    S.downloads = S.downloads.filter((d) => d.id !== el.dataset.id);
    saveDownloads();
    renderDownloads();
  },
  'dl-open': (el) => {
    const job = S.downloads.find((d) => d.id === el.dataset.id);
    const track = job && S.tracks.find((tr) => tr.id === job.trackId);
    if (track) {
      player.setQueue([track], 0, { autoplay: true });
      if (track.kind === 'video') openNowPlaying();
      renderCurrentView();
    }
  },
  'play-queue-index': (el) => {
    const i = Number(el.dataset.index);
    const pos = player.playOrder.indexOf(i);
    if (pos >= 0) {
      player.orderPos = pos;
      player.loadCurrent(true);
    }
    closeOverlay();
  },
  'queue-remove': (el) => {
    player.removeFromQueue(Number(el.dataset.index));
    closeOverlay();
    setTimeout(() => openQueueSheet(), 40);
  },
};

function bindEvents() {
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const fn = ACTIONS[el.dataset.action];
    if (fn) {
      e.preventDefault();
      e.stopPropagation();
      fn(el, e);
    }
  });

  bindPlayerGestures();

  document.addEventListener('contextmenu', (e) => {
    const row = e.target.closest('.track-row');
    if (row && row.dataset.id) {
      e.preventDefault();
      openTrackMenu(row.dataset.id);
      return;
    }
    const folder = e.target.closest('.folder-row');
    if (folder && folder.dataset.id) {
      e.preventDefault();
      openFolderMenu(folder.dataset.id);
    }
  });

  els.filePicker.addEventListener('change', () => {
    const files = els.filePicker.files;
    const folder = pendingFolderId;
    pendingFolderId = null;
    if (files && files.length) importFiles(files, { folderId: folder });
    els.filePicker.value = '';
  });

  els.folderPicker.addEventListener('change', () => {
    const files = els.folderPicker.files;
    if (files && files.length) importFolderFiles(files);
    els.folderPicker.value = '';
  });

  window.addEventListener('dragenter', (e) => {
    if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes('Files')) return;
    e.preventDefault();
    dragDepth++;
    els.dropOverlay.hidden = false;
  });
  window.addEventListener('dragover', (e) => {
    if (e.dataTransfer) e.preventDefault();
  });
  window.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (!dragDepth) els.dropOverlay.hidden = true;
  });
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    dragDepth = 0;
    els.dropOverlay.hidden = true;
    if (e.dataTransfer && e.dataTransfer.files.length) {
      importFiles(e.dataTransfer.files, { folderId: S.view === 'files' ? S.filesFolder : null });
    }
  });

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    S.installPrompt = e;
    if (S.view === 'settings') renderSettings();
  });
  window.addEventListener('appinstalled', () => {
    S.installed = true;
    S.installPrompt = null;
    if (S.view === 'settings') renderSettings();
  });
  if (window.matchMedia('(display-mode: standalone)').matches || navigator.standalone) S.installed = true;

  document.addEventListener('keydown', (e) => {
    if (e.target.matches('input, textarea, select')) return;
    if (e.code === 'Space') {
      e.preventDefault();
      player.toggle();
    } else if (e.code === 'KeyM') {
      if (player.el) player.el.muted = !player.el.muted;
    } else if (e.code === 'KeyF') {
      if (!document.fullscreenElement) document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => {});
      else document.exitFullscreen && document.exitFullscreen().catch(() => {});
    } else if (e.code === 'ArrowRight') player.seekBy(5);
    else if (e.code === 'ArrowLeft') player.seekBy(-5);
    else if (e.code === 'Escape') {
      closeOverlay();
      if (!els.nowPlaying.hidden) closeNowPlaying();
    }
  });

  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hiddenAt = Date.now();
    else if (S.settings.pin && hiddenAt && Date.now() - hiddenAt > 60000) showLockScreen();
  });

  window.addEventListener('resize', () => {
    if (!els.nowPlaying.hidden) updateNowPlaying(player.state());
  });
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

/* ---------------- start ---------------- */

boot().catch((err) => {
  console.error(err);
  document.body.insertAdjacentHTML(
    'beforeend',
    '<div style="position:fixed;inset:auto 0 0 0;padding:14px;background:#b42318;color:#fff;font-family:system-ui">تعذّر تشغيل التطبيق. أعد تحميل الصفحة.</div>'
  );
});
