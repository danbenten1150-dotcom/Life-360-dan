// Pure, deterministic money/plan engine. No DOM, no Date.now() — callers pass `today`.
import { ymd, parseYmd, addDays, addMonths, daysBetween, dow, startOfWeek, monthStart, monthEnd, quarterStart, daysInMonth, sum, norm, eachDay, monthKey, pad } from './core-util.js';
import { ACCOUNT_TYPES } from './core-data.js';

export const catById = (state, id) => state.categories.find(c => c.id === id) || null;
export const groupOf = (state, id) => { const c = catById(state, id); return c ? (c.parentId ? catById(state, c.parentId) : c) : null; };
export const catIdsWithChildren = (state, id) => state.categories.filter(c => c.id === id || c.parentId === id).map(c => c.id);
export const acctById = (state, id) => state.accounts.find(a => a.id === id) || null;
export const isLiability = a => !!(a && ACCOUNT_TYPES[a.type]?.liability);
export const isSavingAcct = a => !!(a && ACCOUNT_TYPES[a.type]?.saving);

// ---------- periods ----------
export const PERIODS = ['today', 'yesterday', 'week', 'lastWeek', 'month', 'lastMonth', 'quarter', 'year', 'lastYear', 'all', 'custom'];
export function periodRange(key, today, opts = {}) {
  const ws = opts.weekStart ?? 1;
  const y = +today.slice(0, 4);
  switch (key) {
    case 'today': return { key, from: today, to: today };
    case 'yesterday': { const d = addDays(today, -1); return { key, from: d, to: d }; }
    case 'week': { const f = startOfWeek(today, ws); return { key, from: f, to: addDays(f, 6) }; }
    case 'lastWeek': { const f = addDays(startOfWeek(today, ws), -7); return { key, from: f, to: addDays(f, 6) }; }
    case 'month': return { key, from: monthStart(today), to: monthEnd(today) };
    case 'lastMonth': { const d = addMonths(monthStart(today), -1); return { key, from: d, to: monthEnd(d) }; }
    case 'quarter': { const f = quarterStart(today); return { key, from: f, to: monthEnd(addMonths(f, 2)) }; }
    case 'year': return { key, from: `${y}-01-01`, to: `${y}-12-31` };
    case 'lastYear': return { key, from: `${y - 1}-01-01`, to: `${y - 1}-12-31` };
    case 'all': return { key, from: opts.earliest || today, to: today };
    case 'custom': return { key, from: opts.from || today, to: opts.to || today };
  }
  throw new Error('bad period ' + key);
}
// the equally long period immediately before `r` (calendar-aware for months/quarters/years)
export function previousRange(r) {
  const len = daysBetween(r.from, r.to) + 1;
  if (r.key === 'month' || r.key === 'lastMonth') { const f = addMonths(monthStart(r.from), -1); return { from: f, to: monthEnd(f) }; }
  if (r.key === 'quarter') { const f = addMonths(r.from, -3); return { from: f, to: monthEnd(addMonths(f, 2)) }; }
  if (r.key === 'year' || r.key === 'lastYear') { const y = +r.from.slice(0, 4) - 1; return { from: `${y}-01-01`, to: `${y}-12-31` }; }
  return { from: addDays(r.from, -len), to: addDays(r.from, -1) };
}
export const elapsedDays = (from, to, today) => { const end = to < today ? to : today; return end < from ? 0 : daysBetween(from, end) + 1; };
export const earliestDate = state => state.transactions.reduce((m, t) => (!m || t.date < m ? t.date : m), null);

