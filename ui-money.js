import { html, raw } from './ui-dom.js';
import { ctx, st, settings, today, scope, gcolor, iconBubble, txRow, empty, seg, uiRange, deltaChip, catLabel, acctLabel, catOptions, acctOptions, isLiability } from './ui-ctx.js';
import { t, money, pct, fmtDate, fmtDateLong, fmtMonth, fmtMonthShort, yearLabel, catName, dateRangeLabel, num } from './core-i18n.js';
import * as E from './core-engine.js';
import { donut, line, bars, progress, ring, heatmap, compareBars } from './ui-charts.js';
import { addDays, addMonths, monthStart, monthEnd, daysBetween, sum, eachDay } from './core-util.js';
import { ACCOUNT_TYPES } from './core-data.js';
import { insightText } from './ui-today.js';

const PRESETS = ['today', 'yesterday', 'week', 'lastWeek', 'month', 'lastMonth', 'quarter', 'year', 'lastYear', 'all', 'custom'];
const periodLabel = r => ctx.ui.period === 'day' ? fmtDateLong(r.from) : ctx.ui.period === 'year' ? String(yearLabel(+r.from.slice(0, 4))) : ctx.ui.period === 'month' ? fmtMonth(r.from) : dateRangeLabel(r.from, r.to);
const sectionNav = () => seg([['overview', t('overview')], ['transactions', t('transactions')], ['reports', t('reports')], ['budgets', t('budgets')], ['accounts', t('accounts')]], ctx.ui.moneyTab, 'moneyTab');
const periodBar = () => { const r = uiRange(); return html`<div class="period"><div class="seg sm">${[['day', t('day')], ['week', t('week')], ['month', t('month')], ['year', t('year')]].map(([k, l]) => html`<button class="${ctx.ui.period === k ? 'on' : ''}" data-act="setPeriod" data-id="${k}">${l}</button>`)}</div>
  <div class="pnav"><button class="icon-btn" data-act="periodPrev" aria-label="${t('previous')}">‹</button><b data-testid="period-label">${periodLabel(r)}</b><button class="icon-btn" data-act="periodNext" aria-label="${t('next')}">›</button></div></div>`; };
// Which money is shown: everything, personal only, or business only — always visible, never a hidden one-tap toggle.
export const scopeBar = () => {
  const sc = scope(), S = st(), m = today().slice(0, 7);
  const hidden = sc === 'all' ? 0 : S.transactions.filter(x => x.date.slice(0, 7) === m && (x.kind === 'income' || x.kind === 'expense') && (x.scope || 'personal') !== sc).length;
  return html`<div class="scope-bar">${seg([['all', '🔀 ' + t('consolidated')], ['personal', '👤 ' + t('personal')], ['business', '💼 ' + t('business')]], sc, 'setScope')}
    ${hidden ? html`<button class="scope-hint" data-act="setScope" data-id="all">${t('scope_hidden', { n: hidden })}</button>` : ''}</div>`;
};
const scopeChip = () => html`<button class="chip" data-act="cycleScope">${scope() === 'personal' ? '👤 ' + t('personal') : scope() === 'business' ? '💼 ' + t('business') : '🔀 ' + t('consolidated')}</button>`;

export function renderMoney() {
  const head = html`<header class="top"><div><p class="eyebrow">${fmtDate(today())}</p><h1>${t('money')}</h1></div><div class="top-a"><button class="icon-btn" data-act="toggleHide" aria-pressed="${!!settings().hideAmounts}" aria-label="${t('hide_amounts')}">${settings().hideAmounts ? '🙈' : '👁️'}</button></div></header>${scopeBar()}${sectionNav()}`;
  const tab = ctx.ui.moneyTab;
  return html`${head}${tab === 'overview' ? overview() : tab === 'transactions' ? transactions() : tab === 'reports' ? reports() : tab === 'budgets' ? budgetsTab() : accountsTab()}`;
}

function stat(label, value, o = {}) { return html`<button class="stat ${o.cls || ''}" ${o.act ? raw(`data-act="${o.act}"`) : raw('disabled')}><small>${label}</small><b>${value}</b>${o.sub ? html`<em>${o.sub}</em>` : ''}</button>`; }

