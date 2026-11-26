// Hand-built SVG charts. Colors come from CSS variables so light/dark follow the theme. Every mark carries data-act so taps drill down.
import { html, raw, esc } from './ui-dom.js';
import { money, t, fmtDate, fmtMonthShort } from './core-i18n.js';
import { parseYmd } from './core-util.js';

const nice = max => { if (max <= 0) return 1; const p = 10 ** Math.floor(Math.log10(max)), n = max / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p; };
const arc = (cx, cy, r0, r1, a0, a1) => {
  const p = (r, a) => [cx + r * Math.sin(a), cy - r * Math.cos(a)], large = a1 - a0 > Math.PI ? 1 : 0;
  const [x0, y0] = p(r1, a0), [x1, y1] = p(r1, a1), [x2, y2] = p(r0, a1), [x3, y3] = p(r0, a0);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r1} ${r1} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}L${x2.toFixed(2)} ${y2.toFixed(2)}A${r0} ${r0} 0 ${large} 0 ${x3.toFixed(2)} ${y3.toFixed(2)}Z`;
};

// data: [{id,label,value,color,icon}]; pick -> data-act="pickGroup"
export function donut(data, { total, centerLabel, act = 'pickCat', size = 220 } = {}) {
  const sum = data.reduce((s, d) => s + d.value, 0);
  if (!sum) return html`<div class="empty-chart">${t('no_spending')}</div>`;
  const cx = size / 2, r1 = size / 2 - 4, r0 = r1 * 0.64; let a = 0;
  const gap = data.length > 1 ? 0.018 : 0;
  const slices = data.map(d => {
    const span = d.value / sum * Math.PI * 2, a0 = a + gap / 2, a1 = Math.max(a0 + 0.001, a + span - gap / 2); a += span;
    const full = data.length === 1;
    const path = full ? `M${cx} ${cx - r1}A${r1} ${r1} 0 1 1 ${cx - 0.01} ${cx - r1}L${cx - 0.01} ${cx - r0}A${r0} ${r0} 0 1 0 ${cx} ${cx - r0}Z` : arc(cx, cx, r0, r1, a0, a1);
    return html`<path d="${path}" fill="${d.color}" class="slice" data-act="${act}" data-id="${d.id}" data-label="${d.label}" data-val="${money(d.value)}" tabindex="0" role="button" aria-label="${d.label} ${money(d.value)}"><title>${d.label}: ${money(d.value)} (${Math.round(d.value / sum * 100)}%)</title></path>`;
  });
  return html`<div class="donut-wrap"><svg viewBox="0 0 ${size} ${size}" class="donut" role="img" aria-label="${t('breakdown')}">${slices}
    <text x="${cx}" y="${cx - 6}" class="d-sub" text-anchor="middle" data-center-label>${centerLabel || t('expenses')}</text>
    <text x="${cx}" y="${cx + 20}" class="d-val" text-anchor="middle" data-center-val>${money(total ?? sum, { compact: true })}</text></svg></div>`;
}

// points: [{key,label,value,future,date}] -> smooth-ish line + area, tap = drill
export function line(points, { act = 'pickDay', color = 'var(--c1)', h = 150, ref = null, area = true } = {}) {
  const W = 340, pad = { l: 6, r: 6, t: 14, b: 22 }, n = points.length;
  const vals = points.map(p => p.value), max = nice(Math.max(...vals, ref || 0, 1));
  const x = i => pad.l + (n === 1 ? (W - pad.l - pad.r) / 2 : i * (W - pad.l - pad.r) / (n - 1)), y = v => pad.t + (1 - v / max) * (h - pad.t - pad.b);
  const real = points.map((p, i) => ({ ...p, i })).filter(p => !p.future);
  const path = real.map((p, k) => `${k ? 'L' : 'M'}${x(p.i).toFixed(1)} ${y(p.value).toFixed(1)}`).join('');
  const areaP = real.length ? path + `L${x(real[real.length - 1].i).toFixed(1)} ${y(0)}L${x(real[0].i).toFixed(1)} ${y(0)}Z` : '';
  const grid = [0, 0.5, 1].map(f => html`<line x1="${pad.l}" x2="${W - pad.r}" y1="${y(max * f)}" y2="${y(max * f)}" class="grid"/>${f ? html`<text x="${pad.l + 2}" y="${y(max * f) - 3}" class="ax">${money(max * f, { compact: true })}</text>` : ''}`);
  const labelIdx = n <= 7 ? points.map((_, i) => i) : [0, Math.floor(n / 3), Math.floor(2 * n / 3), n - 1];
  const hit = points.map((p, i) => p.future ? '' : html`<rect x="${x(i) - (W / n) / 2}" y="0" width="${W / n}" height="${h - pad.b}" fill="transparent" data-act="${act}" data-id="${p.key}" tabindex="0" role="button" aria-label="${p.label} ${money(p.value)}"><title>${p.label}: ${money(p.value)}</title></rect>`);
  const last = real[real.length - 1];
  return html`<svg viewBox="0 0 ${W} ${h}" class="chart" role="img">${grid}
    ${ref ? html`<line x1="${pad.l}" x2="${W - pad.r}" y1="${y(ref)}" y2="${y(ref)}" class="refline"/>` : ''}
    ${area && areaP ? html`<path d="${areaP}" fill="${color}" opacity=".12"/>` : ''}<path d="${path}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
    ${last ? html`<circle cx="${x(last.i)}" cy="${y(last.value)}" r="4" fill="${color}" class="ring"/>` : ''}
    ${labelIdx.map(i => html`<text x="${x(i)}" y="${h - 6}" class="ax" text-anchor="${i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}">${points[i].short || points[i].label}</text>`)}${hit}</svg>`;
}

// months: [{month,key,income,expense}] -> grouped bars
export function bars(months, { act = 'pickMonth', h = 170 } = {}) {
  const W = 340, pad = { l: 6, r: 6, t: 14, b: 22 }, n = months.length, max = nice(Math.max(...months.map(m => Math.max(m.income, m.expense)), 1));
  const bw = (W - pad.l - pad.r) / n, y = v => pad.t + (1 - v / max) * (h - pad.t - pad.b), base = y(0);
  const bar = (v, x, w, cls) => v > 0 ? html`<path d="M${x} ${base}V${y(v) + Math.min(4, (base - y(v)))}Q${x} ${y(v)} ${x + Math.min(4, w / 2)} ${y(v)}H${x + w - Math.min(4, w / 2)}Q${x + w} ${y(v)} ${x + w} ${y(v) + Math.min(4, base - y(v))}V${base}Z" class="${cls}"/>` : '';
  return html`<svg viewBox="0 0 ${W} ${h}" class="chart" role="img">${[0.5, 1].map(f => html`<line x1="${pad.l}" x2="${W - pad.r}" y1="${y(max * f)}" y2="${y(max * f)}" class="grid"/><text x="${pad.l + 2}" y="${y(max * f) - 3}" class="ax">${money(max * f, { compact: true })}</text>`)}
    ${months.map((m, i) => { const x0 = pad.l + i * bw, w = Math.max(3, (bw - 6) / 2); return html`<g>${bar(m.income, x0 + 2, w, 'bar-inc')}${bar(m.expense, x0 + 2 + w + 2, w, 'bar-exp')}
      <text x="${x0 + bw / 2}" y="${h - 6}" class="ax" text-anchor="middle">${m.label}</text>
      <rect x="${x0}" y="0" width="${bw}" height="${h - pad.b}" fill="transparent" data-act="${act}" data-id="${m.key}" tabindex="0" role="button" aria-label="${m.label} ${money(m.income)} / ${money(m.expense)}"><title>${m.label}: ${t('income')} ${money(m.income)} · ${t('expenses')} ${money(m.expense)}</title></rect></g>`; })}</svg>
    <div class="legend"><span><i class="sw inc"></i>${t('income')}</span><span><i class="sw exp"></i>${t('expenses')}</span></div>`;
}

export const progress = (pct, { color, over } = {}) => html`<div class="bar" role="progressbar" aria-valuenow="${Math.round(pct * 100)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${Math.min(100, Math.max(pct > 0 ? 2 : 0, pct * 100))}%;${color ? `background:${color}` : ''}" class="${over ? 'over' : pct >= 0.9 ? 'hot' : ''}"></i></div>`;

export function ring(pct, { size = 64, label = '', color = 'var(--c3)' } = {}) {
  const r = size / 2 - 6, c = 2 * Math.PI * r, p = Math.min(1, Math.max(0, pct));
  return html`<svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" class="ring-svg" role="img" aria-label="${Math.round(pct * 100)}%"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" class="ring-bg" stroke-width="7"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="7" stroke-linecap="round" stroke-dasharray="${(c * p).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${size / 2} ${size / 2})"/>
    <text x="${size / 2}" y="${size / 2 + 4}" text-anchor="middle" class="ring-t">${label || Math.round(pct * 100) + '%'}</text></svg>`;
}

// days: [{date, value}] for one month; weekStart 0|1
export function heatmap(from, to, byDay, { weekStart = 1, act = 'pickDay' } = {}) {
  const first = parseYmd(from), lead = (first.getDay() - weekStart + 7) % 7, vals = Object.values(byDay).filter(v => v > 0).sort((a, b) => a - b);
  const q = f => vals.length ? vals[Math.min(vals.length - 1, Math.floor(f * vals.length))] : 1;
  const th = [q(0.2), q(0.4), q(0.6), q(0.8)];
  const lvl = v => v <= 0 ? 0 : v <= th[0] ? 1 : v <= th[1] ? 2 : v <= th[2] ? 3 : v <= th[3] ? 4 : 5;
  const cells = []; for (let i = 0; i < lead; i++) cells.push(html`<span class="hm-c blank"></span>`);
  const days = Math.round((parseYmd(to) - first) / 864e5) + 1;
  for (let d = 0; d < days; d++) {
    const dt = new Date(first); dt.setDate(first.getDate() + d); const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`, v = byDay[key] || 0;
    cells.push(html`<button class="hm-c l${lvl(v)}" data-act="${act}" data-id="${key}" aria-label="${fmtDate(key)} ${money(v)}" title="${fmtDate(key)}: ${money(v)}">${dt.getDate()}</button>`);
  }
  const wd = Array.from({ length: 7 }, (_, i) => { const d = new Date(2024, 0, 7 + ((i + weekStart) % 7)); return d.toLocaleDateString(document.documentElement.lang === 'th' ? 'th-TH' : 'en-GB', { weekday: 'narrow' }); });
  return html`<div class="heat"><div class="hm-h">${wd.map(w => html`<span>${w}</span>`)}</div><div class="hm-g">${cells}</div></div>
    <div class="legend hm-leg"><span>${t('less')}</span>${[1, 2, 3, 4, 5].map(l => html`<i class="hm-c l${l} sm"></i>`)}<span>${t('more')}</span></div>`;
}

// two bars per row: current vs previous
export function compareBars(rows, { act = 'pickCat' } = {}) {
  const max = Math.max(...rows.flatMap(r => [r.cur, r.prev]), 1);
  return html`<div class="cmp">${rows.map(r => html`<button class="cmp-r" data-act="${act}" data-id="${r.id}"><div class="cmp-l"><span>${r.icon} ${r.label}</span><b>${money(r.cur)}</b></div>
    <div class="cmp-b"><i style="width:${r.cur / max * 100}%;background:${r.color}"></i></div><div class="cmp-b prev"><i style="width:${r.prev / max * 100}%"></i></div></button>`)}
    <div class="legend"><span><i class="sw cur"></i>${t('this_period')}</span><span><i class="sw prev"></i>${t('prev_period')}</span></div></div>`;
}
export { esc, raw };
