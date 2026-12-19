(() => {
  'use strict';
  const CSS = 'styles.css';
  const JS = ['db.js', 'ui.js', 'system.js', 'app-notes.js', 'app-clock.js', 'app-camera.js', 'app-gallery.js', 'app-files.js', 'app-world.js', 'app-settings.js', 'update-window.js', 'main.js'];
  const CORE = [
    { file: 'db.js', check: () => !!(window.Shnuk && Shnuk.db) },
    { file: 'ui.js', check: () => !!(window.Shnuk && Shnuk.ui) },
    { file: 'system.js', check: () => !!(window.Shnuk && Shnuk.sys && typeof Shnuk.sys.init === 'function') }
  ];
  const FILES = [CSS, ...JS];
  const DB = 'shnuk-os', VER = 3, VERSION = '4.0';
  const LOCAL = location.protocol === 'file:';
  const REV = '4.0-shell-3';

  const info = {
    version: VERSION, mode: LOCAL ? 'local' : 'network', canCache: false,
    installed: null, web: null, files: [], missing: [], failed: [], pending: null, savedAt: null, error: null
  };
  window.ShnukBoot = { info, short: id => id ? String(id).slice(0, 8) : '—' };

  const fail = (title, detail, list) => { try { window.__shnukFail(title, detail, list); } catch (e) { console.error(title, detail); } };

  const hash = s => {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return ('00000000' + h.toString(16)).slice(-8);
  };
  const hashesOf = f => { const o = {}; FILES.forEach(k => o[k] = hash(f[k] || '')); return o; };
  const buildOf = f => hash(FILES.map(k => k + ':' + hash(f[k] || '')).join('|'));
  const pick = f => { const o = {}; FILES.forEach(k => { if (typeof f?.[k] === 'string') o[k] = f[k]; }); return o; };
  const hasAll = (f, list) => !!f && list.every(k => typeof f[k] === 'string' && f[k].length > 0);

  function openDB() {
    return new Promise((res, rej) => {
      if (!('indexedDB' in window)) return rej(new Error('indexeddb недоступна'));
      let r;
      try { r = indexedDB.open(DB, VER); } catch (e) { return rej(e); }
      const guard = setTimeout(() => rej(new Error('indexeddb не ответила')), 4000);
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
      r.onsuccess = e => { clearTimeout(guard); const d = e.target.result; d.onversionchange = () => { try { d.close(); } catch (err) {} }; res(d); };
      r.onerror = () => { clearTimeout(guard); rej(r.error || new Error('indexeddb')); };
      r.onblocked = () => { clearTimeout(guard); rej(new Error('indexeddb заблокирована')); };
    });
  }
  const dbGet = (d, st, k) => new Promise((res, rej) => {
    try {
      const t = d.transaction(st, 'readonly'), rq = t.objectStore(st).get(k);
      rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error);
    } catch (e) { rej(e); }
  });
  const dbPut = (d, st, v) => new Promise((res, rej) => {
    try {
      const t = d.transaction(st, 'readwrite');
      t.objectStore(st).put(v);
      t.oncomplete = () => res(v); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
    } catch (e) { rej(e); }
  });

  function loadTag(src) {
    return new Promise(res => {
      const s = document.createElement('script');
      s.src = src; s.async = false;
      let done = false;
      const fin = ok => { if (done) return; done = true; res(ok); };
      s.onload = () => fin(true);
      s.onerror = () => fin(false);
      setTimeout(() => fin(false), 20000);
      document.head.appendChild(s);
    });
  }
  function loadCSS(href) {
    return new Promise(res => {
      const l = document.createElement('link');
      l.rel = 'stylesheet'; l.href = href;
      let done = false;
      const fin = () => { if (done) return; done = true; res(); };
      l.onload = fin; l.onerror = fin;
      setTimeout(fin, 8000);
      document.head.appendChild(l);
    });
  }
  function applyCSS(text) {
    let s = document.querySelector('style[data-shnuk="css"]');
    if (s) { s.textContent = text; return; }
    s = document.createElement('style');
    s.setAttribute('data-shnuk', 'css');
    s.textContent = text;
    document.head.appendChild(s);
  }
  function runJS(text, name) {
    const s = document.createElement('script');
    s.textContent = text + '\n//# sourceURL=shnuk:///' + name;
    document.head.appendChild(s);
  }
  function runFiles(files) {
    if (files[CSS]) applyCSS(files[CSS]);
    JS.forEach(f => { if (files[f]) runJS(files[f], f); });
  }

  async function fetchWeb() {
    const out = {};
    for (const f of FILES) {
      try {
        const r = await fetch(f + '?shnuk=' + Date.now(), { cache: 'no-store' });
        if (!r.ok) continue;
        const t = await r.text();
        if (typeof t === 'string' && t.length) out[f] = t;
      } catch (e) {}
    }
    return out;
  }

  async function loadDirect() {
    info.mode = LOCAL ? 'local' : 'network';
    await loadCSS(CSS + '?v=' + Date.now());
    const stamp = Date.now();
    for (const f of JS) {
      const core = CORE.find(c => c.file === f);
      let ok = await loadTag(f + '?v=' + stamp);
      if (core && !core.check()) {
        ok = await loadTag(f + '?retry=' + Date.now());
      }
      if (!ok) info.failed.push(f);
      if (core && !core.check()) {
        info.missing.push(f);
        const before = CORE.indexOf(core);
        const broken = CORE.slice(0, before).filter(c => !c.check()).map(c => c.file);
        fail(
          'Система не собралась',
          broken.length
            ? 'Файл ' + broken[0] + ' не выполнился, поэтому ' + f + ' не смог запуститься. Проверьте, что все файлы лежат рядом с index.html и не повреждены.'
            : 'Файл ' + f + ' не загрузился или выполнился с ошибкой. Проверьте, что он лежит рядом с index.html.',
          [...new Set([...broken, f, ...info.failed])]
        );
        return false;
      }
    }
    return true;
  }

  async function install(files, build, mode) {
    const clean = pick(files);
    const rec = { key: 'snapshot', build, files: clean, hashes: hashesOf(clean), savedAt: Date.now(), version: VERSION };
    try {
      const d = await openDB();
      await dbPut(d, 'system', rec);
      d.close();
      Object.assign(info, { mode, canCache: true, installed: build, savedAt: rec.savedAt, files: [], pending: null });
    } catch (e) {
      info.error = String(e.message || e);
      Object.assign(info, { mode: 'network', canCache: false, installed: null });
    }
    return rec;
  }

  Object.assign(window.ShnukBoot, {
    async applyUpdate() {
      if (!info.pending) return false;
      try {
        const d = await openDB();
        await dbPut(d, 'system', { key: 'snapshot', build: info.pending.build, files: pick(info.pending.files), hashes: info.pending.hashes, savedAt: Date.now(), version: VERSION });
        d.close(); location.reload(); return true;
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
        d.close(); return true;
      } catch (e) { return false; }
    },
    async recheck() {
      if (LOCAL) { info.mode = 'local'; return info; }
      let web = null;
      try { web = await fetchWeb(); } catch (e) { info.error = String(e.message || e); return info; }
      const build = buildOf(web);
      info.web = build;
      let d = null, snap = null;
      try { d = await openDB(); snap = await dbGet(d, 'system', 'snapshot'); d.close(); } catch (e) {}
      const webReady = hasAll(web, FILES.filter(f => f !== 'update-window.js'));
      const snapReady = hasAll(snap?.files, CORE.map(c => c.file).concat(CSS, 'main.js'));
      if (!webReady) { info.mode = snapReady ? 'offline' : 'network'; info.canCache = snapReady; return info; }
      if (!snapReady) { await install(web, build, 'fresh'); return info; }
      Object.assign(info, { canCache: true, installed: snap.build, savedAt: snap.savedAt });
      if (snap.build === build) { info.mode = 'cached'; info.files = []; info.pending = null; }
      else {
        const a = snap.hashes || hashesOf(snap.files);
        info.mode = 'update';
        info.files = FILES.filter(f => (a[f] || '') !== hash(web[f] || ''));
        info.pending = { build, files: pick(web), hashes: hashesOf(web) };
      }
      return info;
    }
  });

  (async () => {
    if (LOCAL) { await loadDirect(); return; }

    let stale = false;
    try { stale = localStorage.getItem('shnuk-core-rev') !== REV; } catch (e) { stale = true; }
    try { localStorage.setItem('shnuk-core-rev', REV); } catch (e) {}

    let d = null, snap = null;
    try { d = await openDB(); snap = await dbGet(d, 'system', 'snapshot'); } catch (e) { info.error = String(e.message || e); }
    if (stale && snap) {
      try { await window.ShnukBoot.purge(); } catch (e) {}
      snap = null;
    }
    let web = null;
    try { web = await fetchWeb(); } catch (e) { info.error = String(e.message || e); }
    const webBuild = web ? buildOf(web) : null;
    info.web = webBuild;

    const need = [CSS, ...CORE.map(c => c.file), 'main.js'];
    const webReady = hasAll(web, need);
    const snapReady = hasAll(snap?.files, need);
    const sameCore = snapReady && webReady && CORE.every(c => hash(snap.files[c.file]) === hash(web[c.file]));

    if (webReady && (!snapReady || !sameCore)) {
      if (d) { try { d.close(); } catch (e) {} d = null; }
      await install(web, webBuild, snapReady ? 'heal' : 'fresh');
      runFiles(web);
      if (!CORE.every(c => c.check())) { await loadDirect(); }
      return;
    }
    if (d) { try { d.close(); } catch (e) {} d = null; }

    if (snapReady) {
      Object.assign(info, { canCache: true, installed: snap.build, savedAt: snap.savedAt });
      if (webReady && webBuild !== snap.build) {
        const a = snap.hashes || hashesOf(snap.files);
        Object.assign(info, { mode: 'update', files: FILES.filter(f => (a[f] || '') !== hash(web[f] || '')), pending: { build: webBuild, files: pick(web), hashes: hashesOf(web) } });
      } else info.mode = webReady ? 'cached' : 'offline';
      runFiles(snap.files);
      if (!CORE.every(c => c.check())) { await loadDirect(); }
      return;
    }
    await loadDirect();
  })();
})();