function overview() {
  const S = st(), td = today(), sc = scope(), r = uiRange(), prev = E.previousRange({ ...r, key: ctx.ui.period === 'year' ? 'year' : ctx.ui.period === 'month' ? 'month' : 'x' });
  const cur = E.summarize(S, { from: r.from, to: r.to, scope: sc }, td), pv = E.summarize(S, { from: prev.from, to: prev.to, scope: sc }, td), cmp = E.compare(cur, pv);
  const nw = E.netWorth(S), sav = E.actualSavings(S, { from: r.from, to: r.to });
  const mb = E.mainMonthlyBudget(S, sc), mbs = mb ? E.budgetStatus(S, mb, td, settings().weekStart) : null;
  const inMonth = td >= r.from && td <= r.to && ctx.ui.period === 'month', proj = inMonth ? E.projectMonthEnd(S, td, sc) : null;
  const up = E.upcoming(S, td, 14), subs = E.monthlySubscriptions(S);
  const groups = cur.byGroup.map(g => { const c = E.catById(S, g.id); return { id: g.id, label: catName(c), value: g.amount, color: gcolor(c), icon: c?.icon, pct: g.pct }; });
  const hasAny = S.transactions.length > 0;
  let charts = '';
  if (ctx.ui.period === 'year') {
    const y = +r.from.slice(0, 4), ms = E.monthlySeries(S, y, sc).map(m => ({ ...m, label: fmtMonthShort(m.key + '-01') }));
    let run = 0; const trend = ms.filter(m => m.key <= td.slice(0, 7) || y < +td.slice(0, 4)).map(m => { run += m.net; return { key: m.key, label: fmtMonth(m.key + '-01', false), short: fmtMonthShort(m.key + '-01'), value: Math.max(0, run) }; });
    charts = html`<section class="card"><div class="card-h"><h2>${t('monthly_inc_exp')}</h2></div>${bars(ms, { act: 'pickMonth' })}</section>
      <section class="card"><div class="card-h"><h2>${t('annual_trend')}</h2><small>${t('cumulative_net')}</small></div>${trend.length > 1 ? line(trend, { act: 'pickMonth' }) : html`<p class="muted pad">${t('need_more_data')}</p>`}</section>`;
  } else {
    const ds = E.dailySeries(S, r.from, r.to, sc, td).map(d => ({ key: d.date, label: fmtDate(d.date), short: fmtDate(d.date), value: d.expense, future: d.future }));
    const dailyBudget = S.budgets.find(b => b.period === 'daily' && !b.categoryId && (b.scope === sc || b.scope === 'all' || sc === 'all'));
    const rows = cur.byGroup.slice(0, 5).map(g => { const c = E.catById(S, g.id); return { id: g.id, label: catName(c), icon: c?.icon, color: gcolor(c), cur: g.amount, prev: pv.byGroup.find(x => x.id === g.id)?.amount || 0 }; });
    charts = html`${ds.length > 1 ? html`<section class="card"><div class="card-h"><h2>${t('daily_spending')}</h2></div>${line(ds, { ref: dailyBudget?.amount, color: 'var(--c2)' })}</section>` : ''}
      ${ctx.ui.period === 'month' ? html`<section class="card"><div class="card-h"><h2>${t('spending_calendar')}</h2></div>${heatmap(r.from, r.to, Object.fromEntries(Object.entries(cur.byDay).map(([k, v]) => [k, v.expense])), { weekStart: settings().weekStart })}</section>` : ''}
      ${rows.length ? html`<section class="card"><div class="card-h"><h2>${t('category_compare')}</h2></div>${compareBars(rows)}</section>` : ''}`;
  }
  const budgets = S.budgets.filter(b => b.scope === 'all' || sc === 'all' || b.scope === sc).slice(0, 4).map(b => ({ b, s: E.budgetStatus(S, b, td, settings().weekStart) }));
  const goals = S.goals;
  return html`${periodBar()}
  <section class="card hero2"><p class="lbl">${t('net_cash_flow')}</p><div class="big ${cur.net < 0 ? 'neg' : ''}" data-testid="net-cash">${hasAny ? money(cur.net, { sign: true }) : '—'}</div>
    <div class="trio"><button data-act="pickKind" data-id="income"><small>${t('income')}</small><b data-testid="income">${money(cur.income)}</b>${deltaChip(cmp.income, false)}</button>
    <button data-act="pickKind" data-id="expense"><small>${t('expenses')}</small><b data-testid="expense">${money(cur.expense)}</b>${deltaChip(cmp.expense, true)}</button>
    <div><small>${t('savings_rate')}</small><b>${cur.savingsRate == null ? '—' : pct(cur.savingsRate)}</b></div></div></section>
  <div class="grid2">
    ${stat(t('total_balance'), nw.unknown && !nw.total && !S.accounts.length ? '—' : money(nw.total), { act: 'goAccounts', sub: nw.unknown ? t('n_unknown', { n: nw.unknown }) : '' })}
    ${stat(t('actual_savings'), money(sav, { sign: true }), { sub: t('actual_savings_hint') })}
    ${stat(t('budget_left'), mbs ? money(mbs.remaining) : t('not_set'), { act: mbs ? 'goBudgets' : 'newBudget', cls: mbs?.over ? 'neg' : '', sub: mbs ? t('of', { a: money(mbs.limit) }) : t('set_budget') })}
    ${stat(t('avg_daily'), cur.avgDaily == null ? '—' : money(cur.avgDaily, { round: true }), { sub: cur.days ? t('over_days', { n: cur.days }) : '' })}
  </div>
  ${proj ? html`<section class="card"><div class="card-h"><h2>${t('projected')}</h2></div><div class="big sm">${money(proj.expected, { round: true })}</div>
    <p class="note">${t('proj_range', { lo: money(proj.low, { round: true }), hi: money(proj.high, { round: true }) })} ${proj.confidence === 'low' ? t('proj_low_conf') : ''}</p><p class="note">${t('proj_assump', { rate: money(proj.dailyRate, { round: true }), n: proj.remainingDays, fixed: money(proj.upcomingFixed) })}</p></section>` : ''}
  <section class="card"><div class="card-h"><h2>${t('breakdown')}</h2></div>
    ${groups.length ? html`<div class="donut-row">${donut(groups, { total: cur.expense, act: 'pickCat' })}<div class="legend-list">${groups.map(g => html`<button class="lg" data-act="pickCat" data-id="${g.id}"><i class="sw" style="background:${g.color}"></i><span>${g.icon} ${g.label}</span><b>${money(g.value)}</b><em>${pct(g.pct)}</em></button>`)}</div></div>` : html`<p class="muted pad">${t('no_spending')}</p>`}</section>
  ${charts}
  ${budgets.length ? html`<section class="card"><div class="card-h"><h2>${t('budgets')}</h2><button class="link" data-act="goBudgets">${t('see_all')} ›</button></div>${budgets.map(({ b, s }) => budgetRow(b, s))}</section>` : ''}
  ${goals.length ? html`<section class="card"><div class="card-h"><h2>${t('savings_goals')}</h2></div><div class="rings">${goals.map(g => { const p = goalProgress(g); return html`<button class="ringbox" data-act="editGoal" data-id="${g.id}">${ring(p.pct, { size: 76, color: 'var(--c3)' })}<small>${g.icon || '🎯'} ${g.name}</small></button>`; })}</div></section>` : ''}
  ${up.length || subs.length ? html`<section class="card"><div class="card-h"><h2>${t('upcoming')}</h2></div>${up.slice(0, 5).map(u => html`<div class="row"><span class="ico" style="--ic:var(--c4)">${u.kind === 'card' ? '💳' : '🔁'}</span><span class="row-m"><b>${u.note}</b><small>${fmtDate(u.date)}</small></span><span class="amt">${money(u.amount)}</span></div>`)}
    ${subs.length ? html`<div class="sub-h"><span>${t('subscriptions_n', { n: subs.length })}</span><b>${money(sum(subs.map(s => s.monthly)))}/${t('mo')}</b></div>` : ''}</section>` : ''}`;
}
export const goalProgress = g => {
  const acct = g.accountId ? E.acctById(st(), g.accountId) : null, bal = acct ? E.balances(st())[g.accountId] : null, saved = bal != null ? bal : (g.saved || 0);
  return { saved, pct: g.target > 0 ? Math.min(1, Math.max(0, saved / g.target)) : 0 };
};
export function budgetRow(b, s) {
  const c = b.categoryId ? E.catById(st(), b.categoryId) : null;
  const name = b.name || (c ? catName(c) : t('overall')), per = t('per_' + b.period);
  return html`<button class="brow" data-act="editBudget" data-id="${b.id}"><div class="brow-t"><span>${c ? iconBubble(c, 'sm') : html`<span class="ico sm" style="--ic:var(--c1)">🎯</span>`} <b>${name}</b> <small>${per}${b.scope === 'business' ? ' · 💼' : ''}</small></span><span class="${s.over ? 'neg' : ''}">${s.over ? t('over_by', { a: money(-s.remaining) }) : t('left_a', { a: money(s.remaining) })}</span></div>
    ${progress(s.pct, { over: s.over, color: c ? gcolor(E.groupOf(st(), c.id)) : undefined })}<div class="brow-b"><small>${money(s.spent)} / ${money(s.limit)}</small><small>${Math.round(s.pct * 100)}%</small></div></button>`;
}

