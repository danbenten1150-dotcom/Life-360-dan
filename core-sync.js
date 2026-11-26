// Device-to-device sync through the user's own Supabase project (plain REST, no SDK).
// Local-first: the app keeps working offline from IndexedDB; changes queue here and are pushed when online.
// A "space" is a long random secret shared by the user's devices; row-level security only returns rows whose
// space equals the x-life360-space header, so nobody without the code can read or write them.
import { COLS } from './core-store.js';

const CFG = 'life360.sync', QUEUE = 'life360.syncq';
const ls = { get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { } } };

export const SETUP_SQL = `create table if not exists public.life360 (
  space text not null,
  col text not null,
  id text not null,
  data jsonb,
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (space, col, id)
);
create index if not exists life360_space_updated on public.life360 (space, updated_at);
create or replace function public.life360_touch() returns trigger language plpgsql as $$
begin new.updated_at = clock_timestamp(); return new; end $$;
drop trigger if exists life360_touch on public.life360;
create trigger life360_touch before insert or update on public.life360 for each row execute function public.life360_touch();
alter table public.life360 enable row level security;
drop policy if exists life360_space on public.life360;
create policy life360_space on public.life360 for all to anon
  using (length(space) >= 32 and space = current_setting('request.headers', true)::json->>'x-life360-space')
  with check (length(space) >= 32 and space = current_setting('request.headers', true)::json->>'x-life360-space');
grant select, insert, update on public.life360 to anon;`;

const b64u = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const newSpace = () => b64u(crypto.getRandomValues(new Uint8Array(24)));
export const makeCode = c => 'L360-' + b64u(new TextEncoder().encode(JSON.stringify({ u: c.url, k: c.key, s: c.space })));
export function readCode(text) {
  const m = String(text || '').trim().match(/L360-([A-Za-z0-9_-]+)/); if (!m) return null;
  try {
    const j = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), ch => ch.charCodeAt(0))));
    return j.u && j.k && j.s ? { url: j.u, key: j.k, space: j.s } : null;
  } catch { return null; }
}
// New-style keys (sb_publishable_…) go in `apikey` only; legacy anon JWTs also go in Authorization.
const authHeaders = key => key.startsWith('sb_') ? { apikey: key } : { apikey: key, Authorization: 'Bearer ' + key };
export const cleanUrl = u => String(u || '').trim().replace(/\/+$/, '').replace(/\/rest\/v1$/, '');

