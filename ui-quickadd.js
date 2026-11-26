// Universal Quick Add: one sheet for typing, speaking, tapping a category + keypad, or repeating a favorite.
import { html, raw, openSheet, closeSheet, refreshSheet, sheetEl, readForm, toast, $, $$ } from './ui-dom.js';
import { ctx, st, settings, today, nowDate, gcolor, catOptions, acctOptions, iconBubble, catLabel } from './ui-ctx.js';
import { t, money, catName, fmtDate } from './core-i18n.js';
import * as E from './core-engine.js';
import { parseQuick, parseQuestion } from './core-parser.js';
import { commitDrafts, saveTx, buildTx, dupWarnings, parseAmount, checkBudgetAlerts, deleteTx } from './core-actions.js';
import { ymd, nowTime, toSatang, norm } from './core-util.js';
import { ACTIVITY_TYPES } from './core-data.js';
import { fireAlerts } from './ui-sheets.js';

let qa = null, rec = null, dictation = null;
const ID = 'qa';

export function openQuickAdd(o = {}) {
  const S = st(), acct = S.accounts.find(a => a.id === settings().defaultAccountId && !a.archived) || S.accounts.find(a => a.type === 'cash' && !a.archived) || S.accounts.find(a => !a.archived);
  qa = { tab: o.kind || 'expense', text: o.text || '', items: null, answer: null, amountStr: '', catId: o.catId || null, acctId: acct?.id || '', toAcctId: '', date: today(), note: '', link: o.link || null, planType: 'event', dups: [] };
  if (!S.accounts.length) { toast(t('need_account'), { level: 'warn' }); ctx.ui.moneyTab = 'accounts'; return window.dispatchEvent(new CustomEvent('life360:need-account')); }
  if (globalThis.claude?.use) globalThis.claude.use('dictation').then(d => { dictation = d; if (qa) refreshMic(); }).catch(() => {});
  openSheet(ID, { render: renderQA, onClose: () => { stopMic(); qa = null; }, mounted: el => { if (o.focus !== false && !matchMedia('(pointer:coarse)').matches) $('#qa-text', el)?.focus(); } });
  if (o.voice) setTimeout(() => toggleMic(), 60);
}
const sync = () => { const el = sheetEl(ID); if (!el || !qa) return; const f = readForm(el); for (const k of ['text', 'note', 'date', 'acctId', 'toAcctId', 'title', 'start', 'end']) if (k in f) qa[k] = f[k]; };
const rerender = () => { sync(); refreshSheet(ID); };

function recents() {
  const S = st(), seen = new Map();
  for (const x of S.transactions.slice().sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time)).slice(0, 80)) {
    if (x.kind !== 'expense' && x.kind !== 'income') continue;
    const k = [x.kind, x.categoryId, x.amount, norm(x.note)].join('|'), e = seen.get(k) || { x, n: 0 }; e.n++; seen.set(k, e);
  }
  const fav = (settings().favorites || []).map(id => S.transactions.find(x => x.id === id)).filter(Boolean);
  const freq = [...seen.values()].sort((a, b) => b.n - a.n).slice(0, 6).map(e => e.x);
  const out = [], ids = new Set();
  for (const x of [...fav, ...freq]) { const k = [x.kind, x.categoryId, x.amount, norm(x.note)].join('|'); if (!ids.has(k)) { ids.add(k); out.push(x); } }
  return out.slice(0, 8);
}
function topGroups(kind) {
  const S = st(), counts = {};
  for (const x of S.transactions.slice(-200)) if (x.kind === kind) { const g = E.groupOf(S, x.categoryId)?.id; if (g) counts[g] = (counts[g] || 0) + 1; }
  const gs = S.categories.filter(c => !c.parentId && c.kind === kind).sort((a, b) => (counts[b.id] || 0) - (counts[a.id] || 0) || a.order - b.order);
  return gs.slice(0, 8);
}