function transactions() {
  const S = st(), td = today(), r = uiRange(), sc = scope(), f = ctx.ui.txFilter;
  const txs = E.filterTx(S, { from: r.from, to: r.to, scope: sc, q: ctx.ui.txQ, accountIds: f.account ? [f.account] : null, categoryIds: f.cat ? [f.cat] : null });
  const groups = {}; for (const x of txs) (groups[x.date] ||= []).push(x);
  return html`${periodBar()}
  <div class="filters"><input type="search" class="inp" placeholder="${t('search')}" value="${ctx.ui.txQ}" data-on-input="txSearch" aria-label="${t('search')}">
    <select class="inp" data-on-change="txFilterAcct" aria-label="${t('account')}"><option value="">${t('all_accounts')}</option>${acctOptions(f.account)}</select>
    <select class="inp" data-on-change="txFilterCat" aria-label="${t('category')}"><option value="">${t('all_categories')}</option>${catOptions('expense', f.cat)}${catOptions('income', f.cat)}</select></div>
  ${txs.length ? Object.entries(groups).map(([d, list]) => { const e = sum(list.filter(x => x.kind === 'expense').map(x => x.amount)), i = sum(list.filter(x => x.kind === 'income').map(x => x.amount)); return html`<section class="card tight"><div class="day-h"><b>${fmtDateLong(d)}</b><span>${i ? '+' + money(i) + '  ' : ''}${e ? money(-e) : ''}</span></div>${list.map(txRow)}</section>`; })
    : html`<section class="card">${empty('🧾', t('no_transactions'), 'quickAdd', t('add_first'))}</section>`}`;
}

