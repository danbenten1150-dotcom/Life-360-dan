// Editors: transaction, account, transfer, budget, goal, recurring, plan, activity, drill-down list.
import { html, raw, openSheet, closeSheet, refreshSheet, sheetEl, readForm, toast, $ } from './ui-dom.js';
import { ctx, st, settings, today, nowDate, catOptions, acctOptions, iconBubble, txRow, empty, catLabel, acctLabel } from './ui-ctx.js';
import { t, money, catName, fmtDate, fmtDateLong, dateRangeLabel } from './core-i18n.js';
import * as E from './core-engine.js';
import { buildTx, parseAmount, deleteTx, checkBudgetAlerts, postRecurringNow } from './core-actions.js';
import { uid, ymd, nowTime, norm, dow, sum } from './core-util.js';
import { ACCOUNT_TYPES, ACTIVITY_TYPES } from './core-data.js';

export const parseSigned = s => { const v = parseFloat(String(s ?? '').replace(/[๐-๙]/g, c => '๐๑๒๓๔๕๖๗๘๙'.indexOf(c)).replace(/[,฿\s]/g, '').replace('−', '-')); return Number.isFinite(v) && String(s).trim() !== '' ? Math.round(v * 100) : null; };
const head = (title, id, extra = '') => html`<div class="sh-head"><h2>${title}</h2>${extra}<button class="icon-btn" data-act="closeSheet" data-id="${id}" aria-label="${t('close')}">✕</button></div>`;
const opt = (v, label, cur) => `<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${label}</option>`;

export async function saveFile(name, mime, text) {
  try { const dl = globalThis.claude?.use ? await globalThis.claude.use('downloads') : null; if (dl) { await dl.save({ filename: name, data: text }); return true; } } catch (e) { /* declined */ }
  try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + text], { type: mime })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); return true; } catch (e) { /* fall through */ }
  try { await navigator.clipboard.writeText(text); toast(t('copied_instead')); } catch (e) { toast(t('download_unavailable'), { level: 'warn' }); }
  return false;
}
export function fireAlerts(alerts) {
  const a = alerts.sort((x, y) => y.threshold - x.threshold)[0], b = a.budget, c = b.categoryId ? E.catById(st(), b.categoryId) : null;
  const msg = t(a.threshold >= 100 ? 'budget_alert_over' : 'budget_alert', { name: b.name || (c ? catName(c) : t('overall')), pct: a.threshold, left: money(Math.max(0, a.status.remaining)) });
  toast('🔔 ' + msg, { level: a.threshold >= 100 ? 'bad' : 'warn', ms: 6500 });
  try { if (globalThis.Notification && Notification.permission === 'granted' && document.hidden) new Notification('LIFE360', { body: msg }); } catch (e) { /* ignore */ }
}

