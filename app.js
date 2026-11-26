import { html, raw, act, bindEvents, openSheet, closeSheet, refreshSheet, toast, $, $$ } from './ui-dom.js';
import { ctx, st, settings, today, scope, uiRange, nowDate } from './ui-ctx.js';
import { openAdapter, Store } from './core-store.js';
import { runRecurring, checkBudgetAlerts, toCSV, exportTxRows, repairData } from './core-actions.js';
import * as E from './core-engine.js';
import { t, setLang, money, catName, fmtMonth, dateRangeLabel } from './core-i18n.js';
import { addDays, addMonths, monthStart, monthEnd } from './core-util.js';
import { renderToday } from './ui-today.js';
import { renderCalendar, calNav } from './ui-calendar.js';
import { renderMoney, reportData } from './ui-money.js';
import { renderLife } from './ui-life.js';
import { openQuickAdd, handlers as qaHandlers } from './ui-quickadd.js';
import * as SH from './ui-sheets.js';
import * as ST from './ui-settings.js';
import * as LK from './ui-appearance.js';
import * as SY from './ui-syncui.js';
import { Sync } from './core-sync.js';

const TABS = [['today', 'tab_today', '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>'], ['calendar', 'tab_calendar', '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>'], ['money', 'tab_money', '<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18"/><circle cx="16.5" cy="14.5" r="1.2"/>'], ['life', 'tab_life', '<path d="M3 12h4l2.5-6 4 12 2.5-6H21"/>']];
const icon = p => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;

function renderNav() {
  const nav = (cls) => html`${TABS.slice(0, 2).map(([k, l, p]) => navBtn(k, l, p))}${cls === 'bar' ? html`<button class="fab" data-act="quickAdd" aria-label="${t('quick_add')}" data-testid="fab">＋</button>` : ''}${TABS.slice(2).map(([k, l, p]) => navBtn(k, l, p))}`;
  const navBtn = (k, l, p) => html`<button class="tab ${ctx.ui.tab === k ? 'on' : ''}" data-act="goTab" data-id="${k}" aria-current="${ctx.ui.tab === k ? 'page' : 'false'}">${raw(icon(p))}<span>${t(l)}</span></button>`;
  $('#tabbar').innerHTML = String(nav('bar'));
  $('#side-nav').innerHTML = String(html`${TABS.map(([k, l, p]) => navBtn(k, l, p))}<button class="btn primary wide side-add" data-act="quickAdd">＋ ${t('quick_add')}</button><button class="tab side-prof" data-act="openSettings">${LK.avatar(32)}<span>${settings().name || t('settings')}</span></button>`);
}
export function render() {
  if (!ctx.store) return;
  const screen = $('#screen'), tab = ctx.ui.tab, scroll = screen.dataset.tab === tab ? screen.scrollTop : 0;
  const a = document.activeElement, keep = a && a.matches?.('[data-on-input]') ? { sel: `[data-on-input="${a.dataset.onInput}"]`, pos: a.selectionStart } : null;
  const view = tab === 'today' ? renderToday : tab === 'calendar' ? renderCalendar : tab === 'money' ? renderMoney : renderLife;
  let body; try { body = String(view()); } catch (e) { console.error(e); body = `<div class="card"><p>⚠ ${e.message}</p></div>`; }
  const warn = ctx.adapterKind === 'memory' ? `<div class="banner">⚠ ${t('store_memory_warn')}</div>` : '';
  screen.innerHTML = warn + body; screen.dataset.tab = tab; screen.scrollTop = scroll;
  if (keep) { const el = $(keep.sel); if (el) { el.focus(); try { el.setSelectionRange(keep.pos, keep.pos); } catch { } } }
  renderNav();
}
ctx.render = render;

