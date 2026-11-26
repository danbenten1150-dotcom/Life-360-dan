import { html, raw, openSheet, closeSheet, refreshSheet, sheetEl, readForm, toast, $ } from './ui-dom.js';
import { ctx, st, settings, today, acctOptions, catOptions, catIcon } from './ui-ctx.js';
import { t, money, catName, setLang, setHide } from './core-i18n.js';
import * as E from './core-engine.js';
import { uid, norm, ymd } from './core-util.js';
import { parseCSV, csvToDrafts, importDrafts, toCSV, exportTxRows } from './core-actions.js';
import { SUGGESTED_ACCOUNTS } from './core-data.js';
import { saveFile } from './ui-sheets.js';
import { avatar, applyLook, watchSystemTheme } from './ui-appearance.js';
import { syncLabel } from './ui-syncui.js';

const head = (title, id) => html`<div class="sh-head"><h2>${title}</h2><button class="icon-btn" data-act="closeSheet" data-id="${id}" aria-label="${t('close')}">✕</button></div>`;
const segSet = (key, opts, cur) => html`<div class="seg sm">${opts.map(([v, l]) => html`<button class="${String(cur) === String(v) ? 'on' : ''}" data-act="setSetting" data-k="${key}" data-v="${v}">${l}</button>`)}</div>`;
const tog = (key, label, on) => html`<label class="toggle"><input type="checkbox" ${on ? 'checked' : ''} data-on-change="setToggle" data-k="${key}"><span>${label}</span></label>`;
let resetArmed = false;