// ---------------- transaction ----------------
export function openTxEdit(id) {
  const x = st().transactions.find(y => y.id === id); if (!x) return;
  let kind = x.kind;
  const isFav = () => (settings().favorites || []).includes(id);
  openSheet('tx', { render: () => html`${head(t('edit_tx'), 'tx')}
    <div class="form">
      ${x.kind === 'adjustment' ? html`<p class="note">${t('adjust_note')}</p><div class="big sm">${money(x.amount, { sign: true })}</div>` : html`
      <div class="seg sm">${['expense', 'income', 'transfer'].map(k => html`<button class="${kind === k ? 'on' : ''}" data-act="txKind" data-id="${k}">${t(k)}</button>`)}</div>
      <label>${t('amount')} (฿)<input class="inp big-in" inputmode="decimal" data-f="amount" value="${x.amount / 100}" data-testid="tx-amount"></label>
      ${kind === 'transfer' ? html`<div class="two"><label>${t('from')}<select class="inp" data-f="accountId">${acctOptions(x.accountId)}</select></label><label>${t('to')}<select class="inp" data-f="toAccountId">${acctOptions(x.toAccountId || '')}</select></label></div>`
        : html`<label>${t('category')}<select class="inp" data-f="categoryId">${catOptions(kind, x.categoryId)}</select></label><label>${t('account')}<select class="inp" data-f="accountId">${acctOptions(x.accountId)}</select></label>`}`}
      <div class="two"><label>${t('date')}<input type="date" class="inp" data-f="date" value="${x.date}"></label><label>${t('time')}<input type="time" class="inp" data-f="time" value="${x.time || ''}"></label></div>
      <label>${t('note')}<input class="inp" data-f="note" value="${x.note || ''}"></label>
      ${x.kind !== 'adjustment' && kind !== 'transfer' ? html`<label>${t('use')}<select class="inp" data-f="scope"><option value="personal" ${x.scope !== 'business' ? 'selected' : ''}>${t('personal')}</option><option value="business" ${x.scope === 'business' ? 'selected' : ''}>${t('business')}</option></select></label>` : ''}
      ${x.activityId ? html`<p class="note">🔗 ${t('linked_activity')}</p>` : ''}
    </div>
    <div class="btn-row">${x.kind !== 'adjustment' ? html`<button class="btn" data-act="txFav" data-id="${id}">${isFav() ? '★ ' + t('favorite') : '☆ ' + t('favorite')}</button><button class="btn" data-act="repeatTx" data-id="${id}">↻ ${t('repeat')}</button>` : ''}<button class="btn danger" data-act="txDelete" data-id="${id}">${t('delete')}</button></div>
    ${x.kind !== 'adjustment' ? html`<button class="btn primary wide" data-act="txSave" data-id="${id}">${t('save')}</button>` : ''}`,
    state: { get kind() { return kind; }, set kind(v) { kind = v; } } });
  txKindSet = k => { const el = sheetEl('tx'); const f = readForm(el); Object.assign(x, { amount: parseAmount(f.amount) || x.amount, accountId: f.accountId ?? x.accountId, date: f.date, time: f.time, note: f.note }); kind = k; refreshSheet('tx'); };
}
let txKindSet = () => { };
export const txHandlers = {
  txKind: el => txKindSet(el.dataset.id),
  txSave: el => {
    const id = el.dataset.id, x = st().transactions.find(y => y.id === id), f = readForm(sheetEl('tx')), amt = parseAmount(f.amount);
    if (!amt) return toast(t('amount_required'), { level: 'warn' });
    const kind = sheetEl('tx').querySelector('.seg .on')?.dataset.id || x.kind;
    if (kind === 'transfer' && (f.accountId === f.toAccountId || !f.toAccountId)) return toast(t('pick_two_accounts'), { level: 'warn' });
    const d = { ...x, kind, amount: amt, accountId: f.accountId, toAccountId: kind === 'transfer' ? f.toAccountId : undefined, categoryId: kind === 'transfer' ? undefined : (f.categoryId || x.categoryId), date: f.date || x.date, time: f.time || x.time, note: f.note, scope: f.scope || x.scope };
    if (kind === 'transfer') { delete d.categoryId; } else { delete d.toAccountId; }
    const nt = buildTx(st(), d); nt.createdAt = x.createdAt;
    if (kind !== 'transfer' && nt.note && d.categoryId && d.categoryId !== x.categoryId) ctx.store.setting({ learned: { ...(settings().learned || {}), [norm(nt.note)]: d.categoryId } });
    ctx.store.put('transactions', nt); closeSheet('tx'); toast(t('saved'));
    if (nt.kind === 'expense') { const al = checkBudgetAlerts(ctx.store, today()); if (al.length) fireAlerts(al); }
  },
  txDelete: el => { const x = deleteTx(ctx.store, el.dataset.id); closeSheet('tx'); toast(t('deleted'), { action: { label: t('undo'), fn: () => ctx.store.put('transactions', x) } }); },
  txFav: el => { const f = new Set(settings().favorites || []); f.has(el.dataset.id) ? f.delete(el.dataset.id) : f.add(el.dataset.id); ctx.store.setting({ favorites: [...f] }); refreshSheet('tx'); },
};