// ---------------- global handlers ----------------
const go = (tab, sub) => { ctx.ui.tab = tab; if (sub) ctx.ui.moneyTab = sub; render(); $('#screen').scrollTop = 0; };
const drillFor = (title, filter) => SH.openDrill(title, filter);
const rangeTitle = (r) => dateRangeLabel(r.from, r.to);
const handlers = {
  ...qaHandlers, ...SH.txHandlers, ...SH.acctHandlers, ...SH.xferHandlers, ...SH.budgetHandlers, ...SH.goalHandlers, ...SH.recHandlers, ...SH.planHandlers, ...SH.actHandlers,
  ...ST.settingsHandlers, ...LK.lookHandlers, ...SY.syncHandlers, ...ST.catHandlers, ...ST.importHandlers, ...ST.onbHandlers,
  closeSheet: el => closeSheet(el.dataset.id),
  goTab: el => go(el.dataset.id),
  goMoney: () => go('money', 'overview'), goBudgets: () => go('money', 'budgets'), goAccounts: () => go('money', 'accounts'),
  quickAdd: el => openQuickAdd({ kind: el.dataset.kind }), quickAddVoice: () => openQuickAdd({ voice: true }),
  toggleHide: () => ST.applyAndSave({ hideAmounts: !settings().hideAmounts }),
  moneyTab: el => { ctx.ui.moneyTab = el.dataset.id; render(); },
  setPeriod: el => { ctx.ui.period = el.dataset.id; ctx.ui.offset = 0; render(); },
  periodPrev: () => { ctx.ui.offset--; render(); }, periodNext: () => { ctx.ui.offset = Math.min(0, ctx.ui.offset + 1); render(); },
  setScope: el => ST.applyAndSave({ scopeView: el.dataset.id }),
  cycleScope: () => ST.applyAndSave({ scopeView: { personal: 'business', business: 'all', all: 'personal' }[scope()] }),
  calMode: el => { ctx.ui.calMode = el.dataset.id; render(); }, calPrev: () => { calNav(-1); render(); }, calNext: () => { calNav(1); render(); },
  calToday: () => { ctx.ui.calDate = today(); render(); }, calPick: el => { ctx.ui.calDate = el.dataset.id; render(); },
  lifeKey: el => { ctx.ui.lifeKey = el.dataset.id; render(); },
  newPlan: el => SH.openPlan(null, el.dataset.date), editPlan: el => SH.openPlan(el.dataset.id, el.dataset.date),
  newActivity: el => SH.openActivity(null, el.dataset.type), editActivity: el => SH.openActivity(el.dataset.id),
  editTx: el => SH.openTxEdit(el.dataset.id),
  newAccount: () => SH.openAccountEdit(), editAccount: el => SH.openAccountEdit(el.dataset.id), newTransfer: () => SH.openTransfer(),
  newBudget: el => SH.openBudget(null, { period: el.dataset.period }), editBudget: el => SH.openBudget(el.dataset.id),
  newGoal: () => SH.openGoal(), editGoal: el => SH.openGoal(el.dataset.id), newRecurring: () => SH.openRecurring(), editRecurring: el => SH.openRecurring(el.dataset.id),
  pickCat: el => { const c = E.catById(st(), el.dataset.id), r = ctx.ui.tab === 'money' ? uiRange() : E.periodRange('month', today()); drillFor(`${c?.icon || ''} ${catName(c)} · ${rangeTitle(r)}`, { from: r.from, to: r.to, scope: scope(), categoryIds: [el.dataset.id], kinds: ['expense'] }); },
  pickCatRange: el => { const d = reportData(el.dataset.key, ctx.ui.repFilter), c = E.catById(st(), el.dataset.id); drillFor(`${c?.icon || ''} ${catName(c)} · ${rangeTitle(d.r)}`, { ...d.base, categoryIds: [el.dataset.id], kinds: ['expense'] }); },
  pickDay: el => drillFor(dateRangeLabel(el.dataset.id, el.dataset.id), { from: el.dataset.id, to: el.dataset.id, scope: 'all' }),
  pickMonth: el => { const f = el.dataset.id + '-01'; drillFor(fmtMonth(f), { from: f, to: monthEnd(f), scope: scope() }); },
  pickKind: el => { const r = uiRange(); drillFor(`${t(el.dataset.id)} · ${rangeTitle(r)}`, { from: r.from, to: r.to, scope: scope(), kinds: [el.dataset.id] }); },
  txSearch: el => { ctx.ui.txQ = el.value; render(); },
  txFilterAcct: el => { ctx.ui.txFilter.account = el.value; render(); }, txFilterCat: el => { ctx.ui.txFilter.cat = el.value; render(); },
  setReport: el => { ctx.ui.reportKey = el.dataset.id; if (el.dataset.id === 'custom' && !ctx.ui.custom) ctx.ui.custom = { from: monthStart(today()), to: today() }; render(); },
  customRange: el => { const box = el.closest('.row-form'), [a, b] = $$('input', box).map(i => i.value); if (a && b && a <= b) { ctx.ui.custom = { from: a, to: b }; render(); } },
  repAcct: el => { ctx.ui.repFilter.account = el.value; render(); }, repCat: el => { ctx.ui.repFilter.cat = el.value; render(); }, repScope: el => { ctx.ui.repFilter.scope = el.value; render(); },
  exportCsv: () => { const d = reportData(ctx.ui.reportKey, ctx.ui.repFilter); SH.saveFile(`life360-${ctx.ui.reportKey}-${today()}.csv`, 'text/csv', toCSV(exportTxRows(st(), d.cur.txs, settings().lang))); },
  printReport: () => { if (window.top !== window) return toast(t('print_unavailable'), { level: 'warn' }); window.print(); },
};
for (const [k, fn] of Object.entries(handlers)) act(k, fn);