// ---------- transactions & balances ----------
export function effectOn(tx, accountId) {
  switch (tx.kind) {
    case 'expense': return tx.accountId === accountId ? -tx.amount : 0;
    case 'income': return tx.accountId === accountId ? tx.amount : 0;
    case 'adjustment': return tx.accountId === accountId ? tx.amount : 0; // signed
    case 'transfer': return (tx.accountId === accountId ? -tx.amount : 0) + (tx.toAccountId === accountId ? tx.amount : 0);
  }
  return 0;
}
export function balances(state, asOf) {
  const flow = {};
  for (const a of state.accounts) flow[a.id] = 0;
  for (const t of state.transactions) {
    if (asOf && t.date > asOf) continue;
    if (t.accountId in flow) flow[t.accountId] += effectOn(t, t.accountId);
    if (t.kind === 'transfer' && t.toAccountId in flow) flow[t.toAccountId] += effectOn(t, t.toAccountId);
  }
  const out = {};
  for (const a of state.accounts) out[a.id] = a.opening == null ? null : a.opening + flow[a.id];
  out.__flow = flow;
  return out;
}
export function netWorth(state, asOf) {
  const b = balances(state, asOf); let assets = 0, owed = 0, unknown = 0, savings = 0;
  for (const a of state.accounts) {
    if (a.archived) continue;
    const v = b[a.id]; if (v == null) { unknown++; continue; }
    if (isLiability(a)) owed += v; else assets += v;
    if (isSavingAcct(a)) savings += v;
  }
  return { assets, owed, total: assets + owed, unknown, savingsBalance: savings };
}
// Sets the balance so it equals `target` right now. Unknown opening -> establish it; known -> add an adjustment (never income/expense).
export function balanceFix(state, accountId, target) {
  const a = acctById(state, accountId), b = balances(state, null);
  if (a.opening == null) return { type: 'opening', opening: target - b.__flow[accountId] };
  const delta = target - b[accountId];
  return delta === 0 ? null : { type: 'adjustment', amount: delta };
}

export function filterTx(state, f = {}) {
  const catSet = f.categoryIds && f.categoryIds.length ? new Set(f.categoryIds.flatMap(id => catIdsWithChildren(state, id))) : null;
  const accSet = f.accountIds && f.accountIds.length ? new Set(f.accountIds) : null;
  const q = f.q ? norm(f.q) : null;
  return state.transactions.filter(t => {
    if (f.from && t.date < f.from) return false;
    if (f.to && t.date > f.to) return false;
    if (f.scope && f.scope !== 'all' && (t.scope || 'personal') !== f.scope) return false;
    if (f.kinds && !f.kinds.includes(t.kind)) return false;
    if (accSet && !(accSet.has(t.accountId) || (t.toAccountId && accSet.has(t.toAccountId)))) return false;
    if (catSet && !catSet.has(t.categoryId)) return false;
    if (f.recurring === true && !t.recurringId) return false;
    if (f.recurring === false && t.recurringId) return false;
    if (q && !norm(t.note).includes(q)) return false;
    return true;
  }).sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')) || (b.createdAt || '').localeCompare(a.createdAt || ''));
}