// ---------------- account / transfer ----------------
export function openAccountEdit(id) {
  const S = st(), a = id ? S.accounts.find(x => x.id === id) : { type: 'bank', scope: 'personal', name: '', opening: null };
  const bal = id ? E.balances(S)[id] : null; let type = a.type;
  const shown = () => (type === 'credit' ? (bal == null ? '' : -bal / 100) : (bal == null ? '' : bal / 100));
  openSheet('acct', { render: () => html`${head(id ? a.name : t('new_account'), 'acct')}
    <div class="form"><label>${t('name')}<input class="inp" data-f="name" value="${a.name}" placeholder="KBank, TrueMoney…" data-testid="acct-name"></label>
      <label>${t('type')}<select class="inp" data-f="type" data-on-change="acctType">${Object.entries(ACCOUNT_TYPES).map(([k, v]) => raw(opt(k, v.icon + ' ' + v[settings().lang], type))).join('')}</select></label>
      <label>${t('use')}<select class="inp" data-f="scope"><option value="personal" ${a.scope !== 'business' ? 'selected' : ''}>${t('personal')}</option><option value="business" ${a.scope === 'business' ? 'selected' : ''}>${t('business')}</option></select></label>
      <label>${type === 'credit' ? t('amount_owed') : t('current_balance')} (฿)<input class="inp" inputmode="decimal" data-f="balance" value="${shown()}" placeholder="${t('unknown_leave')}" data-testid="acct-balance"></label>
      <p class="note">${id && a.opening != null ? t('balance_adjust_hint') : t('balance_unknown_hint')}</p>
      ${type === 'credit' ? html`<label>${t('due_day_label')}<input class="inp" inputmode="numeric" data-f="dueDay" value="${a.dueDay || ''}" placeholder="25"></label>` : ''}</div>
    <div class="btn-row">${id ? html`<button class="btn" data-act="acctArchive" data-id="${id}">${a.archived ? t('unarchive') : t('archive')}</button>${S.transactions.some(x => x.accountId === id || x.toAccountId === id) ? '' : html`<button class="btn danger" data-act="acctDelete" data-id="${id}">${t('delete')}</button>`}` : ''}</div>
    <button class="btn primary wide" data-act="acctSave" data-id="${id || ''}" data-testid="acct-save">${t('save')}</button>` });
  acctTypeSet = v => { const f = readForm(sheetEl('acct')); Object.assign(a, { name: f.name, scope: f.scope }); type = v; refreshSheet('acct'); };
}
let acctTypeSet = () => { };
export const acctHandlers = {
  acctType: el => acctTypeSet(el.value),
  acctSave: el => {
    const id = el.dataset.id, f = readForm(sheetEl('acct')); if (!f.name.trim()) return toast(t('name_required'), { level: 'warn' });
    let v = parseSigned(f.balance); if (v != null && f.type === 'credit') v = -Math.abs(v);
    const dueDay = f.type === 'credit' && f.dueDay ? Math.min(31, Math.max(1, parseInt(f.dueDay, 10) || 0)) || null : null;
    if (!id) { ctx.store.put('accounts', { id: uid(), name: f.name.trim(), type: f.type, scope: f.scope, opening: v, dueDay, archived: false }); closeSheet('acct'); return toast(t('saved')); }
    const a = st().accounts.find(x => x.id === id), upd = { ...a, name: f.name.trim(), type: f.type, scope: f.scope, dueDay };
    if (v != null) { const fix = E.balanceFix(st(), id, v); if (fix?.type === 'opening') upd.opening = fix.opening; else if (fix?.type === 'adjustment') ctx.store.put('transactions', buildTx(st(), { kind: 'adjustment', amount: fix.amount, accountId: id, categoryId: undefined, note: t('balance_adjust') })); }
    ctx.store.put('accounts', upd); closeSheet('acct'); toast(t('saved'));
  },
  acctArchive: el => { const a = st().accounts.find(x => x.id === el.dataset.id); ctx.store.put('accounts', { ...a, archived: !a.archived }); closeSheet('acct'); },
  acctDelete: el => { ctx.store.remove('accounts', el.dataset.id); closeSheet('acct'); toast(t('deleted')); },
};
export function openTransfer() {
  const S = st(), as = S.accounts.filter(a => !a.archived); if (as.length < 2) return toast(t('need_two_accounts'), { level: 'warn' });
  openSheet('xfer', { render: () => html`${head(t('transfer'), 'xfer')}<div class="form"><p class="note">${t('transfer_hint')}</p>
    <label>${t('from')}<select class="inp" data-f="from">${acctOptions(as[0].id)}</select></label><label>${t('to')}<select class="inp" data-f="to">${acctOptions(as[1].id)}</select></label>
    <label>${t('amount')} (฿)<input class="inp big-in" inputmode="decimal" data-f="amount" data-testid="xfer-amount"></label><label>${t('date')}<input type="date" class="inp" data-f="date" value="${today()}"></label><label>${t('note')}<input class="inp" data-f="note"></label></div>
    <button class="btn primary wide" data-act="xferSave" data-testid="xfer-save">${t('save')}</button>` });
}
export const xferHandlers = { xferSave: () => {
  const f = readForm(sheetEl('xfer')), amt = parseAmount(f.amount); if (!amt) return toast(t('amount_required'), { level: 'warn' }); if (f.from === f.to) return toast(t('pick_two_accounts'), { level: 'warn' });
  ctx.store.put('transactions', buildTx(st(), { kind: 'transfer', amount: amt, accountId: f.from, toAccountId: f.to, date: f.date, note: f.note })); closeSheet('xfer'); toast(t('saved'));
} };