export function reportData(key, filters) {
  const S = st(), td = today(), r = E.periodRange(key, td, { weekStart: settings().weekStart, earliest: E.earliestDate(S), from: ctx.ui.custom?.from, to: ctx.ui.custom?.to });
  const base = { from: r.from, to: r.to, scope: filters.scope || 'all', accountIds: filters.account ? [filters.account] : null, categoryIds: filters.cat ? [filters.cat] : null };
  const cur = E.summarize(S, base, td), p = E.previousRange(r), pv = E.summarize(S, { ...base, from: p.from, to: p.to }, td);
  return { r, base, cur, pv, cmp: E.compare(cur, pv), prev: p };
}
function reports() {
  const S = st(), td = today(), key = ctx.ui.reportKey, f = ctx.ui.repFilter, d = reportData(key, f), { r, cur, pv, cmp } = d;
  const rec = E.filterTx(S, { ...d.base, recurring: true, kinds: ['expense'] }), recSum = sum(rec.map(x => x.amount));
  const byAcct = cur.byAccount.map(a => ({ ...a, a: E.acctById(S, a.id) }));
  const budgets = S.budgets.filter(b => b.scope === 'all' || (f.scope || 'all') === 'all' || b.scope === f.scope).map(b => ({ b, s: E.budgetStatus(S, b, td, settings().weekStart) }));
  const label = key === 'custom' ? '' : '';
  return html`<div class="chips scroll presets">${PRESETS.map(k => html`<button class="chip ${k === key ? 'on' : ''}" data-act="setReport" data-id="${k}">${t('rp_' + k)}</button>`)}</div>
  ${key === 'custom' ? html`<div class="card row-form"><label>${t('from')}<input type="date" class="inp" data-f="from" value="${ctx.ui.custom?.from || r.from}" data-on-change="customRange"></label><label>${t('to')}<input type="date" class="inp" data-f="to" value="${ctx.ui.custom?.to || r.to}" data-on-change="customRange"></label></div>` : ''}
  <div class="filters"><select class="inp" data-on-change="repAcct" aria-label="${t('account')}"><option value="">${t('all_accounts')}</option>${acctOptions(f.account)}</select>
    <select class="inp" data-on-change="repCat" aria-label="${t('category')}"><option value="">${t('all_categories')}</option>${catOptions('expense', f.cat, { groupsOnly: false })}</select>
    <select class="inp" data-on-change="repScope" aria-label="${t('personal')}"><option value="" ${!f.scope ? 'selected' : ''}>${t('consolidated')}</option><option value="personal" ${f.scope === 'personal' ? 'selected' : ''}>${t('personal')}</option><option value="business" ${f.scope === 'business' ? 'selected' : ''}>${t('business')}</option></select></div>
  <section class="card"><div class="card-h"><h2>${t('rp_' + key)}</h2><small>${dateRangeLabel(r.from, r.to)}</small></div>
    <div class="trio"><div><small>${t('income')}</small><b>${money(cur.income)}</b>${deltaChip(cmp.income, false)}</div><div><small>${t('expenses')}</small><b>${money(cur.expense)}</b>${deltaChip(cmp.expense, true)}</div><div><small>${t('net_cash_flow')}</small><b class="${cur.net < 0 ? 'neg' : ''}">${money(cur.net, { sign: true })}</b></div></div>
    <div class="kv"><span>${t('avg_daily')}</span><b>${cur.avgDaily == null ? '—' : money(cur.avgDaily, { round: true })}</b></div>
    <div class="kv"><span>${t('recurring_exp')}</span><b>${money(recSum)}</b></div>
    <div class="kv"><span>${t('vs_prev')} (${dateRangeLabel(d.prev.from, d.prev.to)})</span><b>${money(pv.expense)}</b></div></section>
  <section class="card"><div class="card-h"><h2>${t('budget_perf')}</h2></div>${budgets.length ? budgets.map(({ b, s }) => budgetRow(b, s)) : html`<p class="muted pad">${t('no_budgets')}</p>`}</section>
  <section class="card"><div class="card-h"><h2>${t('by_category')}</h2></div>${cur.byGroup.length ? cur.byGroup.map(g => { const c = E.catById(S, g.id); return html`<button class="row" data-act="pickCatRange" data-id="${g.id}" data-key="${key}">${iconBubble(c)}<span class="row-m"><b>${catName(c)}</b>${progress(g.pct, { color: gcolor(c) })}</span><span class="amt">${money(g.amount)}<small>${pct(g.pct)}</small></span></button>`; }) : html`<p class="muted pad">${t('no_spending')}</p>`}</section>
  <section class="card"><div class="card-h"><h2>${t('by_payment')}</h2></div>${byAcct.length ? byAcct.map(a => html`<div class="row"><span class="ico" style="--ic:var(--c1)">${ACCOUNT_TYPES[a.a?.type]?.icon || '🏦'}</span><span class="row-m"><b>${a.a?.name || '?'}</b><small>${pct(a.pct)}</small></span><span class="amt">${money(a.amount)}</span></div>`) : html`<p class="muted pad">${t('no_spending')}</p>`}</section>
  <section class="card"><div class="card-h"><h2>${t('largest')}</h2></div>${cur.largest.length ? cur.largest.map(txRow) : html`<p class="muted pad">${t('no_spending')}</p>`}</section>
  <div class="row-between"><button class="btn" data-act="exportCsv">⬇︎ ${t('export_csv')}</button><button class="btn" data-act="printReport">🖨 ${t('export_pdf')}</button></div>`;
}

