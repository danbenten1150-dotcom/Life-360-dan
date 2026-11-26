import { html, raw } from './ui-dom.js';
import { ctx, st, settings, today, scope, gcolor, iconBubble, txRow, empty, catLabel } from './ui-ctx.js';
import { t, money, fmtDateLong, fmtDate, catName, pct } from './core-i18n.js';
import * as E from './core-engine.js';
import { addDays, monthStart, monthEnd, eachDay } from './core-util.js';
import { line, progress, ring, donut } from './ui-charts.js';
import { ACTIVITY_TYPES } from './core-data.js';
import { avatar } from './ui-appearance.js';

export function insightText(i) {
  const p = i.p, cat = p.cat ? catName(E.catById(st(), p.cat)) : '';
  switch (i.key) {
    case 'ins_empty': return t('ins_empty');
    case 'ins_top': return t('ins_top', { cat, amount: money(p.amount), pct: p.pct });
    case 'ins_up': return t('ins_up', { cat, pct: p.pct, amount: money(p.amount, { round: true }) });
    case 'ins_budget_over': return t('ins_budget_over', { name: p.name || cat || t('overall'), amount: money(p.amount, { round: true }) });
    case 'ins_budget_near': return t('ins_budget_near', { name: p.name || cat || t('overall'), pct: p.pct });
    case 'ins_unusual': return t('ins_unusual', { note: p.note || cat, amount: money(p.amount), avg: money(p.avg) });
    case 'ins_subs': return t('ins_subs', { n: p.n, amount: money(p.amount, { round: true }) });
    case 'ins_proj': return t('ins_proj', { amount: money(p.amount, { round: true }) });
  }
  return '';
}
export function planRow(p) {
  const time = p.allDay || !p.start ? t('all_day') : p.start + (p.end ? '–' + p.end : '');
  return html`<div class="row plan ${p.done ? 'done' : ''}">
    ${p.type === 'task' ? html`<button class="chk ${p.done ? 'on' : ''}" data-act="togglePlan" data-id="${p.id}" data-date="${p.date}" aria-label="${t('done')}" aria-pressed="${!!p.done}">${p.done ? '✓' : ''}</button>` : html`<span class="dot" style="background:${p.color || 'var(--c1)'}"></span>`}
    <button class="row-m" data-act="editPlan" data-id="${p.id}" data-date="${p.date}"><b>${p.title}</b><small>${time}${p.repeat && p.repeat !== 'none' ? ' · ↻' : ''}</small></button></div>`;
}