// ---------------- budget ----------------
export function openBudget(id, preset = {}) {
  const b = id ? st().budgets.find(x => x.id === id) : { period: preset.period || 'monthly', scope: settings().scopeView === 'business' ? 'business' : 'personal', categoryId: preset.categoryId || '', amount: 0, thresholds: [50, 75, 90, 100], notify: true, name: '' };
  let period = b.period;
  openSheet('budget', { render: () => html`${head(id ? t('edit_budget') : t('new_budget'), 'budget')}
    <div class="form"><label>${t('period')}<select class="inp" data-f="period" data-on-change="budgetPeriod">${['daily', 'weekly', 'monthly', 'yearly', 'custom'].map(k => raw(opt(k, t('per_' + k), period))).join('')}</select></label>
      ${period === 'custom' ? html`<div class="two"><label>${t('from')}<input type="date" class="inp" data-f="start" value="${b.start || today()}"></label><label>${t('to')}<input type="date" class="inp" data-f="end" value="${b.end || today()}"></label></div>` : ''}
      <label>${t('amount')} (฿)<input class="inp big-in" inputmode="decimal" data-f="amount" value="${b.amount ? b.amount / 100 : ''}" data-testid="budget-amount"></label>
      <label>${t('category')}<select class="inp" data-f="categoryId"><option value="">${t('overall')}</option>${catOptions('expense', b.categoryId)}</select></label>
      <label>${t('use')}<select class="inp" data-f="scope">${['personal', 'business', 'all'].map(k => raw(opt(k, k === 'all' ? t('consolidated') : t(k), b.scope))).join('')}</select></label>
      <label>${t('name')} (${t('optional')})<input class="inp" data-f="name" value="${b.name || ''}"></label>
      <div class="sub-h"><span>${t('notify_at')}</span></div><div class="chips">${[50, 75, 90, 100].map(p => html`<label class="chip tg"><input type="checkbox" data-f="th${p}" ${(b.thresholds || []).includes(p) ? 'checked' : ''}> ${p}%</label>`)}</div>
      <label class="toggle"><input type="checkbox" data-f="notify" ${b.notify !== false ? 'checked' : ''}><span>${t('notify_on')}</span></label></div>
    ${id ? html`<div class="btn-row"><button class="btn danger" data-act="budgetDelete" data-id="${id}">${t('delete')}</button></div>` : ''}<button class="btn primary wide" data-act="budgetSave" data-id="${id || ''}" data-testid="budget-save">${t('save')}</button>` });
  budgetPeriodSet = v => { const el = sheetEl('budget'), f = readForm(el); Object.assign(b, { amount: parseAmount(f.amount) || 0, categoryId: f.categoryId, scope: f.scope, name: f.name }); period = v; refreshSheet('budget'); };
}
let budgetPeriodSet = () => { };
export const budgetHandlers = {
  budgetPeriod: el => budgetPeriodSet(el.value),
  budgetSave: el => {
    const id = el.dataset.id, f = readForm(sheetEl('budget')), amt = parseAmount(f.amount); if (!amt) return toast(t('amount_required'), { level: 'warn' });
    if (f.period === 'custom' && (!f.start || !f.end || f.end < f.start)) return toast(t('bad_range'), { level: 'warn' });
    const old = id ? st().budgets.find(x => x.id === id) : null;
    const b = { id: id || uid(), name: f.name.trim(), period: f.period, amount: amt, categoryId: f.categoryId || null, scope: f.scope, thresholds: [50, 75, 90, 100].filter(p => f['th' + p]), notify: !!f.notify, fired: old?.fired || {} };
    if (f.period === 'custom') { b.start = f.start; b.end = f.end; }
    ctx.store.put('budgets', b); closeSheet('budget'); toast(t('saved'));
    const al = checkBudgetAlerts(ctx.store, today()); if (al.length) setTimeout(() => fireAlerts(al), 500);
  },
  budgetDelete: el => { ctx.store.remove('budgets', el.dataset.id); closeSheet('budget'); toast(t('deleted')); },
};

