import { todayStr, addDays, addMonths, startOfWeek, monthStart, monthEnd } from './core-util.js';
import { periodRange, catById, groupOf, acctById, isLiability } from './core-engine.js';
import { ACCOUNT_TYPES } from './core-data.js';
import { html, raw } from './ui-dom.js';
import { t, catName, money } from './core-i18n.js';

const params = new URLSearchParams(globalThis.location?.search || '');
export const ctx = {
  store: null, adapterKind: '', render() {},
  ui: { tab: 'today', moneyTab: 'overview', period: 'month', offset: 0, calMode: 'month', calDate: null, reportKey: 'month', custom: null, repFilter: { account: '', cat: '', scope: '' }, txQ: '', txFilter: { account: '', cat: '' }, lifeKey: 'month' },
};
export const st = () => ctx.store.state;
export const settings = () => ctx.store.state.settings;
export const today = () => params.get('today') || todayStr();
export const nowDate = () => { const t0 = params.get('today'); const n = new Date(); if (t0) { const [y, m, d] = t0.split('-').map(Number); n.setFullYear(y, m - 1, d); } return n; };
export const isDark = () => { const th = settings().theme; return th === 'dark' || (th !== 'light' && globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches); };
export const scope = () => settings().scopeView || 'personal';
export const gcolor = c => c ? (isDark() ? c.colorDark || c.color : c.color) : '#9c9c9c';
export const ws = () => settings().weekStart ?? 1;

// Period shown on Money > Overview (day / week / month / year, shifted by offset)
export function uiRange() {
  const { period, offset, custom } = ctx.ui, td = today();
  if (period === 'custom' && custom) return { key: 'custom', from: custom.from, to: custom.to };
  if (period === 'day') { const d = addDays(td, offset); return { key: 'today', from: d, to: d }; }
  if (period === 'week') { const f = addDays(startOfWeek(td, ws()), offset * 7); return { key: 'week', from: f, to: addDays(f, 6) }; }
  if (period === 'year') { const y = +td.slice(0, 4) + offset; return { key: 'year', from: `${y}-01-01`, to: `${y}-12-31` }; }
  const f = addMonths(monthStart(td), offset); return { key: 'month', from: f, to: monthEnd(f) };
}
export const catIcon = c => c?.icon || '🧾';
export function iconBubble(c, size = '') {
  const g = c ? (groupOf(st(), c.id) || c) : null;
  return html`<span class="ico ${size}" style="--ic:${gcolor(g)}">${catIcon(c)}</span>`;
}
export const acctLabel = a => a ? `${ACCOUNT_TYPES[a.type]?.icon || ''} ${a.name}` : '—';
export function catOptions(kind, selected, { groupsOnly = false } = {}) {
  const cats = st().categories.filter(c => c.kind === kind).sort((a, b) => a.order - b.order);
  return raw(cats.filter(c => !c.parentId).map(g => {
    const subs = cats.filter(c => c.parentId === g.id);
    return `<optgroup label="${(g.icon + ' ' + catName(g)).replace(/"/g, '&quot;')}"><option value="${g.id}" ${selected === g.id ? 'selected' : ''}>${catName(g)} · ${t('all_sub')}</option>${groupsOnly ? '' : subs.map(s => `<option value="${s.id}" ${selected === s.id ? 'selected' : ''}>${s.icon} ${catName(s)}</option>`).join('')}</optgroup>`;
  }).join(''));
}
export const acctOptions = (selected, { exclude, onlyIds } = {}) => raw(st().accounts.filter(a => !a.archived && a.id !== exclude && (!onlyIds || onlyIds.includes(a.id))).map(a => `<option value="${a.id}" ${selected === a.id ? 'selected' : ''}>${acctLabel(a).replace(/</g, '&lt;')}</option>`).join(''));
export const catLabel = id => { const c = catById(st(), id); if (!c) return t('uncategorized'); const g = c.parentId ? catById(st(), c.parentId) : null; return g ? `${catName(g)} › ${catName(c)}` : catName(c); };
export function txTitle(tx) {
  if (tx.kind === 'transfer') return `${acctById(st(), tx.accountId)?.name || '?'} → ${acctById(st(), tx.toAccountId)?.name || '?'}`;
  if (tx.kind === 'adjustment') return t('balance_adjust');
  return tx.note || catName(catById(st(), tx.categoryId)) || t('uncategorized');
}
export function txRow(tx) {
  const c = catById(st(), tx.categoryId), a = acctById(st(), tx.accountId);
  const sub = tx.kind === 'transfer' ? t('transfer') : `${catName(c)}${a ? ' · ' + a.name : ''}`;
  const amt = tx.kind === 'income' ? '+' + money(tx.amount).replace('฿ ', '฿') : tx.kind === 'expense' ? money(-tx.amount) : tx.kind === 'adjustment' ? money(tx.amount, { sign: true }) : money(tx.amount);
  const icon = tx.kind === 'transfer' ? html`<span class="ico" style="--ic:var(--text2)">🔄</span>` : tx.kind === 'adjustment' ? html`<span class="ico" style="--ic:var(--text2)">⚖️</span>` : iconBubble(c);
  return html`<button class="row" data-act="editTx" data-id="${tx.id}">${icon}<span class="row-m"><b>${txTitle(tx)}</b><small>${sub}${tx.time ? ' · ' + tx.time : ''}${tx.recurringId ? ' · ↻' : ''}${tx.scope === 'business' ? ' · 💼' : ''}</small></span><span class="amt ${tx.kind}">${amt}</span></button>`;
}
export const empty = (icon, text, act, label) => html`<div class="empty"><div class="e-i">${icon}</div><p>${text}</p>${act ? html`<button class="btn" data-act="${act}">${label}</button>` : ''}</div>`;
export const seg = (opts, cur, actName) => html`<div class="seg" role="tablist">${opts.map(([k, l]) => html`<button role="tab" aria-selected="${k === cur}" class="${k === cur ? 'on' : ''}" data-act="${actName}" data-id="${k}">${l}</button>`)}</div>`;
export const deltaChip = (p, goodWhenDown = true) => p == null ? '' : html`<span class="delta ${Math.round(p * 100) === 0 ? '' : (p > 0) === goodWhenDown ? 'bad' : 'good'}">${p > 0 ? '▲' : p < 0 ? '▼' : '•'} ${Math.abs(Math.round(p * 100))}%</span>`;
export { isLiability };