export function renderToday() {
  const S = st(), td = today(), sc = scope(), name = settings().name;
  const day = E.summarize(S, { from: td, to: td, scope: sc }, td);
  const mr = { from: monthStart(td), to: monthEnd(td) };
  const month = E.summarize(S, { ...mr, scope: sc }, td);
  const mb = E.mainMonthlyBudget(S, sc), mbs = mb ? E.budgetStatus(S, mb, td, settings().weekStart) : null;
  const plan = E.expandPlan(S, td, td), up = E.upcoming(S, td, 7), acts = S.activities.filter(a => a.date === td);
  const ins = E.insights(S, td, sc)[0];
  const favs = (settings().favorites || []).map(id => S.transactions.find(x => x.id === id) || null).filter(Boolean);
  const hour = new Date().getHours(), greet = hour < 12 ? t('good_morning') : hour < 17 ? t('good_afternoon') : t('good_evening');
  const days7 = E.dailySeries(S, addDays(td, -13), td, sc, td).map(d => ({ key: d.date, label: fmtDate(d.date), short: fmtDate(d.date), value: d.expense }));
  const hasData = S.transactions.length > 0;
  return html`
  <header class="top"><div><p class="eyebrow">${fmtDateLong(td)}</p><h1>${greet}${name ? ' ' + name : ''}</h1></div>
    <div class="top-a"><button class="icon-btn" data-act="toggleHide" aria-label="${t('hide_amounts')}" aria-pressed="${!!settings().hideAmounts}">${settings().hideAmounts ? '🙈' : '👁️'}</button><button class="av-btn" data-act="openSettings" aria-label="${t('settings')}">${avatar(44)}</button></div></header>
    ${sc !== 'all' ? html`<button class="scope-hint" data-act="setScope" data-id="all">${sc === 'business' ? '💼 ' + t('viewing_business') : '👤 ' + t('viewing_personal')} · ${t('show_all')}</button>` : ''}
  <section class="card hero">
    <div class="hero-l"><p class="lbl">${t('spent_today')}</p><div class="big" data-testid="today-expense">${money(day.txs.length ? day.expense : (hasData ? 0 : null))}</div>
      <div class="pills"><span class="pill">${t('income_today')} <b>${money(day.income)}</b></span><span class="pill">${t('transactions_n', { n: day.txs.filter(x => x.kind !== 'transfer').length })}</span></div></div>
    <div class="hero-r">${mbs ? html`<div class="ringbox" data-act="goBudgets">${ring(Math.min(1, mbs.pct), { size: 92, color: mbs.over ? 'var(--bad)' : mbs.pct >= .9 ? 'var(--warn)' : 'var(--c1)' })}<small>${t('budget_left')}</small><b>${money(mbs.remaining)}</b></div>`
      : html`<button class="ringbox set" data-act="newBudget" data-period="monthly"><span class="plus">＋</span><small>${t('set_budget')}</small></button>`}</div>
  </section>
  <section class="qa-row"><button class="qa-big" data-act="quickAdd" data-kind="expense">➖<span>${t('add_expense')}</span></button><button class="qa-big" data-act="quickAdd" data-kind="income">➕<span>${t('add_income')}</span></button><button class="qa-big" data-act="quickAddVoice">🎙️<span>${t('voice')}</span></button></section>
  ${favs.length ? html`<div class="chips scroll">${favs.map(f => html`<button class="chip" data-act="repeatTx" data-id="${f.id}">${iconBubble(E.catById(S, f.categoryId), 'sm')} ${f.note || catName(E.catById(S, f.categoryId))} · ${money(f.amount)}</button>`)}</div>` : ''}
  <section class="card"><div class="card-h"><h2>${t('schedule')}</h2><button class="link" data-act="newPlan" data-date="${td}">＋ ${t('add')}</button></div>
    ${plan.length ? plan.map(planRow) : html`<p class="muted pad">${t('nothing_planned')}</p>`}</section>
  <section class="card"><div class="card-h"><h2>${t('this_month')}</h2><button class="link" data-act="goMoney">${t('see_all')} ›</button></div>
    ${hasData ? html`<div class="trio"><div><small>${t('income')}</small><b>${money(month.income)}</b></div><div><small>${t('expenses')}</small><b>${money(month.expense)}</b></div><div><small>${t('net_cash_flow')}</small><b class="${month.net < 0 ? 'neg' : ''}">${money(month.net, { sign: true })}</b></div></div>
      ${month.txs.length ? line(days7, { act: 'pickDay', color: 'var(--c2)' }) : ''}` : empty('🪙', t('empty_money'), 'quickAdd', t('add_first'))}</section>
  ${up.length ? html`<section class="card"><div class="card-h"><h2>${t('upcoming')}</h2></div>${up.slice(0, 4).map(u => html`<div class="row"><span class="ico" style="--ic:var(--c4)">${u.kind === 'card' ? '💳' : '🔁'}</span><span class="row-m"><b>${u.note}</b><small>${u.due ? t('due_now') : fmtDate(u.date)}</small></span>${u.manual && u.ruleId ? html`<button class="btn sm" data-act="confirmRecurring" data-id="${u.ruleId}" data-date="${u.date}">${t('confirm')}</button>` : html`<span class="amt">${money(u.amount)}</span>`}</div>`)}</section>` : ''}
  ${ins ? html`<section class="card insight ${ins.level}"><div class="i-i">${ins.level === 'bad' ? '🚨' : ins.level === 'warn' ? '⚠️' : '💡'}</div><p>${insightText(ins)}</p></section>` : ''}
  <section class="card"><div class="card-h"><h2>${t('activities_today')}</h2></div>
    ${acts.map(a => html`<button class="row" data-act="editActivity" data-id="${a.id}"><span class="ico" style="--ic:${ACTIVITY_TYPES[a.type].color}">${ACTIVITY_TYPES[a.type].icon}</span><span class="row-m"><b>${a.title || t('act_' + a.type)}</b><small>${a.time || ''}${a.durationMin ? ' · ' + a.durationMin + ' ' + t('min') : ''}</small></span>${E.activityCost(S, a.id) ? html`<span class="amt">${money(E.activityCost(S, a.id))}</span>` : ''}</button>`)}
    <div class="chips">${['golf', 'workout', 'meal', 'drive', 'study'].map(k => html`<button class="chip" data-act="newActivity" data-type="${k}">${ACTIVITY_TYPES[k].icon} ${t('act_' + k)}</button>`)}</div></section>`;
}
