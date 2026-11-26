// Persistence: IndexedDB (installed PWA) or the Claude artifact `db` capability (when hosted as an artifact). Same Store API either way.
import { DEFAULT_SETTINGS, defaultCategories, SCHEMA_VERSION } from './core-data.js';
export const COLS = ['settings', 'accounts', 'categories', 'transactions', 'recurring', 'budgets', 'goals', 'plan', 'activities'];
const SHARDED = new Set(['transactions', 'plan', 'activities']);

class MemAdapter {
  kind = 'memory'; data = {};
  async loadAll() { return this.data; }
  async put(col, recs) { const m = (this.data[col] ||= []); for (const r of recs) { const i = m.findIndex(x => x.id === r.id); if (i >= 0) m[i] = r; else m.push(r); } }
  async del(col, ids) { this.data[col] = (this.data[col] || []).filter(r => !ids.includes(r.id)); }
  async clear() { this.data = {}; }
}
class IdbAdapter {
  kind = 'indexeddb';
  constructor(name = 'life360') { this.name = name; }
  open() {
    return this._p ||= new Promise((res, rej) => {
      const rq = indexedDB.open(this.name, 1);
      rq.onupgradeneeded = () => { for (const c of COLS) if (!rq.result.objectStoreNames.contains(c)) rq.result.createObjectStore(c, { keyPath: 'id' }); };
      rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error);
    });
  }
  async tx(cols, mode, fn) {
    const db = await this.open();
    return new Promise((res, rej) => { const t = db.transaction(cols, mode); const out = fn(t); t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); });
  }
  async loadAll() {
    const db = await this.open(), out = {};
    await Promise.all(COLS.map(c => new Promise((res, rej) => { const r = db.transaction(c).objectStore(c).getAll(); r.onsuccess = () => { out[c] = r.result; res(); }; r.onerror = () => rej(r.error); })));
    return out;
  }
  put(col, recs) { return this.tx(col, 'readwrite', t => { const s = t.objectStore(col); recs.forEach(r => s.put(r)); }); }
  del(col, ids) { return this.tx(col, 'readwrite', t => { const s = t.objectStore(col); ids.forEach(i => s.delete(i)); }); }
  clear() { return this.tx(COLS, 'readwrite', t => COLS.forEach(c => t.objectStore(c).clear())); }
}
// Artifact hosting: one JSON doc per collection (or per collection+month for big ones) under the viewer's private subtree.
class ClaudeDbAdapter {
  kind = 'claude-db';
  constructor(db, uid) { this.base = db.collection('data/users/' + uid); this.shards = {}; this.where = {}; this.dirty = new Set(); this.chain = Promise.resolve(); this.timer = null; this.onStatus = () => {}; }
  key(col, rec) { return SHARDED.has(col) ? `${col}_${(rec.date || '0000-00').slice(0, 7)}` : col; }
  async loadAll() {
    const snap = await this.base.limit(1000).get(), out = {};
    for (const d of snap.docs) {
      const v = d.data(); if (!v || !v.col || !v.items) continue;
      this.shards[d.id] = { col: v.col, items: { ...v.items } };
      for (const [id, rec] of Object.entries(v.items)) { (out[v.col] ||= []).push(rec); this.where[v.col + '/' + id] = d.id; }
    }
    return out;
  }
  async put(col, recs) {
    for (const r of recs) {
      const k = this.key(col, r), old = this.where[col + '/' + r.id];
      if (old && old !== k && this.shards[old]) { delete this.shards[old].items[r.id]; this.dirty.add(old); }
      (this.shards[k] ||= { col, items: {} }).items[r.id] = r; this.where[col + '/' + r.id] = k; this.dirty.add(k);
    }
    this.schedule();
  }
  async del(col, ids) { for (const id of ids) { const k = this.where[col + '/' + id]; if (k && this.shards[k]) { delete this.shards[k].items[id]; this.dirty.add(k); delete this.where[col + '/' + id]; } } this.schedule(); }
  async clear() { for (const k of Object.keys(this.shards)) { this.shards[k].items = {}; this.dirty.add(k); } this.where = {}; this.schedule(); return this.flush(); }
  schedule() { clearTimeout(this.timer); this.onStatus('saving'); this.timer = setTimeout(() => this.flush(), 350); }
  flush() {
    clearTimeout(this.timer);
    this.chain = this.chain.then(async () => {
      const keys = [...this.dirty]; this.dirty.clear();
      try {
        for (const k of keys) {
          const sh = this.shards[k], doc = this.base.doc(k);
          const write = () => (!sh || !Object.keys(sh.items).length) ? doc.delete() : doc.set({ col: sh.col, items: sh.items });
          try { await write(); } catch (e) { if (e && e.code === 'unavailable') { await new Promise(r => setTimeout(r, 400 + Math.random() * 400)); await write(); } else throw e; }
        }
        this.onStatus('saved');
      } catch (e) { keys.forEach(k => this.dirty.add(k)); this.onStatus('error', e); }
    });
    return this.chain;
  }
}