// ---------------- goal ----------------
export function openGoal(id) {
  const g = id ? st().goals.find(x => x.id === id) : { name: '', target: 0, saved: 0, icon: '🎯', accountId: '' };
  openSheet('goal', { render: () => html`${head(id ? g.name : t('new_goal'), 'goal')}<div class="form"><div class="two"><label>${t('icon')}<input class="inp" data-f="icon" value="${g.icon || '🎯'}" maxlength="4"></label><label>${t('name')}<input class="inp" data-f="name" value="${g.name}" data-testid="goal-name"></label></div>
    <label>${t('target')} (฿)<input class="inp" inputmode="decimal" data-f="target" value="${g.target ? g.target / 100 : ''}" data-testid="goal-target"></label>
    <label>${t('linked_account')}<select class="inp" data-f="accountId"><option value="">${t('manual_saved')}</option>${acctOptions(g.accountId, {})}</select></label>
    <label>${t('saved_so_far')} (฿)<input class="inp" inputmode="decimal" data-f="saved" value="${g.saved ? g.saved / 100 : ''}"></label><p class="note">${t('goal_hint')}</p></div>
    ${id ? html`<div class="btn-row"><button class="btn danger" data-act="goalDelete" data-id="${id}">${t('delete')}</button></div>` : ''}<button class="btn primary wide" data-act="goalSave" data-id="${id || ''}">${t('save')}</button>` });
}
export const goalHandlers = {
  goalSave: el => { const f = readForm(sheetEl('goal')), target = parseAmount(f.target); if (!f.name.trim() || !target) return toast(t('name_target_required'), { level: 'warn' });
    ctx.store.put('goals', { id: el.dataset.id || uid(), name: f.name.trim(), icon: f.icon || '🎯', target, accountId: f.accountId || null, saved: parseSigned(f.saved) || 0 }); closeSheet('goal'); toast(t('saved')); },
  goalDelete: el => { ctx.store.remove('goals', el.dataset.id); closeSheet('goal'); },
};