let clearArmed = false;
export function openSettings() {
  resetArmed = false; clearArmed = false;
  openSheet('settings', { render: () => {
    const s = settings(), S = st(), kind = ctx.adapterKind, status = ctx.store.status;
    const nav = (act, ico, color, label, value = '') => html`<button class="srow" data-act="${act}"><span class="sico" style="--ic:${color}">${ico}</span><span class="srow-l">${label}</span><span class="srow-v">${value}</span><span class="chev">›</span></button>`;
    const line = (ico, color, label, ctrl) => html`<div class="srow"><span class="sico" style="--ic:${color}">${ico}</span><span class="srow-l">${label}</span>${ctrl}</div>`;
    const sw = (key, on) => html`<input type="checkbox" class="switch" ${on ? 'checked' : ''} data-on-change="setToggle" data-k="${key}" aria-label="${key}">`;
    const look = [t(s.theme === 'dark' ? 'dark' : s.theme === 'light' ? 'light' : 'auto'), t('wall_' + (s.wallpaper || 'none'))].join(' · ');
    return html`${head(t('settings'), 'settings')}
      <button class="prof-card" data-act="openProfile">${avatar(64)}<span class="row-m"><b>${s.name || t('add_your_name')}</b><small>${t('edit_profile')}</small></span><span class="chev">›</span></button>

      ${ctx.sync ? html`<div class="group">${nav('openSync', '🔄', 'var(--c3)', t('sync_title'), syncLabel())}</div>` : ''}
      <div class="group">${nav('openAppearance', '🎨', 'var(--c7)', t('appearance_title'), look)}
        ${line('🔠', 'var(--c1)', t('language'), segSet('lang', [['th', 'ไทย'], ['en', 'EN']], s.lang))}
        ${s.lang === 'th' ? line('📅', 'var(--c2)', t('buddhist_year'), sw('buddhist', s.buddhist)) : ''}</div>

      <div class="group">${line('🏠', 'var(--c3)', t('start_tab'), html`<select class="inp mini" data-on-change="setStartTab">${['today', 'calendar', 'money', 'life'].map(k => html`<option value="${k}" ${(s.startTab || 'today') === k ? 'selected' : ''}>${t('tab_' + k)}</option>`)}</select>`)}
        ${line('🗓', 'var(--c4)', t('week_starts'), segSet('weekStart', [[1, t('monday')], [0, t('sunday')]], s.weekStart))}
        ${line('💳', 'var(--c6)', t('default_account'), html`<select class="inp mini" data-on-change="setDefaultAcct"><option value="">—</option>${acctOptions(s.defaultAccountId)}</select>`)}</div>

      <div class="group">${line('🙈', 'var(--c8)', t('hide_amounts'), sw('hideAmounts', s.hideAmounts))}
        ${line('🔔', 'var(--c5)', t('budget_alerts'), sw('notifyBudgets', s.notifyBudgets !== false))}
        ${globalThis.Notification && Notification.permission !== 'granted' ? nav('enableNotif', '📣', 'var(--c5)', t('enable_notifications')) : ''}</div>

      <div class="sub-h"><span>${t('data')}</span></div>
      <div class="group">${nav('openCategories', '🗂', 'var(--c1)', t('manage_categories'))}
        ${nav('openImport', '⬆︎', 'var(--c3)', t('import_csv'))}
        ${nav('exportAllCsv', '⬇︎', 'var(--c6)', t('export_all_csv'))}
        ${nav('exportBackup', '💾', 'var(--c7)', t('export_backup'))}
        <label class="srow filebtn"><span class="sico" style="--ic:var(--c4)">♻︎</span><span class="srow-l">${t('restore_backup')}</span><span class="chev">›</span><input type="file" accept=".json,application/json" data-on-change="restoreBackup" hidden></label></div>
      <p class="note">${kind === 'indexeddb' ? t('store_local') : kind === 'claude-db' ? t('store_cloud') : t('store_memory')} · ${status === 'error' ? '⚠ ' + t('save_error') : status === 'saving' ? t('saving') : '✓ ' + t('saved')} · ${t('transactions_n', { n: S.transactions.length })}</p>
      <button class="btn wide danger" data-act="clearTx">${clearArmed ? t('clear_tx_confirm', { n: S.transactions.length }) : '🗑 ' + t('clear_tx')}</button>
      <button class="btn wide danger" data-act="resetData">${resetArmed ? t('reset_confirm') : t('reset_data')}</button>
      <div class="sub-h"><span>${t('about')}</span></div><p class="note">${t('about_text')}</p>
      <ol class="roadmap">${['nutrition', 'fitness', 'golf', 'vehicle', 'university', 'habits', 'ai', 'wrapped', 'widgets'].map(k => html`<li>${t('road_' + k)}</li>`)}</ol>`;
  } });
}
export const settingsHandlers = {
  openSettings: () => openSettings(),
  setSetting: el => { let v = el.dataset.v; if (el.dataset.k === 'weekStart') v = +v; applyAndSave({ [el.dataset.k]: v }); },
  setToggle: el => applyAndSave({ [el.dataset.k]: el.checked }),
  setName: el => applyAndSave({ name: el.value.trim() }, true),
  setStartTab: el => applyAndSave({ startTab: el.value }, true),
  setDefaultAcct: el => applyAndSave({ defaultAccountId: el.value || null }, true),
  enableNotif: async () => { try { const r = await Notification.requestPermission(); toast(r === 'granted' ? t('notif_on') : t('notif_off')); } catch { toast(t('notif_off')); } refreshSheet('settings'); },
  exportAllCsv: () => saveFile(`life360-all-${today()}.csv`, 'text/csv', toCSV(exportTxRows(st(), E.filterTx(st(), {}), settings().lang))),
  exportBackup: () => saveFile(`life360-backup-${today()}.json`, 'application/json', JSON.stringify(ctx.store.exportJSON())),
  restoreBackup: async el => { const f = el.files[0]; if (!f) return; try { await ctx.store.importJSON(JSON.parse(await f.text()), 'merge'); applyAndSave({}); toast(t('restored')); } catch (e) { toast(t('restore_failed'), { level: 'bad' }); } },
  clearTx: async () => { if (!st().transactions.length) return toast(t('nothing_to_clear')); if (!clearArmed) { clearArmed = true; refreshSheet('settings'); setTimeout(() => { clearArmed = false; }, 5000); return; } clearArmed = false; const n = await ctx.store.clearCollection('transactions'); toast(t('cleared_tx', { n })); refreshSheet('settings'); },
  resetData: async () => { if (!resetArmed) { resetArmed = true; refreshSheet('settings'); setTimeout(() => { resetArmed = false; }, 5000); return; } await ctx.store.wipe(); closeSheet('settings'); applyAndSave({}); openOnboarding(); },
};
export function applySettings() {
  const s = settings(); setLang(s.lang, s.buddhist); setHide(!!s.hideAmounts);
  const r = document.documentElement; r.lang = s.lang; if (s.theme === 'auto') delete r.dataset.theme; else r.dataset.theme = s.theme;
  document.title = 'LIFE360'; applyLook(s); watchSystemTheme();
}
export function applyAndSave(patch, quiet) {
  ctx.store.setting(patch); applySettings();
  if (!quiet) { ctx.render(); refreshSheet('settings'); }
}

