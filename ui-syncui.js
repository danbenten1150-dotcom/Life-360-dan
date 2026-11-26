// Settings sheet for syncing between the user's own devices.
import { html, openSheet, refreshSheet, sheetEl, readForm, toast, $ } from './ui-dom.js';
import { ctx } from './ui-ctx.js';
import { t } from './core-i18n.js';
import { Sync, SETUP_SQL } from './core-sync.js';

const head = (title, id) => html`<div class="sh-head"><h2>${title}</h2><button class="icon-btn" data-act="closeSheet" data-id="${id}" aria-label="${t('close')}">✕</button></div>`;
let stopArmed = false, busy = false, msg = '';
const clock = iso => iso ? new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : '—';

export function syncLabel() {
  const s = ctx.sync; if (!s || !s.on) return t('sync_off');
  return s.state === 'error' ? '⚠ ' + t('sync_error') : s.state === 'syncing' ? t('sync_running') : s.state === 'offline' ? t('sync_offline') : '✓ ' + clock(s.lastSync);
}
async function copy(text, okKey) { try { await navigator.clipboard.writeText(text); toast(t(okKey)); } catch { toast(t('copy_failed'), { level: 'bad' }); } }

export function openSync() {
  stopArmed = false; msg = '';
  openSheet('sync', { render: () => {
    const s = ctx.sync;
    if (s?.on) return html`${head(t('sync_title'), 'sync')}
      <div class="card sync-ok"><span class="sync-dot ${s.state}"></span><div class="row-m"><b>${syncLabel()}</b><small>${t('sync_pending', { n: s.queue.size })}</small></div>
        <button class="btn sm" data-act="syncNow" ${s.state === 'syncing' ? 'disabled' : ''}>↻ ${t('sync_now')}</button></div>
      ${s.state === 'error' ? html`<p class="note bad">${String(s.error?.message || '')}</p>` : ''}
      <div class="sub-h"><span>${t('sync_add_device')}</span></div>
      <ol class="steps"><li>${t('sync_add_1')}</li><li>${t('sync_add_2')}</li><li>${t('sync_add_3')}</li></ol>
      <button class="btn primary wide" data-act="syncCopyCode">📋 ${t('sync_copy_code')}</button>
      <p class="note">${t('sync_code_secret')}</p>
      <button class="btn wide danger" data-act="syncStop">${stopArmed ? t('sync_stop_confirm') : t('sync_stop')}</button>`;
    return html`${head(t('sync_title'), 'sync')}
      <p class="lead-s">${t('sync_intro')}</p>
      <div class="sub-h"><span>${t('sync_have_code')}</span></div>
      <textarea class="inp code-in" data-f="code" rows="3" placeholder="L360-…" autocapitalize="off" autocorrect="off" spellcheck="false"></textarea>
      <button class="btn primary wide" data-act="syncJoin" ${busy ? 'disabled' : ''}>🔗 ${t('sync_join')}</button>
      <div class="sub-h"><span>${t('sync_first')}</span></div>
      <ol class="steps"><li>${t('sync_step1')}</li><li>${t('sync_step2')} <button class="link" data-act="syncCopySql">📋 ${t('sync_copy_sql')}</button></li><li>${t('sync_step3')}</li></ol>
      <label class="field">Project URL<input class="inp" data-f="url" placeholder="https://xxxx.supabase.co" autocapitalize="off" autocorrect="off" inputmode="url"></label>
      <label class="field">anon / publishable key<input class="inp" data-f="key" placeholder="eyJ… / sb_publishable_…" autocapitalize="off" autocorrect="off" spellcheck="false"></label>
      <button class="btn wide" data-act="syncStart" ${busy ? 'disabled' : ''}>☁︎ ${t('sync_start')}</button>
      ${msg ? html`<p class="note bad">${msg}</p>` : ''}
      <p class="note">${t('sync_privacy')}</p>`;
  } });
}
const done = (okKey) => { busy = false; toast(t(okKey)); refreshSheet('sync'); if ($('[data-sheet=settings]')) refreshSheet('settings'); ctx.render(); };
const fail = key => { busy = false; msg = t(key); refreshSheet('sync'); };

export const syncHandlers = {
  openSync: () => openSync(),
  syncNow: async () => { await ctx.sync.run(); refreshSheet('sync'); },
  syncCopySql: () => copy(SETUP_SQL, 'sql_copied'),
  syncCopyCode: () => copy(ctx.sync.code(), 'code_copied'),
  syncStop: () => { if (!stopArmed) { stopArmed = true; refreshSheet('sync'); setTimeout(() => { stopArmed = false; }, 5000); return; } ctx.sync.stop(); stopArmed = false; refreshSheet('sync'); toast(t('sync_stopped')); },
  syncStart: async () => {
    const f = readForm(sheetEl('sync')); if (!f.url || !f.key) return fail('sync_need_fields');
    busy = true; msg = ''; refreshSheet('sync');
    let r; try { r = await Sync.test(f.url, f.key); } catch { return fail('sync_unreachable'); }
    if (r !== 'ok') return fail(r === 'no_table' ? 'sync_no_table' : r === 'bad_key' ? 'sync_bad_key' : 'sync_unreachable');
    await ctx.sync.start(f.url, f.key);
    if (ctx.sync.state === 'error') return fail('sync_unreachable');
    done('sync_started');
  },
  syncJoin: async () => {
    const f = readForm(sheetEl('sync')); busy = true; msg = ''; refreshSheet('sync');
    try { const how = await ctx.sync.join(f.code); if (ctx.sync.state === 'error') { ctx.sync.stop(); return fail('sync_unreachable'); } done(how === 'replaced' ? 'sync_joined' : 'sync_merged'); }
    catch (e) { ctx.sync.stop(); fail(e.message === 'bad_code' ? 'sync_bad_code' : 'sync_unreachable'); }
  },
};