// ---------------- recurring ----------------
export function openRecurring(id) {
  const S = st(), r = id ? S.recurring.find(x => x.id === id) : { kind: 'expense', amount: 0, note: '', categoryId: 'lifestyle_subscriptions', accountId: S.accounts.find(a => !a.archived)?.id, freq: 'monthly', start: today(), autoPost: true, paused: false };
  let kind = r.kind;
  openSheet('rec', { render: () => html`${head(id ? t('edit_recurring') : t('new_recurring'), 'rec')}<div class="form"><div class="seg sm">${['expense', 'income'].map(k => html`<button class="${kind === k ? 'on' : ''}" data-act="recKind" data-id="${k}">${t(k)}</button>`)}</div>
    <label>${t('name')}<input class="inp" data-f="note" value="${r.note || ''}" placeholder="Netflix, ${t('rent')}…" data-testid="rec-name"></label><label>${t('amount')} (฿)<input class="inp big-in" inputmode="decimal" data-f="amount" value="${r.amount ? r.amount / 100 : ''}" data-testid="rec-amount"></label>
    <label>${t('category')}<select class="inp" data-f="categoryId">${catOptions(kind, r.categoryId)}</select></label><label>${t('account')}<select class="inp" data-f="accountId">${acctOptions(r.accountId)}</select></label>
    <label>${t('repeat')}<select class="inp" data-f="freq">${['daily', 'weekly', 'monthly', 'yearly'].map(k => raw(opt(k, t('freq_' + k), r.freq))).join('')}</select></label>
    <div class="two"><label>${t('start_date')}<input type="date" class="inp" data-f="start" value="${r.start}"></label><label>${t('end_date')} (${t('optional')})<input type="date" class="inp" data-f="end" value="${r.end || ''}"></label></div>
    <label class="toggle"><input type="checkbox" data-f="autoPost" ${r.autoPost ? 'checked' : ''}><span>${t('auto_post')}</span></label><label class="toggle"><input type="checkbox" data-f="paused" ${r.paused ? 'checked' : ''}><span>${t('paused')}</span></label></div>
    ${id ? html`<div class="btn-row"><button class="btn danger" data-act="recDelete" data-id="${id}">${t('delete')}</button></div>` : ''}<button class="btn primary wide" data-act="recSave" data-id="${id || ''}" data-testid="rec-save">${t('save')}</button>` });
  recKindSet = k => { const f = readForm(sheetEl('rec')); Object.assign(r, { note: f.note, amount: parseAmount(f.amount) || 0, accountId: f.accountId, categoryId: k === 'income' ? 'income_incother' : 'lifestyle_subscriptions' }); kind = k; refreshSheet('rec'); };
}
let recKindSet = () => { };
export const recHandlers = {
  recKind: el => recKindSet(el.dataset.id),
  recSave: el => {
    const id = el.dataset.id, f = readForm(sheetEl('rec')), amt = parseAmount(f.amount), kind = sheetEl('rec').querySelector('.seg .on')?.dataset.id || 'expense';
    if (!amt || !f.start) return toast(t('amount_required'), { level: 'warn' });
    const old = id ? st().recurring.find(x => x.id === id) : null, acct = E.acctById(st(), f.accountId), cat = E.catById(st(), f.categoryId);
    ctx.store.put('recurring', { id: id || uid(), kind, amount: amt, note: f.note.trim(), categoryId: f.categoryId, accountId: f.accountId, scope: cat?.scope === 'business' || acct?.scope === 'business' ? 'business' : 'personal', freq: f.freq, interval: 1, start: f.start, end: f.end || null, dom: +f.start.slice(8), dow: dow(f.start), autoPost: !!f.autoPost, paused: !!f.paused, lastPosted: old?.lastPosted || null });
    closeSheet('rec'); toast(t('saved')); window.dispatchEvent(new CustomEvent('life360:run-recurring'));
  },
  recDelete: el => { ctx.store.remove('recurring', el.dataset.id); closeSheet('rec'); },
  confirmRecurring: el => { const tx = postRecurringNow(ctx.store, el.dataset.id, el.dataset.date); if (tx) toast(t('saved')); },
};

