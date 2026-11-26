// Thai/English quick-add parser: free text -> draft records. Deterministic; never invents amounts.
import { addDays, ymd, parseYmd, pad, nowTime, norm, toSatang, dow } from './core-util.js';
import { groupOf, catById } from './core-engine.js';

const TH = '๐๑๒๓๔๕๖๗๘๙';
export const normDigits = s => s.replace(/[๐-๙]/g, c => TH.indexOf(c));
const MULT = { k: 1e3, K: 1e3, ร้อย: 1e2, พัน: 1e3, หมื่น: 1e4, แสน: 1e5, ล้าน: 1e6 };
const NUM = /(?<![\d.,:\/\-])(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?(?![\d])(?:\s*(?:(k|K)(?![A-Za-z])|(ร้อย|พัน|หมื่น|แสน|ล้าน)(?=บาท|[^ก-๛]|$)))?/g;
const NOT_MONEY_AFTER = /^\s*(?:หลุม|holes?\b|hole\b|km\b|กม\.?|กิโล|ลิตร|liters?\b|litres?\b|l\b|ชม\.?|ชั่วโมง|hours?\b|hrs?\b|นาที|mins?\b|minutes?\b|โมง|นาฬิกา|น\.|ทุ่ม|kcal|แคล|กก\.?|kg\b|กรัม|g\b|ครั้ง|รอบ|คน|ท่าน|ชิ้น|อัน|ใบ|แก้ว|ถุง|ตัว|%|เปอร์เซ็นต์|percent|วัน(?!นี้|จันทร์|อังคาร|พุธ|พฤหัส|ศุกร์|เสาร์|อาทิตย์)|เดือน(?!นี้)|ปี(?!นี้)|am\b|pm\b|a\.m|p\.m|เมตร|นิ้ว|:|\/|-\d|(?:ม\.ค|ก\.พ|มี\.ค|เม\.ย|พ\.ค|มิ\.ย|ก\.ค|ส\.ค|ก\.ย|ต\.ค|พ\.ย|ธ\.ค|มกราคม|กุมภาพันธ์|มีนาคม|เมษายน|พฤษภาคม|มิถุนายน|กรกฎาคม|สิงหาคม|กันยายน|ตุลาคม|พฤศจิกายน|ธันวาคม|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)|x\d)/i;
const NOT_MONEY_BEFORE = /(?:ตี|บ่าย|เวลา|ที่|เลข|no\.?|#|x|×|ปี|เมื่อ|อีก)\s*$/i;
const CUR_AFTER = /^\s*(?:บาท|baht|bath|thb|฿|บ\.?(?![ก-๛]))/i;
const MONTHS_TH = ['ม.ค', 'ก.พ', 'มี.ค', 'เม.ย', 'พ.ค', 'มิ.ย', 'ก.ค', 'ส.ค', 'ก.ย', 'ต.ค', 'พ.ย', 'ธ.ค'];
const MONTHS_THF = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
const MONTHS_EN = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const DAYS_TH = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัส', 'ศุกร์', 'เสาร์'];
const DAYS_EN = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

// ---- dates & times ----
export function extractDate(text, today) {
  let t = text, date = null;
  const rel = [[/เมื่อวานซืน|day before yesterday/i, -2], [/เมื่อวาน(?:นี้)?|เมื่อคืน|yesterday|last night/i, -1], [/วันนี้|เช้านี้|เย็นนี้|คืนนี้|เมื่อกี้|today|tonight|this (?:morning|evening)/i, 0], [/พรุ่งนี้|tomorrow/i, 1], [/มะรืน(?:นี้)?|day after tomorrow/i, 2]];
  for (const [re, n] of rel) { const m = t.match(re); if (m) { date = addDays(today, n); t = t.replace(m[0], ' '); break; } }
  if (!date) {
    let m = t.match(/(?<![\d])(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?![\d])/);
    if (m) { let y = +today.slice(0, 4); if (m[3]) { y = +m[3]; if (y < 100) y += 2000; if (y > 2400) y -= 543; } date = `${y}-${pad(+m[2])}-${pad(+m[1])}`; t = t.replace(m[0], ' '); }
  }
  if (!date) {
    const names = [...MONTHS_THF, ...MONTHS_TH, ...MONTHS_EN].join('|').replace(/\./g, '\\.');
    const m = t.match(new RegExp(`(\\d{1,2})\\s*(${names})\\.?(?:\\s*(\\d{4}))?`, 'i'));
    if (m) {
      const k = m[2].toLowerCase(); let mi = MONTHS_THF.indexOf(m[2]); if (mi < 0) mi = MONTHS_TH.indexOf(m[2]); if (mi < 0) mi = MONTHS_EN.indexOf(k.slice(0, 3));
      let y = m[3] ? +m[3] : +today.slice(0, 4); if (y > 2400) y -= 543;
      date = `${y}-${pad(mi + 1)}-${pad(+m[1])}`; t = t.replace(m[0], ' ');
    }
  }
  if (!date) {
    const m = t.match(new RegExp(`วัน(${DAYS_TH.join('|')})(?:ที่แล้ว|ก่อน)?|(?:last\\s+)(${DAYS_EN.join('|')})[a-z]*`, 'i'));
    if (m && /แล้ว|ก่อน|last/i.test(m[0])) {
      const idx = m[1] ? DAYS_TH.indexOf(m[1]) : DAYS_EN.indexOf(m[2].toLowerCase().slice(0, 3));
      let back = (dow(today) - idx + 7) % 7; if (back === 0) back = 7; date = addDays(today, -back); t = t.replace(m[0], ' ');
    }
  }
  return { date, rest: t };
}
export function extractTime(text) {
  let t = text, time = null, m;
  if ((m = t.match(/(?<![\d])([01]?\d|2[0-3])[:.]([0-5]\d)\s*(?:น\.?|am|pm)?/i))) { let h = +m[1]; if (/pm/i.test(m[0]) && h < 12) h += 12; time = `${pad(h)}:${m[2]}`; t = t.replace(m[0], ' '); }
  else if ((m = t.match(/บ่าย\s*(\d{1,2})?\s*โมง?/)) ) { const h = m[1] ? +m[1] : 1; time = `${pad(h < 12 ? h + 12 : h)}:00`; t = t.replace(m[0], ' '); }
  else if ((m = t.match(/(\d{1,2})\s*โมง\s*(เช้า|เย็น|ครึ่ง)?/))) { let h = +m[1]; if (m[2] === 'เย็น' && h < 12) h += 12; if (h <= 6 && !m[2]) h += 12 - (h === 12 ? 12 : 0); time = `${pad(h % 24)}:${m[2] === 'ครึ่ง' ? '30' : '00'}`; t = t.replace(m[0], ' '); }
  else if ((m = t.match(/(\d{1,2})\s*ทุ่ม/))) { time = `${pad(18 + +m[1])}:00`; t = t.replace(m[0], ' '); }
  else if ((m = t.match(/ตี\s*(\d{1,2})/))) { time = `${pad(+m[1])}:00`; t = t.replace(m[0], ' '); }
  else if ((m = t.match(/(?<![\d])(\d{1,2})\s*(am|pm)\b/i))) { let h = +m[1] % 12; if (/pm/i.test(m[2])) h += 12; time = `${pad(h)}:00`; t = t.replace(m[0], ' '); }
  else if ((m = t.match(/เที่ยง|noon/i))) { time = '12:00'; t = t.replace(m[0], ' '); }
  return { time, rest: t };
}

// ---- amounts ----
export function findAmounts(text) {
  const out = []; NUM.lastIndex = 0; let m;
  while ((m = NUM.exec(text))) {
    const after = text.slice(m.index + m[0].length), before = text.slice(0, m.index);
    if (NOT_MONEY_AFTER.test(after) || NOT_MONEY_BEFORE.test(before)) continue;
    let v = parseFloat(m[1].replace(/,/g, '') + (m[2] ? '.' + m[2] : ''));
    const unit = m[3] || m[4]; if (unit) v *= MULT[unit];
    const cur = CUR_AFTER.exec(after), pre = /(?:฿|thb)\s*$/i.test(before);
    out.push({ start: m.index, end: m.index + m[0].length + (cur ? cur[0].length : 0), amount: toSatang(v), strong: !!(cur || pre) });
  }
  return out;
}

// ---- classification ----
const INCOME_KW = ['เงินเดือน', 'โบนัส', 'ได้เงิน', 'ได้รับเงิน', 'ได้รับ', 'รับเงิน', 'รายได้', 'ค่าจ้าง', 'ขายได้', 'ยอดขาย', 'ปันผล', 'ดอกเบี้ย', 'คืนเงิน', 'เงินคืน', 'salary', 'income', 'paycheck', 'got paid', 'bonus', 'revenue', 'sold', 'dividend', 'refund', 'cashback', 'earned', 'received'];
const TRANSFER_KW = /โอน(?:เงิน)?(?:เข้า|ไป|ให้)|ย้ายเงิน|ฝากเงิน|ฝาก|ถอนเงิน|ถอน|ชำระบัตร|จ่ายบัตร|จ่ายหนี้บัตร|transfer|withdraw|deposit|pay (?:off )?(?:the )?credit card|move money/i;
const PLAN_KW = /ประชุม|นัด|พบ(?:หมอ|อาจารย์)|สอบ|คลาส|เข้าเรียน|ส่งงาน|ส่งรายงาน|เตือน|ต้องทำ|meeting|appointment|exam|class|deadline|due|remind|todo|to-do|task|call|lecture/i;
const LEAD_VERB = /^(?:ไป|กิน|ดื่ม|ซื้อ|จ่ายค่า|จ่าย|สั่ง|ได้|ต้องการ|spent(?: on)?|paid(?: for)?|bought|had|got|ordered|for|on|at)\s*/i;
const FILLER = /(?:แล้วก็|แล้ว|จากนั้น|หลังจากนั้น|และ|กับ|ผม|ฉัน|หนู|เรา|then|and|also|,|;|\+|&)/gi;
export const kwMatch = (desc, kw) => {
  const k = kw.toLowerCase();
  if (/^[a-z0-9 .\-]+$/.test(k)) return new RegExp(`(?<![a-z0-9])${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z0-9])`).test(desc);
  return desc.includes(k);
};
export function matchCategory(state, desc, kind = 'expense', learned = {}) {
  const d = norm(desc); if (!d) return null;
  if (learned[d]) return catById(state, learned[d]) ? { id: learned[d], score: 99 } : null;
  let best = null;
  for (const c of state.categories) {
    if (c.kind !== kind) continue;
    for (const kw of c.keywords || []) {
      if (!kw || !kwMatch(d, kw)) continue;
      const score = kw.length + (c.parentId ? 2 : 0);
      if (!best || score > best.score) best = { id: c.id, score };
    }
  }
  return best;
}
function matchAccount(state, desc, settings) {
  const d = norm(desc), accts = state.accounts.filter(a => !a.archived);
  const byName = accts.find(a => a.name && d.includes(norm(a.name)) && norm(a.name).length >= 2);
  if (byName) return byName;
  const typeKw = { credit: ['บัตรเครดิต', 'เครดิต', 'credit card', 'credit', 'visa', 'mastercard'], cash: ['เงินสด', 'cash'], wallet: ['truemoney', 'ทรูมันนี่', 'wallet', 'shopeepay', 'rabbit'], bank: ['โอน', 'สแกน', 'พร้อมเพย์', 'promptpay', 'qr', 'transfer'], savings: ['ออมทรัพย์', 'savings'] };
  for (const [type, kws] of Object.entries(typeKw)) if (kws.some(k => kwMatch(d, k))) { const a = accts.find(x => x.type === type); if (a) return a; }
  return null;
}
export function defaultAccount(state, settings) {
  return state.accounts.find(a => a.id === settings.defaultAccountId && !a.archived) || state.accounts.find(a => a.type === 'cash' && !a.archived) || state.accounts.find(a => !a.archived) || null;
}
const cleanDesc = s => {
  let t = s.replace(/฿/g, ' ').replace(FILLER, ' ').replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 3; i++) { const n = t.replace(LEAD_VERB, '').trim(); if (n === t) break; t = n; }
  return t.replace(/^[\s,.\-–:]+|[\s,.\-–:]+$/g, '');
};
const ACT_BY_CAT = { golf: 'golf', fitness_gym: 'workout', fitness_trainer: 'workout', food_breakfast: 'meal', food_lunch: 'meal', food_dinner: 'meal', food_restaurants: 'meal' };

// Main entry. ctx: { state, settings, now: Date }
export function parseQuick(rawText, ctx) {
  const { state, settings = {}, now = new Date() } = ctx, today = ymd(now);
  const text = normDigits(String(rawText || '')).replace(/\s+/g, ' ').trim();
  const res = { text, items: [], warnings: [] };
  if (!text) return res;
  const amts = findAmounts(text);
  const dflt = defaultAccount(state, settings);
  const learned = settings.learned || {};
  const holes = (text.match(/(\d{1,2})\s*(?:หลุม|holes?)/i) || [])[1];

  const makeMoney = (leftRaw, a) => {
    let d1 = extractDate(leftRaw, today), t1 = extractTime(d1.rest);
    const desc = cleanDesc(t1.rest);
    const lower = norm(desc + ' ' + leftRaw);
    let kind = INCOME_KW.some(k => kwMatch(lower, k)) ? 'income' : 'expense';
    let acct = matchAccount(state, lower, settings), toAcct = null, flags = [];
    if (TRANSFER_KW.test(lower)) {
      const named = state.accounts.filter(x => !x.archived && norm(x.name).length >= 2 && lower.includes(norm(x.name)));
      const card = /ชำระบัตร|จ่ายบัตร|จ่ายหนี้บัตร|credit card/i.test(lower) ? state.accounts.find(x => x.type === 'credit' && !x.archived) : null;
      const wd = /ถอน|withdraw/i.test(lower), dep = /ฝาก|deposit/i.test(lower);
      if (card) { kind = 'transfer'; toAcct = card; acct = named.find(x => x.id !== card.id) || state.accounts.find(x => x.type === 'bank' && !x.archived) || dflt; }
      else if (wd) { kind = 'transfer'; toAcct = state.accounts.find(x => x.type === 'cash'); acct = named[0] || state.accounts.find(x => x.type === 'bank' && !x.archived); }
      else if (dep) { kind = 'transfer'; acct = state.accounts.find(x => x.type === 'cash'); toAcct = named[0] || state.accounts.find(x => x.type === 'bank' && !x.archived); }
      else if (named.length >= 2) { kind = 'transfer'; acct = named[0]; toAcct = named[1]; }
      else if (named.length === 1 && /เข้า|ไป|to|into/i.test(lower)) { kind = 'transfer'; toAcct = named[0]; acct = dflt?.id === named[0].id ? state.accounts.find(x => x.id !== named[0].id && !x.archived) : dflt; }
      if (kind === 'transfer' && (!acct || !toAcct || acct.id === toAcct.id)) { flags.push('needsAccounts'); }
    }
    let cat = null;
    if (kind !== 'transfer') {
      const m = matchCategory(state, desc || lower, kind, learned) || matchCategory(state, lower, kind, learned);
      cat = m ? catById(state, m.id) : null;
      if (!cat && kind === 'expense') { const g = state.categories.find(c => c.kind === 'expense' && !c.parentId && c.keywords?.some(k => kwMatch(lower, k))); cat = g || catById(state, 'other'); if (!g) flags.push('uncategorized'); }
      if (!cat && kind === 'income') cat = catById(state, 'income_incother');
      // plain "golf"/"กอล์ฟ" etc. with no sub-keyword: default to the first sub of that group
      if (cat && !cat.parentId && cat.id === 'golf') cat = catById(state, 'golf_greenfee');
    }
    acct = acct || dflt;
    const isBiz = /ธุรกิจ|business|ร้านค้า|บริษัท/i.test(lower);
    const scope = cat?.scope === 'business' || acct?.scope === 'business' || isBiz ? 'business' : 'personal';
    if (!acct) flags.push('needsAccounts');
    const date = d1.date || today;
    const time = t1.time || (date === today ? nowTime(now) : '12:00');
    const g = cat ? groupOf(state, cat.id) : null;
    const actType = cat ? (ACT_BY_CAT[cat.id] || (g?.id === 'golf' ? 'golf' : null)) : null;
    const item = {
      type: 'money', kind, amount: a ? a.amount : null, date, time, note: desc || '', categoryId: cat?.id || null, accountId: acct?.id || null, toAccountId: toAcct?.id || null,
      scope, flags, dateExplicit: !!d1.date, confidence: a ? (a.strong ? 0.95 : 0.8) * (flags.includes('uncategorized') ? 0.7 : 1) : 0.3, raw: leftRaw.trim(),
      activity: actType ? { type: actType, title: '', metrics: holes && actType === 'golf' ? { holes: +holes } : {}, on: actType === 'golf' || actType === 'workout' } : null,
    };
    if (!a) item.flags.push('needsAmount');
    if (a && a.amount > 100000000) item.flags.push('hugeAmount');
    if (g && !item.note) item.note = '';
    return item;
  };

  // ---- build money items from amount anchors ----
  let boundary = 0, carryDate = null; const pendingDateless = [];
  for (let i = 0; i < amts.length; i++) {
    const a = amts[i], nextStart = i + 1 < amts.length ? amts[i + 1].start : text.length;
    let left = text.slice(boundary, a.start);
    const leftClean = cleanDesc(extractTime(extractDate(left, today).rest).rest);
    if (!leftClean && !/^\s*$/.test(text.slice(a.end, nextStart))) {
      // amount-first style: "150 coffee 2000 fuel" -> description follows the amount
      left = text.slice(a.end, nextStart) + ' ' + left; boundary = nextStart;
    } else boundary = a.end;
    if (a.amount === 0) { res.warnings.push({ key: 'zeroAmount' }); continue; }
    const it = makeMoney(left, a);
    if (it.dateExplicit) carryDate = it.date; else if (carryDate) { it.date = carryDate; it.time = it.time && it.date !== today ? '12:00' : it.time; }
    else pendingDateless.push(it);
    res.items.push(it);
  }
  // trailing text after the last amount
  const tail = text.slice(boundary).trim();
  if (tail) {
    const dd = extractDate(tail, today), tt = extractTime(dd.rest), rest = cleanDesc(tt.rest);
    if (dd.date && !rest) { for (const it of res.items) if (!it.dateExplicit) { it.date = dd.date; if (dd.date !== today) it.time = '12:00'; } }
    else if (rest) {
      const m = matchCategory(state, rest, 'expense', learned);
      if (m && amts.length) res.items.push(makeMoney(tail, null));
      else if (res.items.length) {
        const last = res.items[res.items.length - 1], ac = matchAccount(state, norm(tail), settings);
        if (ac) { last.accountId = ac.id; if (ac.scope === 'business') last.scope = 'business'; }
        else last.note = (last.note ? last.note + ' ' : '') + rest;
      }
    }
  }
  if (res.items.length) { res.intent = 'record'; return res; }
  if (amts.length) { res.intent = 'none'; return res; } // only zero amounts: never record a zero

  // ---- no amount: plan item, or an expense that still needs an amount ----
  const dd = extractDate(text, today), tt = extractTime(dd.rest), title = cleanDesc(tt.rest).replace(/^(?:todo|task|เตือน|remind(?: me)?(?: to)?)[:\s]*/i, '');
  const catHit = matchCategory(state, title, 'expense', learned);
  if (!PLAN_KW.test(text) && !dd.date && !tt.time && catHit) { res.items.push(makeMoney(text, null)); res.intent = 'record'; return res; }
  if (title) {
    const isEvent = !!tt.time || /ประชุม|นัด|meeting|appointment|exam|สอบ|คลาส|class|lecture/i.test(text);
    res.items.push({ type: 'plan', planType: isEvent ? 'event' : 'task', title, date: dd.date || today, start: tt.time || null, end: null, allDay: !tt.time, flags: [], confidence: 0.7, raw: text });
    res.intent = 'record'; return res;
  }
  res.intent = 'none'; return res;
}

// ---- natural-language questions answered from the ledger (never from guesses) ----
import { periodRange, previousRange, summarize, catIdsWithChildren, filterTx } from './core-engine.js';
export function parseQuestion(rawText, ctx) {
  const { state, settings = {}, now = new Date() } = ctx, today = ymd(now), t = norm(normDigits(rawText));
  if (!/\?|เท่าไหร่|เท่าไร|กี่บาท|กี่เปอร์เซ็นต์|กี่%|ไหม|หรือเปล่า|how much|how many|what.?s|what is|total|percent/i.test(t)) return null;
  const ws = settings.weekStart ?? 1;
  const P = [[/เมื่อวาน|yesterday/, 'yesterday'], [/วันนี้|today/, 'today'], [/สัปดาห์ที่แล้ว|อาทิตย์ที่แล้ว|last week/, 'lastWeek'], [/สัปดาห์นี้|อาทิตย์นี้|this week/, 'week'], [/เดือนที่แล้ว|last month/, 'lastMonth'], [/เดือนนี้|this month/, 'month'], [/ปีที่แล้ว|last year/, 'lastYear'], [/ปีนี้|this year/, 'year'], [/ไตรมาส|quarter/, 'quarter']];
  const per = (P.find(([re]) => re.test(t)) || [null, 'month'])[1];
  const range = periodRange(per, today, { weekStart: ws });
  const SYN = [[/ค่ารถ|รถยนต์|car cost|car expense|vehicle/, 'car'], [/ค่าอาหาร|อาหาร|food|dining/, 'food'], [/กอล์ฟ|golf/, 'golf'], [/ฟิตเนส|ยิม|gym|fitness/, 'fitness'], [/มหาลัย|มหาวิทยาลัย|university|tuition/, 'university'], [/ธุรกิจ|business/, 'business'], [/ช้อป|shopping|lifestyle|ไลฟ์สไตล์/, 'lifestyle']];
  let cat = (SYN.find(([re]) => re.test(t)) || [])[1] || null;
  if (!cat) { const m = matchCategory(state, t, 'expense'); cat = m ? m.id : null; }
  const income = /รายได้|รายรับ|income|earn|revenue|salary/.test(t) && !/รายจ่าย/.test(t);
  const kinds = [income ? 'income' : 'expense'];
  const f = { from: range.from, to: range.to, scope: 'all', categoryIds: cat ? [cat] : null, kinds };
  const total = filterTx(state, f).reduce((s, x) => s + x.amount, 0), n = filterTx(state, f).length;
  const wantsPct = /เปอร์เซ็นต์|%|percent|เพิ่มขึ้น|ลดลง|increase|change/.test(t);
  const wantsAvg = /ละ|ต่อเดือน|per month|monthly|average|avg|เฉลี่ย/.test(t);
  const out = { period: per, range, categoryId: cat, income, total, n, filter: f };
  if (wantsPct) { const pr = previousRange(range), prev = filterTx(state, { ...f, from: pr.from, to: pr.to }).reduce((s, x) => s + x.amount, 0); out.change = { prev, pct: prev > 0 ? (total - prev) / prev : null }; }
  if (wantsAvg) { const yr = periodRange(/ปีที่แล้ว|last year/.test(t) ? 'lastYear' : 'year', today); const tot = filterTx(state, { ...f, from: yr.from, to: yr.to }).reduce((s, x) => s + x.amount, 0); const months = Math.max(1, (new Date(Math.min(parseYmd(yr.to), parseYmd(today))) - parseYmd(yr.from)) / 86400000 / 30.4375); out.avgMonthly = n ? Math.round(tot / months) : null; out.avgBasis = yr; }
  return out;
}
