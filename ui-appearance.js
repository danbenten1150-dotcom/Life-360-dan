// Personalisation: theme, accent colour, wallpaper, text size, profile picture.
import { html, raw, openSheet, refreshSheet, toast, $ } from './ui-dom.js';
import { ctx, settings } from './ui-ctx.js';
import { t } from './core-i18n.js';

export const ACCENTS = {
  blue: ['#0a6cff', '#4c9aff'], purple: ['#6a4ce2', '#9d8cf2'], pink: ['#d63a78', '#f27aa8'], orange: ['#d9560b', '#ff9a3c'],
  green: ['#1f8a3b', '#4cd964'], teal: ['#0b7f86', '#3cc9c9'], red: ['#d4302f', '#ff6b6b'], graphite: ['#3a3a3c', '#d1d1d6'],
};
// [light, dark] backgrounds. 'photo' uses the user's own picture.
export const WALLS = {
  none: null,
  sky: ['linear-gradient(165deg,#d6e8ff 0%,#eef0ff 45%,#fde9f3 100%)', 'linear-gradient(165deg,#0b1d3a 0%,#161433 55%,#2a0f24 100%)'],
  mint: ['linear-gradient(165deg,#d3f5e6 0%,#e9fbf7 50%,#e3f1ff 100%)', 'linear-gradient(165deg,#062a22 0%,#0a2230 60%,#0c1626 100%)'],
  sunset: ['linear-gradient(165deg,#ffe2c7 0%,#ffe9e2 45%,#f6dcf4 100%)', 'linear-gradient(165deg,#3a1607 0%,#331021 55%,#1d1030 100%)'],
  lavender: ['linear-gradient(165deg,#e8e0ff 0%,#f1ecff 50%,#dff0ff 100%)', 'linear-gradient(165deg,#1c1240 0%,#14173a 60%,#0d1b2e 100%)'],
  sand: ['linear-gradient(165deg,#f8ecd4 0%,#f6f1e8 55%,#ece7df 100%)', 'linear-gradient(165deg,#2a2114 0%,#1f1b16 60%,#151515 100%)'],
  ocean: ['linear-gradient(165deg,#c9ecf7 0%,#dcecff 50%,#e6e9ff 100%)', 'linear-gradient(165deg,#032433 0%,#06223f 55%,#0e1638 100%)'],
};
export const TEXT_SIZES = { s: 0.92, m: 1, l: 1.1, xl: 1.22 };
const EMOJIS = ['🙂', '😎', '🧑‍💻', '🧑‍🎓', '⛳', '🏋️', '🚗', '🐶', '🐱', '🌴', '🔥', '⭐'];

const isDark = s => s.theme === 'dark' || (s.theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);

/** Apply every visual preference to the document. Safe to call often. */
export function applyLook(s = settings()) {
  const r = document.documentElement, dark = isDark(s);
  if (!s.theme || s.theme === 'auto') delete r.dataset.theme; else r.dataset.theme = s.theme;
  const acc = ACCENTS[s.accent] || ACCENTS.blue;
  r.style.setProperty('--acc', dark ? acc[1] : acc[0]);
  r.style.setProperty('--accT', dark && s.accent !== 'graphite' ? '#06142b' : dark ? '#111' : '#fff');
  r.style.setProperty('--z', TEXT_SIZES[s.textSize] || 1);
  let wall = $('#wall'); if (!wall) { wall = document.createElement('div'); wall.id = 'wall'; wall.setAttribute('aria-hidden', 'true'); document.body.prepend(wall); }
  const kind = s.wallpaper || 'none';
  let bg = '';
  if (kind === 'photo' && s.wallImage) bg = `url("${s.wallImage}") center/cover no-repeat`;
  else if (WALLS[kind]) bg = WALLS[kind][dark ? 1 : 0];
  wall.style.background = bg;
  if (bg) r.dataset.wall = kind; else delete r.dataset.wall;
  r.style.setProperty('--wfade', kind === 'photo' ? String(1 - (s.wallShow ?? 0.6)) : '0');
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = dark ? '#000000' : '#f2f2f7';
}
let mq; export function watchSystemTheme() { if (mq) return; mq = matchMedia('(prefers-color-scheme: dark)'); mq.addEventListener?.('change', () => applyLook()); }

/** Profile picture: photo, emoji, or the first letter of the name. */
export function avatar(size = 44, extra = '') {
  const s = settings();
  const inner = s.avatar ? html`<img src="${s.avatar}" alt="">` : s.avatarEmoji ? html`<span>${s.avatarEmoji}</span>` : html`<b>${(s.name || '').trim().slice(0, 1).toUpperCase() || '🙂'}</b>`;
  return html`<span class="avatar ${extra}" style="--av:${size}px">${inner}</span>`;
}

function save(patch, sheet) {
  ctx.store.setting(patch); applyLook(); ctx.render();
  if (sheet) refreshSheet(sheet); if ($('[data-sheet=settings]')) refreshSheet('settings');
}

/** Read an image file, centre-crop/resize it on a canvas and return a compact JPEG data URL. */
async function shrink(file, max, square, quality) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
    let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight;
    if (square) { const m = Math.min(sw, sh); sx = (sw - m) / 2; sy = (sh - m) / 2; sw = sh = m; }
    const k = Math.min(1, max / Math.max(sw, sh)), c = document.createElement('canvas');
    c.width = Math.round(sw * k); c.height = Math.round(sh * k);
    c.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', quality);
  } finally { URL.revokeObjectURL(url); }
}

