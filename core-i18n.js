// Language, number & date formatting. All amounts are integer satang.
import { STRINGS } from './core-strings.js';
import { parseYmd } from './core-util.js';
let lang = 'th', buddhist = true, hide = false;
export const setLang = (l, b) => { lang = l; buddhist = b; };
export const setHide = h => { hide = h; };
export const getLang = () => lang;
export const isHidden = () => hide;
export function t(key, p) {
  const e = STRINGS[key]; let s = e ? (e[lang === 'th' ? 1 : 0] ?? e[0]) : key;
  if (p) s = s.replace(/\{(\w+)\}/g, (_, k) => (p[k] ?? ''));
  return s;
}
const nf0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }), nf2 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export function money(satang, o = {}) {
  if (satang == null) return '—';
  if (hide && !o.force) return '฿ ••••';
  const neg = satang < 0, v = o.round ? Math.round(Math.abs(satang) / 100) * 100 : Math.abs(satang);
  let body;
  if (o.compact && v >= 100000) { const b = v / 100; body = b >= 1e6 ? (b / 1e6).toFixed(b >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M' : (b / 1e3).toFixed(b >= 1e4 ? 0 : 1).replace(/\.0$/, '') + 'K'; }
  else body = v % 100 === 0 ? nf0.format(v / 100) : nf2.format(v / 100);
  return (neg ? '−' : (o.sign && v > 0 ? '+' : '')) + '฿' + body;
}
export const num = n => nf0.format(n);
export const pct = (x, d = 0) => x == null ? '—' : (x * 100).toFixed(d).replace(/\.0+$/, '') + '%';
const loc = () => lang === 'th' ? (buddhist ? 'th-TH-u-ca-buddhist' : 'th-TH-u-ca-gregory') : 'en-GB';
const cache = {};
const dtf = o => { const k = loc() + JSON.stringify(o); return cache[k] ||= new Intl.DateTimeFormat(loc(), o); };
export const fmtDate = (s, o = { day: 'numeric', month: 'short' }) => s ? dtf(o).format(parseYmd(s)) : '';
export const fmtDateLong = s => fmtDate(s, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
export const fmtMonth = (s, withYear = true) => fmtDate(s, withYear ? { month: 'long', year: 'numeric' } : { month: 'long' });
export const fmtMonthShort = s => fmtDate(s, { month: 'short' });
export const fmtWeekday = (s, w = 'short') => fmtDate(s, { weekday: w });
export const yearLabel = y => (lang === 'th' && buddhist ? y + 543 : y);
export const catName = c => c ? (c.name[lang] || c.name.en) : '';
export const dateRangeLabel = (a, b) => a === b ? fmtDate(a, { day: 'numeric', month: 'short', year: 'numeric' }) : `${fmtDate(a)} – ${fmtDate(b, { day: 'numeric', month: 'short', year: 'numeric' })}`;