// ---------------- categories ----------------
export function openCategories() {
  openSheet('cats', { render: () => { const S = st(), cats = S.categories.slice().sort((a, b) => a.order - b.order);
    const row = c => html`<button class="row ${c.parentId ? 'sub' : ''}" data-act="editCat" data-id="${c.id}"><span class="ico sm" style="--ic:${c.color}">${c.icon}</span><span class="row-m"><b>${catName(c)}</b>${c.builtin ? '' : html`<small>${t('custom')}</small>`}</span></button>`;
    return html`${head(t('manage_categories'), 'cats')}<button class="btn primary wide" data-act="newCat" data-testid="new-cat">＋ ${t('new_category')}</button>
      ${['expense', 'income'].map(k => html`<div class="sub-h"><span>${t(k === 'expense' ? 'expenses' : 'income')}</span></div><div class="list">${cats.filter(c => c.kind === k && !c.parentId).map(g => html`${row(g)}${cats.filter(s => s.parentId === g.id).map(row)}`)}</div>`)}`; } });
}
export function openCatEdit(id, parentId) {
  const c = id ? st().categories.find(x => x.id === id) : { name: { th: '', en: '' }, icon: '🏷️', parentId: parentId || '', kind: 'expense', scope: 'personal', keywords: [], color: '#9c9c9c', colorDark: '#9c9c9c' };
  openSheet('cat', { render: () => html`${head(id ? catName(c) : t('new_category'), 'cat')}<div class="form"><div class="two"><label>${t('icon')}<input class="inp" data-f="icon" value="${c.icon}" maxlength="4"></label><label>${t('parent')}<select class="inp" data-f="parentId"><option value="">${t('top_level')}</option>${st().categories.filter(x => !x.parentId && x.id !== id).map(g => raw(`<option value="${g.id}" ${c.parentId === g.id ? 'selected' : ''}>${g.icon} ${catName(g)}</option>`)).join('')}</select></label></div>
    <label>${t('name_th')}<input class="inp" data-f="th" value="${c.name.th}" data-testid="cat-th"></label><label>${t('name_en')}<input class="inp" data-f="en" value="${c.name.en}" data-testid="cat-en"></label>
    <div class="two"><label>${t('type')}<select class="inp" data-f="kind"><option value="expense" ${c.kind === 'expense' ? 'selected' : ''}>${t('expenses')}</option><option value="income" ${c.kind === 'income' ? 'selected' : ''}>${t('income')}</option></select></label><label>${t('use')}<select class="inp" data-f="scope"><option value="personal" ${c.scope !== 'business' ? 'selected' : ''}>${t('personal')}</option><option value="business" ${c.scope === 'business' ? 'selected' : ''}>${t('business')}</option></select></label></div>
    <label>${t('keywords')}<input class="inp" data-f="keywords" value="${(c.keywords || []).join(', ')}" placeholder="${t('keywords_ph')}"></label><p class="note">${t('keywords_hint')}</p></div>
    ${id && !c.builtin ? html`<div class="btn-row"><button class="btn danger" data-act="catDelete" data-id="${id}">${t('delete')}</button></div>` : ''}<button class="btn primary wide" data-act="catSave" data-id="${id || ''}" data-testid="cat-save">${t('save')}</button>` });
}
export const catHandlers = {
  openCategories: () => openCategories(), newCat: () => openCatEdit(), editCat: el => openCatEdit(el.dataset.id),
  catSave: el => {
    const id = el.dataset.id, f = readForm(sheetEl('cat')), S = st(); if (!f.th.trim() && !f.en.trim()) return toast(t('name_required'), { level: 'warn' });
    const old = id ? S.categories.find(x => x.id === id) : null, parent = f.parentId ? S.categories.find(x => x.id === f.parentId) : null;
    const th = f.th.trim() || f.en.trim(), en = f.en.trim() || f.th.trim();
    ctx.store.put('categories', { ...(old || {}), id: id || 'c_' + uid().slice(0, 8), parentId: f.parentId || null, kind: parent ? parent.kind : f.kind, icon: f.icon || '🏷️', color: parent?.color || old?.color || '#9c9c9c', colorDark: parent?.colorDark || old?.colorDark || '#9c9c9c', name: { th, en }, scope: parent ? parent.scope : f.scope, keywords: f.keywords.split(',').map(x => x.trim().toLowerCase()).filter(Boolean), order: old?.order ?? (Math.max(...S.categories.map(x => x.order || 0)) + 1) });
    closeSheet('cat'); refreshSheet('cats'); toast(t('saved'));
  },
  catDelete: el => { const id = el.dataset.id, S = st(); if (S.transactions.some(x => x.categoryId === id) || S.categories.some(c => c.parentId === id) || S.budgets.some(b => b.categoryId === id) || S.recurring.some(r => r.categoryId === id)) return toast(t('cat_in_use'), { level: 'warn' }); ctx.store.remove('categories', id); closeSheet('cat'); refreshSheet('cats'); },
};