function renderQA() {
  if (qa.items) return renderReview();
  const S = st(), tab = qa.tab, g = qa.catId ? E.groupOf(S, qa.catId) : null;
  const subs = g ? S.categories.filter(c => c.parentId === g.id) : [];
  const rc = recents();
  const keypad = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'].map(k => html`<button class="key" data-act="qaKey" data-id="${k}" aria-label="${k === '⌫' ? t('delete') : k}">${k}</button>`);
  const amountBlock = html`<div class="amount-disp" data-testid="qa-amount" aria-live="polite">฿ <span id="qa-amt">${qa.amountStr || '0'}</span></div>`;
  let panel;
  if (tab === 'expense' || tab === 'income') {
    const kind = tab, groups = kind === 'income' ? S.categories.filter(c => !c.parentId && c.kind === 'income') : topGroups('expense');
    const incSubs = kind === 'income' ? S.categories.filter(c => c.parentId === 'income') : subs;
    panel = html`${amountBlock}
      <div class="cat-grid">${(kind === 'income' ? incSubs : groups).map(c => html`<button class="cat-t ${(qa.catId === c.id || g?.id === c.id) ? 'on' : ''}" data-act="qaCat" data-id="${c.id}" style="--ic:${gcolor(E.groupOf(S, c.id) || c)}"><span>${c.icon}</span>${catName(c)}</button>`)}</div>
      ${kind === 'expense' && subs.length ? html`<div class="chips scroll sub">${subs.map(s => html`<button class="chip ${qa.catId === s.id ? 'on' : ''}" data-act="qaCat" data-id="${s.id}">${s.icon} ${catName(s)}</button>`)}</div>` : ''}
      <div class="keypad">${keypad}</div>
      <div class="qa-meta"><select class="inp" data-f="acctId" aria-label="${t('account')}">${acctOptions(qa.acctId)}</select><input type="date" class="inp" data-f="date" value="${qa.date}" aria-label="${t('date')}"><input class="inp" data-f="note" placeholder="${t('note_optional')}" value="${qa.note}" data-enter="qaSave" aria-label="${t('note')}"></div>
      <button class="btn primary wide" data-act="qaSave" data-testid="qa-save" ${parseAmount(qa.amountStr) && qa.catId ? '' : 'disabled'}>${t('save')}</button>`;
  } else if (tab === 'transfer') {
    panel = html`${amountBlock}<div class="form"><label>${t('from')}<select class="inp" data-f="acctId">${acctOptions(qa.acctId)}</select></label><label>${t('to')}<select class="inp" data-f="toAcctId"><option value="">—</option>${acctOptions(qa.toAcctId)}</select></label></div>
      <div class="keypad">${keypad}</div><div class="qa-meta"><input type="date" class="inp" data-f="date" value="${qa.date}"><input class="inp" data-f="note" placeholder="${t('note_optional')}" value="${qa.note}"></div>
      <button class="btn primary wide" data-act="qaSave" ${parseAmount(qa.amountStr) && qa.acctId && qa.toAcctId && qa.acctId !== qa.toAcctId ? '' : 'disabled'}>${t('save')}</button><p class="note">${t('transfer_hint')}</p>`;
  } else {
    panel = html`<div class="form"><div class="seg sm">${['event', 'task'].map(k => html`<button class="${qa.planType === k ? 'on' : ''}" data-act="qaPlanType" data-id="${k}">${t(k === 'event' ? 'event' : 'task')}</button>`)}</div>
      <label>${t('title')}<input class="inp" data-f="title" value="${qa.title || ''}" data-enter="qaSave"></label><label>${t('date')}<input type="date" class="inp" data-f="date" value="${qa.date}"></label>
      <label>${t('start_time')}<input type="time" class="inp" data-f="start" value="${qa.start || ''}"></label></div><button class="btn primary wide" data-act="qaSave" ${qa.title ? '' : ''}>${t('save')}</button>`;
  }
  return html`<div class="sh-head"><h2>${t('quick_add')}</h2><button class="icon-btn" data-act="closeSheet" data-id="${ID}" aria-label="${t('close')}">✕</button></div>
    <div class="smart"><input id="qa-text" class="inp big-in" data-f="text" value="${qa.text}" placeholder="${t('smart_ph')}" data-enter="qaParse" autocomplete="off" autocapitalize="off" enterkeyhint="go" aria-label="${t('smart_label')}">
      <button class="mic ${rec || dictation?.listening ? 'on' : ''}" id="qa-mic" data-act="qaMic" aria-label="${t('voice')}" aria-pressed="${!!rec}">🎙️</button><button class="go" data-act="qaParse" aria-label="${t('parse')}">↵</button></div>
    ${qa.answer ? answerCard() : ''}
    ${rc.length ? html`<div class="chips scroll">${rc.map(x => html`<button class="chip" data-act="repeatTx" data-id="${x.id}" data-close="1">${iconBubble(E.catById(S, x.categoryId), 'sm')} ${x.note || catName(E.catById(S, x.categoryId))} · ${money(x.amount)}</button>`)}</div>` : ''}
    <div class="seg qa-tabs">${[['expense', t('expense')], ['income', t('income')], ['transfer', t('transfer')], ['plan', t('plan')]].map(([k, l]) => html`<button class="${tab === k ? 'on' : ''}" data-act="qaTab" data-id="${k}">${l}</button>`)}</div>
    ${panel}`;
}
export function answerText(q) {
  const S = st(), cat = q.categoryId ? catName(E.catById(S, q.categoryId)) : '';
  if (!q.n) return t('ans_none', { period: t('rp_' + q.period) });
  let s = t('ans_total', { period: t('rp_' + q.period), cat: cat ? cat + ' ' : '', kind: q.income ? t('income') : t('expenses'), amount: money(q.total), n: q.n });
  if (q.change) s += ' ' + (q.change.pct == null ? t('ans_no_prev') : t('ans_change', { pct: Math.abs(Math.round(q.change.pct * 100)), dir: q.change.pct >= 0 ? t('up') : t('down'), prev: money(q.change.prev) }));
  if (q.avgMonthly != null) s += ' ' + t('ans_avg', { amount: money(q.avgMonthly) });
  return s;
}
const answerCard = () => html`<div class="answer"><p>${answerText(qa.answer)}</p><button class="btn sm" data-act="qaShowAnswer">${t('view_records')}</button></div>`;