export async function openAdapter(opts = {}) {
  // Artifact page: use the `db` capability when granted; otherwise IndexedDB; otherwise memory (and say so).
  if (opts.forceMemory) return new MemAdapter();
  const c = globalThis.claude;
  if (c && c.use && !opts.noClaude) {
    try {
      const [db, user] = await Promise.all([Promise.race([c.use('db'), new Promise(r => setTimeout(() => r(null), 4000))]), c.use('user')]);
      const uid = user && (await user.id());
      if (db && uid) return new ClaudeDbAdapter(db, uid);
    } catch (e) { /* fall through */ }
  }
  if (globalThis.indexedDB) { try { const a = new IdbAdapter(opts.dbName); await a.open(); return a; } catch (e) { /* private mode etc. */ } }
  return new MemAdapter();
}

export class Store {
  constructor(adapter) { this.adapter = adapter; this.s = Object.fromEntries(COLS.map(c => [c, []])); this.s.settings = { ...DEFAULT_SETTINGS }; this.subs = new Set(); this._q = false; this.status = 'saved'; adapter.onStatus = (st, e) => { this.status = st; this.error = e; this.emit(true); }; }
  get state() { return this.s; }
  async init() {
    const all = await this.adapter.loadAll();
    for (const c of COLS) if (c !== 'settings') this.s[c] = all[c] || [];
    this.s.settings = { ...DEFAULT_SETTINGS, ...((all.settings || []).find(x => x.id === 'main') || {}) };
    if (!(all.settings || []).length) await this.adapter.put('settings', [this.s.settings]);
    // add built-in categories that don't exist yet (new versions can ship more without touching user edits)
    const have = new Set(this.s.categories.map(c => c.id)), add = defaultCategories().filter(c => !have.has(c.id));
    if (add.length) { this.s.categories.push(...add); await this.adapter.put('categories', add); }
    return this;
  }
  subscribe(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
  emit(quiet) { if (this._q) return; this._q = true; queueMicrotask(() => { this._q = false; this.subs.forEach(f => f(quiet)); }); }
  put(col, rec) { return this.putMany(col, [rec]); }
  putMany(col, recs) {
    const now = new Date().toISOString();
    for (const r of recs) {
      r.updatedAt = now; r.createdAt ||= now;
      if (col === 'settings') { this.s.settings = { ...this.s.settings, ...r }; continue; }
      const i = this.s[col].findIndex(x => x.id === r.id); if (i >= 0) this.s[col][i] = r; else this.s[col].push(r);
    }
    const out = col === 'settings' ? [this.s.settings] : recs;
    if (!this._remote) this.onChange?.(col, out, null);
    const p = this.adapter.put(col, out); this.emit(); return p.catch(e => { this.status = 'error'; this.error = e; this.emit(); });
  }
  remove(col, id) { return this.removeMany(col, [id]); }
  removeMany(col, ids) { if (!this._remote) this.onChange?.(col, null, ids); const set = new Set(ids); this.s[col] = this.s[col].filter(x => !set.has(x.id)); const p = this.adapter.del(col, ids); this.emit(); return p; }
  /** Apply records that came from another device: no timestamp bump, no echo back to the sync queue. */
  async applyRemote(col, recs, delIds) {
    this._remote = true;
    try {
      if (delIds?.length) { const set = new Set(delIds); this.s[col] = this.s[col].filter(x => !set.has(x.id)); await this.adapter.del(col, delIds); }
      if (recs?.length) {
        if (col === 'settings') this.s.settings = { ...this.s.settings, ...recs[recs.length - 1], id: 'main' };
        else for (const r of recs) { const i = this.s[col].findIndex(x => x.id === r.id); if (i >= 0) this.s[col][i] = r; else this.s[col].push(r); }
        await this.adapter.put(col, col === 'settings' ? [this.s.settings] : recs);
      }
    } finally { this._remote = false; }
    this.emit();
  }
  setting(patch) { return this.put('settings', { ...this.s.settings, ...patch, id: 'main' }); }
  exportJSON() { const o = { app: 'LIFE360', schemaVersion: SCHEMA_VERSION, exportedAt: new Date().toISOString() }; for (const c of COLS) o[c] = c === 'settings' ? [this.s.settings] : this.s[c]; return o; }
  async importJSON(o, mode = 'merge') {
    if (!o || o.app !== 'LIFE360') throw new Error('Not a LIFE360 backup');
    if (mode === 'replace') { await this.adapter.clear(); for (const c of COLS) if (c !== 'settings') this.s[c] = []; }
    for (const c of COLS) { const recs = o[c] || []; if (recs.length) await this.putMany(c, c === 'settings' ? [{ ...recs[0], id: 'main' }] : recs.map(r => ({ ...r }))); }
    await this.init();
    this.emit();
  }
  /** Delete every record of one collection (synced to other devices like any other delete). */
  async clearCollection(col) { const ids = this.s[col].map(x => x.id); if (ids.length) await this.removeMany(col, ids); return ids.length; }
  async wipe() {
    // tell other devices too (built-in categories stay everywhere; settings are kept on the server)
    if (this.onChange) for (const c of COLS) if (c !== 'settings') { const ids = this.s[c].filter(x => !(c === 'categories' && x.builtin)).map(x => x.id); if (ids.length) this.onChange(c, null, ids); }
    await this.adapter.clear(); for (const c of COLS) this.s[c] = []; this.s.settings = { ...DEFAULT_SETTINGS }; await this.init(); this.emit(); }
}