// ---------------- plan (events & tasks) ----------------
const COLORS = ['#257de0', '#f47230', '#008a17', '#6a4ce2', '#ee7fac', '#f2a600'];
export function openPlan(id, date) {
  const base = id ? st().plan.find(x => x.id === id) : { type: 'event', title: '', date: date || today(), start: '', end: '', repeat: 'none', color: COLORS[0], note: '' };
  let type = base.type, color = base.color || COLORS[0];
  openSheet('plan', { render: () => html`${head(id ? t('edit_plan') : t('new_plan'), 'plan')}<div class="form"><div class="seg sm">${['event', 'task'].map(k => html`<button class="${type === k ? 'on' : ''}" data-act="planType" data-id="${k}">${t(k)}</button>`)}</div>
    <label>${t('title')}<input class="inp big-in" data-f="title" value="${base.title}" data-testid="plan-title"></label>
    <div class="two"><label>${t('date')}<input type="date" class="inp" data-f="date" value="${base.date}"></label><label>${t('repeat')}<select class="inp" data-f="repeat">${['none', 'daily', 'weekly', 'monthly'].map(k => raw(opt(k, t('rep_' + k), base.repeat || 'none'))).join('')}</select></label></div>
    <div class="two"><label>${t('start_time')}<input type="time" class="inp" data-f="start" value="${base.start || ''}"></label><label>${t('end_time')}<input type="time" class="inp" data-f="end" value="${base.end || ''}"></label></div>
    <div class="swatches" role="radiogroup" aria-label="${t('color')}">${COLORS.map(c => html`<button class="sw-b ${c === color ? 'on' : ''}" style="background:${c}" data-act="planColor" data-id="${c}" aria-label="${c}"></button>`)}</div>
    <label>${t('note')}<input class="inp" data-f="note" value="${base.note || ''}"></label></div>
    ${id ? html`<div class="btn-row"><button class="btn danger" data-act="planDelete" data-id="${id}">${t('delete')}</button></div>` : ''}<button class="btn primary wide" data-act="planSave" data-id="${id || ''}" data-testid="plan-save">${t('save')}</button>` });
  planSet = { type: v => { const f = readForm(sheetEl('plan')); Object.assign(base, f); type = v; refreshSheet('plan'); }, color: v => { const f = readForm(sheetEl('plan')); Object.assign(base, f); color = v; refreshSheet('plan'); }, get: () => ({ type, color }) };
}
let planSet = {};
export const planHandlers = {
  planType: el => planSet.type(el.dataset.id), planColor: el => planSet.color(el.dataset.id),
  planSave: el => {
    const id = el.dataset.id, f = readForm(sheetEl('plan')), { type, color } = planSet.get(); if (!f.title.trim()) return toast(t('title_required'), { level: 'warn' });
    if (f.start && f.end && f.end < f.start) return toast(t('bad_range'), { level: 'warn' });
    const old = id ? st().plan.find(x => x.id === id) : null;
    ctx.store.put('plan', { ...(old || {}), id: id || uid(), type, title: f.title.trim(), date: f.date, start: f.start || null, end: f.end || null, allDay: !f.start, repeat: f.repeat, color, note: f.note, done: old?.done || false, doneDates: old?.doneDates || [] });
    closeSheet('plan'); toast(t('saved'));
  },
  planDelete: el => { const x = st().plan.find(p => p.id === el.dataset.id); ctx.store.remove('plan', el.dataset.id); closeSheet('plan'); toast(t('deleted'), { action: { label: t('undo'), fn: () => ctx.store.put('plan', x) } }); },
  togglePlan: el => {
    const p = st().plan.find(x => x.id === el.dataset.id); if (!p) return;
    if (!p.repeat || p.repeat === 'none') ctx.store.put('plan', { ...p, done: !p.done });
    else { const ds = new Set(p.doneDates || []), d = el.dataset.date; ds.has(d) ? ds.delete(d) : ds.add(d); ctx.store.put('plan', { ...p, doneDates: [...ds] }); }
  },
};