// ---------------- CSV import ----------------
let csvRows = null;
export function openImport() {
  csvRows = null;
  openSheet('imp', { render: () => { const a = st().accounts.filter(x => !x.archived);
    const prev = csvRows ? csvToDrafts(st(), settings(), csvRows, sheetEl('imp') ? (readForm(sheetEl('imp')).acct || a[0]?.id) : a[0]?.id) : null;
    return html`${head(t('import_csv'), 'imp')}<div class="form"><p class="note">${t('import_hint')}</p><label>${t('account')}<select class="inp" data-f="acct" data-on-change="impRefresh">${acctOptions(a[0]?.id)}</select></label>
      <label class="btn wide filebtn">${t('choose_file')}<input type="file" accept=".csv,.txt,text/csv" data-on-change="impFile" hidden data-testid="imp-file"></label>
      ${prev ? (prev.error ? html`<p class="note bad">${t('import_err_' + prev.error)}</p>` : html`<p class="note" data-testid="imp-preview">${t('import_preview', { n: prev.drafts.length, bad: prev.bad })}</p>`) : ''}</div>
      <button class="btn primary wide" data-act="impRun" ${prev && prev.drafts.length ? '' : 'disabled'} data-testid="imp-run">${t('import')}</button>`; } });
}
export const importHandlers = {
  openImport: () => openImport(), impRefresh: () => refreshSheet('imp'),
  impFile: async el => { const f = el.files[0]; if (!f) return; csvRows = parseCSV(await f.text()); const acct = readForm(sheetEl('imp')).acct; refreshSheet('imp'); const sel = sheetEl('imp')?.querySelector('[data-f=acct]'); if (sel && acct) sel.value = acct; },
  impRun: () => { const acct = readForm(sheetEl('imp')).acct, { drafts } = csvToDrafts(st(), settings(), csvRows, acct), r = importDrafts(ctx.store, drafts); closeSheet('imp'); toast(t('import_done', { n: r.added, d: r.duplicates })); },
};

// ---------------- onboarding ----------------
export function openOnboarding() {
  let lang = settings().lang; const picked = new Set();
  openSheet('onb', { sticky: true, render: () => html`<div class="onb"><div class="logo-l">360</div><h1>LIFE360</h1><p class="lead">${t('onb_lead')}</p>
    <div class="seg"><button class="${lang === 'th' ? 'on' : ''}" data-act="onbLang" data-id="th">ไทย</button><button class="${lang === 'en' ? 'on' : ''}" data-act="onbLang" data-id="en">English</button></div>
    <label>${t('your_name')}<input class="inp" data-f="name" value="${settings().name || ''}" placeholder="${t('optional')}" data-testid="onb-name"></label>
    <div class="sub-h"><span>${t('onb_accounts')}</span></div><p class="note">${t('onb_accounts_hint')}</p>
    <div class="chips wrap">${SUGGESTED_ACCOUNTS.map(([ty, en, th], i) => html`<button class="chip ${picked.has(i) ? 'on' : ''}" data-act="onbPick" data-id="${i}">${picked.has(i) ? '✓ ' : ''}${lang === 'th' ? th : en}</button>`)}</div>
    <button class="btn primary wide" data-act="onbStart" data-testid="onb-start">${t('onb_start')}</button></div>` });
  onbState = { setLang: v => { const f = readForm(sheetEl('onb')); if (f.name != null) ctx.store.setting({ name: f.name }); lang = v; applyAndSave({ lang: v }, true); refreshSheet('onb'); ctx.render(); }, toggle: i => { const f = readForm(sheetEl('onb')); ctx.store.setting({ name: f.name }); picked.has(i) ? picked.delete(i) : picked.add(i); refreshSheet('onb'); }, picked };
}
let onbState = null;
export const onbHandlers = {
  onbLang: el => onbState.setLang(el.dataset.id), onbPick: el => onbState.toggle(+el.dataset.id),
  onbStart: () => {
    const f = readForm(sheetEl('onb')), lang = settings().lang, S = st(), made = [];
    const cash = { id: uid(), name: lang === 'th' ? 'เงินสด' : 'Cash', type: 'cash', scope: 'personal', opening: 0, archived: false };
    if (!S.accounts.length) made.push(cash);
    for (const i of onbState.picked) { const [ty, en, th] = SUGGESTED_ACCOUNTS[i]; made.push({ id: uid(), name: lang === 'th' ? th : en, type: ty, scope: 'personal', opening: null, archived: false }); }
    if (made.length) ctx.store.putMany('accounts', made);
    ctx.store.setting({ name: (f.name || '').trim(), onboarded: true, defaultAccountId: S.accounts.find(a => a.type === 'cash')?.id || made[0]?.id || null });
    closeSheet('onb'); ctx.render(); toast(t('onb_done'));
  },
};
