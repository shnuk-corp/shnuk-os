(() => {
  const CSS = 'styles.css';
  const JS = ['db.js', 'ui.js', 'system.js', 'app-notes.js', 'app-clock.js', 'app-camera.js', 'app-gallery.js', 'app-files.js', 'app-world.js', 'app-settings.js', 'update-window.js', 'main.js'];
  const CORE = ['db.js', 'ui.js', 'system.js', 'main.js'];
  const FILES = [CSS, ...JS];
  const REQUIRED = [CSS, ...CORE];
  const DB = 'shnuk-os', VER = 3, VERSION = '4.0';

  const hash = s => {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return ('00000000' + h.toString(16)).slice(-8);
  };
  const hashesOf = files => { const o = {}; FILES.forEach(f => o[f] = hash(files[f] || '')); return o; };
  const buildOf = files => hash(FILES.map(f => f + ':' + hash(files[f] || '')).join('|'));

  function openDB() {
    return new Promise((res, rej) => {
      if (!('indexedDB' in window)) return rej(new Error('indexeddb недоступна'));
      let r;
      try { r = indexedDB.open(DB, VER); } catch (e) { return rej(e); }
      r.onupgradeneeded = e => {
        const d = e.target.result;
        if (!d.objectStoreNames.contains('notes')) d.createObjectStore('notes', { keyPath: 'id' }).createIndex('updatedAt', 'updatedAt');
        if (!d.objectStoreNames.contains('alarms')) d.createObjectStore('alarms', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('settings')) d.createObjectStore('settings', { keyPath: 'key' });
        if (!d.objectStoreNames.contains('notifications')) d.createObjectStore('notifications', { keyPath: 'id' }).createIndex('createdAt', 'createdAt');
        if (!d.objectStoreNames.contains('files')) d.createObjectStore('files', { keyPath: 'id' }).createIndex('createdAt', 'createdAt');
        if (!d.objectStoreNames.contains('apps')) d.createObjectStore('apps', { keyPath: 'id' }).createIndex('updatedAt', 'updatedAt');
        if (!d.objectStoreNames.contains('system')) d.createObjectStore('system', { keyPath: 'key' });
      };
      r.onsuccess = e => { const d = e.target.result; d.onversionchange = () => { try { d.close(); } catch (err) {} }; res(d); };
      r.onerror = () => rej(r.error || new Error('indexeddb'));
      r.onblocked = () => rej(new Error('indexeddb заблокирована'));
    });
  }
  const get = (db, store, key) => new Promise((res, rej) => {
    const t = db.transaction(store, 'readonly');
    const rq = t.objectStore(store).get(key);
    rq.onsuccess = () => res(rq.result);
    rq.onerror = () => rej(rq.error);
  });
  const put = (db, store, val) => new Promise((res, rej) => {
    const t = db.transaction(store, 'readwrite');
    t.objectStore(store).put(val);
    t.oncomplete = () => res(val);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error);
  });

  async function fetchWeb() {
    const out = {};
    for (const f of FILES) {
      try {
        const r = await fetch(f + '?shnuk=' + Date.now(), { cache: 'no-store' });
        if (!r.ok) continue;
        const text = await r.text();
        if (typeof text === 'string' && text.length) out[f] = text;
      } catch (e) {}
    }
    return out;
  }
  function applyCSS(text) {
    let s = document.querySelector('style[data-shnuk="css"]');
    if (s) s.textContent = text;
    else {
      s = document.createElement('style');
      s.setAttribute('data-shnuk', 'css');
      s.textContent = text;
      document.head.appendChild(s);
    }
  }
  function runJS(text, name) {
    try {
      const s = document.createElement('script');
      s.textContent = text + '\n//# sourceURL=shnuk:///' + name;
      document.head.appendChild(s);
    } catch (e) { console.error(name, e); }
  }
  function runFiles(files) {
    if (files[CSS]) applyCSS(files[CSS]);
    JS.forEach(f => { if (files[f]) runJS(files[f], f); });
  }
  const pick = files => { const o = {}; FILES.forEach(f => { if (typeof files?.[f] === 'string') o[f] = files[f]; }); return o; };
  const hasAll = (files, list) => !!files && list.every(f => typeof files[f] === 'string' && files[f].length > 0);
  const anyFile = files => !!files && (files[CSS] || JS.some(f => files[f]));
  const coreMatch = (a, b) => CORE.every(f => typeof a?.[f] === 'string' && typeof b?.[f] === 'string' && hash(a[f]) === hash(b[f]));

  function loadNetwork() {
    return new Promise(res => {
      const stamp = Date.now();
      const link = document.createElement('link');
      link.rel = 'stylesheet'; link.href = CSS + '?shnuk=' + stamp;
      document.head.appendChild(link);
      let i = 0;
      const next = () => {
        if (i >= JS.length) return res();
        const s = document.createElement('script');
        s.src = JS[i++] + '?shnuk=' + stamp;
        s.onload = next; s.onerror = () => next();
        document.head.appendChild(s);
      };
      next();
    });
  }
  const diff = (snap, web) => {
    const keys = [...new Set([...FILES, ...Object.keys(snap?.files || {})])];
    const a = snap?.hashes || hashesOf(snap?.files || {});
    return keys.filter(f => (a[f] || hash(snap?.files?.[f] || '')) !== hash(web?.[f] || ''));
  };

  const info = { version: VERSION, mode: 'network', canCache: false, installed: null, web: null, files: [], pending: null, savedAt: null, error: null };

  async function install(files, build, mode) {
    const clean = pick(files);
    const rec = { key: 'snapshot', build, files: clean, hashes: hashesOf(clean), savedAt: Date.now(), version: VERSION };
    try {
      const d = await openDB();
      await put(d, 'system', rec);
      d.close();
      Object.assign(info, { mode, canCache: true, installed: build, savedAt: rec.savedAt, files: [], pending: null });
    } catch (e) {
      info.error = String(e.message || e);
      Object.assign(info, { mode: 'network', canCache: false, installed: null });
    }
    return rec;
  }

  window.ShnukBoot = {
    info,
    short: id => id ? String(id).slice(0, 8) : '—',
    async applyUpdate() {
      if (!info.pending) return false;
      try {
        const d = await openDB();
        await put(d, 'system', { key: 'snapshot', build: info.pending.build, files: pick(info.pending.files), hashes: info.pending.hashes, savedAt: Date.now(), version: VERSION });
        d.close();
        location.reload();
        return true;
      } catch (e) { info.error = String(e.message || e); return false; }
    },
    async purge() {
      try {
        const d = await openDB();
        await new Promise(res => {
          const t = d.transaction('system', 'readwrite');
          t.objectStore('system').delete('snapshot');
          t.oncomplete = res; t.onerror = res; t.onabort = res;
        });
        d.close();
        return true;
      } catch (e) { return false; }
    },
    async recheck() {
      let web = null;
      try { web = await fetchWeb(); } catch (e) { info.error = String(e.message || e); return info; }
      const build = buildOf(web);
      info.web = build;
      let d = null, snap = null;
      try { d = await openDB(); snap = await get(d, 'system', 'snapshot'); d.close(); } catch (e) {}
      const webReady = hasAll(web, REQUIRED), snapReady = hasAll(snap?.files, REQUIRED);
      if (!webReady) { info.mode = snapReady ? 'offline' : 'network'; info.canCache = snapReady; return info; }
      if (!snapReady || !coreMatch(snap.files, web)) { await install(web, build, 'fresh'); return info; }
      Object.assign(info, { canCache: true, installed: snap.build, savedAt: snap.savedAt });
      if (snap.build === build) { info.mode = 'cached'; info.files = []; info.pending = null; }
      else { info.mode = 'update'; info.files = diff(snap, web); info.pending = { build, files: pick(web), hashes: hashesOf(web) }; }
      return info;
    }
  };

  (async () => {
    let d = null, snap = null;
    try { d = await openDB(); snap = await get(d, 'system', 'snapshot'); } catch (e) { info.error = String(e.message || e); }
    let web = null;
    try { web = await fetchWeb(); } catch (e) { info.error = String(e.message || e); }
    const webBuild = web ? buildOf(web) : null;
    info.web = webBuild;
    const webReady = hasAll(web, REQUIRED), snapReady = hasAll(snap?.files, REQUIRED);
    const sameCore = snapReady && webReady && coreMatch(snap.files, web);

    if (webReady && (!snapReady || !sameCore)) {
      if (d) { try { d.close(); } catch (e) {} d = null; }
      await install(web, webBuild, snapReady ? 'heal' : 'fresh');
      runFiles(web);
      return;
    }
    if (d) { try { d.close(); } catch (e) {} d = null; }
    if (snapReady) {
      Object.assign(info, { canCache: true, installed: snap.build, savedAt: snap.savedAt });
      if (webReady && (webBuild !== snap.build || Object.keys(snap.files).some(f => !FILES.includes(f)))) {
        Object.assign(info, { mode: 'update', files: diff(snap, web), pending: { build: webBuild, files: pick(web), hashes: hashesOf(web) } });
        runFiles(snap.files);
        return;
      }
      info.mode = webReady ? 'cached' : 'offline';
      runFiles(snap.files);
      return;
    }
    if (webReady) { Object.assign(info, { mode: 'network', canCache: false, installed: null }); runFiles(web); return; }
    if (anyFile(snap?.files)) {
      Object.assign(info, { mode: 'offline', canCache: true, installed: snap.build, savedAt: snap.savedAt });
      runFiles(snap.files);
      return;
    }
    Object.assign(info, { mode: 'network', canCache: false, installed: null });
    await loadNetwork();
  })();
})();