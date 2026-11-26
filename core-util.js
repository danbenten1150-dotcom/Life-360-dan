// Date/number helpers. Dates are local 'YYYY-MM-DD' strings; money is integer satang (1 THB = 100 satang).
export const pad = n => String(n).padStart(2, '0');
export const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12, 0, 0); };
export const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
export const daysInMonth = (y, m0) => new Date(y, m0 + 1, 0).getDate();
export const addMonths = (s, n) => {
  const d = parseYmd(s), day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n);
  d.setDate(Math.min(day, daysInMonth(d.getFullYear(), d.getMonth()))); return ymd(d);
};
export const daysBetween = (a, b) => Math.round((parseYmd(b) - parseYmd(a)) / 86400000);
export const dow = s => parseYmd(s).getDay();
export const startOfWeek = (s, ws = 1) => addDays(s, -((dow(s) - ws + 7) % 7));
export const monthStart = s => s.slice(0, 8) + '01';
export const monthEnd = s => { const [y, m] = s.split('-').map(Number); return `${y}-${pad(m)}-${pad(daysInMonth(y, m - 1))}`; };
export const nowTime = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const todayStr = (d = new Date()) => ymd(d);
export const uid = () => (globalThis.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
export const toSatang = x => Math.round(Number(x) * 100);
export const sum = a => a.reduce((s, x) => s + x, 0);
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const norm = s => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
export const eachDay = (from, to) => { const out = []; for (let d = from; d <= to; d = addDays(d, 1)) out.push(d); return out; };
export const monthKey = s => s.slice(0, 7);
export const quarterStart = s => { const [y, m] = s.split('-').map(Number); return `${y}-${pad(Math.floor((m - 1) / 3) * 3 + 1)}-01`; };