export function summarize(state, f, today) {
  const txs = filterTx(state, f);
  let income = 0, expense = 0;
  const byCat = {}, byGroup = {}, byAcct = {}, byDay = {}, incByGroup = {};
  for (const t of txs) {
    if (t.kind !== 'income' && t.kind !== 'expense') continue; // transfers & adjustments are never income/expense
    const d = (byDay[t.date] ||= { income: 0, expense: 0 });
    const g = groupOf(state, t.categoryId)?.id || 'other';
    if (t.kind === 'income') { income += t.amount; d.income += t.amount; incByGroup[t.categoryId] = (incByGroup[t.categoryId] || 0) + t.amount; }
    else {
      expense += t.amount; d.expense += t.amount;
      byCat[t.categoryId] = (byCat[t.categoryId] || 0) + t.amount;
      byGroup[g] = (byGroup[g] || 0) + t.amount;
      byAcct[t.accountId] = (byAcct[t.accountId] || 0) + t.amount;
    }
  }
  const days = f.from && f.to ? elapsedDays(f.from, f.to, today || f.to) : 0;
  const list = (obj, total) => Object.entries(obj).map(([id, amount]) => ({ id, amount, pct: total ? amount / total : 0 })).sort((a, b) => b.amount - a.amount);
  const expenses = txs.filter(t => t.kind === 'expense');
  return {
    income, expense, net: income - expense, count: txs.length, days,
    savingsRate: income > 0 ? (income - expense) / income : null,
    avgDaily: days > 0 && expense > 0 ? Math.round(expense / days) : (days > 0 && txs.length ? 0 : null),
    byGroup: list(byGroup, expense), byCategory: list(byCat, expense), byAccount: list(byAcct, expense), incomeByCategory: list(incByGroup, income),
    byDay, largest: [...expenses].sort((a, b) => b.amount - a.amount).slice(0, 5), txs,
  };
}
export function compare(cur, prev) {
  const pct = (a, b) => (b > 0 ? (a - b) / b : null);
  return { income: pct(cur.income, prev.income), expense: pct(cur.expense, prev.expense), net: prev.net !== 0 ? (cur.net - prev.net) / Math.abs(prev.net) : null, prevIncome: prev.income, prevExpense: prev.expense, prevNet: prev.net };
}
// money actually moved into savings/investment accounts (not the same as income-expense)
export function actualSavings(state, f) {
  let v = 0;
  for (const t of filterTx(state, { ...f, scope: 'all' })) {
    const a = acctById(state, t.accountId), b = t.toAccountId ? acctById(state, t.toAccountId) : null;
    if (t.kind === 'transfer') { if (isSavingAcct(b) && !isSavingAcct(a)) v += t.amount; else if (isSavingAcct(a) && !isSavingAcct(b)) v -= t.amount; }
    else if (t.kind === 'income' && isSavingAcct(a)) v += t.amount;
    else if (t.kind === 'expense' && isSavingAcct(a)) v -= t.amount;
  }
  return v;
}
export function monthlySeries(state, year, scope) {
  const out = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, key: `${year}-${pad(i + 1)}`, income: 0, expense: 0 }));
  for (const t of state.transactions) {
    if (t.date.slice(0, 4) !== String(year) || (scope && scope !== 'all' && (t.scope || 'personal') !== scope)) continue;
    const m = out[+t.date.slice(5, 7) - 1];
    if (t.kind === 'income') m.income += t.amount; else if (t.kind === 'expense') m.expense += t.amount;
  }
  return out.map(m => ({ ...m, net: m.income - m.expense }));
}
export function dailySeries(state, from, to, scope, today) {
  const s = summarize(state, { from, to, scope }, today);
  return eachDay(from, to).map(d => ({ date: d, expense: s.byDay[d]?.expense || 0, income: s.byDay[d]?.income || 0, future: d > today }));
}

// ---------- budgets ----------
export function budgetRange(b, today, weekStart = 1) {
  if (b.period === 'custom' && b.start && b.end) return { from: b.start, to: b.end };
  if (b.period === 'custom' && !(b.start && b.end)) return periodRange('month', today, { weekStart });
  const key = { daily: 'today', weekly: 'week', monthly: 'month', yearly: 'year' }[b.period] || 'month'; // damaged record → treat as monthly
  return periodRange(key, today, { weekStart });
}
export function budgetStatus(state, b, today, weekStart = 1) {
  const r = budgetRange(b, today, weekStart);
  const s = summarize(state, { from: r.from, to: r.to, scope: b.scope || 'all', categoryIds: b.categoryId ? [b.categoryId] : null, kinds: ['expense'] }, today);
  const spent = s.expense, remaining = b.amount - spent;
  return { ...r, spent, limit: b.amount, remaining, pct: b.amount > 0 ? spent / b.amount : 0, over: remaining < 0, periodKey: `${r.from}_${r.to}` };
}
export const mainMonthlyBudget = (state, scope) => state.budgets.find(b => b.period === 'monthly' && !b.categoryId && (b.scope === scope || b.scope === 'all' || scope === 'all')) || null;
// thresholds newly crossed by this budget in its current period (caller records them in b.fired to avoid repeats)
export function newlyCrossed(state, b, today, weekStart = 1) {
  const st = budgetStatus(state, b, today, weekStart), done = new Set((b.fired || {})[st.periodKey] || []);
  return { status: st, crossed: (b.thresholds || [50, 75, 90, 100]).filter(th => st.pct * 100 >= th && !done.has(th)) };
}