function renderReview() {
  const S = st(), items = qa.items, n = items.filter(i => !i.skip && (i.type === 'plan' || i.amount)).length;
  return html`<div class="sh-head"><button class="icon-btn txt" data-act="qaBack">‹ ${t('back')}</button><h2>${t('review')}</h2><button class="icon-btn" data-act="closeSheet" data-id="${ID}" aria-label="${t('close')}">✕</button></div>
    <p class="note">${t('review_hint')}</p>
    ${items.map((it, i) => it.type === 'plan' ? html`<div class="rv card ${it.skip ? 'skip' : ''}"><div class="rv-h"><b>${it.planType === 'event' ? '📅' : '✅'} ${t('plan')}</b><button class="x" data-act="qaSkip" data-i="${i}" aria-label="${t('remove')}">✕</button></div>
      <div class="form"><label>${t('title')}<input class="inp" value="${it.title}" data-on-change="qaItem" data-i="${i}" data-k="title"></label><div class="two"><label>${t('date')}<input type="date" class="inp" value="${it.date}" data-on-change="qaItem" data-i="${i}" data-k="date"></label><label>${t('start_time')}<input type="time" class="inp" value="${it.start || ''}" data-on-change="qaItem" data-i="${i}" data-k="start"></label></div></div></div>`
      : html`<div class="rv card ${it.skip ? 'skip' : ''}" data-testid="rv-item"><div class="rv-h"><span class="badge ${it.kind}">${t(it.kind)}</span>${qa.dups[i] ? html`<span class="warn-chip">⚠ ${t('dup_warn')}</span>` : ''}${it.flags.includes('uncategorized') ? html`<span class="warn-chip">${t('check_category')}</span>` : ''}${it.flags.includes('needsAmount') ? html`<span class="warn-chip bad">${t('needs_amount')}</span>` : ''}<button class="x" data-act="qaSkip" data-i="${i}" aria-label="${t('remove')}">✕</button></div>
      <div class="rv-amt"><span>฿</span><input class="inp amt-in" inputmode="decimal" value="${it.amount != null ? (it.amount / 100) : ''}" placeholder="0" data-on-change="qaItem" data-i="${i}" data-k="amount" aria-label="${t('amount')}"></div>
      <div class="form"><div class="two">${it.kind === 'transfer' ? html`<label>${t('from')}<select class="inp" data-on-change="qaItem" data-i="${i}" data-k="accountId">${acctOptions(it.accountId)}</select></label><label>${t('to')}<select class="inp" data-on-change="qaItem" data-i="${i}" data-k="toAccountId"><option value="">—</option>${acctOptions(it.toAccountId)}</select></label>`
        : html`<label>${t('category')}<select class="inp" data-on-change="qaItem" data-i="${i}" data-k="categoryId">${catOptions(it.kind === 'income' ? 'income' : 'expense', it.categoryId)}</select></label><label>${t('account')}<select class="inp" data-on-change="qaItem" data-i="${i}" data-k="accountId">${acctOptions(it.accountId)}</select></label>`}</div>
        <div class="two"><label>${t('date')}<input type="date" class="inp" value="${it.date}" data-on-change="qaItem" data-i="${i}" data-k="date"></label><label>${t('note')}<input class="inp" value="${it.note || ''}" data-on-change="qaItem" data-i="${i}" data-k="note"></label></div>
        ${it.activity ? html`<label class="toggle"><input type="checkbox" ${it.activity.on ? 'checked' : ''} data-on-change="qaItem" data-i="${i}" data-k="activityOn"><span>${ACTIVITY_TYPES[it.activity.type].icon} ${t('also_log_activity', { a: t('act_' + it.activity.type) })}</span></label>` : ''}</div></div>`)}
    <button class="btn primary wide" data-act="qaCommit" data-testid="qa-commit" ${n ? '' : 'disabled'}>${t('save_n', { n })}</button>`;
}