// charts: hover updates the donut centre
document.addEventListener('mouseover', e => { const p = e.target.closest?.('.slice'); if (!p) return; const svg = p.closest('svg'); $('[data-center-label]', svg).textContent = p.dataset.label; $('[data-center-val]', svg).textContent = p.dataset.val; });
window.addEventListener('life360:drill', e => drillFor(e.detail.title, e.detail.filter));
window.addEventListener('life360:quickadd', e => openQuickAdd(e.detail));
window.addEventListener('life360:need-account', () => SH.openAccountEdit());
window.addEventListener('life360:run-recurring', () => { const n = runRecurring(ctx.store, today()); if (n) toast(t('recurring_posted', { n })); });

// ---------------- boot ----------------
async function boot() {
  const params = new URLSearchParams(location.search);
  const adapter = await openAdapter({ noClaude: params.get('local') === '1', forceMemory: params.get('mem') === '1', dbName: params.get('db') || undefined });
  const store = new Store(adapter); await store.init();
  ctx.store = store; ctx.adapterKind = adapter.kind;
  // Sync between the user's own devices (installed PWA only; the Claude-hosted page already syncs through Claude).
  if (adapter.kind !== 'claude-db') {
    const sync = ctx.sync = new Sync(store);
    sync.onState = () => { if ($('[data-sheet=sync]')) refreshSheet('sync'); if ($('[data-sheet=settings]')) refreshSheet('settings'); };
    const kick = () => { if (!document.hidden) sync.run(); };
    setTimeout(kick, 300); setInterval(kick, 45000); addEventListener('online', kick); addEventListener('focus', kick);
    document.addEventListener('visibilitychange', kick);
  }
  try { repairData(store); } catch (e) { console.warn('repair', e); } // after sync is wired, so fixes reach the other device too
  if (params.get('lang')) await store.setting({ lang: params.get('lang') });
  ST.applySettings(); bindEvents(document);
  ctx.ui.tab = settings().startTab || 'today';
  const posted = runRecurring(store, today());
  store.subscribe(quiet => { if (quiet) { if ($('[data-sheet=settings]')) refreshSheet('settings'); return; } render(); SH.refreshDrill(); });
  render();
  if (posted) toast(t('recurring_posted', { n: posted }));
  if (!settings().onboarded) ST.openOnboarding();
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => { ST.applySettings(); render(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { const n = runRecurring(store, today()); render(); } else adapter.flush?.(); });
  window.addEventListener('pagehide', () => adapter.flush?.());
  try { navigator.storage?.persist?.(); } catch { }
  if ('serviceWorker' in navigator && !globalThis.claude && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    // Updates: always check for a new sw.js, and when a new version takes over, reload once into it (data lives in IndexedDB, so nothing is lost).
    const had = !!navigator.serviceWorker.controller; let reloaded = false;
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => { document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => { }); }); }).catch(() => { });
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!had || reloaded) return; const go = () => { if (reloaded) return; reloaded = true; location.reload(); }; if (!document.querySelector('.sheet')) go(); else document.addEventListener('visibilitychange', go, { once: true }); });
  }
  window.__life360 = { store, ctx, render, openQuickAdd, drill: drillFor };
  document.documentElement.dataset.ready = '1';
}
boot().catch(e => { console.error(e); document.getElementById('screen').innerHTML = `<div class="card"><h2>LIFE360</h2><p>⚠ ${String(e.message || e)}</p></div>`; });