// ---------- recurring ----------
export function occurrences(rule, from, to) {
  const out = [], end = rule.end && rule.end < to ? rule.end : to, lo = from > rule.start ? from : rule.start;
  if (end < lo) return out;
  const step = Math.max(1, rule.interval || 1);
  if (rule.freq === 'daily') { for (let d = rule.start; d <= end; d = addDays(d, step)) if (d >= lo) out.push(d); }
  else if (rule.freq === 'weekly') {
    const w0 = startOfWeek(rule.start, 1);
    for (let d = lo; d <= end; d = addDays(d, 1)) if (dow(d) === (rule.dow ?? dow(rule.start)) && Math.floor(daysBetween(w0, startOfWeek(d, 1)) / 7) % step === 0) out.push(d);
  } else {
    const s = parseYmd(rule.start), mStep = rule.freq === 'yearly' ? 12 * step : step;
    for (let k = 0; k < 2400; k++) {
      const idx = s.getMonth() + k * mStep, y = s.getFullYear() + Math.floor(idx / 12), m = idx % 12;
      const d = ymd(new Date(y, m, Math.min(rule.dom ?? s.getDate(), daysInMonth(y, m)), 12));
      if (d > end) break; if (d >= lo) out.push(d);
    }
  }
  return out;
}
const hasPosted = (state, rule, date) => state.transactions.some(t => t.recurringId === rule.id && t.date === date);
// Drafts for auto-post rules that are due (idempotent: never repeats a posted date)
export function dueRecurring(state, today, limit = 400) {
  const drafts = [];
  for (const r of state.recurring) {
    if (r.paused || !r.autoPost) continue;
    const from = r.lastPosted ? addDays(r.lastPosted, 1) : r.start;
    for (const d of occurrences(r, from, today)) { if (!hasPosted(state, r, d) && drafts.length < limit) drafts.push({ rule: r, date: d }); }
  }
  return drafts;
}
export function upcoming(state, today, days = 14) {
  const to = addDays(today, days), out = [];
  for (const r of state.recurring) {
    if (r.paused) continue;
    const from = r.autoPost ? addDays(today, 1) : (r.lastPosted ? addDays(r.lastPosted, 1) : r.start);
    for (const d of occurrences(r, from, to)) if (!hasPosted(state, r, d)) out.push({ date: d, ruleId: r.id, kind: r.kind, amount: r.amount, note: r.note, categoryId: r.categoryId, accountId: r.accountId, due: d <= today, manual: !r.autoPost });
  }
  const b = balances(state);
  for (const a of state.accounts) if (isLiability(a) && a.dueDay && b[a.id] != null && b[a.id] < 0 && !a.archived) {
    let d = `${today.slice(0, 7)}-${pad(Math.min(a.dueDay, daysInMonth(+today.slice(0, 4), +today.slice(5, 7) - 1)))}`;
    if (d < today) d = addMonths(d, 1);
    if (d <= to) out.push({ date: d, kind: 'card', amount: -b[a.id], note: a.name, accountId: a.id, due: d <= today });
  }
  return out.sort((x, y) => x.date.localeCompare(y.date));
}
export function monthlySubscriptions(state) {
  const f = { daily: 30, weekly: 52 / 12, monthly: 1, yearly: 1 / 12 };
  return state.recurring.filter(r => !r.paused && r.kind === 'expense').map(r => ({ rule: r, monthly: Math.round(r.amount * f[r.freq] / (r.interval || 1)) }));
}

// ---------- forecast (month end). Returns null when there is no data to base it on. ----------
export function projectMonthEnd(state, today, scope) {
  const from = monthStart(today), end = monthEnd(today);
  const txs = filterTx(state, { from, to: today, scope, kinds: ['expense'] });
  const elapsed = daysBetween(from, today) + 1, remainingDays = daysBetween(today, end);
  const spent = sum(txs.map(t => t.amount));
  const upcomingFixed = sum(upcoming(state, today, remainingDays).filter(u => u.kind === 'expense' && u.date <= end).map(u => u.amount));
  if (!txs.length) return null;
  const variable = txs.filter(t => !t.recurringId);
  const perDay = eachDay(from, today).map(d => sum(variable.filter(t => t.date === d).map(t => t.amount)));
  const mean = sum(perDay) / elapsed, sd = Math.sqrt(sum(perDay.map(x => (x - mean) ** 2)) / Math.max(1, elapsed - 1));
  const expected = Math.round(spent + mean * remainingDays + upcomingFixed);
  const spread = sd * Math.sqrt(remainingDays);
  return { expected, low: Math.round(Math.max(spent + upcomingFixed, spent + upcomingFixed + mean * remainingDays - spread)), high: Math.round(spent + upcomingFixed + mean * remainingDays + spread), spent, upcomingFixed, dailyRate: Math.round(mean), elapsed, remainingDays, confidence: elapsed >= 7 && txs.length >= 8 ? 'ok' : 'low' };
}

