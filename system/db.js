window.Shnuk = window.Shnuk || {};
Shnuk.version = '4.0';

Shnuk.bus = (() => {
  const m = {};
  return {
    on(e, f) { (m[e] = m[e] || new Set()).add(f); return () => m[e].delete(f); },
    emit(e, d) { (m[e] || []).forEach(f => { try { f(d); } catch (err) { console.error(err); } }); }
  };
})();

Shnuk.db = (() => {
  const NAME = 'shnuk-os', VER = 3;
  const KEYS = { notes: 'id', alarms: 'id', settings: 'key', notifications: 'id', files: 'id', apps: 'id', system: 'key' };
  let idb = null, mem = null, usingMem = false;

  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(36).slice(2, 9));

  const DEFAULTS = {
    theme: 'light',
    wallpaper: 'livewall', wallpaperPhoto: null,
    wallpaperCrop: { x: 0, y: 0, zoom: 1 }, wallpaperBlur: 0, wallpaperDim: 0.18,
    sound: true, volume: 0.7, appVolumes: {}, haptics: true,
    brightness: 1, motion: true, blur: true,
    format24: true, showSeconds: false,
    notesSort: 'updated', recentApps: [], hintShown: false,
    fontMorph: true, pressRound: true,
    showWidget: true, showQuick: true,
    realNotifications: true,
    worldCache: null
  };

  function fallback() {
    usingMem = true; mem = {};
    Object.keys(KEYS).forEach(k => mem[k] = new Map());
  }
  function upgrade(d) {
    if (!d.objectStoreNames.contains('notes')) d.createObjectStore('notes', { keyPath: 'id' }).createIndex('updatedAt', 'updatedAt');
    if (!d.objectStoreNames.contains('alarms')) d.createObjectStore('alarms', { keyPath: 'id' });
    if (!d.objectStoreNames.contains('settings')) d.createObjectStore('settings', { keyPath: 'key' });
    if (!d.objectStoreNames.contains('notifications')) d.createObjectStore('notifications', { keyPath: 'id' }).createIndex('createdAt', 'createdAt');
    if (!d.objectStoreNames.contains('files')) d.createObjectStore('files', { keyPath: 'id' }).createIndex('createdAt', 'createdAt');
    if (!d.objectStoreNames.contains('apps')) d.createObjectStore('apps', { keyPath: 'id' }).createIndex('updatedAt', 'updatedAt');
    if (!d.objectStoreNames.contains('system')) d.createObjectStore('system', { keyPath: 'key' });
  }
  function open() {
    return new Promise(res => {
      if (!('indexedDB' in window)) { fallback(); return res(); }
      let req;
      try { req = indexedDB.open(NAME, VER); } catch (e) { fallback(); return res(); }
      req.onupgradeneeded = e => upgrade(e.target.result);
      req.onsuccess = e => { idb = e.target.result; idb.onversionchange = () => { try { idb.close(); } catch (err) {} }; res(); };
      req.onerror = () => { fallback(); res(); };
      req.onblocked = () => { fallback(); res(); };
    });
  }
  function tx(store, mode, fn) {
    return new Promise((res, rej) => {
      const t = idb.transaction(store, mode);
      const r = fn(t.objectStore(store));
      t.oncomplete = () => res(r && 'result' in r ? r.result : undefined);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error);
    });
  }

  const api = {
    defaults: DEFAULTS,
    stores: Object.keys(KEYS),
    init: open,
    get mem() { return usingMem; },
    async get(st, k) { return usingMem ? mem[st].get(k) : tx(st, 'readonly', s => s.get(k)); },
    async getAll(st) { return usingMem ? [...mem[st].values()] : tx(st, 'readonly', s => s.getAll()); },
    async put(st, v) { if (usingMem) mem[st].set(v[KEYS[st]], v); else await tx(st, 'readwrite', s => s.put(v)); return v; },
    async del(st, k) { if (usingMem) mem[st].delete(k); else await tx(st, 'readwrite', s => s.delete(k)); },
    async clear(st) { if (usingMem) mem[st].clear(); else await tx(st, 'readwrite', s => s.clear()); },
    async count(st) { return usingMem ? mem[st].size : tx(st, 'readonly', s => s.count()); },
    async clearAll() { for (const st of Object.keys(KEYS)) await api.clear(st); },
    async exportAll() {
      const out = {};
      for (const st of Object.keys(KEYS)) { if (st === 'system') continue; out[st] = await api.getAll(st); }
      return out;
    },
    async importAll(data, mode = 'merge') {
      if (!data || typeof data !== 'object') throw new Error('неверный файл резервной копии');
      const stores = data.stores || data;
      let n = 0;
      for (const st of Object.keys(KEYS)) {
        if (st === 'system' || !Array.isArray(stores[st])) continue;
        if (mode === 'replace') await api.clear(st);
        for (const row of stores[st]) {
          if (!row || row[KEYS[st]] === undefined) continue;
          await api.put(st, row); n++;
        }
      }
      return n;
    },
    async seed() {
      if (await api.get('settings', 'seeded')) return;
      for (const [key, value] of Object.entries(DEFAULTS)) await api.put('settings', { key, value });
      await api.put('settings', { key: 'seeded', value: true });
    }
  };
  return api;
})();