function budgetsTab() {
  const S = st(), td = today(), ws = settings().weekStart;
  const rows = S.budgets.map(b => ({ b, s: E.budgetStatus(S, b, td, ws) }));
  const subs = S.recurring;
  return html`<div class="row-between"><h2 class="h2">${t('budgets')}</h2><button class="btn" data-act="newBudget">＋ ${t('add')}</button></div>
  <section class="card">${rows.length ? rows.map(({ b, s }) => budgetRow(b, s)) : empty('🎯', t('no_budgets'), 'newBudget', t('set_budget'))}</section>
  <div class="row-between"><h2 class="h2">${t('savings_goals')}</h2><button class="btn" data-act="newGoal">＋ ${t('add')}</button></div>
  <section class="card">${S.goals.length ? S.goals.map(g => { const p = goalProgress(g); return html`<button class="row" data-act="editGoal" data-id="${g.id}">${ring(p.pct, { size: 52, color: 'var(--c3)' })}<span class="row-m"><b>${g.icon || '🎯'} ${g.name}</b><small>${money(p.saved)} / ${money(g.target)}</small></span></button>`; }) : html`<p class="muted pad">${t('no_goals')}</p>`}</section>
  <div class="row-between"><h2 class="h2">${t('recurring')}</h2><button class="btn" data-act="newRecurring">＋ ${t('add')}</button></div>
  <section class="card">${subs.length ? subs.map(r => html`<button class="row" data-act="editRecurring" data-id="${r.id}"><span class="ico" style="--ic:var(--c4)">${E.catById(S, r.categoryId)?.icon || '🔁'}</span><span class="row-m"><b>${r.note || catName(E.catById(S, r.categoryId))}</b><small>${t('freq_' + r.freq)}${r.paused ? ' · ' + t('paused') : ''}${r.autoPost ? '' : ' · ' + t('manual_confirm')}</small></span><span class="amt">${money(r.amount)}</span></button>`) : html`<p class="muted pad">${t('no_recurring')}</p>`}</section>`;
}

