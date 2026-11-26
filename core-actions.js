// Mutations that span collections. All money logic lives in engine.js; this only writes records.
import { uid, ymd, nowTime, norm } from './core-util.js';
import { fingerprint, findDuplicate, dueRecurring, newlyCrossed, catById, groupOf, acctById } from './core-engine.js';
import { ACTIVITY_TYPES } from './core-data.js';
import { matchCategory } from './core-parser.js';

export function buildTx(state, d, now = new Date()) {
  const t = { id: d.id || uid(), kind: d.kind, amount: Math.abs(d.kind === 'adjustment' ? d.amount : d.amount), date: d.date || ymd(now), time: d.time || nowTime(now), accountId: d.accountId, note: (d.note || '').trim(), source: d.source || 'manual' };
  if (d.kind === 'adjustment') t.amount = d.amount;
  if (d.kind === 'transfer') t.toAccountId = d.toAccountId; else t.categoryId = d.categoryId || (d.kind === 'income' ? 'income_incother' : 'other');
  const cat = t.categoryId ? catById(state, t.categoryId) : null, acct = acctById(state, t.accountId);
  t.scope = d.scope || (cat?.scope === 'business' || acct?.scope === 'business' ? 'business' : 'personal');
  for (const k of ['recurringId', 'activityId']) if (d[k]) t[k] = d[k];
  t.fp = fingerprint(t);
  if (d.createdAt) t.createdAt = d.createdAt;
  return t;
}
export function saveTx(store, d) {
  const t = buildTx(store.state, d);
  if (!t.amount && t.kind !== 'adjustment') throw new Error('amount required');
  store.put('transactions', t); return t;
}
export function deleteTx(store, id) { const t = store.state.transactions.find(x => x.id === id); store.remove('transactions', id); return t; }

// Run due recurring rules (idempotent); returns number posted.
export function runRecurring(store, today) {
  const due = dueRecurring(store.state, today), made = [];
  const last = {};
  for (const { rule, date } of due) {
    made.push(buildTx(store.state, { kind: rule.kind, amount: rule.amount, accountId: rule.accountId, toAccountId: rule.toAccountId, categoryId: rule.categoryId, note: rule.note, scope: rule.scope, date, time: '08:00', recurringId: rule.id, source: 'recurring' }));
    last[rule.id] = date;
  }
  if (made.length) store.putMany('transactions', made);
  for (const [id, d] of Object.entries(last)) { const r = store.state.recurring.find(x => x.id === id); store.put('recurring', { ...r, lastPosted: d }); }
  return made.length;
}
export function postRecurringNow(store, ruleId, date) {
  const r = store.state.recurring.find(x => x.id === ruleId); if (!r) return null;
  const t = buildTx(store.state, { kind: r.kind, amount: r.amount, accountId: r.accountId, categoryId: r.categoryId, note: r.note, scope: r.scope, date, recurringId: r.id, source: 'recurring' });
  store.put('transactions', t); store.put('recurring', { ...r, lastPosted: date }); return t;
}

// Which budget thresholds were just crossed? Marks them as fired so each alert shows once per period.
export function checkBudgetAlerts(store, today) {
  const alerts = [], st = store.state, ws = st.settings.weekStart;
  for (const b of st.budgets) {
    if (b.notify === false) continue;
    const { status, crossed } = newlyCrossed(st, b, today, ws);
    if (!crossed.length) continue;
    store.put('budgets', { ...b, fired: { ...(b.fired || {}), [status.periodKey]: [...((b.fired || {})[status.periodKey] || []), ...crossed] } });
    alerts.push({ budget: b, threshold: Math.max(...crossed), status });
  }
  return st.settings.notifyBudgets === false ? [] : alerts;
}

// Save the reviewed drafts from Quick Add. Returns { saved, skipped, alerts }.
export function commitDrafts(store, drafts, today, now = new Date()) {
  const st = store.state, tx = [], plan = [], acts = [], learned = { ...(st.settings.learned || {}) }; let skipped = 0;
  for (const d of drafts) {
    if (d.skip) { skipped++; continue; }
    if (d.type === 'plan') { plan.push({ id: uid(), color: d.color || null, type: d.planType, title: d.title, date: d.date, start: d.start || null, end: d.end || null, allDay: !d.start, done: false, repeat: 'none', note: '' }); continue; }
    if (d.amount == null || d.amount === 0) { skipped++; continue; }
    let activityId;
    if (d.activity && d.activity.on) {
      const a = { id: uid(), type: d.activity.type, date: d.date, time: d.time, title: d.activity.title || '', durationMin: d.activity.durationMin || null, metrics: d.activity.metrics || {}, note: '' };
      acts.push(a); activityId = a.id;
    }
    tx.push(buildTx(st, { ...d, source: d.source || 'quick', activityId }, now));
    if (d.note && d.categoryId && d.userChangedCategory) learned[norm(d.note)] = d.categoryId;
  }
  if (tx.length) store.putMany('transactions', tx);
  if (acts.length) store.putMany('activities', acts);
  if (plan.length) store.putMany('plan', plan);
  if (JSON.stringify(learned) !== JSON.stringify(st.settings.learned || {})) store.setting({ learned });
  return { saved: tx.length + plan.length, tx, acts, plan, skipped, alerts: tx.some(t => t.kind === 'expense') ? checkBudgetAlerts(store, today) : [] };
}
export function dupWarnings(state, drafts) {
  return drafts.map(d => (d.type === 'money' && d.kind !== 'adjustment' && d.amount != null) ? !!findDuplicate(state, { ...buildTx(state, d), id: '__new' }) : false);
}

