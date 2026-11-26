import { html, raw } from './ui-dom.js';
import { ctx, st, settings, today, seg, ws, empty, txRow } from './ui-ctx.js';
import { t, money, fmtDate, fmtMonth, fmtDateLong, fmtWeekday } from './core-i18n.js';
import * as E from './core-engine.js';
import { monthStart, monthEnd, addDays, startOfWeek, parseYmd, ymd, addMonths } from './core-util.js';
import { planRow } from './ui-today.js';
import { ACTIVITY_TYPES } from './core-data.js';

const toMin = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
export function renderCalendar() {
  const S = st(), td = today(), sel = ctx.ui.calDate || td, mode = ctx.ui.calMode;
  const ms = monthStart(sel), me = monthEnd(sel), gridFrom = startOfWeek(ms, ws()), gridTo = addDays(startOfWeek(me, ws()), 6);
  const plan = E.expandPlan(S, gridFrom, gridTo);
  const by = {}; for (const p of plan) (by[p.date] ||= []).push(p);
  const spend = E.summarize(S, { from: gridFrom, to: gridTo, scope: 'all', kinds: ['expense'] }, td).byDay;
  const acts = {}; for (const a of S.activities) (acts[a.date] ||= []).push(a);
  const head = html`<header class="top"><div><p class="eyebrow">${t('calendar')}</p><h1>${mode === 'month' ? fmtMonth(sel) : fmtDate(sel, { day: 'numeric', month: 'long', year: 'numeric' })}</h1></div>
    <div class="top-a"><button class="icon-btn" data-act="calPrev" aria-label="${t('previous')}">‹</button><button class="icon-btn txt" data-act="calToday">${t('today')}</button><button class="icon-btn" data-act="calNext" aria-label="${t('next')}">›</button></div></header>
    <div class="row-between">${seg([['day', t('day')], ['month', t('month')]], mode, 'calMode')}<button class="btn" data-act="newPlan" data-date="${sel}">＋ ${t('add')}</button></div>`;
  const dayItems = by[sel] || (mode === 'day' ? E.expandPlan(S, sel, sel) : []);
  const evs = dayItems.filter(p => p.type === 'event'), tasks = dayItems.filter(p => p.type === 'task');
  const dayTx = E.filterTx(S, { from: sel, to: sel, scope: 'all' }), dayExp = dayTx.filter(x => x.kind === 'expense').reduce((s, x) => s + x.amount, 0);
  const dayActs = acts[sel] || [];
  let body;
  if (mode === 'month') {
    const wdays = Array.from({ length: 7 }, (_, i) => fmtWeekday(addDays(startOfWeek(td, ws()), i), 'narrow'));
    const cells = []; for (let d = gridFrom; d <= gridTo; d = addDays(d, 1)) {
      const it = by[d] || [], ev = it.filter(p => p.type === 'event').length, tk = it.filter(p => p.type === 'task').length, sp = spend[d]?.expense || 0, ac = (acts[d] || []).length;
      cells.push(html`<button class="cal-c ${d.slice(0, 7) !== sel.slice(0, 7) ? 'out' : ''} ${d === td ? 'today' : ''} ${d === sel ? 'sel' : ''}" data-act="calPick" data-id="${d}" aria-label="${fmtDate(d)}"><span class="n">${parseYmd(d).getDate()}</span><span class="dots">${ev ? html`<i class="d1"></i>` : ''}${tk ? html`<i class="d2"></i>` : ''}${ac ? html`<i class="d3"></i>` : ''}${sp ? html`<i class="d4"></i>` : ''}</span></button>`);
    }
    body = html`<section class="card cal"><div class="cal-h">${wdays.map(w => html`<span>${w}</span>`)}</div><div class="cal-g">${cells}</div>
      <div class="legend"><span><i class="dot d1"></i>${t('events')}</span><span><i class="dot d2"></i>${t('tasks')}</span><span><i class="dot d3"></i>${t('activities')}</span><span><i class="dot d4"></i>${t('spending')}</span></div></section>`;
  } else {
    const H0 = 6, H1 = 23, PX = 56;
    const rows = Array.from({ length: H1 - H0 }, (_, i) => html`<div class="tl-h" style="height:${PX}px"><span>${String(H0 + i).padStart(2, '0')}:00</span></div>`);
    const timed = evs.filter(e => e.start);
    body = html`<section class="card"><div class="timeline" style="height:${(H1 - H0) * PX}px">${rows}${timed.map((e, i) => {
      const s = Math.max(H0 * 60, toMin(e.start)), en = e.end ? toMin(e.end) : s + 60;
      return html`<button class="tl-e" style="top:${(s - H0 * 60) / 60 * PX}px;height:${Math.max(30, (en - s) / 60 * PX - 2)}px;--c:${e.color || 'var(--c1)'}" data-act="editPlan" data-id="${e.id}" data-date="${e.date}"><b>${e.title}</b><small>${e.start}${e.end ? '–' + e.end : ''}</small></button>`;
    })}${sel === td ? html`<i class="tl-now" style="top:${Math.max(0, (new Date().getHours() * 60 + new Date().getMinutes() - H0 * 60) / 60 * PX)}px"></i>` : ''}</div></section>`;
  }
  const detail = html`<section class="card"><div class="card-h"><h2>${fmtDateLong(sel)}</h2></div>
    ${mode === 'month' ? (evs.length + tasks.length ? [...evs, ...tasks].map(planRow) : html`<p class="muted pad">${t('nothing_planned')}</p>`) : (tasks.length || evs.some(e => !e.start) ? [...evs.filter(e => !e.start), ...tasks].map(planRow) : '')}
    ${dayActs.map(a => html`<button class="row" data-act="editActivity" data-id="${a.id}"><span class="ico" style="--ic:${ACTIVITY_TYPES[a.type].color}">${ACTIVITY_TYPES[a.type].icon}</span><span class="row-m"><b>${a.title || t('act_' + a.type)}</b><small>${a.time || ''}</small></span></button>`)}
    ${dayTx.length ? html`<div class="sub-h"><span>${t('spending')}</span><b>${money(dayExp)}</b></div>${dayTx.slice(0, 5).map(txRow)}${dayTx.length > 5 ? html`<button class="link pad" data-act="pickDay" data-id="${sel}">${t('see_all')} (${dayTx.length}) ›</button>` : ''}` : ''}</section>`;
  return html`${head}${body}${detail}`;
}
export function calNav(dir) {
  const sel = ctx.ui.calDate || today();
  ctx.ui.calDate = ctx.ui.calMode === 'month' ? addMonths(sel, dir) : addDays(sel, dir);
}