function accountsTab() {
  const S = st(), bal = E.balances(S), nw = E.netWorth(S);
  const groups = Object.keys(ACCOUNT_TYPES).map(k => [k, S.accounts.filter(a => a.type === k && !a.archived)]).filter(x => x[1].length);
  const arch = S.accounts.filter(a => a.archived);
  return html`<section class="card hero2"><p class="lbl">${t('total_balance')}</p><div class="big" data-testid="total-balance">${S.accounts.length ? money(nw.total) : '—'}</div>
    <div class="trio"><div><small>${t('assets')}</small><b>${money(nw.assets)}</b></div><div><small>${t('credit_owed')}</small><b>${money(nw.owed)}</b></div><div><small>${t('in_savings')}</small><b>${money(nw.savingsBalance)}</b></div></div>
    ${nw.unknown ? html`<p class="note">${t('n_unknown', { n: nw.unknown })}</p>` : ''}</section>
  <div class="row-between"><button class="btn" data-act="newAccount">＋ ${t('account')}</button><button class="btn" data-act="newTransfer">🔄 ${t('transfer')}</button></div>
  ${groups.map(([k, list]) => html`<section class="card"><div class="card-h"><h2>${ACCOUNT_TYPES[k].icon} ${ACCOUNT_TYPES[k][settings().lang]}</h2></div>${list.map(a => html`<button class="row" data-act="editAccount" data-id="${a.id}"><span class="ico" style="--ic:var(--c1)">${ACCOUNT_TYPES[a.type].icon}</span><span class="row-m"><b>${a.name}</b><small>${a.scope === 'business' ? '💼 ' + t('business') : t('personal')}${a.dueDay ? ' · ' + t('due_day', { d: a.dueDay }) : ''}</small></span>${bal[a.id] == null ? html`<span class="amt muted">${t('set_balance')}</span>` : html`<span class="amt ${bal[a.id] < 0 ? 'neg' : ''}">${money(bal[a.id])}</span>`}</button>`)}</section>`)}
  ${!S.accounts.length ? html`<section class="card">${empty('🏦', t('no_accounts'), 'newAccount', t('add_account'))}</section>` : ''}
  ${arch.length ? html`<section class="card"><div class="card-h"><h2>${t('archived')}</h2></div>${arch.map(a => html`<button class="row" data-act="editAccount" data-id="${a.id}"><span class="row-m"><b>${a.name}</b></span></button>`)}</section>` : ''}`;
}