// ---------- CSV ----------
export function parseCSV(text) {
  const rows = []; let row = [], cur = '', q = false;
  text = text.replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === ',' || c === '\t' || c === ';') { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); if (row.some(x => x.trim() !== '')) rows.push(row); row = []; cur = ''; }
    else cur += c;
  }
  row.push(cur); if (row.some(x => x.trim() !== '')) rows.push(row);
  return rows;
}
export const toCSV = rows => rows.map(r => r.map(v => { const s = v == null ? '' : String(v); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\r\n');
const parseDate = s => {
  s = String(s).trim().replace(/\s.*$/, '');
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/), y, mo, d;
  if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; }
  else if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/))) { d = +m[1]; mo = +m[2]; y = +m[3]; if (y < 100) y += 2000; }
  else return null;
  if (y > 2400) y -= 543; if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
};
const num = s => { const v = parseFloat(String(s ?? '').replace(/[,฿\s]/g, '')); return Number.isFinite(v) ? v : null; };
// Detect columns from the header row, build drafts. Never guesses an amount: unreadable rows are reported, not zero-filled.
export function csvToDrafts(state, settings, rows, accountId) {
  if (rows.length < 2) return { drafts: [], bad: 0, error: 'empty' };
  const head = rows[0].map(h => norm(h)), find = (...ks) => head.findIndex(h => ks.some(k => h.includes(k)));
  const ci = { date: find('date', 'วันที่'), desc: find('description', 'detail', 'memo', 'note', 'รายการ', 'รายละเอียด', 'หมายเหตุ'), amt: find('amount', 'จำนวนเงิน', 'จำนวน'), deb: find('debit', 'withdraw', 'ถอน', 'จ่ายออก'), cred: find('credit', 'deposit', 'ฝาก', 'รับเข้า') };
  if (ci.date < 0 || (ci.amt < 0 && ci.deb < 0 && ci.cred < 0)) return { drafts: [], bad: rows.length - 1, error: 'columns' };
  const drafts = []; let bad = 0;
  for (const r of rows.slice(1)) {
    const date = parseDate(r[ci.date]); let amount = null, kind = 'expense';
    if (ci.amt >= 0 && num(r[ci.amt]) != null) { const v = num(r[ci.amt]); amount = Math.round(Math.abs(v) * 100); kind = v < 0 ? 'expense' : (ci.deb < 0 && ci.cred < 0 ? 'income' : 'income'); if (v > 0 && ci.amt >= 0) kind = 'income'; }
    const dv = ci.deb >= 0 ? num(r[ci.deb]) : null, cv = ci.cred >= 0 ? num(r[ci.cred]) : null;
    if (dv) { amount = Math.round(Math.abs(dv) * 100); kind = 'expense'; } else if (cv) { amount = Math.round(Math.abs(cv) * 100); kind = 'income'; }
    if (!date || !amount) { bad++; continue; }
    const note = (ci.desc >= 0 ? r[ci.desc] : '').trim();
    const m = matchCategory(state, note, kind, settings.learned || {});
    drafts.push({ type: 'money', kind, amount, date, time: '12:00', note, accountId, categoryId: m ? m.id : (kind === 'income' ? 'income_incother' : 'other'), source: 'import' });
  }
  return { drafts, bad };
}
export function importDrafts(store, drafts) {
  const st = store.state, seen = new Set(st.transactions.map(t => t.fp || fingerprint(t))), made = []; let dup = 0;
  for (const d of drafts) { const t = buildTx(st, d); if (seen.has(t.fp)) { dup++; continue; } seen.add(t.fp); made.push(t); }
  if (made.length) store.putMany('transactions', made);
  return { added: made.length, duplicates: dup };
}
export function exportTxRows(state, txs, lang) {
  const an = id => acctById(state, id)?.name || '', cn = id => { const c = catById(state, id); return c ? c.name[lang] || c.name.en : ''; };
  return [['date', 'time', 'type', 'amount_THB', 'account', 'to_account', 'group', 'category', 'note', 'scope'], ...txs.map(t => [t.date, t.time, t.kind, (t.amount / 100).toFixed(2), an(t.accountId), t.toAccountId ? an(t.toAccountId) : '', t.categoryId ? (groupOf(state, t.categoryId)?.name[lang] || '') : '', cn(t.categoryId), t.note, t.scope])];
}

export const parseAmount = str => { const v = parseFloat(String(str ?? '').replace(/[๐-๙]/g, c => '๐๑๒๓๔๕๖๗๘๙'.indexOf(c)).replace(/[,฿\s]/g, '')); return Number.isFinite(v) && v > 0 ? Math.round(v * 100) : null; };

/** Fix records damaged by older versions (e.g. a budget saved with an empty period). Returns how many were fixed. */
export function repairData(store) {
  const S = store.state, fixes = [];
  const ok = (v, list, d) => list.includes(v) ? v : d;
  const fix = (col, x, patch) => { const y = { ...x, ...patch }; if (JSON.stringify(y) !== JSON.stringify(x)) fixes.push([col, y]); };
  for (const b of S.budgets) fix('budgets', b, { period: ok(b.period, ['daily', 'weekly', 'monthly', 'yearly', 'custom'], 'monthly'), scope: ok(b.scope, ['personal', 'business', 'all'], 'personal'), ...(b.period === 'custom' && !(b.start && b.end) ? { period: 'monthly' } : {}) });
  for (const r of S.recurring) fix('recurring', r, { freq: ok(r.freq, ['daily', 'weekly', 'monthly', 'yearly'], 'monthly') });
  for (const a of S.accounts) if (!a.type) fix('accounts', a, { type: 'cash' });
  for (const p of S.plan) if (p.repeat === '' || p.repeat == null) fix('plan', p, { repeat: 'none' });
  for (const c of S.categories) if (c.parentId === '') fix('categories', c, { parentId: null });
  for (const [col, y] of fixes) store.put(col, y);
  return fixes.length;
}