// ---------- duplicates ----------
export const fingerprint = t => [t.kind, t.amount, t.accountId, t.toAccountId || '', t.date, t.categoryId || '', norm(t.note).slice(0, 40)].join('|');
export function findDuplicate(state, t) {
  const fp = fingerprint(t);
  return state.transactions.find(x => x.id !== t.id && (x.fp || fingerprint(x)) === fp) || null;
}

// ---------- plan (events & tasks) ----------
export function expandPlan(state, from, to) {
  const out = [];
  for (const p of state.plan) {
    const rep = p.repeat || 'none';
    const push = d => out.push({ ...p, date: d, baseDate: p.date, done: rep === 'none' ? !!p.done : (p.doneDates || []).includes(d) });
    if (rep === 'none') { if (p.date >= from && p.date <= to) push(p.date); continue; }
    const last = p.until && p.until < to ? p.until : to;
    for (let d = p.date > from ? p.date : from; d <= last; d = addDays(d, 1)) {
      const diff = daysBetween(p.date, d);
      if (rep === 'daily' || (rep === 'weekly' && diff % 7 === 0) || (rep === 'monthly' && parseYmd(d).getDate() === parseYmd(p.date).getDate())) push(d);
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || (a.start || '99').localeCompare(b.start || '99'));
}

// ---------- activities & lifestyle ----------
export const activityCost = (state, id) => sum(state.transactions.filter(t => t.activityId === id && t.kind === 'expense').map(t => t.amount));
export function lifestyle(state, f, today) {
  const R = { from: f.from, to: f.to, scope: 'all' };
  const sumCat = (ids, kinds = ['expense']) => { const s = filterTx(state, { ...R, categoryIds: ids, kinds }); return { total: sum(s.map(t => t.amount)), n: s.length, txs: s }; };
  const acts = state.activities.filter(a => a.date >= f.from && a.date <= f.to);
  const rounds = acts.filter(a => a.type === 'golf');
  const golf = sumCat(['golf']);
  const meals = sumCat(['food_breakfast', 'food_lunch', 'food_dinner', 'food_restaurants', 'food_delivery']);
  const food = sumCat(['food']);
  const car = sumCat(['car']), gym = sumCat(['fitness_gym', 'fitness_trainer']), uni = sumCat(['university']), biz = sumCat(['business']);
  const ent = sumCat(['lifestyle_entertainment']);
  const days = elapsedDays(f.from, f.to, today), months = Math.max(1, days / 30.4375);
  const per = {};
  for (const a of acts) { const c = activityCost(state, a.id); if (c > 0) { (per[a.type] ||= { total: 0, n: 0 }); per[a.type].total += c; per[a.type].n++; } }
  return {
    golfRounds: rounds.length, golfSpend: golf.total,
    avgPerGolfRound: rounds.length && golf.total ? Math.round(golf.total / rounds.length) : null,
    carMonthly: car.n ? Math.round(car.total / months) : null, carTotal: car.total,
    avgPerMeal: meals.n ? Math.round(meals.total / meals.n) : null, mealCount: meals.n,
    avgDailyFood: days && food.n ? Math.round(food.total / days) : null, foodTotal: food.total,
    gymTotal: gym.n ? gym.total : null, uniTotal: uni.n ? uni.total : null, bizOpex: biz.n ? biz.total : null,
    entMonthly: ent.n ? Math.round(ent.total / months) : null,
    costPerActivity: Object.fromEntries(Object.entries(per).map(([k, v]) => [k, Math.round(v.total / v.n)])),
    activityCount: acts.length, activityMinutes: sum(acts.map(a => a.durationMin || 0)),
  };
}

// ---------- explainable insights (no AI; every number comes from the ledger) ----------
export function insights(state, today, scope) {
  const out = [], m = periodRange('month', today), pm = previousRange(m);
  const cur = summarize(state, { from: m.from, to: m.to, scope }, today);
  const dayN = daysBetween(m.from, today);
  const prevSame = summarize(state, { from: pm.from, to: addDays(pm.from, Math.min(dayN, daysBetween(pm.from, pm.to))), scope }, today);
  if (!cur.txs.length) return [{ id: 'empty', level: 'info', key: 'ins_empty', p: {} }];
  if (cur.byGroup[0]) out.push({ id: 'top', level: 'info', key: 'ins_top', p: { cat: cur.byGroup[0].id, amount: cur.byGroup[0].amount, pct: Math.round(cur.byGroup[0].pct * 100) } });
  for (const g of cur.byGroup) {
    const before = prevSame.byGroup.find(x => x.id === g.id)?.amount || 0;
    if (before > 0 && g.amount > before * 1.2 && g.amount - before >= 50000) out.push({ id: 'up_' + g.id, level: 'warn', key: 'ins_up', p: { cat: g.id, pct: Math.round((g.amount / before - 1) * 100), amount: g.amount - before } });
  }
  for (const b of state.budgets) {
    if (b.scope !== 'all' && scope !== 'all' && b.scope !== scope) continue;
    const st = budgetStatus(state, b, today);
    if (st.pct >= 0.75) out.push({ id: 'bud_' + b.id, level: st.over ? 'bad' : 'warn', key: st.over ? 'ins_budget_over' : 'ins_budget_near', p: { name: b.name || '', cat: b.categoryId, pct: Math.round(st.pct * 100), amount: Math.abs(st.remaining) } });
  }
  const recent = filterTx(state, { from: addDays(today, -7), to: today, scope, kinds: ['expense'] });
  for (const t of recent) {
    const hist = state.transactions.filter(x => x.kind === 'expense' && x.categoryId === t.categoryId && x.date < addDays(today, -7)).map(x => x.amount);
    if (hist.length >= 5) {
      const mean = sum(hist) / hist.length, sd = Math.sqrt(sum(hist.map(x => (x - mean) ** 2)) / hist.length);
      if (t.amount > mean + 3 * sd && t.amount >= 50000) { out.push({ id: 'odd_' + t.id, level: 'warn', key: 'ins_unusual', p: { note: t.note, cat: t.categoryId, amount: t.amount, avg: Math.round(mean) } }); break; }
    }
  }
  const subs = monthlySubscriptions(state);
  if (subs.length) out.push({ id: 'subs', level: 'info', key: 'ins_subs', p: { n: subs.length, amount: sum(subs.map(s => s.monthly)) } });
  const pr = projectMonthEnd(state, today, scope);
  if (pr && pr.confidence === 'ok') out.push({ id: 'proj', level: 'info', key: 'ins_proj', p: { amount: pr.expected } });
  return out;
}

// ---- Native handoff: the one small JSON a WidgetKit timeline / App Intent reads. -------------------------
// Pure and versioned. A native app writes this into the App Group container after every change; the widget
// only ever reads it (it never recomputes finance rules). Missing data stays null, never 0.
export function widgetSnapshot(state, today, scope = 'personal') {
  const m = periodRange('month', today), d = periodRange('today', today);
  const tm = summarize(state, { from: m.from, to: m.to, scope }, today), td = summarize(state, { from: d.from, to: d.to, scope }, today);
  const hasMonth = state.transactions.some(x => x.date >= m.from && x.date <= m.to), hasToday = state.transactions.some(x => x.date === today);
  const mb = mainMonthlyBudget(state, scope), bs = mb ? budgetStatus(state, mb, today, state.settings?.weekStart ?? 1) : null;
  return {
    schema: 1, currency: 'THB', unit: 'satang', today,
    spentToday: hasToday ? td.expense : null,
    monthIncome: hasMonth ? tm.income : null, monthExpense: hasMonth ? tm.expense : null, monthNet: hasMonth ? tm.net : null,
    budget: bs ? { limit: bs.limit, spent: bs.spent, remaining: bs.remaining, pct: Math.round(bs.pct * 1000) / 1000, over: bs.over } : null,
    upcoming: upcoming(state, today, 7).slice(0, 3).map(u => ({ date: u.date, title: u.note || u.categoryId, amount: u.amount })),
    plan: expandPlan(state, today, today).filter(p => !p.done).slice(0, 3).map(p => ({ title: p.title, start: p.start || null })),
  };
}
