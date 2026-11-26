import { html, raw } from './ui-dom.js';
import { ctx, st, settings, today, seg, empty, scope } from './ui-ctx.js';
import { t, money, fmtDate, num } from './core-i18n.js';
import * as E from './core-engine.js';
import { periodRange } from './core-engine.js';
import { ACTIVITY_TYPES } from './core-data.js';

export function renderLife() {
  const S = st(), td = today(), key = ctx.ui.lifeKey, r = periodRange(key, td, { weekStart: settings().weekStart });
  const acts = S.activities.filter(a => a.date >= r.from && a.date <= r.to).sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')));
  const L = E.lifestyle(S, r, td);
  const metric = (label, v, sub) => v == null ? '' : html`<div class="metric"><small>${label}</small><b>${typeof v === 'number' ? money(v) : v}</b>${sub ? html`<em>${sub}</em>` : ''}</div>`;
  const counts = Object.keys(ACTIVITY_TYPES).map(k => [k, acts.filter(a => a.type === k).length]).filter(x => x[1]);
  const metrics = [
    metric(t('m_golf_round'), L.avgPerGolfRound, t('m_golf_sub', { n: L.golfRounds })), metric(t('m_car_month'), L.carMonthly),
    metric(t('m_meal'), L.avgPerMeal, t('m_meal_sub', { n: L.mealCount })), metric(t('m_food_day'), L.avgDailyFood),
    metric(t('m_gym'), L.gymTotal), metric(t('m_uni'), L.uniTotal), metric(t('m_biz'), L.bizOpex), metric(t('m_ent'), L.entMonthly),
    ...Object.entries(L.costPerActivity).map(([k, v]) => metric(t('m_per_act', { a: t('act_' + k) }), v)),
  ].filter(x => String(x)).join('');
  return html`<header class="top"><div><p class="eyebrow">${t('lifestyle')}</p><h1>${t('life')}</h1></div></header>
  <section class="card"><div class="card-h"><h2>${t('log_activity')}</h2></div><div class="tiles">${Object.entries(ACTIVITY_TYPES).map(([k, a]) => html`<button class="tile" data-act="newActivity" data-type="${k}" style="--ic:${a.color}"><span>${a.icon}</span>${t('act_' + k)}</button>`)}</div></section>
  <div class="row-between">${seg([['today', t('p_today')], ['week', t('p_week')], ['month', t('p_month')], ['year', t('p_year')]], key, 'lifeKey')}</div>
  <section class="card"><div class="card-h"><h2>${t('life_summary')}</h2></div>
    <div class="trio"><div><small>${t('activities')}</small><b>${num(L.activityCount)}</b></div><div><small>${t('time_logged')}</small><b>${L.activityMinutes ? Math.floor(L.activityMinutes / 60) + t('h') + ' ' + (L.activityMinutes % 60) + t('min') : '—'}</b></div><div><small>${t('golf_rounds')}</small><b>${num(L.golfRounds)}</b></div></div>
    ${counts.length ? html`<div class="chips">${counts.map(([k, n]) => html`<span class="chip static">${ACTIVITY_TYPES[k].icon} ${t('act_' + k)} × ${n}</span>`)}</div>` : ''}</section>
  <section class="card"><div class="card-h"><h2>${t('lifestyle_costs')}</h2></div>${metrics ? html`<div class="metrics">${raw(metrics)}</div><p class="note">${t('metrics_note')}</p>` : html`<p class="muted pad">${t('metrics_empty')}</p>`}</section>
  <section class="card"><div class="card-h"><h2>${t('activity_log')}</h2></div>${acts.length ? acts.map(a => { const c = E.activityCost(S, a.id); return html`<button class="row" data-act="editActivity" data-id="${a.id}"><span class="ico" style="--ic:${ACTIVITY_TYPES[a.type].color}">${ACTIVITY_TYPES[a.type].icon}</span><span class="row-m"><b>${a.title || t('act_' + a.type)}</b><small>${fmtDate(a.date)}${a.time ? ' · ' + a.time : ''}${a.durationMin ? ' · ' + a.durationMin + t('min') : ''}${a.metrics?.holes ? ' · ' + a.metrics.holes + ' ' + t('holes') : ''}</small></span>${c ? html`<span class="amt">${money(c)}</span>` : ''}</button>`; }) : empty('🌿', t('no_activities'))}</section>`;
}