// ---------------- activity ----------------
export function openActivity(id, type) {
  const a = id ? st().activities.find(x => x.id === id) : { type: type || 'golf', title: '', date: today(), time: nowTime(nowDate()), durationMin: '', metrics: {}, note: '' };
  let ty = a.type; const cost = id ? E.activityCost(st(), id) : 0;
  openSheet('act', { render: () => html`${head(id ? t('edit_activity') : t('log_activity'), 'act')}<div class="form"><div class="tiles sm">${Object.entries(ACTIVITY_TYPES).map(([k, v]) => html`<button class="tile ${ty === k ? 'on' : ''}" data-act="actType" data-id="${k}" style="--ic:${v.color}"><span>${v.icon}</span>${t('act_' + k)}</button>`)}</div>
    <label>${t('title')} (${t('optional')})<input class="inp" data-f="title" value="${a.title || ''}" placeholder="${t('act_' + ty)}"></label>
    <div class="two"><label>${t('date')}<input type="date" class="inp" data-f="date" value="${a.date}"></label><label>${t('time')}<input type="time" class="inp" data-f="time" value="${a.time || ''}"></label></div>
    <div class="two"><label>${t('duration_min')}<input class="inp" inputmode="numeric" data-f="durationMin" value="${a.durationMin || ''}"></label>${ty === 'golf' ? html`<label>${t('holes')}<input class="inp" inputmode="numeric" data-f="holes" value="${a.metrics?.holes || ''}"></label>` : ty === 'drive' ? html`<label>${t('km')}<input class="inp" inputmode="decimal" data-f="km" value="${a.metrics?.km || ''}"></label>` : html`<span></span>`}</div>
    ${ty === 'golf' ? html`<label>${t('score')}<input class="inp" inputmode="numeric" data-f="score" value="${a.metrics?.score || ''}"></label>` : ''}
    <label>${t('note')}<input class="inp" data-f="note" value="${a.note || ''}"></label>
    ${id ? html`<div class="kv"><span>${t('linked_cost')}</span><b>${cost ? money(cost) : '—'}</b></div><button class="btn" data-act="actAddCost" data-id="${id}">＋ ${t('add_cost')}</button>` : html`<p class="note">${t('act_cost_hint')}</p>`}</div>
    ${id ? html`<div class="btn-row"><button class="btn danger" data-act="actDelete" data-id="${id}">${t('delete')}</button></div>` : ''}<button class="btn primary wide" data-act="actSave" data-id="${id || ''}" data-testid="act-save">${t('save')}</button>` });
  actTypeSet = v => { const f = readForm(sheetEl('act')); Object.assign(a, { title: f.title, date: f.date, time: f.time, note: f.note, durationMin: f.durationMin }); ty = v; refreshSheet('act'); };
  actGetType = () => ty;
}
let actTypeSet = () => { }, actGetType = () => 'other';
export const actHandlers = {
  actType: el => actTypeSet(el.dataset.id),
  actSave: el => {
    const id = el.dataset.id, f = readForm(sheetEl('act')), old = id ? st().activities.find(x => x.id === id) : null, ty = actGetType();
    const metrics = { ...(old?.metrics || {}) }; for (const k of ['holes', 'score', 'km']) { if (k in f) { const n = parseFloat(f[k]); if (Number.isFinite(n)) metrics[k] = n; else delete metrics[k]; } }
    const act = { ...(old || {}), id: id || uid(), type: ty, title: f.title.trim(), date: f.date, time: f.time || null, durationMin: parseInt(f.durationMin, 10) || null, metrics, note: f.note };
    ctx.store.put('activities', act); closeSheet('act'); toast(t('saved'));
  },
  actDelete: el => { const id = el.dataset.id; ctx.store.putMany('transactions', st().transactions.filter(x => x.activityId === id).map(x => { const y = { ...x }; delete y.activityId; return y; })); ctx.store.remove('activities', id); closeSheet('act'); toast(t('deleted')); },
  actAddCost: el => { const a = st().activities.find(x => x.id === el.dataset.id); closeSheet('act'); const grp = ACTIVITY_TYPES[a.type].group; window.dispatchEvent(new CustomEvent('life360:quickadd', { detail: { kind: 'expense', link: a.id, catId: grp === 'golf' ? 'golf_greenfee' : grp ? grp : undefined } })); },
};

// ---------------- drill-down list (tap any chart element) ----------------
let drill = null;
export function openDrill(title, filter) {
  drill = { title, filter };
  openSheet('drill', { render: renderDrill, onClose: () => { drill = null; } });
}
function renderDrill() {
  const S = st(), txs = E.filterTx(S, drill.filter), inc = sum(txs.filter(x => x.kind === 'income').map(x => x.amount)), exp = sum(txs.filter(x => x.kind === 'expense').map(x => x.amount));
  return html`${head(drill.title, 'drill')}<div class="trio"><div><small>${t('income')}</small><b>${money(inc)}</b></div><div><small>${t('expenses')}</small><b data-testid="drill-expense">${money(exp)}</b></div><div><small>${t('records')}</small><b>${txs.length}</b></div></div>
    <div class="list">${txs.length ? txs.map(txRow) : empty('🧾', t('no_transactions'))}</div>`;
}
export const refreshDrill = () => { if (drill) refreshSheet('drill'); };
