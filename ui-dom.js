// Tiny UI toolkit: escaped html templates, event delegation, sheets, toasts.
class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = s => new Raw(String(s));
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fv = v => v instanceof Raw ? v.s : Array.isArray(v) ? v.map(fv).join('') : (v == null || v === false) ? '' : esc(v);
export const html = (s, ...v) => new Raw(s.reduce((o, x, i) => o + x + (i < v.length ? fv(v[i]) : ''), ''));
export const $ = (sel, el = document) => el.querySelector(sel);
export const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

const handlers = {};
export const act = (name, fn) => { handlers[name] = fn; };
export function bindEvents(root = document) {
  root.addEventListener('click', e => {
    const el = e.target.closest('[data-act]'); if (!el || el.disabled) return;
    const fn = handlers[el.dataset.act]; if (!fn) { console.warn('no handler', el.dataset.act); return; }
    if (el.tagName === 'A') e.preventDefault();
    fn(el, e);
  });
  for (const type of ['input', 'change']) root.addEventListener(type, e => {
    const el = e.target.closest(`[data-on-${type}]`); if (!el) return;
    const fn = handlers[el.dataset['on' + type[0].toUpperCase() + type.slice(1)]]; if (fn) fn(el, e);
  });
  root.addEventListener('keydown', e => {
    const el = e.target.closest('[data-enter]'); if (el && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); handlers[el.dataset.enter]?.(el, e); }
    if (e.key === 'Escape') closeTop();
  });
}

// ---- sheets ----
const stack = [];
export function openSheet(id, def) {
  closeSheet(id, true);
  const bd = document.createElement('div'); bd.className = 'backdrop'; bd.dataset.sheet = id;
  bd.innerHTML = '<div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div><div class="sheet-in"></div></div>';
  bd.addEventListener('mousedown', e => { if (e.target === bd && !def.sticky) closeSheet(id); });
  bd.addEventListener('touchstart', e => { if (e.target === bd && !def.sticky) closeSheet(id); }, { passive: true });
  $('#sheets').appendChild(bd);
  const s = { id, def, el: bd }; stack.push(s); paint(s);
  requestAnimationFrame(() => bd.classList.add('open'));
  document.body.classList.add('noscroll');
  return s;
}
function paint(s) { const inner = $('.sheet-in', s.el); inner.innerHTML = String(s.def.render()); s.def.mounted?.(inner, s); }
export function refreshSheet(id) { const s = stack.find(x => x.id === id); if (s) { const sc = $('.sheet-in', s.el).scrollTop; paint(s); $('.sheet-in', s.el).scrollTop = sc; } }
export function closeSheet(id, silent) {
  const i = stack.findIndex(x => x.id === id); if (i < 0) return;
  const [s] = stack.splice(i, 1); s.def.onClose?.();
  if (silent) s.el.remove(); else { s.el.classList.remove('open'); setTimeout(() => s.el.remove(), 220); }
  if (!stack.length) document.body.classList.remove('noscroll');
}
export const closeTop = () => { if (stack.length) closeSheet(stack[stack.length - 1].id); };
export const sheetEl = id => { const s = stack.find(x => x.id === id); return s ? $('.sheet-in', s.el) : null; };
export const hasSheet = id => stack.some(x => x.id === id);
// Read every [data-f] input inside a container into an object.
export function readForm(el) {
  const o = {};
  for (const i of $$('[data-f]', el)) {
    const k = i.dataset.f;
    if (i.type === 'checkbox') o[k] = i.checked; else if (i.type === 'radio') { if (i.checked) o[k] = i.value; } else o[k] = i.value;
  }
  return o;
}
let toastT;
export function toast(msg, o = {}) {
  const el = $('#toast'); clearTimeout(toastT);
  el.className = 'toast show ' + (o.level || ''); el.innerHTML = '';
  const s = document.createElement('span'); s.textContent = msg; el.appendChild(s);
  if (o.action) { const b = document.createElement('button'); b.textContent = o.action.label; b.onclick = () => { o.action.fn(); el.classList.remove('show'); }; el.appendChild(b); }
  toastT = setTimeout(() => el.classList.remove('show'), o.ms || 4200);
}