const head = (title, id) => html`<div class="sh-head"><h2>${title}</h2><button class="icon-btn" data-act="closeSheet" data-id="${id}" aria-label="${t('close')}">✕</button></div>`;

// ---------------- Profile ----------------
export function openProfile() {
  openSheet('profile', { render: () => { const s = settings(); return html`${head(t('edit_profile'), 'profile')}
    <div class="prof-hero">${avatar(112, 'xl')}
      <div class="btn-row"><label class="btn filebtn">📷 ${t('choose_photo')}<input type="file" accept="image/*" data-on-change="avatarFile" hidden></label>
      ${s.avatar || s.avatarEmoji ? html`<button class="btn danger" data-act="avatarClear">${t('remove')}</button>` : ''}</div></div>
    <div class="sub-h"><span>${t('or_pick_emoji')}</span></div>
    <div class="emoji-grid">${EMOJIS.map(e => html`<button class="emo ${!s.avatar && s.avatarEmoji === e ? 'on' : ''}" data-act="avatarEmoji" data-v="${e}">${e}</button>`)}</div>
    <label class="field">${t('your_name')}<input class="inp big-in" value="${s.name || ''}" data-on-change="profName" placeholder="${t('your_name')}" autocomplete="nickname"></label>
    <button class="btn primary wide" data-act="closeSheet" data-id="profile">${t('done')}</button>`; } });
}

// ---------------- Appearance ----------------
export function openAppearance() {
  openSheet('look', { render: () => { const s = settings(), kind = s.wallpaper || 'none', dark = isDark(s);
    const wallTile = k => html`<button class="wall-t ${kind === k ? 'on' : ''}" data-act="setWall" data-v="${k}" aria-label="${t('wall_' + k)}" style="background:${raw(k === 'none' ? 'var(--bg)' : WALLS[k][dark ? 1 : 0])}"><span>${t('wall_' + k)}</span></button>`;
    return html`${head(t('appearance_title'), 'look')}
    <div class="preview"><div class="pv-card"><small>${t('spent_today')}</small><b>฿1,250</b><i class="pv-bar"><i></i></i><span class="pv-btn">${t('add')}</span></div></div>

    <div class="sub-h"><span>${t('theme')}</span></div>
    <div class="theme-pick">${[['auto', '🌗', t('auto')], ['light', '☀️', t('light')], ['dark', '🌙', t('dark')]].map(([v, i, l]) => html`<button class="th-t ${s.theme === v ? 'on' : ''}" data-act="setLook" data-k="theme" data-v="${v}"><span>${i}</span>${l}</button>`)}</div>

    <div class="sub-h"><span>${t('accent_color')}</span></div>
    <div class="acc-pick">${Object.entries(ACCENTS).map(([k, c]) => html`<button class="acc ${(s.accent || 'blue') === k ? 'on' : ''}" data-act="setLook" data-k="accent" data-v="${k}" aria-label="${k}" style="--c:${dark ? c[1] : c[0]}"></button>`)}</div>

    <div class="sub-h"><span>${t('background')}</span></div>
    <div class="wall-grid">${Object.keys(WALLS).map(wallTile)}
      <label class="wall-t photo ${kind === 'photo' ? 'on' : ''}" ${raw(s.wallImage ? `style="background:url(&quot;${s.wallImage}&quot;) center/cover"` : '')}><span>📷 ${t('wall_photo')}</span><input type="file" accept="image/*" data-on-change="wallFile" hidden></label></div>
    ${kind === 'photo' ? html`<label class="field">${t('wall_strength')}<input type="range" min="15" max="100" step="5" value="${Math.round((s.wallShow ?? 0.6) * 100)}" data-on-input="wallShowLive" data-on-change="wallShow" class="range"></label>` : ''}

    <div class="sub-h"><span>${t('text_size')}</span></div>
    <div class="size-pick">${Object.keys(TEXT_SIZES).map((k, i) => html`<button class="${(s.textSize || 'm') === k ? 'on' : ''}" data-act="setLook" data-k="textSize" data-v="${k}" style="font-size:${14 + i * 4}px">ก</button>`)}</div>

    <p class="note">${t('brightness_note')}</p>
    <button class="btn wide" data-act="lookReset">↺ ${t('reset_look')}</button>`; } });
}

export const lookHandlers = {
  openProfile: () => openProfile(),
  openAppearance: () => openAppearance(),
  setLook: el => save({ [el.dataset.k]: el.dataset.v }, 'look'),
  setWall: el => save({ wallpaper: el.dataset.v }, 'look'),
  wallShowLive: el => document.documentElement.style.setProperty('--wfade', String(1 - el.value / 100)),
  wallShow: el => { ctx.store.setting({ wallShow: el.value / 100 }); applyLook(); },
  wallFile: async el => { const f = el.files[0]; if (!f) return; try { save({ wallpaper: 'photo', wallImage: await shrink(f, 1100, false, 0.72) }, 'look'); toast(t('saved')); } catch { toast(t('image_failed'), { level: 'bad' }); } },
  lookReset: () => save({ theme: 'auto', accent: 'blue', wallpaper: 'none', textSize: 'm', wallShow: 0.6 }, 'look'),
  avatarFile: async el => { const f = el.files[0]; if (!f) return; try { save({ avatar: await shrink(f, 256, true, 0.82), avatarEmoji: null }, 'profile'); } catch { toast(t('image_failed'), { level: 'bad' }); } },
  avatarEmoji: el => save({ avatarEmoji: el.dataset.v, avatar: null }, 'profile'),
  avatarClear: () => save({ avatar: null, avatarEmoji: null }, 'profile'),
  profName: el => save({ name: el.value.trim() }),
};