export class Sync {
  constructor(store) {
    this.store = store; this.cfg = ls.get(CFG); this.queue = new Map(Object.entries(ls.get(QUEUE) || {}));
    this.state = 'off'; this.lastSync = this.cfg?.lastSync || null; this.error = null; this.onState = () => { }; this.timer = null; this.busy = null;
    store.onChange = (col, recs, delIds) => this.enqueue(col, recs, delIds);
    if (this.cfg) this.state = 'idle';
  }
  get on() { return !!this.cfg; }
  set(st, err) { this.state = st; this.error = err || null; this.onState(st); }
  headers(extra = {}) { return { ...authHeaders(this.cfg.key), 'x-life360-space': this.cfg.space, 'Content-Type': 'application/json', ...extra }; }
  saveQueue() { ls.set(QUEUE, Object.fromEntries(this.queue)); }
  enqueue(col, recs, delIds) {
    if (!this.cfg) return;
    for (const r of recs || []) this.queue.set(col + '/' + r.id, { col, id: r.id, data: r, deleted: false });
    for (const id of delIds || []) this.queue.set(col + '/' + id, { col, id, data: null, deleted: true });
    this.saveQueue(); clearTimeout(this.timer); this.timer = setTimeout(() => this.run(), 1200);
  }
  async req(path, opts = {}) {
    const r = await fetch(this.cfg.url + '/rest/v1/' + path, { ...opts, headers: this.headers(opts.headers) });
    if (!r.ok) { let msg = r.status + ''; try { const j = await r.json(); msg += ' ' + (j.message || j.msg || j.hint || ''); } catch { } const e = new Error(msg.trim()); e.status = r.status; throw e; }
    return r.status === 204 ? null : r.json().catch(() => null);
  }
  async push() {
    while (this.queue.size) {
      const batch = [...this.queue.values()].slice(0, 300);
      const rows = batch.map(x => ({ space: this.cfg.space, col: x.col, id: x.id, data: x.data, deleted: x.deleted }));
      await this.req('life360?on_conflict=space,col,id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(rows) });
      for (const x of batch) { const k = x.col + '/' + x.id; if (this.queue.get(k) === x) this.queue.delete(k); }
      this.saveQueue();
    }
  }
  async pull() {
    let cursor = this.cfg.cursor || '1970-01-01T00:00:00Z', got = 0;
    for (; ;) {
      // small overlap so rows committed with an equal timestamp are never skipped; re-applying is harmless
      const since = new Date(new Date(cursor).getTime() - 3000).toISOString();
      const rows = await this.req(`life360?select=col,id,data,deleted,updated_at&updated_at=gt.${encodeURIComponent(since)}&order=updated_at.asc&limit=1000`);
      const fresh = (rows || []).filter(r => !this.queue.has(r.col + '/' + r.id)); // our own unsent edit wins
      const by = {};
      for (const r of fresh) {
        if (!COLS.includes(r.col)) continue;
        const b = by[r.col] ||= { put: [], del: [] };
        if (r.deleted) b.del.push(r.id);
        else if (r.data) { const cur = r.col === 'settings' ? this.store.state.settings : this.store.state[r.col].find(x => x.id === r.id); if (!cur || JSON.stringify(cur) !== JSON.stringify(r.data)) b.put.push(r.data); }
      }
      for (const [col, b] of Object.entries(by)) { if (b.put.length || b.del.length) { await this.store.applyRemote(col, b.put, b.del); got += b.put.length + b.del.length; } }
      if (rows?.length) cursor = rows[rows.length - 1].updated_at;
      if (!rows || rows.length < 1000) break;
    }
    this.cfg.cursor = cursor; ls.set(CFG, this.cfg);
    return got;
  }
  /** Push local changes, then pull everyone else's. Safe to call often; concurrent calls share one run. */
  run() {
    if (!this.cfg) return Promise.resolve(0);
    if (this.busy) return this.busy;
    if (globalThis.navigator && navigator.onLine === false) { this.set('offline'); return Promise.resolve(0); }
    this.set('syncing');
    this.busy = (async () => {
      try { await this.push(); const n = await this.pull(); this.lastSync = new Date().toISOString(); this.cfg.lastSync = this.lastSync; ls.set(CFG, this.cfg); this.set('idle'); return n; }
      catch (e) { this.set('error', e); return 0; }
      finally { this.busy = null; }
    })();
    return this.busy;
  }
  /** Check the project is reachable and the table exists before saving anything. */
  static async test(url, key) {
    const r = await fetch(cleanUrl(url) + '/rest/v1/life360?select=id&limit=1', { headers: { ...authHeaders(key.trim()), 'x-life360-space': newSpace() } });
    if (r.ok) return 'ok';
    return r.status === 404 ? 'no_table' : r.status === 401 ? 'bad_key' : 'error';
  }
  /** First device: create a new space and upload everything. */
  async start(url, key) {
    this.cfg = { url: cleanUrl(url), key: key.trim(), space: newSpace(), cursor: null }; ls.set(CFG, this.cfg);
    for (const col of COLS) this.enqueue(col, col === 'settings' ? [this.store.state.settings] : this.store.state[col], null);
    return this.run();
  }
  /** Another device: join an existing space. Empty device → take the cloud copy; otherwise merge both ways. */
  async join(code) {
    const c = readCode(code); if (!c) throw new Error('bad_code');
    const empty = !this.store.state.transactions.length && !this.store.state.plan.length && !this.store.state.activities.length;
    this.cfg = { ...c, cursor: null }; ls.set(CFG, this.cfg); this.queue.clear(); this.saveQueue();
    if (empty) {
      // drop the starter records this device made at onboarding (e.g. its own "Cash" account) so they don't duplicate the cloud copy
      for (const col of ['accounts', 'budgets', 'goals', 'recurring']) { const ids = this.store.state[col].map(x => x.id); if (ids.length) await this.store.applyRemote(col, [], ids); }
      await this.pull(); this.set('idle'); this.lastSync = new Date().toISOString(); return 'replaced'; }
    for (const col of COLS) if (col !== 'settings') this.enqueue(col, this.store.state[col], null);
    await this.run(); return 'merged';
  }
  stop() { clearTimeout(this.timer); this.cfg = null; this.queue.clear(); ls.set(CFG, null); ls.set(QUEUE, null); this.set('off'); }
  code() { return this.cfg ? makeCode(this.cfg) : ''; }
}