// ---- handlers (registered in app.js) ----
export const handlers = {
  qaTab: el => { sync(); qa.tab = el.dataset.id; qa.catId = null; refreshSheet(ID); },
  qaPlanType: el => { sync(); qa.planType = el.dataset.id; refreshSheet(ID); },
  qaCat: el => { sync(); qa.catId = el.dataset.id; refreshSheet(ID); },
  qaKey: el => {
    const k = el.dataset.id; let s = qa.amountStr;
    if (k === '⌫') s = s.slice(0, -1); else if (k === '.') { if (!s.includes('.')) s = (s || '0') + '.'; } else if (!(s.includes('.') && s.split('.')[1].length >= 2) && s.replace('.', '').length < 9) s = (s === '0' ? '' : s) + k;
    qa.amountStr = s; const a = $('#qa-amt'); if (a) a.textContent = s || '0';
    const save = $('[data-testid=qa-save]'); if (save) save.disabled = !(parseAmount(s) && qa.catId);
    if (qa.tab === 'transfer') { const b = $$('.btn.primary.wide', sheetEl(ID))[0]; if (b) b.disabled = !(parseAmount(s) && qa.acctId && qa.toAcctId && qa.acctId !== qa.toAcctId); }
  },
  qaSave: () => {
    sync(); const S = st(), amt = parseAmount(qa.amountStr), td = today(), tm = qa.date === td ? nowTime(nowDate()) : '12:00';
    if (qa.tab === 'plan') { if (!qa.title) return toast(t('title_required'), { level: 'warn' }); const r = commitDrafts(ctx.store, [{ type: 'plan', planType: qa.planType, title: qa.title, date: qa.date, start: qa.start || null }], td); closeSheet(ID); return toast(t('saved_n', { n: 1 })); }
    if (!amt) return toast(t('amount_required'), { level: 'warn' });
    if (qa.tab === 'transfer') { if (!qa.toAcctId || qa.toAcctId === qa.acctId) return toast(t('pick_two_accounts'), { level: 'warn' }); saveTx(ctx.store, { kind: 'transfer', amount: amt, accountId: qa.acctId, toAccountId: qa.toAcctId, date: qa.date, time: tm, note: qa.note, source: 'manual' }); closeSheet(ID); return toast(t('saved_n', { n: 1 })); }
    if (!qa.catId) return toast(t('pick_category'), { level: 'warn' });
    const draft = { kind: qa.tab, amount: amt, accountId: qa.acctId, categoryId: qa.catId, date: qa.date, time: tm, note: qa.note, source: 'manual', activityId: qa.link || undefined };
    const dup = dupWarnings(S, [{ type: 'money', ...draft }])[0];
    const tx = saveTx(ctx.store, draft);
    closeSheet(ID); finishSave([tx], [], [], dup);
  },
  qaMic: () => toggleMic(),
  qaParse: () => parseNow(),
  qaBack: () => { qa.items = null; refreshSheet(ID); },
  qaSkip: el => { qa.items[+el.dataset.i].skip = !qa.items[+el.dataset.i].skip; refreshSheet(ID); },
  qaItem: el => {
    const it = qa.items[+el.dataset.i], k = el.dataset.k, v = el.value;
    if (k === 'amount') { it.amount = parseAmount(v); it.flags = it.flags.filter(f => f !== 'needsAmount'); if (!it.amount) it.flags.push('needsAmount'); }
    else if (k === 'activityOn') it.activity.on = el.checked;
    else if (k === 'categoryId') { it.categoryId = v; it.userChangedCategory = true; it.flags = it.flags.filter(f => f !== 'uncategorized'); const c = E.catById(st(), v); if (c) { const g = E.groupOf(st(), v); it.activity = it.activity && (g?.id === 'golf' || it.activity.type) ? it.activity : it.activity; } }
    else it[k] = v || null;
    qa.dups = dupWarnings(st(), qa.items);
    refreshSheet(ID);
  },
  qaCommit: () => {
    const drafts = qa.items.map(i => ({ ...i }));
    const r = commitDrafts(ctx.store, drafts, today(), nowDate());
    closeSheet(ID); finishSave(r.tx, r.acts, r.plan, false, r);
  },
  qaShowAnswer: () => { const a = qa.answer; closeSheet(ID); window.dispatchEvent(new CustomEvent('life360:drill', { detail: { title: answerText(a), filter: { ...a.filter, scope: 'all' } } })); },
  repeatTx: (el) => {
    const x = st().transactions.find(y => y.id === el.dataset.id); if (!x) return;
    const d = nowDate(), t2 = buildTx(st(), { ...x, id: undefined, date: ymd(d), time: nowTime(d), source: 'repeat', recurringId: undefined, createdAt: undefined });
    ctx.store.put('transactions', t2); if (el.dataset.close) closeSheet(ID); finishSave([t2], [], []);
  },
};
function finishSave(tx, acts, plan, dup, r) {
  const alerts = tx.some(x => x.kind === 'expense') ? checkBudgetAlerts(ctx.store, today()) : [];
  const undo = { label: t('undo'), fn: () => { tx.forEach(x => ctx.store.remove('transactions', x.id)); (acts || []).forEach(x => ctx.store.remove('activities', x.id)); (plan || []).forEach(x => ctx.store.remove('plan', x.id)); } };
  toast(t('saved_n', { n: tx.length + (plan?.length || 0) }) + (dup ? ' · ⚠ ' + t('dup_warn') : ''), { action: undo });
  if (alerts.length) setTimeout(() => fireAlerts(alerts), 600);
}
function parseNow() {
  sync(); const text = qa.text.trim(); if (!text) return toast(t('type_something'), { level: 'warn' });
  const c = { state: st(), settings: settings(), now: nowDate() };
  const q = parseQuestion(text, c);
  if (q) { qa.answer = q; return refreshSheet(ID); }
  const res = parseQuick(text, c);
  if (!res.items.length) return toast(t(res.warnings.some(w => w.key === 'zeroAmount') ? 'zero_amount' : 'parse_fail'), { level: 'warn' });
  const warn = res.items.filter(i => i.type === 'money' && i.flags.includes('needsAccounts')); if (warn.length && !st().accounts.length) return;
  qa.items = res.items; qa.dups = dupWarnings(st(), res.items); qa.answer = null; refreshSheet(ID);
}
// ---- voice ----
function refreshMic() { const b = $('#qa-mic'); if (b) { b.classList.toggle('on', !!rec); b.setAttribute('aria-pressed', !!rec); } }
function stopMic() { try { rec?.stop?.(); } catch { } rec = null; try { dictation?.stop?.(); } catch { } }
function setText(s) { qa.text = s; const i = $('#qa-text'); if (i) i.value = s; }
function toggleMic() {
  if (rec) { stopMic(); refreshMic(); return; }
  const lang = settings().lang === 'th' ? 'th-TH' : 'en-US';
  if (dictation) {
    let base = ''; rec = { stop: () => { dictation.stop(); } };
    dictation.onPartial?.(({ text }) => setText((base + ' ' + text).trim())); dictation.onFinal?.(({ text }) => { base = (base + ' ' + text).trim(); setText(base); });
    dictation.onState?.(({ state }) => { if (state === 'idle') { rec = null; refreshMic(); if (qa && qa.text.trim()) parseNow(); } });
    dictation.start().catch(() => { rec = null; refreshMic(); toast(t('mic_unavailable'), { level: 'warn' }); }); refreshMic(); return;
  }
  const SR = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
  if (!SR) { $('#qa-text')?.focus(); return toast(t('mic_keyboard'), { ms: 6000 }); }
  try {
    const r = new SR(); r.lang = lang; r.interimResults = true; r.continuous = false; rec = r;
    r.onresult = e => setText([...e.results].map(x => x[0].transcript).join(' ').trim());
    r.onerror = e => { rec = null; refreshMic(); toast(e.error === 'not-allowed' ? t('mic_denied') : t('mic_keyboard'), { level: 'warn', ms: 6000 }); };
    r.onend = () => { rec = null; refreshMic(); if (qa && qa.text.trim()) parseNow(); };
    r.start(); refreshMic();
  } catch { rec = null; toast(t('mic_keyboard'), { ms: 6000 }); }
}
