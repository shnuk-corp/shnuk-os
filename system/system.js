(() => {
  const ui = Shnuk.ui, db = Shnuk.db, bus = Shnuk.bus;
  const $ = id => document.getElementById(id);

  const BUILTIN = {
    notes:    { id: 'notes',    name: 'Заметки',     icon: 'notes',    available: true, desc: 'Заметки с автосохранением, поиском, закрепами и быстрой заметкой на рабочем столе.' },
    clock:    { id: 'clock',    name: 'Часы',        icon: 'clock',    available: true, desc: 'Мировое время, будильники, секундомер и таймер.' },
    files:    { id: 'files',    name: 'Файлы',       icon: 'files',    available: true, desc: 'Импорт с устройства, архивы, скачивание, установка .shnuk и полный бэкап.' },
    world:    { id: 'world',    name: 'Shnuk World', icon: 'world',    available: true, desc: 'Каталог программ из репозитория shnuk-corp/world: установка в один тап.' },
    settings: { id: 'settings', name: 'Настройки',   icon: 'settings', available: true, desc: 'Экран, звук, приложения, обои, хранилище и обновления.' },
    camera:   { id: 'camera',   name: 'Камера',      icon: 'camera',   available: true, desc: 'Видоискатель, соотношение сторон, фильтры и меню настроек.' },
    gallery:  { id: 'gallery',  name: 'Галерея',     icon: 'gallery',  available: true, desc: 'Изображения, которые вы перенесли или сняли сами.' }
  };
  Shnuk.registry = { ...BUILTIN };
  const R = Shnuk.registry;
  Shnuk.registerApp = def => { Object.assign(R[def.id] || (R[def.id] = {}), def); };

  const HOME_DEFAULT = ['notes', 'clock', 'files', 'world', 'camera', 'gallery', 'settings'];
  const WP_NAMES = { livewall: 'видео', photo: 'фото' };
  const cleanLayout = arr => [...new Set((Array.isArray(arr) ? arr : []).filter(id => R[id]))];

  const S = Shnuk.sys = {
    settings: {}, open: new Map(), order: [], active: null,
    drawerOpen: false, ccOpen: false, recentsOpen: false,
    locked: false, _unlocking: false, _lockAfter: null, _updateShown: false,
    editing: false, _editOrder: null,
    quick: null, userApps: [],
    _alarms: [], _fired: new Set(), _bat: { level: 0.86, charging: false }, _unread: 0,
    timer: { total: 0, remain: 0, running: false, endAt: 0 },
    videoWallpaper: { cur: null, next: null, fading: false, orient: null }
  };
  S.wallpapers = {}; S.wpNames = WP_NAMES;
  S.homeDefault = () => [...HOME_DEFAULT, ...S.userApps.map(a => a.id)];
  const compact = () => $('screen').dataset.compact === 'on';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function updateVeil() { $('screen').classList.toggle('veil', S.locked || S.recentsOpen); }
  function updateChrome() { $('screen').classList.toggle('nav-hidden', S.drawerOpen); }

  const LADDER = [['Tektur', 400], ['Tektur', 500], ['Tektur', 600], ['Tektur', 700]];
  const morphState = new WeakMap();
  const MORPH_SEL = '.chip,.tab,.add-chip,.rc-chip,.set-nav-item,.wd-tab';
  const LOCK_SKIP = '.cc-quick,.sheet-actions,.seg,.tm-btns,.sw-btns,.cam-ask-row,.fl-acts,.wd-acts,.block';
  function paintLevel(el, lvl) {
    const [f, w] = LADDER[clamp(Math.round(lvl), 0, 3)];
    el.style.fontFamily = `"${f}"`; el.style.fontWeight = String(w);
  }
  function needsLock(el) { return !!(el && el.isConnected && el.matches && el.matches(MORPH_SEL)) && !el.closest(LOCK_SKIP); }
  function lockWidths(list) {
    const items = list.filter(el => needsLock(el) && (el._lockText !== el.textContent || !el.style.minWidth));
    if (!items.length) return;
    const saved = items.map(el => ({ el, f: el.style.fontFamily, w: el.style.fontWeight, t: el.textContent }));
    saved.forEach(s => { s.el.style.minWidth = ''; s.el.style.fontFamily = '"Tektur"'; s.el.style.fontWeight = '700'; });
    const widths = saved.map(s => Math.ceil(s.el.offsetWidth));
    saved.forEach((s, i) => {
      s.el.style.fontFamily = s.f; s.el.style.fontWeight = s.w;
      if (widths[i] > 0) { s.el.style.minWidth = widths[i] + 'px'; s.el._lockText = s.t; }
    });
  }
  function morph(el, to) {
    if (!el || !el.isConnected) return;
    const s = morphState.get(el) || { lvl: 0, raf: 0 };
    morphState.set(el, s);
    if (S.settings.fontMorph === false || S.settings.motion === false) {
      if (s.raf) cancelAnimationFrame(s.raf);
      s.raf = 0; s.lvl = to; paintLevel(el, to); return;
    }
    if (Math.abs(s.lvl - to) < .01) { paintLevel(el, to); return; }
    if (s.raf) cancelAnimationFrame(s.raf);
    const from = s.lvl, t0 = performance.now();
    const step = now => {
      if (!el.isConnected) { s.raf = 0; return; }
      const p = Math.min(1, (now - t0) / 280);
      s.lvl = from + (to - from) * (1 - Math.pow(1 - p, 3));
      paintLevel(el, s.lvl);
      if (p < 1) s.raf = requestAnimationFrame(step);
      else { s.raf = 0; s.lvl = to; paintLevel(el, to); }
    };
    s.raf = requestAnimationFrame(step);
  }
  function targetsFor(el) {
    const out = [];
    if (!(el instanceof Element)) return out;
    if (el.matches(MORPH_SEL)) out.push([el, el.classList.contains('on') ? 3 : 0]);
    if (el.matches('.switch')) {
      const row = el.closest('.row,.cam-row');
      const l = row && row.querySelector('.row-label');
      if (l) out.push([l, el.getAttribute('aria-checked') === 'true' ? 3 : 0]);
    }
    return out;
  }
  function scanWeights() {
    const targets = [];
    $('screen').querySelectorAll(MORPH_SEL + ',.switch').forEach(el => targetsFor(el).forEach(t => targets.push(t)));
    lockWidths(targets.map(t => t[0]));
    targets.forEach(([t, lvl]) => { if (!morphState.has(t)) paintLevel(t, lvl); });
  }
  let scanRaf = 0;
  const scheduleScan = () => { if (scanRaf) return; scanRaf = requestAnimationFrame(() => { scanRaf = 0; scanWeights(); }); };
  function bindTypeMotion() {
    const scr = $('screen');
    new MutationObserver(muts => {
      let scan = false;
      for (const m of muts) {
        if (m.type === 'childList') { scan = true; continue; }
        targetsFor(m.target).forEach(([t, lvl]) => morph(t, lvl));
      }
      if (scan) scheduleScan();
    }).observe(scr, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'aria-checked'] });
    let pressed = null;
    scr.addEventListener('pointerdown', e => {
      const b = e.target.closest('.btn,.chip,.tab,.add-chip,.rc-chip,.rc-all,.set-nav-item,.wd-tab');
      const tile = e.target.closest('.tile');
      pressed = { label: b, tile: tile ? tile.querySelector('.tile-label') : null };
      if (b) morph(b, 3);
      if (pressed.tile) morph(pressed.tile, 3);
    });
    const release = () => {
      if (!pressed) return;
      const p = pressed; pressed = null;
      setTimeout(() => {
        if (p.label && p.label.isConnected) morph(p.label, p.label.classList.contains('on') ? 3 : 0);
        if (p.tile && p.tile.isConnected) morph(p.tile, 0);
      }, 0);
    };
    document.addEventListener('pointerup', release);
    document.addEventListener('pointercancel', release);
    window.addEventListener('blur', release);
    scanWeights();
  }

  async function loadSettings() {
    const rows = await db.getAll('settings');
    S.settings = { ...db.defaults };
    rows.forEach(r => S.settings[r.key] = r.value);
    ['wifi','bluetooth','hfToken','keyboardLayout','aiModel','aiKey','aiConsent','aiSummary','summaryCache','creatorDraft','dnd','calcHistory','calcMemory','calcDeg','photosSeeded'].forEach(k => delete S.settings[k]);
    if (!['light','dark'].includes(S.settings.theme)) S.settings.theme = 'light';
    if (!S.settings.appVolumes || typeof S.settings.appVolumes !== 'object') S.settings.appVolumes = {};
    let l = cleanLayout(S.settings.homeLayout);
    if (!l.length) l = [...HOME_DEFAULT];
    if (!S.settings.layoutTouched) HOME_DEFAULT.forEach(id => { if (!l.includes(id)) l.push(id); });
    S.settings.homeLayout = l;
    if (typeof S.settings.showWidget !== 'boolean') S.settings.showWidget = true;
    if (typeof S.settings.showQuick !== 'boolean') S.settings.showQuick = true;
    if (typeof S.settings.realNotifications !== 'boolean') S.settings.realNotifications = true;
    if (typeof S.settings.gyroScroll !== 'boolean') S.settings.gyroScroll = false;
    if (typeof S.settings.gyroSens !== 'number') S.settings.gyroSens = 5;
    if (typeof S.settings.fontMorph !== 'boolean') S.settings.fontMorph = true;
    if (typeof S.settings.pressRound !== 'boolean') S.settings.pressRound = true;
    const c = S.settings.wallpaperCrop;
    S.settings.wallpaperCrop = (c && typeof c === 'object')
      ? { x: clamp(+c.x || 0, -50, 50), y: clamp(+c.y || 0, -50, 50), zoom: clamp(+c.zoom || 1, 1, 3) }
      : { x: 0, y: 0, zoom: 1 };
    S.settings.wallpaperBlur = clamp(+S.settings.wallpaperBlur || 0, 0, 24);
    S.settings.wallpaperDim = clamp(+S.settings.wallpaperDim || 0, 0, .7);
    if (!WP_NAMES[S.settings.wallpaper]) S.settings.wallpaper = 'livewall';
  }
  const getLayout = () => S.settings.homeLayout;
  S.set = async (key, value, live = false) => {
    if (key === 'homeLayout') value = cleanLayout(value);
    const old = S.settings[key];
    S.settings[key] = value;
    if (key === 'homeLayout') S.settings.layoutTouched = true;
    if (key === 'wallpaperPhoto' && old !== value) {
      S.settings.wallpaperCrop = { x: 0, y: 0, zoom: 1 };
      if (!live) db.put('settings', { key: 'wallpaperCrop', value: S.settings.wallpaperCrop });
      bus.emit('setting', { key: 'wallpaperCrop', value: S.settings.wallpaperCrop });
    }
    applyVisual(key, value);
    bus.emit('setting', { key, value });
    if (!live) await db.put('settings', { key, value });
  };
  S.persist = key => db.put('settings', { key, value: S.settings[key] });
  S.cropLimit = zoom => 50 * (zoom - 1) / zoom;
  S.appVolume = async (id, v) => {
    const map = { ...(S.settings.appVolumes || {}) };
    map[id] = clamp(v, 0, 1);
    await S.set('appVolumes', map);
  };

  const emptyQuick = () => ({ id: null, title: 'Быстрая заметка', body: '', quick: true, createdAt: 0, updatedAt: 0 });
  async function ensureQuick() {
    const all = await db.getAll('notes');
    S.quick = all.find(n => n.quick) || emptyQuick();
    return S.quick;
  }
  S.ensureQuick = ensureQuick;
  let quickT = 0;
  S.saveQuick = (body, immediate = false) => {
    clearTimeout(quickT);
    const text = String(body ?? '');
    const write = async () => {
      const cur = S.quick || emptyQuick();
      const foot = $('home').querySelector('[data-qn-foot]');
      if (!text.trim()) {
        if (cur.id) await db.del('notes', cur.id);
        S.quick = emptyQuick();
        if (foot) foot.textContent = 'пусто';
        bus.emit('notes'); bus.emit('quicknote', S.quick);
        return;
      }
      const now = Date.now();
      const rec = cur.id
        ? { ...cur, body: text, updatedAt: now, title: cur.title || 'Быстрая заметка' }
        : { id: ui.uid(), title: 'Быстрая заметка', body: text, pinned: true, imp: false, quick: true, createdAt: now, updatedAt: now };
      await db.put('notes', rec);
      S.quick = rec;
      if (foot) foot.textContent = 'сохранено · ' + ui.timeAgo(rec.updatedAt);
      bus.emit('notes'); bus.emit('quicknote', rec);
    };
    if (immediate) return write();
    const foot = $('home').querySelector('[data-qn-foot]');
    if (foot) foot.textContent = 'сохраняем…';
    quickT = setTimeout(write, 420);
    return Promise.resolve();
  };
  function quickHTML() {
    const q = S.quick || emptyQuick();
    return `<div class="qn-wrap"><div class="qn-widget" data-qn>
      <div class="qn-head"><span>быстрая заметка</span>
        <button class="qn-open" data-qn-open aria-label="открыть в заметках">${ui.icon('chevR')}</button></div>
      <textarea class="qn-field" data-qn-field placeholder="пишите здесь…" spellcheck="false">${ui.esc(q.body || '')}</textarea>
      <div class="qn-foot" data-qn-foot>${q.body ? 'сохранено · ' + ui.timeAgo(q.updatedAt) : 'пусто'}</div>
    </div></div>`;
  }
  function paintQuick() {
    const wrap = $('home').querySelector('[data-qn]');
    if (!wrap) return;
    const q = S.quick || emptyQuick();
    const field = wrap.querySelector('[data-qn-field]');
    const foot = wrap.querySelector('[data-qn-foot]');
    if (field && document.activeElement !== field && field.value !== (q.body || '')) field.value = q.body || '';
    if (foot) foot.textContent = q.body ? 'сохранено · ' + ui.timeAgo(q.updatedAt) : 'пусто';
  }
  function bindQuick() {
    const field = $('home').querySelector('[data-qn-field]');
    if (!field) return;
    field.addEventListener('input', () => S.saveQuick(field.value));
    field.addEventListener('blur', () => S.saveQuick(field.value, true));
    field.addEventListener('pointerdown', e => e.stopPropagation());
    field.addEventListener('keydown', e => e.stopPropagation());
  }

  function applyTheme(v) {
    const t = v === 'dark' ? 'dark' : 'light';
    document.documentElement.dataset.theme = t;
    $('screen').dataset.theme = t;
    try { localStorage.setItem('shnuk-theme', t); } catch (e) {}
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', t === 'dark' ? '#0b0d12' : '#ffffff');
  }
  function refreshIcons() {
    renderHome(); buildDrawer();
    if (S.recentsOpen) renderRecents();
    bus.emit('theme', S.settings.theme);
  }

  function vwSrc() {
    const o = S.videoWallpaper.orient || $('screen').dataset.orient || 'portrait';
    return o === 'landscape' ? 'wall-horizontal.mp4' : 'wall.mp4';
  }
  let vwUnlocked = false;
  function vwUnlockOnce() {
    if (vwUnlocked) return;
    vwUnlocked = true;
    const go = () => {
      const vw = S.videoWallpaper;
      if (document.hidden) return;
      if (vw.cur) vwPlay(vw.cur);
      if (vw.fading && vw.next) vwPlay(vw.next);
    };
    document.addEventListener('pointerdown', go, { once: true });
    document.addEventListener('touchstart', go, { once: true });
  }
  function makeVideo() {
    const v = document.createElement('video');
    v.muted = true; v.defaultMuted = true; v.setAttribute('muted', '');
    v.playsInline = true; v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', '');
    v.preload = 'auto'; v.loop = false; v.decoding = 'async';
    v.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block;opacity:1;background:#05070a;transform:translateZ(0);backface-visibility:hidden;';
    return v;
  }
  function vwPlay(v) { if (!v) return; const p = v.play(); if (p && p.catch) p.catch(() => vwUnlockOnce()); }
  function vwAttach(v) {
    v.addEventListener('ended', () => vwEnded(v));
    v.addEventListener('timeupdate', () => vwTick(v));
    v.addEventListener('error', () => {
      const layer = v.parentNode;
      if (layer && !layer.querySelector('.wp-vfallback')) {
        const fb = document.createElement('div');
        fb.className = 'wp-vfallback';
        fb.style.display = 'block';
        layer.appendChild(fb);
      }
      v.style.display = 'none';
    });
  }
  function vwTick(v) {
    const vw = S.videoWallpaper;
    if (vw.cur !== v || document.hidden) return;
    const d = v.duration;
    if (!isFinite(d) || d <= 0) return;
    const rem = d - v.currentTime;
    if (!vw.next && rem <= 4.5) vwPrepare(v);
    if (vw.next && !vw.fading && rem <= 2) vwStartFade();
    if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(() => vwTick(v));
  }
  function vwPrepare(v) {
    const vw = S.videoWallpaper;
    if (vw.next) return;
    const layer = v.parentNode; if (!layer) return;
    const n = makeVideo();
    n.src = vwSrc();
    n.style.opacity = '0'; n.style.zIndex = '2';
    v.style.zIndex = '1';
    layer.appendChild(n);
    vw.next = n; vwAttach(n);
  }
  function vwStartFade() {
    const vw = S.videoWallpaper;
    const n = vw.next;
    if (!n || vw.fading) return;
    vw.fading = true;
    n.style.transition = 'opacity 2s linear';
    vwPlay(n);
    requestAnimationFrame(() => requestAnimationFrame(() => { n.style.opacity = '1'; }));
  }
  function vwEnded(v) {
    const vw = S.videoWallpaper;
    if (vw.cur !== v) return;
    v.pause();
    let n = vw.next;
    if (!n) {
      const layer = v.parentNode; if (!layer) return;
      n = makeVideo(); n.src = vwSrc();
      n.style.opacity = '0'; n.style.zIndex = '2';
      layer.appendChild(n);
      vw.next = n; vwAttach(n);
      n.style.transition = 'opacity .6s linear';
      vwPlay(n);
      requestAnimationFrame(() => requestAnimationFrame(() => { n.style.opacity = '1'; }));
    }
    let done = false;
    const finish = () => {
      if (done) return; done = true;
      n.style.transition = 'none'; n.style.opacity = '1'; n.style.zIndex = '';
      vw.cur = n; vw.next = null; vw.fading = false;
      requestAnimationFrame(() => {
        try { v.pause(); v.removeAttribute('src'); v.load(); v.remove(); } catch (e) {}
        vwTick(n);
      });
    };
    n.addEventListener('transitionend', finish, { once: true });
    setTimeout(finish, 2300);
  }
  function stopVideoWallpaper() {
    const vw = S.videoWallpaper;
    vw.cur = null; vw.next = null; vw.fading = false;
    const host = $('wallpaper'); if (!host) return;
    host.querySelectorAll('video').forEach(v => { try { v.pause(); v.removeAttribute('src'); v.load(); v.remove(); } catch (e) {} });
  }
  function vwVisibility() {
    const vw = S.videoWallpaper;
    if (S.settings.wallpaper !== 'livewall') return;
    if (document.hidden) { vw.cur?.pause(); vw.next?.pause(); }
    else { if (vw.cur) vwPlay(vw.cur); if (vw.fading && vw.next) vwPlay(vw.next); }
  }
  let wpCache = { id: null, url: null };
  async function renderWallpaper() {
    const host = $('wallpaper');
    if (!host) return;
    if (S.settings.wallpaper === 'photo' && S.settings.wallpaperPhoto) {
      const id = S.settings.wallpaperPhoto;
      if (wpCache.id !== id) {
        const f = await db.get('files', id);
        if (wpCache.url) URL.revokeObjectURL(wpCache.url);
        wpCache = f && f.blob ? { id, url: URL.createObjectURL(f.blob) } : { id: null, url: null };
      }
      if (wpCache.url) {
        stopVideoWallpaper();
        host.innerHTML = `<div class="wp-layer"><img class="wp-photo" src="${wpCache.url}" alt=""></div><div class="wp-shade"></div>`;
        applyWallpaperStyle();
        return;
      }
    }
    stopVideoWallpaper();
    host.innerHTML = `<div class="wp-layer"></div><div class="wp-shade"></div>`;
    const layer = host.querySelector('.wp-layer');
    const cur = makeVideo();
    cur.src = vwSrc(); cur.style.zIndex = '1';
    layer.appendChild(cur);
    S.videoWallpaper.cur = cur;
    vwAttach(cur); vwPlay(cur);
    if (cur.requestVideoFrameCallback) cur.requestVideoFrameCallback(() => vwTick(cur));
    applyWallpaperStyle();
  }
  function applyWallpaperStyle() {
    const host = $('wallpaper');
    const layer = host.querySelector('.wp-layer'), shade = host.querySelector('.wp-shade');
    if (!layer) return;
    const c = S.settings.wallpaperCrop || { x: 0, y: 0, zoom: 1 };
    const blur = +S.settings.wallpaperBlur || 0, dim = +S.settings.wallpaperDim || 0;
    layer.style.filter = blur ? `blur(${blur}px)` : 'none';
    layer.style.transform = blur ? `scale(${(1 + blur / 45).toFixed(3)})` : 'none';
    const img = layer.querySelector('img.wp-photo');
    if (img) img.style.transform = `translate(${c.x}%, ${c.y}%) scale(${c.zoom})`;
    if (shade) shade.style.opacity = dim;
  }
  S.renderWallpaper = renderWallpaper;
  S.applyWallpaperStyle = applyWallpaperStyle;

  function applyVisual(key, v) {
    switch (key) {
      case 'theme': applyTheme(v); refreshIcons(); break;
      case 'wallpaper': case 'wallpaperPhoto': renderWallpaper(); break;
      case 'wallpaperCrop': case 'wallpaperBlur': case 'wallpaperDim': applyWallpaperStyle(); break;
      case 'brightness': $('dim').style.opacity = (1 - v) * .72; break;
      case 'motion': $('screen').dataset.motion = v ? 'on' : 'off'; break;
      case 'blur': $('screen').dataset.blur = v ? 'on' : 'off'; break;
      case 'pressRound': $('screen').dataset.press = v ? 'on' : 'off'; break;
      case 'fontMorph': scheduleScan(); break;
      case 'showQuick': case 'showWidget': if (!S.editing) renderHome(); break;
      case 'sound': case 'volume': case 'appVolumes': ui.sound.sync(); renderStatus(); break;
      case 'gyroScroll': renderStatus(); break;
      case 'format24': case 'showSeconds': renderStatus(); tickClock(); break;
    }
  }
  function applyAll() { Object.entries(S.settings).forEach(([k, v]) => applyVisual(k, v)); }

  function deviceNotify(title, body, tag) {
    try {
      if (!S.settings.realNotifications) return;
      if (!('Notification' in window) || Notification.permission !== 'granted') return;
      if (document.visibilityState === 'visible' && !S.locked) return;
      const n = new Notification(title, { body, tag: tag || 'shnuk', icon: 'logo.png', badge: 'logo.png' });
      n.onclick = () => { try { window.focus(); } catch (e) {} n.close(); };
    } catch (e) {}
  }
  S.notify = async ({ app = 'system', title, body = '', critical = false, silent = false }) => {
    const rec = { id: ui.uid(), app, title, body, createdAt: Date.now(), read: false };
    await db.put('notifications', rec);
    bus.emit('notifications');
    deviceNotify(title, body, rec.id);
    if (silent) return;
    if (!critical && document.hidden) return;
    ui.sound.play('window', app);
  };

  const slug = s => String(s || 'app').toLowerCase().replace(/[^a-z0-9а-яё]+/gi, '-').replace(/^-|-$/g, '').slice(0, 28) || 'app';
  S.slug = slug;
  async function hashCode(code) {
    try {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(code || '')));
      return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
    } catch (e) {
      let h = 0x811c9dc5; const s = String(code || '');
      for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
      return ('00000000' + h.toString(16)).slice(-8);
    }
  }
  function userMount(rec) {
    return (root, ctx) => {
      root.innerHTML = `<iframe class="user-frame" data-frame title="${ui.esc(rec.name)}" sandbox="allow-scripts allow-forms allow-modals allow-popups allow-pointer-lock allow-downloads"></iframe>`;
      const frame = root.querySelector('[data-frame]');
      const token = 'u' + Math.random().toString(36).slice(2);
      const storeKey = 'uapp:' + rec.id;
      let store = {};
      db.get('settings', storeKey).then(r => { if (r && r.value && typeof r.value === 'object') store = r.value; }).catch(() => {});
      const onMsg = async ev => {
        if (ev.source !== frame.contentWindow) return;
        const d = ev.data || {};
        if (d.shnuk !== 'app' || d.token !== token) return;
        const reply = (ok, value, error) => { try { frame.contentWindow.postMessage({ shnuk: 'app-reply', token, id: d.id, ok, value, error }, '*'); } catch (e) {} };
        try {
          if (d.method === 'notify') {
            await S.notify({ app: rec.id, title: String(d.params?.title || rec.name).slice(0, 80), body: String(d.params?.body || '').slice(0, 240) });
            reply(true, true);
          } else if (d.method === 'get') reply(true, store[d.params?.key] ?? null);
          else if (d.method === 'set') {
            store[d.params?.key] = d.params?.value;
            await db.put('settings', { key: storeKey, value: store });
            reply(true, true);
          } else if (d.method === 'close') { reply(true, true); S.goHome(); }
          else reply(false, null, 'неизвестный метод');
        } catch (e) { reply(false, null, String(e.message || e)); }
      };
      window.addEventListener('message', onMsg);
      const build = () => { frame.srcdoc = userDoc(rec, token, S.settings.theme); };
      build();
      ctx.cleanup(() => window.removeEventListener('message', onMsg));
      return {
        back() { S.goHome(); return true; },
        reload() { build(); ui.sound.play('tap', rec.id); }
      };
    };
  }
  function userDoc(rec, token, theme) {
    const bridge = `<script>(function(){var T=${JSON.stringify(token)},P=window.parent,s=0,p={};
function call(m,a){return new Promise(function(res,rej){var i=++s;p[i]={res:res,rej:rej};P.postMessage({shnuk:'app',token:T,id:i,method:m,params:a},'*');});}
window.addEventListener('message',function(e){var d=e.data||{};if(d.shnuk!=='app-reply'||d.token!==T)return;var q=p[d.id];if(!q)return;delete p[d.id];d.ok?q.res(d.value):q.rej(new Error(d.error));});
window.Shnuk={notify:function(o){return call('notify',typeof o==='string'?{title:o}:o)},storage:{get:function(k){return call('get',{key:k})},set:function(k,v){return call('set',{key:k,value:v})}},close:function(){return call('close')},theme:${JSON.stringify(theme)}};
window.shnuk_notify=function(t,b){return window.Shnuk.notify({title:t,body:b})};
})();<\/script>`;
    const base = `<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>
html,body{margin:0;height:100%;font-family:"Segoe UI",system-ui,sans-serif;background:${theme === 'dark' ? '#12151b;color:#eef2f7' : '#fff;color:#111'};}
body{padding:14px;box-sizing:border-box}button{font:inherit;padding:9px 15px;background:#e10600;color:#fff;border:0;cursor:pointer}
input,textarea{font:inherit;padding:8px;border:1px solid rgba(128,128,128,.4);background:transparent;color:inherit}
#out{white-space:pre-wrap;font-family:Consolas,monospace;font-size:13px;margin-top:12px}
</style>`;
    const code = String(rec.code || '');
    if (rec.kind === 'html') {
      if (/<html[\s>]/i.test(code)) {
        let out = code;
        out = /<head[^>]*>/i.test(out) ? out.replace(/<head([^>]*)>/i, `<head$1>${base}${bridge}`) : out.replace(/<html([^>]*)>/i, `<html$1><head>${base}${bridge}</head>`);
        return out;
      }
      return `<!doctype html><html data-theme="${theme}"><head>${base}${bridge}</head><body>${code}</body></html>`;
    }
    if (rec.kind === 'react') {
      return `<!doctype html><html data-theme="${theme}"><head>${base}${bridge}
<script crossorigin src="https://unpkg.com/react@18/umd/react.production.min.js"><\/script>
<script crossorigin src="https://unpkg.com/react-dom@18/umd/react-dom.production.min.js"><\/script>
<script src="https://unpkg.com/@babel/standalone/babel.min.js"><\/script></head>
<body><div id="root"></div><script type="text/babel" data-presets="react">${code}
try{const R=window.React,DR=window.ReactDOM;const C=typeof App!=='undefined'?App:(typeof Main!=='undefined'?Main:null);
if(C)DR.createRoot(document.getElementById('root')).render(R.createElement(C));}catch(e){document.getElementById('root').textContent='Ошибка: '+e.message}
<\/script></body></html>`;
    }
    if (rec.kind === 'python') {
      return `<!doctype html><html data-theme="${theme}"><head>${base}${bridge}
<script src="https://cdn.jsdelivr.net/pyodide/v0.26.2/full/pyodide.js"><\/script></head>
<body><div id="out">Загрузка Python…</div><script>
(async function(){var out=document.getElementById('out');
try{var py=await loadPyodide();py.globals.set('shnuk_notify',function(t,b){window.Shnuk.notify({title:String(t),body:String(b||'')})});
py.setStdout({batched:function(s){out.textContent+=s+'\\n'}});out.textContent='';
await py.runAsync(${JSON.stringify(code)});}catch(e){out.textContent='Ошибка: '+(e.message||e)}})();
<\/script></body></html>`;
    }
    return `<!doctype html><html data-theme="${theme}"><head>${base}${bridge}</head><body><div id="app"></div><div id="out"></div><script>
try{${code}}catch(e){document.getElementById('out').textContent='Ошибка: '+e.message}
<\/script></body></html>`;
  }
  async function loadUserApps() {
    const list = await db.getAll('apps');
    S.userApps = list.sort((a, b) => b.updatedAt - a.updatedAt);
    Object.keys(R).forEach(k => { if (R[k].user) delete R[k]; });
    S.userApps.forEach(a => {
      R[a.id] = { id: a.id, name: a.name, icon: a.iconData ? null : 'files', iconData: a.iconData || null, available: true, user: true, kind: a.kind, desc: a.desc || 'Программа для Shnuk OS.', mount: userMount(a), onBack(i) { return i.back(); } };
    });
    const known = cleanLayout(S.settings.homeLayout);
    S.userApps.forEach(a => { if (!known.includes(a.id)) known.push(a.id); });
    S.settings.homeLayout = known;
    bus.emit('apps');
  }
  S.reloadApps = loadUserApps;
  S.installApp = async (payload, opts = {}) => {
    const name = String(payload.name || 'Программа').trim().slice(0, 40) || 'Программа';
    const kind = ['js','html','react','python'].includes(payload.kind) ? payload.kind : 'html';
    const code = String(payload.code || '');
    const hash = await hashCode(code);
    const all = await db.getAll('apps');
    const same = (payload.id && all.find(a => a.id === payload.id)) || all.find(a => a.name.toLowerCase() === name.toLowerCase());
    const now = Date.now();
    const rec = same
      ? { ...same, name, kind, code, hash, iconData: payload.iconData ?? same.iconData, desc: payload.desc || same.desc, source: payload.source || same.source || 'local', updatedAt: now, version: (same.version || 1) + (same.hash === hash ? 0 : 1) }
      : { id: payload.id || ('u-' + slug(name) + '-' + Math.random().toString(36).slice(2, 6)), name, kind, code, hash, iconData: payload.iconData || null, desc: payload.desc || '', source: payload.source || 'local', createdAt: now, updatedAt: now, version: 1 };
    await db.put('apps', rec);
    if (S.open.has(rec.id)) S.closeApp(rec.id);
    await loadUserApps();
    if (!S.settings.homeLayout.includes(rec.id)) await S.set('homeLayout', [...S.settings.homeLayout, rec.id]);
    if (!S.editing) renderHome();
    if (!opts.quiet) await S.notify({ app: 'world', title: same ? 'Программа обновлена' : 'Программа установлена', body: name + ' · версия ' + rec.version, silent: true });
    return { app: rec, updated: !!same, sameCode: same ? same.hash === hash : false };
  };
  S.removeApp = async id => {
    const rec = await db.get('apps', id);
    if (!rec) return false;
    if (S.open.has(id)) S.closeApp(id);
    await db.del('apps', id);
    await S.set('homeLayout', (S.settings.homeLayout || []).filter(x => x !== id));
    await loadUserApps();
    renderHome();
    return rec;
  };
  S.exportApp = async id => {
    const rec = await db.get('apps', id);
    if (!rec) return false;
    ui.download(slug(rec.name) + '.shnuk', JSON.stringify({ shnuk: 'app', format: 1, exportedAt: new Date().toISOString(), app: { id: rec.id, name: rec.name, kind: rec.kind, code: rec.code, hash: rec.hash, iconData: rec.iconData, desc: rec.desc, version: rec.version } }, null, 2), 'application/x-shnuk-app');
    return true;
  };
  S.parseShnuk = async text => {
    let data;
    try { data = JSON.parse(text); } catch (e) { throw new Error('файл повреждён: это не JSON'); }
    if (data?.shnuk !== 'app' || !data.app) throw new Error('это не пакет программы Shnuk');
    const a = data.app;
    if (!a.name || typeof a.code !== 'string') throw new Error('в пакете нет названия или кода');
    return a;
  };

  S.offerUpdate = async () => {
    const b = window.ShnukBoot;
    if (!b || b.info.mode !== 'update' || S._updateShown) return;
    S._updateShown = true;
    let infoW = window.ShnukUpdate || { title: 'Доступно обновление', description: 'Установленная сборка отличается от веб-версии.', banner: 'update-banner.png' };
    try {
      const res = await fetch('update-window.js?shnuk=' + Date.now(), { cache: 'no-store' });
      if (res.ok) {
        const text = await res.text();
        const prev = window.ShnukUpdate;
        try { (new Function(text))(); if (window.ShnukUpdate) infoW = window.ShnukUpdate; } catch (e) { window.ShnukUpdate = prev; }
      }
    } catch (e) {}
    const body = document.createElement('div');
    body.innerHTML = `
      <img class="upd-banner" src="${ui.esc(infoW.banner)}" alt="" onerror="this.style.display='none'">
      <div class="upd-title">${ui.esc(infoW.title)}</div>
      <div class="upd-desc">${ui.esc(infoW.description)}</div>
      <p class="sheet-text">Установленная в память устройства сборка отличается от веб-версии. Можно обновиться сейчас — система перезапустится с новой сборкой.</p>`;
    ui.sheet({ title: 'обновление системы', body, actions: [{ label: 'не сейчас', kind: 'ghost' }, { label: 'обновить', onClick: async c => { c(); await b.applyUpdate(); } }] });
  };

  function renderStatus() {
    const st = S.settings;
    $('statusbar').innerHTML = `
      <div class="sb-left">
        <button class="sb-time" id="sb-time" aria-label="открыть часы"></button>
        <button class="sb-chip hidden" id="sb-timer" aria-label="таймер">${ui.icon('timer')}<span></span></button>
        <button class="sb-dot ${S._unread ? '' : 'hidden'}" id="sb-dot" aria-label="уведомления: ${S._unread}"><i></i></button>
      </div>
      <div class="sb-right">
        ${st.gyroScroll ? `<span class="sb-btn">${ui.icon('gyro')}</span>` : ''}
        <button class="sb-btn" id="sb-mute" aria-label="${st.sound ? 'выключить звук' : 'включить звук'}">${ui.icon(st.sound ? 'speaker' : 'speakerOff')}</button>
        <span class="sb-bat"><span>${Math.round(S._bat.level * 100)}%</span>${ui.battery(S._bat.level, S._bat.charging)}</span>
      </div>`;
    tickClock(); updateTimerChip();
  }
  function tickClock() {
    const d = new Date(), st = S.settings;
    const t = $('sb-time'); if (t) t.textContent = ui.fmtTime(d);
    const wt = $('w-time');
    if (wt) wt.innerHTML = ui.digits(ui.fmtTime(d)) + (st.showSeconds ? `<span class="w-sec">${ui.pad(d.getSeconds())}</span>` : '');
    const wd = $('w-date'); if (wd) wd.textContent = ui.dateLong(d);
    if (S.locked) {
      const lt = $('lk-time'); if (lt) lt.innerHTML = ui.digits(ui.fmtTime(d));
      const ld = $('lk-date'); if (ld) ld.textContent = ui.dateLong(d);
    }
  }
  async function refreshUnread() {
    const all = await db.getAll('notifications');
    S._unread = all.filter(n => !n.read).length;
    const dot = $('sb-dot');
    if (dot) { dot.classList.toggle('hidden', !S._unread); dot.setAttribute('aria-label', `уведомления: ${S._unread}`); }
  }
  function initBattery() {
    if (navigator.getBattery) navigator.getBattery().then(b => {
      const up = () => { S._bat = { level: b.level, charging: b.charging }; renderStatus(); };
      up(); b.addEventListener('levelchange', up); b.addEventListener('chargingchange', up);
    }).catch(() => {});
  }

  function tileHTML(id, i, edit = false, slot = false) {
    const a = R[id]; if (!a) return '';
    return `<button class="tile ${edit ? '' : 'stagger'} ${slot ? 'drag-slot' : ''}" style="--i:${i}" data-app="${id}" aria-label="${ui.esc(a.name)}">
      <span class="tile-shell">
        <span class="tile-ic">${ui.appIcon(a.icon, a.iconData)}</span>
        ${edit ? `<span class="tile-badge" data-remove="${id}" aria-label="убрать с рабочего стола">${ui.icon('minus')}</span><span class="tile-grip">${ui.icon('grip')}</span>` : ''}
      </span>
      <span class="tile-label">${ui.esc(a.name)}</span>${a.available ? '' : '<span class="soon">скоро</span>'}
    </button>`;
  }
  function renderHome() {
    const layout = S.editing ? S._editOrder : getLayout();
    const rest = Object.values(R).filter(a => !layout.includes(a.id));
    $('screen').dataset.edit = S.editing ? 'on' : 'off';
    $('home').innerHTML = `
      <div class="home-scroll scroll">
        ${S.editing ? `
          <div class="edit-bar"><span class="edit-title">редактирование</span>
            <button class="btn small ghost" data-edit-reset>сбросить</button>
            <button class="btn small" data-edit-done>готово</button></div>
          <p class="edit-sub">перетаскивайте значки. минус убирает приложение с рабочего стола — оно останется в меню.</p>
          <div class="group edit-widget"><div class="row"><span class="row-ic">${ui.icon('clock')}</span>
            <div class="row-main"><div class="row-label">виджет часов</div><div class="row-sub">время и дата на рабочем столе</div></div>
            <button class="switch" role="switch" aria-checked="${S.settings.showWidget}" data-widget-switch><span class="knob"></span></button></div></div>
          <div class="group edit-widget"><div class="row"><span class="row-ic">${ui.icon('edit')}</span>
            <div class="row-main"><div class="row-label">быстрая заметка</div><div class="row-sub">Виджет заметки с правкой прямо на экране</div></div>
            <button class="switch" role="switch" aria-checked="${S.settings.showQuick}" data-quick-switch><span class="knob"></span></button></div></div>` : ''}
        ${S.settings.showWidget ? `<div class="widget"><div class="w-time" id="w-time"></div><div class="w-date" id="w-date"></div></div>` : ''}
        ${S.settings.showQuick && !S.editing ? quickHTML() : ''}
        <div class="app-grid">${layout.map((id, i) => tileHTML(id, i + 1, S.editing, id === S._slot)).join('')}</div>
        ${!layout.length && !S.editing ? `<div class="home-empty">${ui.icon('grid')}<div class="home-empty-t">рабочий стол пуст</div><div class="home-empty-s">удерживайте фон стола, чтобы добавить приложения</div></div>` : ''}
        ${S.editing ? `<div class="edit-tray"><div class="sec">добавить на рабочий стол</div>
          ${rest.length ? `<div class="edit-tray-grid">${rest.map(a => `<button class="add-chip" data-add="${a.id}">${ui.appIcon(a.icon, a.iconData)}${ui.esc(a.name)}<span class="plus">${ui.icon('plus')}</span></button>`).join('')}</div>` : '<div class="edit-tray-empty">все приложения уже на столе</div>'}</div>` : ''}
      </div>`;
    $('home').classList.toggle('editing', S.editing);
    bindQuick();
    tickClock(); scheduleScan();
  }
  function enterEdit() {
    if (S.locked || S.active || S.editing) return;
    closeDrawer(); closeRecents(); closeCC();
    S.editing = true; S._editOrder = [...getLayout()];
    renderHome();
    $('home').classList.add('edit-enter');
    setTimeout(() => $('home').classList.remove('edit-enter'), 650);
    ui.sound.play('window'); ui.haptic(12);
  }
  function exitEdit() {
    if (!S.editing) return;
    S.editing = false; S._editOrder = null;
    renderHome(); ui.sound.play('swipe'); ui.haptic(6);
  }
  S.exitEdit = exitEdit;
  function flipMove(grid, mutate) {
    const kids = [...grid.children];
    const before = kids.map(k => k.getBoundingClientRect());
    mutate();
    [...grid.children].forEach(k => {
      const i = kids.indexOf(k); if (i < 0) return;
      const b = before[i], a = k.getBoundingClientRect();
      const dx = b.left - a.left, dy = b.top - a.top;
      if (dx || dy) {
        k.style.transition = 'none';
        k.style.transform = `translate(${dx}px,${dy}px)`;
        requestAnimationFrame(() => { k.style.transition = ''; k.style.transform = ''; });
      }
    });
  }
  function bindHome() {
    const home = $('home');
    let hs = null, suppress = false, ghost = null;
    const killGhost = () => { ghost?.remove(); ghost = null; };
    const moveGhost = e => {
      if (!ghost) return;
      const r = $('screen').getBoundingClientRect();
      ghost.style.left = (e.clientX - r.left) + 'px';
      ghost.style.top = (e.clientY - r.top) + 'px';
    };
    const reorderAt = e => {
      const grid = home.querySelector('.app-grid'); if (!grid || !hs.ph) return;
      const r = grid.getBoundingClientRect();
      const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').length || 4;
      const rows = Math.max(1, Math.ceil(S._editOrder.length / cols));
      const col = clamp(Math.floor((e.clientX - r.left) / (r.width / cols)), 0, cols - 1);
      const row = clamp(Math.floor((e.clientY - r.top) / (r.height / rows)), 0, rows - 1);
      const idx = clamp(row * cols + col, 0, S._editOrder.length - 1);
      const kids = [...grid.children];
      const cur = kids.indexOf(hs.ph);
      if (idx !== cur && cur >= 0) {
        flipMove(grid, () => {
          grid.insertBefore(hs.ph, (idx > cur ? kids[idx + 1] : kids[idx]) || null);
          S._editOrder = [...grid.children].map(c => c.dataset.app);
        });
        ui.haptic(4);
      }
    };
    home.addEventListener('pointerdown', e => {
      if (S.locked || S.active) return;
      if (e.target.closest('[data-qn]')) { hs = null; return; }
      const tile = e.target.closest('.tile[data-app]');
      const onBadge = !!e.target.closest('[data-remove]');
      hs = { x: e.clientX, y: e.clientY, t: performance.now(), moved: false, mode: null, ph: null, lp: 0, lpFired: false, dx: 0, dy: 0, pid: e.pointerId };
      if (S.editing) {
        if (tile && !onBadge) {
          hs.mode = 'editdrag'; hs.id = tile.dataset.app; hs.ph = tile;
          try { home.setPointerCapture(e.pointerId); } catch (err) {}
          e.preventDefault();
        }
        return;
      }
      if (tile) hs.lp = setTimeout(() => { if (hs && !hs.moved) { hs.lpFired = true; suppress = true; ui.haptic(12); appInfo(R[tile.dataset.app]); } }, 520);
      else if (!e.target.closest('button,input,textarea')) hs.lp = setTimeout(() => { if (hs && !hs.moved) { hs = null; enterEdit(); } }, 600);
    });
    home.addEventListener('pointermove', e => {
      if (!hs || e.pointerId !== hs.pid) return;
      const dx = e.clientX - hs.x, dy = e.clientY - hs.y;
      hs.dx = dx; hs.dy = dy;
      if (!hs.moved && Math.hypot(dx, dy) > 8) {
        hs.moved = true; clearTimeout(hs.lp);
        if (hs.mode === 'editdrag') {
          hs.ph.classList.add('drag-slot');
          killGhost();
          ghost = document.createElement('div');
          ghost.className = 'drag-ghost';
          ghost.innerHTML = `<span class="tile-shell"><span class="tile-ic">${ui.appIcon(R[hs.id].icon, R[hs.id].iconData)}</span></span><span class="tile-label">${ui.esc(R[hs.id].name)}</span>`;
          $('screen').appendChild(ghost);
          moveGhost(e); ui.haptic(8);
        }
      }
      if (!hs.moved) return;
      if (!hs.mode && !S.editing && Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx) * 1.05) {
        hs.mode = dy < 0 ? 'up' : 'down';
        try { home.setPointerCapture(e.pointerId); } catch (err) {}
      }
      if (hs.mode === 'editdrag' && ghost) { moveGhost(e); reorderAt(e); return; }
      if (hs.mode === 'up') {
        const d = $('drawer'), H = d.offsetHeight || 600;
        const p = Math.min(1, -dy / H);
        home.classList.add('dragging');
        home.style.transform = `translateY(${dy * .07}px) scale(${1 - p * .03})`;
        home.style.filter = `blur(${p * 5}px)`;
        d.classList.add('dragging');
        d.style.transform = `translateY(${Math.max(0, H + dy)}px)`;
      } else if (hs.mode === 'down') {
        const p = Math.min(1, dy / 260);
        home.classList.add('dragging');
        home.style.transform = `translateY(${dy * .12}px) scale(${1 - p * .02})`;
        home.style.filter = `blur(${p * 6}px)`;
        const cc = $('cc');
        cc.classList.add('dragging');
        cc.style.opacity = String(p);
        cc.style.filter = `blur(${(1 - p) * 16}px)`;
        cc.style.transform = `scale(${1.02 - p * .02})`;
      }
    });
    const finish = () => {
      if (!hs) return;
      clearTimeout(hs.lp);
      const s = hs; hs = null;
      const reset = () => {
        home.classList.remove('dragging');
        home.style.transform = ''; home.style.filter = '';
        const d = $('drawer'); d.classList.remove('dragging'); d.style.transform = '';
        const cc = $('cc'); cc.classList.remove('dragging'); cc.style.opacity = ''; cc.style.filter = ''; cc.style.transform = '';
      };
      if (s.mode === 'up' || s.mode === 'down') {
        const quick = performance.now() - s.t < 320;
        reset(); ui.sound.play('swipe'); suppress = true;
        if (s.mode === 'up') { if (-s.dy > 80 || (quick && s.dy < -44)) openDrawer(); }
        else { if (s.dy > 80 || (quick && s.dy > 44)) openCC(); }
        return;
      }
      if (s.lpFired) return;
      if (s.mode === 'editdrag') {
        killGhost();
        s.ph?.classList.remove('drag-slot');
        S.set('homeLayout', [...S._editOrder]);
        suppress = true; ui.sound.play('tap'); ui.haptic(8);
      }
    };
    home.addEventListener('pointerup', finish);
    home.addEventListener('pointercancel', () => {
      if (!hs) return;
      clearTimeout(hs.lp);
      const s = hs; hs = null;
      killGhost();
      home.classList.remove('dragging'); home.style.transform = ''; home.style.filter = '';
      $('drawer').classList.remove('dragging'); $('drawer').style.transform = '';
      const cc = $('cc'); cc.classList.remove('dragging'); cc.style.opacity = ''; cc.style.filter = ''; cc.style.transform = '';
      if (s.mode === 'editdrag') s.ph?.classList.remove('drag-slot');
    });
    home.addEventListener('click', async e => {
      if (e.target.closest('[data-qn-open]')) { suppress = false; S.openApp('notes', { id: S.quick?.id || null, quick: true }); return; }
      if (e.target.closest('[data-qn]')) { suppress = false; return; }
      if (suppress) { suppress = false; return; }
      if (S.editing) {
        const rm = e.target.closest('[data-remove]');
        if (rm) {
          const id = rm.dataset.remove;
          S._editOrder = S._editOrder.filter(x => x !== id);
          await S.set('homeLayout', [...S._editOrder]);
          renderHome(); ui.haptic(6); return;
        }
        const add = e.target.closest('[data-add]');
        if (add) {
          S._editOrder.push(add.dataset.add);
          await S.set('homeLayout', [...S._editOrder]);
          renderHome(); ui.sound.play('tap'); return;
        }
        if (e.target.closest('[data-edit-done]')) return exitEdit();
        if (e.target.closest('[data-edit-reset]')) return ui.confirm('сброс рабочего стола', 'Вернуть стандартный порядок приложений.', 'сбросить', async () => {
          await S.set('homeLayout', S.homeDefault());
          await S.set('showWidget', true);
          await S.set('showQuick', true);
          S._editOrder = [...getLayout()];
          renderHome();
        });
        if (e.target.closest('[data-widget-switch]')) { await S.set('showWidget', !S.settings.showWidget); renderHome(); ui.sound.play('tap'); return; }
        if (e.target.closest('[data-quick-switch]')) { await S.set('showQuick', !S.settings.showQuick); renderHome(); ui.sound.play('tap'); return; }
        return;
      }
      const tile = e.target.closest('.tile[data-app]');
      if (tile) S.openApp(tile.dataset.app);
    });
  }

  function buildDrawer() {
    const sorted = Object.values(R).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
    $('drawer').innerHTML = `
      <div class="dr-head">
        <div class="dr-title-row"><span class="dr-title">меню приложений</span>
          <button class="hact" data-close aria-label="закрыть">${ui.icon('chevD')}</button></div>
        <div class="search-box">${ui.icon('search')}<input type="text" placeholder="поиск приложений" aria-label="поиск"></div>
      </div>
      <div class="dr-body scroll">
        <div class="dr-sec">все приложения</div>
        <div class="dr-grid">${sorted.map((a, i) => tileHTML(a.id, i)).join('')}</div>
        <div class="dr-none hidden">ничего не найдено</div>
      </div>`;
    const drawer = $('drawer');
    drawer.querySelectorAll('.tile-label').forEach(l => l.style.color = 'var(--ink)');
    let lp = 0, fired = false, sx = 0, sy = 0;
    drawer.addEventListener('pointerdown', e => {
      const tile = e.target.closest('.tile[data-app]'); if (!tile) return;
      fired = false; sx = e.clientX; sy = e.clientY;
      clearTimeout(lp);
      lp = setTimeout(() => { fired = true; ui.haptic(12); appInfo(R[tile.dataset.app]); }, 520);
    });
    drawer.addEventListener('pointermove', e => { if (Math.hypot(e.clientX - sx, e.clientY - sy) > 10) clearTimeout(lp); });
    drawer.addEventListener('pointerup', () => clearTimeout(lp));
    drawer.addEventListener('pointercancel', () => clearTimeout(lp));
    drawer.addEventListener('click', e => {
      const tile = e.target.closest('.tile[data-app]'); if (!tile) return;
      if (drawer._dragSuppress) return;
      if (fired) { fired = false; return; }
      S.openApp(tile.dataset.app);
    });
    drawer.querySelector('[data-close]').addEventListener('click', closeDrawer);
    const input = drawer.querySelector('input');
    input.addEventListener('input', () => {
      const q = input.value.trim().toLowerCase();
      drawer.querySelectorAll('.dr-grid .tile').forEach(t => t.classList.toggle('hidden', q && !R[t.dataset.app].name.toLowerCase().includes(q)));
      const any = [...drawer.querySelectorAll('.dr-grid .tile')].some(t => !t.classList.contains('hidden'));
      drawer.querySelector('.dr-none').classList.toggle('hidden', any);
    });
    const body = drawer.querySelector('.dr-body');
    let g = null;
    const onMove = e => {
      if (!g) return;
      const dx = e.clientX - g.x, dy = e.clientY - g.y;
      if (!g.mode) {
        if (Math.hypot(dx, dy) < 8) return;
        if (Math.abs(dy) <= Math.abs(dx)) { g = null; return; }
        g.mode = 'drag'; drawer._dragSuppress = true; drawer.classList.add('dragging');
      }
      const want = g.scroll - dy;
      if (want > 0) { body.scrollTop = want; g.off = 0; drawer.style.transform = ''; drawer.style.filter = ''; drawer.style.opacity = ''; }
      else {
        body.scrollTop = 0; g.off = -want;
        drawer.style.transform = `translateY(${g.off}px)`;
        drawer.style.filter = `blur(${Math.min(6, g.off / 45)}px)`;
        drawer.style.opacity = String(1 - Math.min(.35, g.off / 700));
      }
    };
    const onUp = e => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      if (!g) return;
      const s = g; g = null;
      drawer.classList.remove('dragging');
      drawer.style.transform = ''; drawer.style.filter = ''; drawer.style.opacity = '';
      const dy = (e.clientY ?? s.y) - s.y;
      const quick = performance.now() - s.t < 300;
      if (s.mode === 'drag') { ui.sound.play('swipe'); if (s.off > 0 && (s.off > 86 || (quick && dy > 56))) closeDrawer(); }
      setTimeout(() => { drawer._dragSuppress = false; }, 0);
    };
    drawer.addEventListener('pointerdown', e => {
      if (!S.drawerOpen || e.button > 0) return;
      if (e.target.closest('input,[data-close]')) return;
      g = { x: e.clientX, y: e.clientY, t: performance.now(), scroll: body.scrollTop, mode: null, off: 0 };
      drawer._dragSuppress = false;
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    });
  }
  function openDrawer() {
    if (S.locked || S.editing) return;
    closeRecents(); closeCC();
    S.drawerOpen = true;
    const d = $('drawer');
    d.classList.remove('open', 'dragging');
    d.style.transform = ''; d.style.filter = ''; d.style.opacity = '';
    void d.offsetWidth; d.classList.add('open');
    d.setAttribute('aria-hidden', 'false');
    refreshEdges(); updateChrome(); scheduleScan();
    ui.sound.play('window');
  }
  function closeDrawer() {
    if (!S.drawerOpen) return;
    S.drawerOpen = false;
    const d = $('drawer');
    d.classList.remove('open', 'dragging');
    d.style.transform = ''; d.style.filter = ''; d.style.opacity = '';
    d.setAttribute('aria-hidden', 'true');
    refreshEdges(); updateChrome();
    ui.sound.play('swipe');
  }

  function refreshEdges() {
    const show = !S.locked && (!!S.active || S.recentsOpen || S.drawerOpen);
    ['edge-left', 'edge-right'].forEach(id => { const e = $(id); if (e) { e.style.display = show ? 'block' : 'none'; e.style.zIndex = '70'; } });
  }
  function makeCtx(el, id) {
    const disposers = [];
    return {
      root: el, id, db, ui, sys: S, bus,
      close: () => S.closeApp(id), home: () => S.goHome(), open: (oid, p) => S.openApp(oid, p),
      toast: ui.toast, sheet: ui.sheet, sound: n => ui.sound.play(n, id),
      notify: n => S.notify({ app: id, ...n }),
      setInterval(f, ms) { const t = setInterval(f, ms); disposers.push(() => clearInterval(t)); return t; },
      on(e, f) { const off = bus.on(e, f); disposers.push(off); return off; },
      cleanup(f) { disposers.push(f); },
      dispose() { disposers.forEach(f => { try { f(); } catch (e) {} }); }
    };
  }
  S.openApp = (id, params) => {
    if (S.locked) return;
    const def = R[id]; if (!def) return;
    if (!def.available) { appInfo(def); return; }
    if (S.editing) exitEdit();
    closeDrawer(); closeRecents(); closeCC();
    if (S.active === id) { if (params) def.onParams?.(S.open.get(id).inst, params); return; }
    if (S.active) pauseWindow(S.active);
    let rec = S.open.get(id);
    if (!rec) {
      const el = document.createElement('div');
      el.className = 'app-window pre hidden';
      el.dataset.app = id;
      if (def.user) el.dataset.user = 'on';
      $('apps').appendChild(el);
      const ctx = makeCtx(el, id);
      let inst = {};
      try { inst = def.mount(el, ctx) || {}; }
      catch (err) {
        console.error(err);
        ctx.dispose(); el.remove();
        ui.sheet({ title: 'приложение не открылось', body: `<p class="sheet-text">${ui.esc(def.name)} · ${ui.esc(err.message || 'ошибка')}</p>`, actions: [{ label: 'понятно' }] });
        return;
      }
      rec = { el, ctx, inst, def };
      S.open.set(id, rec); S.order.push(id);
    }
    rec.last = Date.now();
    if (params) def.onParams?.(rec.inst, params);
    S.active = id;
    rec.el.classList.remove('hidden', 'leave');
    rec.el.classList.add('pre');
    if (params?.fromRecents) rec.el.classList.add('rounded-entry');
    void rec.el.offsetWidth;
    requestAnimationFrame(() => rec.el.classList.remove('pre', 'rounded-entry'));
    def.onResume?.(rec.inst);
    $('home').classList.add('dim');
    $('screen').classList.add('app-open');
    refreshEdges(); scheduleScan();
    S.set('recentApps', [id, ...(S.settings.recentApps || []).filter(x => x !== id)].slice(0, 5));
    ui.sound.play('window', id); ui.haptic(10);
  };
  function pauseWindow(id) {
    const rec = S.open.get(id); if (!rec) return;
    rec.def.onPause?.(rec.inst);
    rec.el.classList.add('leave');
    setTimeout(() => { if (S.active !== id) { rec.el.classList.add('hidden'); rec.el.classList.remove('leave', 'rounded-entry'); } }, 330);
  }
  S.goHome = () => {
    closeDrawer(); closeRecents();
    if (!S.active) { refreshEdges(); return; }
    const id = S.active; S.active = null;
    pauseWindow(id);
    $('home').classList.remove('dim');
    $('screen').classList.remove('app-open');
    refreshEdges(); ui.sound.play('swipe');
  };
  S.closeApp = id => {
    const rec = S.open.get(id); if (!rec) return;
    try { rec.def.onUnmount?.(rec.inst); } catch (e) {}
    rec.ctx.dispose();
    S.open.delete(id);
    S.order = S.order.filter(x => x !== id);
    rec.el.classList.add('leave');
    setTimeout(() => rec.el.remove(), 340);
    if (S.active === id) {
      S.active = null;
      $('home').classList.remove('dim');
      $('screen').classList.remove('app-open');
    }
    if (S.recentsOpen) renderRecents();
    refreshEdges(); ui.sound.play('swipe');
  };
  S.closeAll = () => [...S.open.keys()].forEach(S.closeApp);

  function appInfo(def) {
    const running = S.open.has(def.id);
    const body = document.createElement('div');
    body.innerHTML = `
      <div class="info-head"><span class="info-ic">${ui.appIcon(def.icon, def.iconData)}</span>
        <div><div class="info-name">${ui.esc(def.name)}</div>
        <div class="info-status">${def.available ? '<span class="chip-ok">установлено</span>' : '<span class="soon">в разработке</span>'}</div></div></div>
      <p class="sheet-text">${ui.esc(def.desc || '')}</p>
      ${def.user ? `<p class="sheet-text" style="margin-top:10px">Программа · ${ui.esc(def.kind || 'html')}. Открывается на весь экран: домой — свайп вверх по нижней панели или касание по ней, назад — свайп от края экрана.</p>` : ''}`;
    const actions = def.available
      ? [{ label: 'открыть', onClick: c => { c(); S.openApp(def.id); } },
         ...(def.user ? [
           { label: 'перезапустить', kind: 'ghost', onClick: c => { c(); const r = S.open.get(def.id); if (r?.inst?.reload) r.inst.reload(); else S.openApp(def.id); } },
           { label: 'удалить', kind: 'ghost', onClick: c => { c(); ui.confirm('удалить программу', `«${def.name}» будет удалена из системы.`, 'удалить', () => S.removeApp(def.id)); } }
         ] : running ? [{ label: 'завершить', kind: 'ghost', onClick: c => { c(); S.closeApp(def.id); } }] : [])]
      : [{ label: 'понятно' }];
    ui.sheet({ title: 'о приложении', body, actions });
  }
  S.appInfo = appInfo;

  let recInertia = 0, recSuppress = false, recStep = 300;
  const recList = () => $('recents').querySelector('.rc-list');
  function stopRecInertia() { if (recInertia) { cancelAnimationFrame(recInertia); recInertia = 0; } }
  function snapRecents() {
    const l = recList(); if (!l) return;
    const cards = [...l.querySelectorAll('.rc,.rc-all')]; if (!cards.length) return;
    const center = l.scrollLeft + l.clientWidth / 2, lr = l.getBoundingClientRect();
    let best = 0, bd = Infinity;
    cards.forEach((c, i) => {
      const r = c.getBoundingClientRect();
      const cc = r.left - lr.left + l.scrollLeft + r.width / 2;
      const d = Math.abs(cc - center);
      if (d < bd) { bd = d; best = i; }
    });
    l.scrollTo({ left: best * recStep, behavior: 'smooth' });
  }
  function bindRecentsGestures() {
    const box = $('recents');
    if (box._bound) return;
    box._bound = true;
    let g = null;
    const onMove = e => {
      if (!g) return;
      const dx = e.clientX - g.x, dy = e.clientY - g.y;
      const l = recList();
      if (!g.mode) {
        if (Math.hypot(dx, dy) < 8) return;
        g.moved = true;
        g.mode = Math.abs(dx) > Math.abs(dy) ? 'scroll' : (g.card && dy < 0 ? 'close' : 'idle');
        if (g.mode === 'close') g.card.classList.add('dragging');
      }
      if (g.mode === 'scroll' && l) {
        l.scrollLeft = g.sl - dx;
        const now = performance.now(), dt = Math.max(1, now - g.lt);
        g.vel = (g.lx - e.clientX) / dt * 16;
        g.lx = e.clientX; g.lt = now;
      } else if (g.mode === 'close' && g.card) {
        g.card.style.transform = `translateY(${dy}px)`;
        g.card.style.opacity = Math.max(.2, 1 + dy / 240);
      }
    };
    const onUp = e => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      if (!g) return;
      const s = g; g = null;
      const dy = (e.clientY ?? s.y) - s.y;
      if (s.mode === 'scroll') {
        recSuppress = true; stopRecInertia();
        let vel = clamp(s.vel, -80, 80);
        const step = () => {
          const l = recList();
          if (!l || !S.recentsOpen) { stopRecInertia(); return; }
          vel *= .9;
          if (Math.abs(vel) < .6) { recInertia = 0; snapRecents(); return; }
          l.scrollLeft += vel;
          recInertia = requestAnimationFrame(step);
        };
        if (Math.abs(vel) < 1) snapRecents(); else recInertia = requestAnimationFrame(step);
      } else if (s.mode === 'close' && s.card) {
        recSuppress = true;
        s.card.classList.remove('dragging');
        s.card.style.transform = ''; s.card.style.opacity = '';
        ui.sound.play('swipe');
        if (dy < -90) S.closeApp(s.card.dataset.id);
      } else if (s.moved) recSuppress = true;
    };
    box.addEventListener('pointerdown', e => {
      if (!S.recentsOpen || e.button > 0) return;
      if (e.target.closest('.rc-close')) return;
      const l = recList(); if (!l) return;
      stopRecInertia(); recSuppress = false;
      g = { x: e.clientX, y: e.clientY, lx: e.clientX, lt: performance.now(), sl: l.scrollLeft, vel: 0, mode: null, moved: false, card: e.target.closest('.rc') };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    });
    box.addEventListener('wheel', e => {
      if (!S.recentsOpen) return;
      const l = recList(); if (!l) return;
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (!d) return;
      e.preventDefault(); stopRecInertia();
      l.scrollLeft += d;
      clearTimeout(box._wheelT);
      box._wheelT = setTimeout(snapRecents, 140);
    }, { passive: false });
  }
  function makePreview(rec, scale, w, h) {
    const clone = rec.el.cloneNode(true);
    clone.classList.remove('pre', 'hidden', 'leave', 'dragging', 'rounded-entry');
    clone.removeAttribute('id'); clone.removeAttribute('data-app');
    clone.querySelectorAll('[id]').forEach(n => n.removeAttribute('id'));
    clone.querySelectorAll('video').forEach(v => { v.removeAttribute('src'); v.srcObject = null; });
    clone.querySelectorAll('iframe').forEach(f => f.remove());
    clone.querySelectorAll('canvas').forEach(c => { c.style.background = 'var(--field)'; });
    clone.style.cssText = `position:absolute;left:0;top:0;width:${w}px;height:${h}px;transform:scale(${scale});transform-origin:0 0;transition:none;pointer-events:none;opacity:1;filter:none;padding-top:var(--sb);padding-bottom:var(--nav);background:var(--bg);`;
    return clone;
  }
  function renderRecents() {
    stopRecInertia();
    const box = $('recents');
    bindRecentsGestures();
    const ids = [...S.order].reverse();
    if (!ids.length) {
      box.innerHTML = `<div class="rc-empty">${ui.icon('grid')}<p>нет открытых приложений</p><span class="rc-empty-s">откройте приложение — оно появится здесь</span></div>`;
      return;
    }
    box.innerHTML = `<div class="rc-list"></div><div class="rc-edge">${ui.icon('chevR')}</div>`;
    const list = box.querySelector('.rc-list'), edge = box.querySelector('.rc-edge');
    const appW = $('apps').clientWidth || 390, appH = $('apps').clientHeight || 700;
    const listW = box.clientWidth || 390, listH = box.clientHeight || 600;
    const peek = 22, gap = compact() ? 10 : 14, barH = compact() ? 30 : 36;
    let cardH = Math.max(150, listH - (compact() ? 16 : 24));
    let prevH = cardH - barH - 8 - 16;
    let scale = prevH / appH, cardW = appW * scale;
    const maxW = Math.max(140, listW - 2 * (peek + gap));
    if (cardW > maxW) { cardW = maxW; scale = cardW / appW; prevH = appH * scale; cardH = prevH + barH + 24; }
    recStep = cardW + gap;
    list.style.gap = gap + 'px';
    const padX = Math.max(peek + gap, (listW - cardW) / 2);
    list.style.paddingLeft = list.style.paddingRight = padX + 'px';
    ids.forEach(id => {
      const r = S.open.get(id);
      const card = document.createElement('div');
      card.className = 'rc'; card.dataset.id = id;
      card.style.width = cardW + 'px'; card.style.height = cardH + 'px';
      card.innerHTML = `<div class="rc-prev" style="height:${Math.round(prevH)}px"></div>
        <div class="rc-bar"><span class="rc-ic">${ui.appIcon(r.def.icon, r.def.iconData)}</span>
          <div class="rc-main"><div class="rc-name">${ui.esc(r.def.name)}</div><div class="rc-sub">открыто · ${ui.timeAgo(r.last)}</div></div>
          <button class="rc-close" data-kill aria-label="закрыть">${ui.icon('close')}</button></div>`;
      card.querySelector('.rc-prev').appendChild(makePreview(r, scale, appW, appH));
      list.appendChild(card);
    });
    const all = document.createElement('button');
    all.className = 'rc-all';
    all.style.width = cardW + 'px'; all.style.height = cardH + 'px';
    all.innerHTML = `${ui.icon('trash')}<span class="rc-all-t">закрыть все</span><span class="rc-all-s">${ids.length} ${ui.plural(ids.length, ['приложение','приложения','приложений'])} в памяти</span>`;
    all.addEventListener('click', () => {
      if (recSuppress) { recSuppress = false; return; }
      S.closeAll(); closeRecents();
    });
    list.appendChild(all);
    const updateEdge = () => {
      const max = Math.max(0, list.scrollWidth - list.clientWidth);
      edge.style.opacity = String(clamp((max - list.scrollLeft) / recStep, 0, 1));
    };
    list.addEventListener('scroll', updateEdge, { passive: true });
    list.addEventListener('click', e => {
      if (recSuppress) { recSuppress = false; return; }
      const card = e.target.closest('.rc'); if (!card) return;
      if (e.target.closest('[data-kill]')) { S.closeApp(card.dataset.id); return; }
      if (card.classList.contains('launching')) return;
      stopRecInertia();
      card.classList.add('launching');
      ui.sound.play('tap'); ui.haptic(12);
      const id = card.dataset.id;
      requestAnimationFrame(() => { closeRecents(); S.openApp(id, { fromRecents: true }); });
    });
    requestAnimationFrame(() => { list.scrollLeft = 0; updateEdge(); });
    scheduleScan();
  }
  function openRecents() {
    if (S.locked) return;
    if (S.editing) exitEdit();
    closeDrawer(); closeCC();
    S.recentsOpen = true;
    $('recents').classList.add('open'); $('recents').setAttribute('aria-hidden', 'false');
    $('recents-scrim').classList.add('show');
    renderRecents(); updateVeil(); refreshEdges();
    ui.sound.play('window');
  }
  function closeRecents() {
    if (!S.recentsOpen) return;
    stopRecInertia();
    S.recentsOpen = false;
    $('recents').classList.remove('open');
    $('recents').setAttribute('aria-hidden', 'true');
    $('recents-scrim').classList.remove('show');
    updateVeil(); refreshEdges();
  }

  function notifCardHTML(n) {
    const app = R[n.app];
    return `<div class="nt-swipe">
      <button class="notif" data-id="${n.id}">
        <span class="nt-ic">${ui.icon(app ? (app.icon || 'files') : 'info')}</span>
        <span class="nt-main"><span class="nt-t">${n.read ? '' : '<i></i>'}${ui.esc(n.title)}</span>
          <span class="nt-b">${ui.esc(n.body)}</span><span class="nt-time">${ui.esc(app ? app.name : 'система')} · ${ui.timeAgo(n.createdAt)}</span></span>
      </button></div>`;
  }
  function bindNotifSwipe(container, onDismiss) {
    container.querySelectorAll('.nt-swipe').forEach(wrap => {
      const card = wrap.querySelector('.notif');
      let sx = null, sy = 0, hor = false;
      card.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; hor = false; try { card.setPointerCapture(e.pointerId); } catch (err) {} });
      card.addEventListener('pointermove', e => {
        if (sx === null) return;
        const dx = e.clientX - sx, dy = e.clientY - sy;
        if (!hor) {
          if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) { hor = true; card.classList.add('dragging'); }
          else if (Math.abs(dy) > 10) { sx = null; return; }
          else return;
        }
        card.style.transform = `translateX(${dx}px)`;
        card.style.opacity = 1 - Math.min(.6, Math.abs(dx) / 220);
      });
      const end = e => {
        if (sx === null) return;
        const dx = e.clientX - sx; sx = null;
        card.classList.remove('dragging');
        if (hor && Math.abs(dx) > 80) {
          card._suppress = true;
          card.style.transform = `translateX(${dx > 0 ? 120 : -120}%)`;
          card.style.opacity = 0;
          wrap.style.height = wrap.offsetHeight + 'px'; void wrap.offsetWidth;
          setTimeout(() => wrap.classList.add('removing'), 170);
          setTimeout(() => onDismiss(card.dataset.id), 420);
          ui.sound.play('swipe'); ui.haptic(8);
        } else { card.style.transform = ''; card.style.opacity = ''; }
      };
      card.addEventListener('pointerup', end);
      card.addEventListener('pointercancel', () => { sx = null; card.classList.remove('dragging'); card.style.transform = ''; card.style.opacity = ''; });
    });
  }
  async function dismissNotif(id) { await db.del('notifications', id); bus.emit('notifications'); }

  function buildCC() {
    $('cc').innerHTML = `
      <div class="cc-inner scroll">
        <div class="cc-sl">${ui.icon('sun')}${ui.sliderHTML('brightness', 35, 100, 1, 100)}<span class="sl-val" data-cc-b>100%</span></div>
        <div class="cc-sl">${ui.icon('speaker')}${ui.sliderHTML('volume', 0, 100, 1, 70)}<span class="sl-val" data-cc-v>70%</span></div>
        <div class="cc-quick">
          <button class="btn" data-cc-theme>${ui.icon('moon')}<span data-cc-theme-t>тёмная тема</span></button>
          <button class="btn" data-cc-lock>${ui.icon('lock')}блокировка</button>
        </div>
        <div class="nt-list" data-nt></div>
        <button class="btn ghost block" data-nt-clear>${ui.icon('trash')}очистить уведомления</button>
      </div>`;
    const cc = $('cc');
    cc.querySelector('[data-cc-lock]').addEventListener('click', () => { closeCC(); S.lock(); });
    cc.querySelector('[data-cc-theme]').addEventListener('click', async () => {
      await S.set('theme', S.settings.theme === 'dark' ? 'light' : 'dark');
      syncCC(); ui.sound.play('tap');
    });
    ui.bindSlider(cc.querySelector('[data-slider="brightness"]'), v => { S.set('brightness', v / 100, true); cc.querySelector('[data-cc-b]').textContent = v + '%'; }, () => S.persist('brightness'));
    ui.bindSlider(cc.querySelector('[data-slider="volume"]'), v => { S.set('volume', v / 100, true); cc.querySelector('[data-cc-v]').textContent = v + '%'; }, () => { S.persist('volume'); ui.sound.play('tap'); });
    cc.querySelector('[data-nt-clear]').addEventListener('click', async () => {
      const all = await db.getAll('notifications');
      if (!all.length) return;
      ui.confirm('очистить уведомления', `Будет удалено ${all.length} ${ui.plural(all.length, ['запись','записи','записей'])}.`, 'очистить', async () => {
        await db.clear('notifications');
        bus.emit('notifications');
        renderNotifs();
      });
    });
    cc.querySelector('[data-nt]').addEventListener('click', async e => {
      const n = e.target.closest('.notif'); if (!n) return;
      if (n._suppress) { n._suppress = false; return; }
      const all = await db.getAll('notifications');
      const item = all.find(x => x.id === n.dataset.id);
      if (item && !item.read) { item.read = true; await db.put('notifications', item); bus.emit('notifications'); }
      closeCC();
      S.openApp(item && R[item.app] ? item.app : 'files');
    });
    $('recents-scrim').addEventListener('click', closeRecents);
    bus.on('setting', syncCC);
    bus.on('notifications', () => { refreshUnread(); if (S.ccOpen) renderNotifs(); if (S.locked) renderLockNotifs(); });
    let st = null;
    cc.addEventListener('pointerdown', e => {
      if (!S.ccOpen || e.target.closest('button,input,.notif,.nt-list')) return;
      try { cc.setPointerCapture(e.pointerId); } catch (err) {}
      st = { x: e.clientX, y: e.clientY, moved: false };
    });
    cc.addEventListener('pointermove', e => {
      if (!st) return;
      const dy = e.clientY - st.y, dx = e.clientX - st.x;
      const d = compact() ? dx : -dy;
      if (!st.moved && d > 8) st.moved = true;
      if (!st.moved) return;
      cc.classList.add('dragging');
      cc.style.transform = compact() ? `translateX(${Math.max(0, dx)}px)` : `translateY(${Math.min(0, dy)}px)`;
      cc.style.opacity = String(Math.max(.2, 1 - d / 400));
    });
    const finish = e => {
      if (!st) return;
      const dy = e.clientY - st.y, dx = e.clientX - st.x;
      const moved = st.moved; st = null;
      cc.classList.remove('dragging');
      cc.style.transform = ''; cc.style.opacity = '';
      if (moved) ui.sound.play('swipe');
      if (compact() ? dx > 80 : dy < -80) closeCC();
    };
    cc.addEventListener('pointerup', finish);
    cc.addEventListener('pointercancel', finish);
  }
  function syncCC() {
    const cc = $('cc');
    const b = Math.round(S.settings.brightness * 100), v = Math.round(S.settings.volume * 100);
    cc.querySelector('[data-slider="brightness"]')._sync?.(b);
    cc.querySelector('[data-slider="volume"]')._sync?.(v);
    cc.querySelector('[data-cc-b]').textContent = b + '%';
    cc.querySelector('[data-cc-v]').textContent = v + '%';
    const dark = S.settings.theme === 'dark';
    cc.querySelector('[data-cc-theme-t]').textContent = dark ? 'светлая тема' : 'тёмная тема';
    cc.querySelector('[data-cc-theme]').classList.toggle('on', dark);
  }
  async function renderNotifs() {
    const list = (await db.getAll('notifications')).sort((a, b) => b.createdAt - a.createdAt);
    const box = $('cc').querySelector('[data-nt]');
    $('cc').querySelector('[data-nt-clear]').disabled = !list.length;
    box.innerHTML = list.length ? list.map(notifCardHTML).join('') : '<div class="nt-empty">уведомлений нет</div>';
    bindNotifSwipe(box, dismissNotif);
    scheduleScan();
  }
  function openCC() {
    if (S.locked) return;
    if (S.editing) exitEdit();
    closeDrawer(); closeRecents();
    syncCC(); renderNotifs();
    S.ccOpen = true;
    const cc = $('cc');
    cc.classList.remove('dragging');
    cc.style.transform = ''; cc.style.opacity = ''; cc.style.filter = '';
    cc.classList.add('open'); cc.setAttribute('aria-hidden', 'false');
    refreshEdges(); ui.sound.play('window');
  }
  function closeCC() {
    if (!S.ccOpen) return;
    S.ccOpen = false;
    const cc = $('cc');
    cc.classList.remove('open', 'dragging');
    cc.style.transform = ''; cc.style.opacity = ''; cc.style.filter = '';
    cc.setAttribute('aria-hidden', 'true');
    refreshEdges(); ui.sound.play('swipe');
  }
  S.openCC = openCC;

  let lkSuppress = false;
  function renderLock() {
    $('lock').innerHTML = `
      <div class="lk-top"><span class="lk-lock">${ui.icon('lock')}</span>
        <div class="lk-time" id="lk-time"></div><div class="lk-date" id="lk-date"></div></div>
      <div class="lk-notifs" id="lk-notifs"></div>
      <div class="lk-bottom"><button class="lk-hintbtn" data-lk-unlock>свайп вверх в любом месте, чтобы разблокировать</button></div>`;
    tickClock(); renderLockNotifs();
    $('lock').querySelectorAll('[data-lk-unlock]').forEach(b => b.addEventListener('click', () => {
      if (lkSuppress) { lkSuppress = false; return; }
      unlock();
    }));
  }
  async function renderLockNotifs() {
    const box = $('lk-notifs'); if (!box) return;
    const list = (await db.getAll('notifications')).filter(n => !n.read).sort((a, b) => b.createdAt - a.createdAt).slice(0, compact() ? 2 : 3);
    if (!S.locked) return;
    box.innerHTML = list.length ? `<div class="lk-nt-title">уведомления · ${list.length}</div>` + list.map(notifCardHTML).join('') : '<div class="lk-quiet">нет новых уведомлений<br>система спит спокойно</div>';
    bindNotifSwipe(box, dismissNotif);
  }
  function bindLockShell() {
    const lock = $('lock');
    let st = null;
    lock.addEventListener('pointerdown', e => {
      if (!S.locked || S._unlocking) return;
      lkSuppress = false;
      try { lock.setPointerCapture(e.pointerId); } catch (err) {}
      st = { x: e.clientX, y: e.clientY, t: performance.now(), p: 0, moved: false, onNotif: !!e.target.closest('.notif') };
    });
    lock.addEventListener('pointermove', e => {
      if (!st) return;
      const dx = e.clientX - st.x, dy = e.clientY - st.y;
      if (!st.moved && Math.hypot(dx, dy) > 8) {
        if (st.onNotif && Math.abs(dx) > Math.abs(dy)) { st = null; return; }
        st.moved = true; lkSuppress = true;
      }
      if (!st.moved || dy > 0) return;
      st.p = Math.min(1, -dy / 220);
      lock.classList.add('dragging');
      lock.style.filter = `blur(${st.p * 18}px)`;
      lock.style.opacity = String(1 - st.p * .85);
    });
    const finish = e => {
      if (!st) return;
      const s = st; st = null;
      const dy = e.clientY - s.y;
      lock.classList.remove('dragging');
      lock.style.filter = ''; lock.style.opacity = '';
      const quick = performance.now() - s.t < 260;
      if (s.moved && (s.p > .32 || (quick && dy < -60))) unlock();
      setTimeout(() => lkSuppress = false, 60);
    };
    lock.addEventListener('pointerup', finish);
    lock.addEventListener('pointercancel', finish);
  }
  S.lock = (opts = {}) => {
    if (S.locked) return;
    if (S.editing) exitEdit();
    closeDrawer(); closeCC(); closeRecents();
    ui._sheet?.close(true);
    S.locked = true; S._unlocking = false;
    renderLock();
    const l = $('lock');
    l.classList.remove('away', 'dragging');
    l.style.transform = ''; l.style.filter = ''; l.style.opacity = '';
    l.classList.add('open'); l.setAttribute('aria-hidden', 'false');
    updateVeil(); refreshEdges(); bus.emit('lock');
    if (!opts.silent) { ui.sound.play('swipe'); ui.haptic(8); }
  };
  function unlock(after) {
    if (!S.locked || S._unlocking) return;
    S._unlocking = true;
    if (typeof after === 'function') S._lockAfter = after;
    const l = $('lock'), home = $('home'), wT = $('w-time');
    let fly = null, spacer = null, done = false;
    const lkT = $('lk-time');
    const sr = $('screen').getBoundingClientRect();
    const r1 = lkT ? lkT.getBoundingClientRect() : null;
    l.querySelectorAll('.lk-time').forEach(n => { n.style.visibility = 'hidden'; });
    $('screen').classList.remove('veil');
    if (!S.active && S.settings.showWidget && lkT && wT && r1) {
      const r2 = wT.getBoundingClientRect();
      const cs = getComputedStyle(lkT);
      const f1 = parseFloat(cs.fontSize), f2 = parseFloat(getComputedStyle(wT).fontSize);
      if (r1.height > 0 && r2.height > 0 && f1 > 0) {
        spacer = document.createElement('div');
        spacer.style.cssText = `height:${r1.height}px;margin-top:${cs.marginTop};flex:none;`;
        lkT.parentNode.replaceChild(spacer, lkT);
        lkT.className = 'clock-fly';
        lkT.style.cssText = `position:absolute;left:${r1.left - sr.left}px;top:${r1.top - sr.top}px;margin:0;font-size:${f1}px;visibility:visible;`;
        $('screen').appendChild(lkT);
        wT.style.visibility = 'hidden';
        fly = lkT;
        requestAnimationFrame(() => requestAnimationFrame(() => {
          if (fly) fly.style.transform = `translate(${r2.left - r1.left}px,${r2.top - r1.top}px) scale(${f2 / f1})`;
        }));
      }
    }
    home.classList.add('enter');
    l.classList.remove('dragging');
    l.style.transform = ''; l.style.filter = ''; l.style.opacity = '';
    l.classList.add('away');
    ui.sound.play('swipe'); ui.haptic(10);
    const finish = () => {
      if (done) return; done = true;
      fly?.remove(); spacer?.remove();
      if (wT) wT.style.visibility = '';
      l.classList.remove('open', 'away');
      l.style.filter = ''; l.style.opacity = '';
      l.setAttribute('aria-hidden', 'true');
      S.locked = false; S._unlocking = false;
      updateVeil(); refreshEdges(); bus.emit('unlock');
      const fn = S._lockAfter; S._lockAfter = null;
      if (fn) fn();
    };
    if (fly) {
      fly.addEventListener('transitionend', e => { if (e.propertyName === 'transform') finish(); }, { once: true });
      setTimeout(finish, 780);
    } else setTimeout(finish, 470);
  }
  S.unlock = unlock;

  let ringIv = 0;
  function stopRing() { clearInterval(ringIv); ringIv = 0; $('alarm').classList.remove('open'); $('alarm').setAttribute('aria-hidden', 'true'); }
  const ringSVG = cls => `<svg class="al-ring ${cls}" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="48" fill="none" stroke="var(--red)" stroke-width="1.4"/></svg>`;
  function showAlarm({ title, sub, time, snooze, onDismiss, onSnooze, repeatLabel, onRepeat }) {
    const box = $('alarm');
    box.innerHTML = `<div class="al-box"><div class="al-rings">${ringSVG('')}${ringSVG('r2')}</div>
      <div class="al-time">${ui.digits(time)}</div><div class="al-label">${ui.esc(title)}</div><div class="al-sub">${ui.esc(sub)}</div>
      <div class="al-actions">${snooze ? '<button class="btn ghost" data-snooze>отложить 5 мин</button>' : ''}
        ${repeatLabel ? `<button class="btn ghost" data-repeat>${repeatLabel}</button>` : ''}
        <button class="btn" data-dismiss>${snooze ? 'выключить' : 'закрыть'}</button></div></div>`;
    box.classList.add('open'); box.setAttribute('aria-hidden', 'false');
    clearInterval(ringIv);
    ui.sound.play('window');
    ringIv = setInterval(() => ui.sound.play('window'), 850);
    ui.haptic([10, 40, 10]);
    box.querySelector('[data-dismiss]').addEventListener('click', () => { stopRing(); onDismiss?.(); });
    box.querySelector('[data-snooze]')?.addEventListener('click', () => { stopRing(); onSnooze?.(); });
    box.querySelector('[data-repeat]')?.addEventListener('click', () => { stopRing(); onRepeat?.(); });
  }
  S.refreshAlarms = async () => { S._alarms = await db.getAll('alarms'); bus.emit('alarms'); };
  function ringAlarm(a, now) {
    S.notify({ app: 'clock', title: 'будильник', body: a.label || 'сработал будильник', critical: true });
    showAlarm({ title: a.label || 'будильник', sub: 'звонит будильник', time: ui.fmtTime(now), snooze: true,
      onSnooze: () => { a.snoozeUntil = Date.now() + 3e5; db.put('alarms', a).then(() => S.refreshAlarms()); },
      onDismiss: () => { if (!a.days.length) { a.enabled = false; db.put('alarms', a).then(() => S.refreshAlarms()); } } });
  }
  function startAlarmService() {
    S.refreshAlarms();
    setInterval(() => {
      const now = new Date(), ts = Date.now();
      for (const a of S._alarms) {
        if (a.snoozeUntil && ts >= a.snoozeUntil) { a.snoozeUntil = 0; db.put('alarms', a); ringAlarm(a, now); continue; }
        if (!a.enabled) continue;
        if (a.h === now.getHours() && a.m === now.getMinutes() && (!a.days.length || a.days.includes(now.getDay()))) {
          const key = `${a.id}:${now.toDateString()}:${a.h}:${a.m}`;
          if (S._fired.has(key)) continue;
          S._fired.add(key); ringAlarm(a, now);
        }
      }
    }, 1000);
  }
  const T = S.timer;
  const emitTimer = () => bus.emit('timer', { ...T });
  T.set = sec => { if (!T.running) { T.total = sec; T.remain = sec * 1000; emitTimer(); } };
  T.start = () => { if (T.remain > 0 && !T.running) { T.endAt = Date.now() + T.remain; T.running = true; emitTimer(); } };
  T.pause = () => { if (T.running) { T.remain = Math.max(0, T.endAt - Date.now()); T.running = false; emitTimer(); } };
  T.reset = () => { T.running = false; T.remain = T.total * 1000; emitTimer(); };
  function fmtTimer(ms) {
    const s = Math.ceil(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, sec = s % 60;
    return h ? `${h}:${ui.pad(m)}:${ui.pad(sec)}` : `${m}:${ui.pad(sec)}`;
  }
  S.fmtTimer = fmtTimer;
  function updateTimerChip() {
    const chip = $('sb-timer'); if (!chip) return;
    const show = T.total > 0 && (T.running || T.remain > 0);
    chip.classList.toggle('hidden', !show);
    if (show) chip.querySelector('span').textContent = fmtTimer(T.remain);
  }
  function startTimerService() {
    setInterval(() => {
      if (!T.running) return;
      T.remain = T.endAt - Date.now();
      if (T.remain <= 0) {
        T.remain = 0; T.running = false;
        S.notify({ app: 'clock', title: 'таймер завершён', body: `прошло ${fmtTimer(T.total * 1000)}`, critical: true });
        showAlarm({ title: 'таймер', sub: `прошло ${fmtTimer(T.total * 1000)}`, time: '0:00', repeatLabel: 'повторить', onRepeat: () => { T.reset(); T.start(); } });
      }
      emitTimer();
    }, 250);
    bus.on('timer', updateTimerChip);
  }

  let gyroHandler = null, gyroRaf = 0, gyroV = 0, gyroGamma = null;
  function gyroTarget() {
    if (S.locked) return $('lk-notifs');
    if (S.ccOpen) return $('cc').querySelector('.cc-inner');
    if (S.drawerOpen) return $('drawer').querySelector('.dr-body');
    if (S.recentsOpen) return recList();
    if (S.active) {
      const w = S.open.get(S.active)?.el;
      return w?.querySelector('.app-body.scroll') || w?.querySelector('.scroll');
    }
    return $('home').querySelector('.home-scroll');
  }
  function gyroLoop() {
    gyroRaf = requestAnimationFrame(gyroLoop);
    const sens = S.settings.gyroSens || 5;
    let target = 0;
    if (gyroGamma != null && Math.abs(gyroGamma) > 6) {
      const mag = Math.min(1, (Math.abs(gyroGamma) - 6) / 28);
      target = Math.sign(gyroGamma) * mag * (4 + sens * 2.2);
    }
    gyroV += (target - gyroV) * .12;
    if (Math.abs(gyroV) < .05) return;
    const el = gyroTarget(); if (!el) return;
    if (el.classList.contains('rc-list')) { stopRecInertia(); el.scrollLeft += gyroV * 2; }
    else el.scrollTop += gyroV;
  }
  S.setGyro = async on => {
    if (on) {
      try {
        if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
          const p = await DeviceOrientationEvent.requestPermission();
          if (p !== 'granted') return false;
        }
      } catch (e) { return false; }
      if (!gyroHandler) {
        gyroHandler = e => { if (typeof e.gamma === 'number') gyroGamma = e.gamma; };
        window.addEventListener('deviceorientation', gyroHandler);
      }
      if (!gyroRaf) gyroLoop();
    } else {
      if (gyroHandler) { window.removeEventListener('deviceorientation', gyroHandler); gyroHandler = null; }
      cancelAnimationFrame(gyroRaf); gyroRaf = 0; gyroV = 0; gyroGamma = null;
    }
    await S.set('gyroScroll', on);
    return true;
  };

  function watchOrient() {
    const scr = $('screen');
    let lastCompact = null, lastOrient = null;
    const paint = () => {
      const w = scr.clientWidth, h = scr.clientHeight;
      const l = w > h, c = l && h <= 430;
      const orient = l ? 'landscape' : 'portrait';
      if (lastOrient !== null && lastOrient !== orient) {
        S.videoWallpaper.orient = orient;
        if (S.settings.wallpaper === 'livewall') renderWallpaper();
      }
      lastOrient = orient;
      scr.dataset.orient = orient;
      scr.dataset.compact = c ? 'on' : 'off';
      if (lastCompact !== null && lastCompact !== c && S.ccOpen) closeCC();
      lastCompact = c;
      if (S.ccOpen) syncCC();
      if (S.recentsOpen) renderRecents();
      if (S.locked) renderLockNotifs();
      bus.emit('resize'); scheduleScan();
    };
    paint();
    if (window.ResizeObserver) new ResizeObserver(paint).observe(scr);
    else window.addEventListener('resize', paint);
    if (screen.orientation?.addEventListener) screen.orientation.addEventListener('change', paint);
  }

  function systemBack() {
    if (ui._sheet) { ui._sheet.close(); return; }
    if (S.ccOpen) { closeCC(); return; }
    if (S.recentsOpen) { closeRecents(); ui.sound.play('swipe'); return; }
    if (S.drawerOpen) { closeDrawer(); return; }
    if (S.editing) { exitEdit(); return; }
    if (S.active) {
      const rec = S.open.get(S.active);
      if (!rec?.def.onBack?.(rec.inst)) S.goHome();
    }
  }
  function bindNav() {
    const bar = $('navbar');
    let st = null;
    const clearHold = () => { if (st && st.hold) { clearTimeout(st.hold); st.hold = 0; } };
    bar.addEventListener('pointerdown', e => {
      if (e.button > 0 || S.locked) return;
      bar.setPointerCapture(e.pointerId);
      st = { x: e.clientX, y: e.clientY, t: performance.now(), moved: false, mode: null, p: 0, dx: 0, lastY: e.clientY, hold: 0, lp: 0 };
      if (!S.recentsOpen) st.lp = setTimeout(() => { if (st && !st.moved) { st.mode = 'lp'; ui.haptic(12); openRecents(); } }, 170);
    });
    bar.addEventListener('pointermove', e => {
      if (!st) return;
      const dx = e.clientX - st.x, dy = e.clientY - st.y;
      if (!st.moved && Math.hypot(dx, dy) > 9) { st.moved = true; clearTimeout(st.lp); }
      if (!st.moved) return;
      if (!st.mode) st.mode = Math.abs(dy) > Math.abs(dx) ? (dy < 0 ? 'up' : 'down') : 'hor';
      if (S.recentsOpen) {
        if (st.mode === 'up') {
          st.p = Math.min(1, -dy / 200);
          const r = $('recents');
          r.style.transition = 'none';
          r.style.transform = `translateY(${dy * .3}px) scale(${1 - .08 * st.p})`;
          r.style.filter = `blur(${8 * st.p}px)`;
          r.style.opacity = 1 - .3 * st.p;
        }
        return;
      }
      const rec = S.active && S.open.get(S.active);
      if (st.mode === 'up') {
        if (rec) {
          st.p = Math.min(1, -dy / 240);
          rec.el.classList.add('dragging');
          rec.el.style.transform = `translateY(${dy * .35}px) scale(${1 - .14 * st.p})`;
          rec.el.style.filter = `blur(${10 * st.p}px)`;
          rec.el.style.opacity = 1 - .25 * st.p;
        } else {
          st.p = Math.min(1, -dy / 160);
          $('home').style.transform = `translateY(${Math.max(-30, dy * .2)}px)`;
        }
        if (Math.abs(e.clientY - st.lastY) > 3) {
          st.lastY = e.clientY; clearHold();
          if (st.p > (rec ? .12 : .2)) {
            st.hold = setTimeout(() => {
              if (!st || st.mode !== 'up') return;
              st.mode = 'recents';
              if (rec) { rec.el.classList.remove('dragging'); rec.el.style.transform = ''; rec.el.style.filter = ''; rec.el.style.opacity = ''; }
              $('home').style.transform = '';
              ui.haptic(12); openRecents();
            }, 100);
          }
        }
      } else if (st.mode === 'hor' && rec) {
        st.dx = dx;
        rec.el.classList.add('dragging');
        rec.el.style.transform = `translateX(${dx * .4}px)`;
      }
    });
    const finish = e => {
      if (!st) return;
      clearTimeout(st.lp); clearHold();
      const s = st; st = null;
      if (S.recentsOpen) {
        const r = $('recents');
        r.style.transition = ''; r.style.transform = ''; r.style.filter = ''; r.style.opacity = '';
        const dy = e.clientY - s.y, quick = performance.now() - s.t < 260;
        if (!s.moved || (s.mode === 'up' && (s.p > .3 || (quick && dy < -60)))) {
          ui.sound.play('swipe');
          if (S.active) S.goHome(); else closeRecents();
        }
        return;
      }
      if (s.mode === 'lp' || s.mode === 'recents') return;
      const rec = S.active && S.open.get(S.active);
      const quick = performance.now() - s.t < 250;
      if (!s.moved && quick) {
        if (S.active) S.goHome();
        else if (S.editing) exitEdit();
        else if (S.drawerOpen) closeDrawer();
        else ui.sound.play('tap');
        return;
      }
      if (rec) { rec.el.classList.remove('dragging'); rec.el.style.transform = ''; rec.el.style.filter = ''; rec.el.style.opacity = ''; }
      $('home').style.transform = '';
      if (s.mode === 'up') {
        const dy = e.clientY - s.y;
        ui.sound.play('swipe');
        if (rec) { if (s.p > .32 || (quick && dy < -60)) S.goHome(); }
        else if (S.editing) { if (s.p > .3) exitEdit(); }
        else if (!S.drawerOpen && (s.p > .3 || (quick && dy < -60))) openDrawer();
      } else if (s.mode === 'hor' && rec && Math.abs(s.dx) > 70 && S.order.length > 1) {
        ui.sound.play('swipe');
        const i = S.order.indexOf(S.active);
        S.openApp(S.order[(i + (s.dx < 0 ? 1 : S.order.length - 1)) % S.order.length]);
      }
    };
    bar.addEventListener('pointerup', finish);
    bar.addEventListener('pointercancel', finish);
  }
  function bindStatus() {
    const sb = $('statusbar');
    let st = null, suppress = false;
    sb.addEventListener('pointerdown', e => {
      if (e.target.closest('button') || S.locked) return;
      sb.setPointerCapture(e.pointerId);
      st = { y: e.clientY, t: performance.now(), moved: false };
    });
    sb.addEventListener('pointermove', e => {
      if (!st) return;
      const dy = e.clientY - st.y;
      if (!st.moved && dy > 8) { st.moved = true; suppress = true; }
      if (!st.moved) return;
      const cc = $('cc');
      cc.classList.add('dragging');
      const p = Math.min(1, dy / 220);
      cc.style.opacity = String(p);
      cc.style.filter = `blur(${(1 - p) * 16}px)`;
    });
    const finish = e => {
      if (!st) return;
      const s = st; st = null;
      const cc = $('cc');
      cc.classList.remove('dragging');
      cc.style.opacity = ''; cc.style.filter = '';
      if (s.moved) {
        ui.sound.play('swipe');
        if (e.clientY - s.y > 80) openCC();
        setTimeout(() => suppress = false, 50);
      } else if (performance.now() - s.t < 300) { S.ccOpen ? closeCC() : openCC(); }
    };
    sb.addEventListener('pointerup', finish);
    sb.addEventListener('pointercancel', finish);
    sb.addEventListener('click', e => {
      if (suppress) { suppress = false; return; }
      if (S.locked) return;
      if (e.target.closest('#sb-time')) return S.openApp('clock');
      if (e.target.closest('#sb-timer')) return S.openApp('clock', { tab: 'timer' });
      if (e.target.closest('#sb-dot')) return openCC();
      if (e.target.closest('#sb-mute')) {
        const v = !S.settings.sound;
        S.set('sound', v);
        if (v) ui.sound.play('tap');
      }
    });
  }
  function bindEdges() {
    const scr = $('screen');
    let hint = null;
    const killHint = (commit, dir) => {
      if (!hint) return;
      const h = hint; hint = null;
      h.classList.remove('on');
      if (commit) { h.style.transform = `translateX(${dir * 16}px) scale(1.12)`; h.style.opacity = '0'; }
      setTimeout(() => h.remove(), 300);
    };
    [['edge-left', 1], ['edge-right', -1]].forEach(([id, dir]) => {
      const edge = $(id);
      let st = null;
      const target = () => S.recentsOpen ? $('recents') : S.drawerOpen ? $('drawer') : S.active ? S.open.get(S.active)?.el : null;
      edge.addEventListener('pointerdown', e => {
        if (S.locked || (!S.active && !S.recentsOpen && !S.drawerOpen)) return;
        edge.setPointerCapture(e.pointerId);
        st = { x: e.clientX };
        killHint(false, dir);
        const sr = scr.getBoundingClientRect();
        hint = document.createElement('div');
        hint.className = 'back-hint';
        hint.innerHTML = `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="square"><path d="${dir > 0 ? 'M4 12H18M12 6L18 12L12 18' : 'M20 12H6M12 6L6 12L12 18'}"/></svg>`;
        const size = compact() ? 36 : 44;
        hint.style.top = Math.max(38, Math.min(sr.height - size - 34, e.clientY - sr.top - size / 2)) + 'px';
        hint.style[dir > 0 ? 'left' : 'right'] = '4px';
        scr.appendChild(hint);
        const h = hint;
        requestAnimationFrame(() => h.classList.add('on'));
      });
      edge.addEventListener('pointermove', e => {
        if (!st) return;
        const el = target(); if (!el) return;
        const dx = Math.max(0, (e.clientX - st.x) * dir);
        el.style.transition = 'none';
        el.style.transform = `translateX(${dir * Math.min(60, dx * .5)}px)`;
        el.style.filter = `blur(${Math.min(4, dx / 30)}px)`;
        if (hint) hint.style[dir > 0 ? 'left' : 'right'] = (4 + Math.min(26, dx * .35)) + 'px';
      });
      const finish = e => {
        if (!st) return;
        const dx = Math.max(0, (e.clientX - st.x) * dir); st = null;
        const el = target();
        if (el) { el.style.transition = ''; el.style.transform = ''; el.style.filter = ''; }
        const commit = dx > 70;
        killHint(commit, dir);
        if (commit) { ui.sound.play('swipe'); systemBack(); ui.haptic(8); }
      };
      edge.addEventListener('pointerup', finish);
      edge.addEventListener('pointercancel', () => {
        if (!st) return;
        st = null;
        const el = target();
        if (el) { el.style.transition = ''; el.style.transform = ''; el.style.filter = ''; }
        killHint(false, dir);
      });
    });
  }
  function bindGlobal() {
    document.addEventListener('pointerdown', () => ui.sound.ensure(), { once: true });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { tickClock(); refreshUnread(); } vwVisibility(); });
    $('screen').addEventListener('pointerdown', e => {
      if (e.target.closest('.btn,.chip,.switch,.tab,.st-btn,.hact,.cam-shutter,.cam-side,.gal-cell,.wp-thumb,.rc-all,.set-nav-item,.fl-row,.wd-tab,.qn-open,.tile')) ui.sound.play('tap');
    });
    $('lock').addEventListener('click', async e => {
      const n = e.target.closest('.notif'); if (!n) return;
      if (n._suppress) { n._suppress = false; return; }
      const all = await db.getAll('notifications');
      const item = all.find(x => x.id === n.dataset.id);
      if (item && !item.read) { item.read = true; await db.put('notifications', item); bus.emit('notifications'); }
      unlock(() => S.openApp(item && R[item.app] ? item.app : 'files'));
    });
    document.addEventListener('keydown', e => {
      const t = e.target;
      const typing = /^(input|textarea)$/i.test(t.tagName || '') || t.isContentEditable;
      if (S.locked) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); unlock(); } return; }
      if (S.recentsOpen && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        const l = recList();
        if (l) { e.preventDefault(); stopRecInertia(); l.scrollBy({ left: e.key === 'ArrowRight' ? recStep : -recStep, behavior: 'smooth' }); }
        return;
      }
      if ((e.key === 'l' || e.key === 'L') && !typing) { e.preventDefault(); S.lock(); return; }
      if (e.key !== 'Escape') return;
      if (typing && t.closest('[data-qn]')) { t.blur(); return; }
      if (ui._sheet) return ui._sheet.close();
      if ($('alarm').classList.contains('open')) return;
      systemBack();
    });
    bus.on('apps', () => { if (!S.active) renderHome(); buildDrawer(); });
    bus.on('notes', async () => {
      const all = await db.getAll('notes');
      S.quick = all.find(n => n.quick) || emptyQuick();
      paintQuick();
    });
  }

  S.init = async () => {
    await loadSettings();
    await loadUserApps();
    await ensureQuick();
    applyAll();
    renderStatus();
    renderHome();
    bindHome();
    buildDrawer();
    buildCC();
    bindNav(); bindStatus(); bindEdges(); bindGlobal(); bindLockShell(); watchOrient(); bindRecentsGestures(); bindTypeMotion();
    setInterval(tickClock, 1000);
    startAlarmService();
    startTimerService();
    initBattery();
    refreshUnread();
    refreshEdges();
    updateVeil();
    updateChrome();
    await renderWallpaper();
    if (S.settings.gyroScroll) S.setGyro(true).then(ok => { if (!ok) S.set('gyroScroll', false); });
  };
})();