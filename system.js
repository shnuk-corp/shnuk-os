(() => {
  const ui = Shnuk.ui, db = Shnuk.db, bus = Shnuk.bus;
  const $ = id => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const COMMIT = .32, EXTREME = .985, FLICK = 1.35;

  const BUILTIN = {
    notes:    { id: 'notes',    name: 'Заметки',     icon: 'notes',    available: true, desc: 'Заметки с автосохранением, поиском, закрепами и быстрой заметкой на рабочем столе.' },
    clock:    { id: 'clock',    name: 'Часы',        icon: 'clock',    available: true, desc: 'Мировое время, будильники, секундомер и таймер.' },
    camera:   { id: 'camera',   name: 'Камера',      icon: 'camera',   available: true, desc: 'Видоискатель, соотношение сторон, фильтры, таймер и съёмка в галерею.' },
    gallery:  { id: 'gallery',  name: 'Галерея',     icon: 'gallery',  available: true, desc: 'Изображения, которые вы перенесли или сняли сами.' },
    files:    { id: 'files',    name: 'Файлы',       icon: 'files',    available: true, desc: 'Импорт с устройства, архивы, скачивание, установка .shnuk и полный бэкап.' },
    world:    { id: 'world',    name: 'Shnuk World', icon: 'world',    available: true, desc: 'Каталог программ из репозитория shnuk-corp/world: установка в один тап.' },
    settings: { id: 'settings', name: 'Настройки',   icon: 'settings', available: true, desc: 'Экран, звук, приложения, обои, хранилище и обновления.' }
  };
  Shnuk.registry = { ...BUILTIN };
  const R = Shnuk.registry;
  Shnuk.registerApp = def => { Object.assign(R[def.id] || (R[def.id] = {}), def); };

  const HOME_DEFAULT = ['notes', 'clock', 'camera', 'gallery', 'files', 'world', 'settings'];
  const WP_NAMES = { livewall: 'видео', photo: 'фото' };
  const cleanLayout = a => [...new Set((Array.isArray(a) ? a : []).filter(id => R[id]))];

  const S = Shnuk.sys = {
    settings: {}, open: new Map(), order: [], active: null,
    drawerOpen: false, ccOpen: false, recentsOpen: false,
    locked: false, _unlocking: false, _lockAfter: null, _updateShown: false,
    editing: false, _editOrder: null, quick: null, userApps: [],
    _alarms: [], _fired: new Set(), _bat: { level: .86, charging: false }, _unread: 0,
    timer: { total: 0, remain: 0, running: false, endAt: 0 },
    videoWallpaper: { cur: null, next: null, fading: false, orient: null }
  };
  S.wallpapers = {}; S.wpNames = WP_NAMES;
  S.homeDefault = () => [...HOME_DEFAULT, ...S.userApps.map(a => a.id)];
  const compact = () => $('screen').dataset.compact === 'on';
  const motionOK = () => S.settings.motion !== false;
  function updateVeil() { $('screen').classList.toggle('veil', S.locked || S.recentsOpen); }
  function updateChrome() { $('screen').classList.toggle('nav-hidden', S.drawerOpen); }

  /* ================= scroll shell ================= */
  const TR = {};
  let zone = 240;

  function measureZone() {
    const h = $('home').clientHeight || $('screen').clientHeight || 640;
    zone = clamp(Math.round(h * .40), 132, 300);
  }
  function makeTrack(kind, host, pageHTML, top, bot) {
    host.innerHTML = `
      <div class="trk" data-trk="${kind}">
        ${top ? `<div class="zone zone-t" data-zt><div class="zone-in"><span class="zone-ic">${ui.icon(top.icon)}</span><b class="zone-t1">${top.title}</b><span class="zone-t2">${top.sub}</span></div></div>` : ''}
        <div class="pg" data-pg>${pageHTML}</div>
        ${bot ? `<div class="zone zone-b" data-zb><div class="zone-in"><span class="zone-ic">${ui.icon(bot.icon)}</span><b class="zone-t1">${bot.title}</b><span class="zone-t2">${bot.sub}</span></div></div>` : ''}
      </div>`;
    const t = {
      kind, host,
      track: host.querySelector('[data-trk]'),
      page: host.querySelector('[data-pg]'),
      top: host.querySelector('[data-zt]'),
      bot: host.querySelector('[data-zb]'),
      rest: top ? 1 : 0, locked: false, open: false, quiet: 0,
      last: 0, lastT: 0, vel: 0, settleT: 0, snapping: false
    };
    TR[kind] = t;
    t.track.addEventListener('scroll', () => onScroll(kind), { passive: true });
    if ('onscrollend' in window) t.track.addEventListener('scrollend', () => settle(kind));
    t.track.addEventListener('touchstart', () => { t.vel = 0; }, { passive: true });
    t.track.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') mouseDrag(t, e); });
    return t;
  }
  function sizeTrack(kind) {
    const t = TR[kind]; if (!t) return;
    const H = t.track.clientHeight;
    if (!H) return;
    t.page.style.height = H + 'px';
    if (t.top) t.top.style.height = zone + 'px';
    if (t.bot) t.bot.style.height = zone + 'px';
    t.rest = t.top ? zone : 0;
    if (!t.open && !t.snapping) quietSet(t, t.rest);
  }
  function quietSet(t, top) {
    t.quiet = performance.now() + 110;
    t.track.scrollTop = top;
    t.last = top; t.lastT = performance.now(); t.vel = 0;
  }
  function setLock(kind, on) {
    const t = TR[kind]; if (!t || t.locked === on) return;
    t.locked = on;
    t.track.style.overflowY = on ? 'hidden' : 'auto';
    if (on) { quietSet(t, t.rest); clearPaint(kind); }
    else { sizeTrack(kind); quietSet(t, t.rest); }
  }
  function updateLocks() {
    setLock('home', S.locked || !!S.active || S.ccOpen || S.drawerOpen || S.recentsOpen || S.editing);
    setLock('cc', !S.ccOpen);
    setLock('drawer', !S.drawerOpen);
    $('home').classList.toggle('frozen', TR.home?.locked && !S.editing);
  }
  function prog(kind) {
    const t = TR[kind], st = t.track.scrollTop;
    if (kind === 'home') return { a: clamp((zone - st) / zone, 0, 1), b: clamp((st - zone) / zone, 0, 1) };
    if (kind === 'cc') return { a: clamp(st / zone, 0, 1), b: 0 };
    return { a: clamp((zone - st) / zone, 0, 1), b: 0 };
  }
  function onScroll(kind) {
    const t = TR[kind];
    const now = performance.now();
    const st = t.track.scrollTop;
    const dt = Math.max(1, now - t.lastT);
    t.vel = (st - t.last) / dt;
    t.last = st; t.lastT = now;
    if (now < t.quiet || t.snapping) return;
    if (t.locked) { quietSet(t, t.rest); return; }
    paint(kind);
    const p = prog(kind);
    const main = kind === 'home' ? Math.max(p.a, p.b) : p.a;
    if (main >= EXTREME) { settle(kind, true); return; }
    const dirV = kind === 'home' ? (p.b > p.a ? t.vel : -t.vel) : (kind === 'cc' ? t.vel : -t.vel);
    if (main > .18 && dirV > FLICK) { settle(kind, true); return; }
    clearTimeout(t.settleT);
    t.settleT = setTimeout(() => settle(kind), 105);
  }
  function settle(kind, force) {
    const t = TR[kind]; if (!t || t.locked || t.snapping) return;
    const p = prog(kind);
    if (kind === 'home') {
      const shade = p.a, draw = p.b;
      if (shade >= COMMIT || draw >= COMMIT || (force && Math.max(shade, draw) > .1)) {
        if (shade >= draw) openCC(); else openDrawer();
        return;
      }
      if (Math.abs(t.track.scrollTop - t.rest) < 1.5) { clearPaint('home'); return; }
      spring(t, t.rest, () => clearPaint('home'));
      return;
    }
    if (p.a >= COMMIT || (force && p.a > .1)) { kind === 'cc' ? closeCC() : closeDrawer(); return; }
    if (Math.abs(t.track.scrollTop - t.rest) < 1.5) { clearPaint(kind); return; }
    spring(t, t.rest, () => clearPaint(kind));
  }
  function spring(t, top, done) {
    t.snapping = true;
    const from = t.track.scrollTop, d = top - from;
    if (!motionOK() || Math.abs(d) < 2) {
      t.track.scrollTop = top; t.snapping = false; done?.(); return;
    }
    const t0 = performance.now(), dur = 300;
    const step = now => {
      const k = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - k, 3);
      t.track.scrollTop = from + d * e;
      paint(t.kind);
      if (k < 1) requestAnimationFrame(step);
      else { t.snapping = false; t.last = top; done?.(); }
    };
    requestAnimationFrame(step);
  }
  function mouseDrag(t, e) {
    if (e.button !== 0 || t.locked) return;
    if (e.target.closest('button,input,textarea,select,.tile,.notif,.fl-row,.wd-card')) return;
    const y0 = e.clientY, s0 = t.track.scrollTop;
    let moved = false;
    const mv = ev => {
      const dy = ev.clientY - y0;
      if (!moved && Math.abs(dy) > 4) { moved = true; t.track.classList.add('grab'); }
      if (moved) { t.track.scrollTop = s0 - dy; ev.preventDefault(); }
    };
    const up = () => {
      window.removeEventListener('pointermove', mv);
      window.removeEventListener('pointerup', up);
      t.track.classList.remove('grab');
      if (moved) settle(t.kind);
    };
    window.addEventListener('pointermove', mv, { passive: false });
    window.addEventListener('pointerup', up);
  }

  function cue(z, p, ready) {
    if (!z) return;
    const inn = z.querySelector('.zone-in');
    inn.style.opacity = String(clamp(p * 1.7, 0, 1));
    inn.style.transform = `scale(${.82 + clamp(p, 0, 1) * .18})`;
    z.classList.toggle('ready', !!ready);
    const t2 = z.querySelector('.zone-t2');
    if (t2) t2.textContent = ready ? 'отпустите — откроется' : z.dataset.sub || '';
  }
  function paint(kind) {
    const t = TR[kind]; if (!t) return;
    const p = prog(kind);
    if (kind === 'home') {
      const m = Math.max(p.a, p.b);
      const inner = t.page.querySelector('.home-inner');
      if (inner) inner.style.transform = m ? `scale(${(1 - m * .05).toFixed(4)})` : '';
      const veil = $('home').querySelector('.home-veil');
      if (veil) veil.style.opacity = String(m * .5);
      const rail = $('home').querySelector('.rail');
      if (rail) {
        rail.style.opacity = m > .01 ? '1' : '0';
        rail.querySelector('.rail-t').style.height = (p.a * 50).toFixed(2) + '%';
        rail.querySelector('.rail-b').style.height = (p.b * 50).toFixed(2) + '%';
      }
      const cc = $('cc'), dr = $('drawer');
      if (!S.ccOpen) {
        if (p.a > 0) { cc.classList.add('pulling'); cc.style.visibility = 'visible'; cc.style.transform = `translateY(${(-(1 - p.a) * 100).toFixed(2)}%)`; cc.style.opacity = String(.3 + p.a * .7); }
        else { cc.classList.remove('pulling'); cc.style.visibility = ''; cc.style.transform = ''; cc.style.opacity = ''; }
      }
      if (!S.drawerOpen) {
        if (p.b > 0) { dr.classList.add('pulling'); dr.style.visibility = 'visible'; dr.style.transform = `translateY(${((1 - p.b) * 100).toFixed(2)}%)`; dr.style.opacity = String(.3 + p.b * .7); }
        else { dr.classList.remove('pulling'); dr.style.visibility = ''; dr.style.transform = ''; dr.style.opacity = ''; }
      }
      cue(t.top, p.a, p.a >= COMMIT);
      cue(t.bot, p.b, p.b >= COMMIT);
      return;
    }
    const el = kind === 'cc' ? $('cc') : $('drawer');
    if (!t.open) return;
    const c = p.a;
    if (c > 0) {
      el.classList.add('pulling');
      el.style.transform = `translateY(${(kind === 'cc' ? -c * 34 : c * 34).toFixed(2)}%)`;
      el.style.opacity = String(1 - c * .5);
    } else {
      el.classList.remove('pulling');
      el.style.transform = ''; el.style.opacity = '';
    }
    cue(kind === 'cc' ? t.bot : t.top, c, c >= COMMIT);
  }
  function clearPaint(kind) {
    const t = TR[kind]; if (!t) return;
    if (kind === 'home') {
      const inner = t.page.querySelector('.home-inner');
      if (inner) inner.style.transform = '';
      const veil = $('home').querySelector('.home-veil');
      if (veil) veil.style.opacity = '0';
      const rail = $('home').querySelector('.rail');
      if (rail) { rail.style.opacity = '0'; rail.querySelector('.rail-t').style.height = '0%'; rail.querySelector('.rail-b').style.height = '0%'; }
      if (!S.ccOpen) { const e = $('cc'); e.classList.remove('pulling'); e.style.visibility = ''; e.style.transform = ''; e.style.opacity = ''; }
      if (!S.drawerOpen) { const e = $('drawer'); e.classList.remove('pulling'); e.style.visibility = ''; e.style.transform = ''; e.style.opacity = ''; }
      cue(t.top, 0, false); cue(t.bot, 0, false);
      return;
    }
    const el = kind === 'cc' ? $('cc') : $('drawer');
    el.classList.remove('pulling');
    if (t.open) { el.style.transform = ''; el.style.opacity = ''; }
    cue(kind === 'cc' ? t.bot : t.top, 0, false);
  }
  function sizeAll() {
    measureZone();
    ['home', 'cc', 'drawer'].forEach(k => { if (TR[k]) sizeTrack(k); });
    fitHome();
  }

  /* ================= typography ================= */
  const LADDER = [['Tektur', 400], ['Tektur', 500], ['Tektur', 600], ['Tektur', 700]];
  const morphState = new WeakMap();
  const MORPH_SEL = '.chip,.tab,.add-chip,.set-nav-item,.wd-tab';
  const LOCK_SKIP = '.cc-quick,.sheet-actions,.seg,.tm-btns,.sw-btns,.cam-ask-row,.fl-acts,.wd-acts,.block';
  function paintLevel(el, lvl) {
    const [f, w] = LADDER[clamp(Math.round(lvl), 0, 3)];
    el.style.fontFamily = `"${f}"`; el.style.fontWeight = String(w);
  }
  function morph(el, to) {
    if (!el || !el.isConnected) return;
    const s = morphState.get(el) || { lvl: 0, raf: 0 };
    morphState.set(el, s);
    if (!motionOK()) { if (s.raf) cancelAnimationFrame(s.raf); s.raf = 0; s.lvl = to; paintLevel(el, to); return; }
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
  function lockWidths(list) {
    const items = list.filter(el => el && el.isConnected && el.matches(MORPH_SEL) && !el.closest(LOCK_SKIP) && (el._lt !== el.textContent || !el.style.minWidth));
    if (!items.length) return;
    const save = items.map(el => ({ el, f: el.style.fontFamily, w: el.style.fontWeight, t: el.textContent }));
    save.forEach(s => { s.el.style.minWidth = ''; s.el.style.fontFamily = '"Tektur"'; s.el.style.fontWeight = '700'; });
    const w = save.map(s => Math.ceil(s.el.offsetWidth));
    save.forEach((s, i) => { s.el.style.fontFamily = s.f; s.el.style.fontWeight = s.w; if (w[i] > 0) { s.el.style.minWidth = w[i] + 'px'; s.el._lt = s.t; } });
  }
  function scanWeights() {
    const tg = [];
    $('screen').querySelectorAll(MORPH_SEL + ',.switch').forEach(el => targetsFor(el).forEach(x => tg.push(x)));
    lockWidths(tg.map(x => x[0]));
    tg.forEach(([el, lvl]) => { if (!morphState.has(el)) paintLevel(el, lvl); });
  }
  let scanRaf = 0;
  const scheduleScan = () => { if (scanRaf) return; scanRaf = requestAnimationFrame(() => { scanRaf = 0; scanWeights(); }); };
  function bindTypeMotion() {
    const scr = $('screen');
    new MutationObserver(ms => {
      let scan = false;
      for (const m of ms) { if (m.type === 'childList') { scan = true; continue; } targetsFor(m.target).forEach(([t, l]) => morph(t, l)); }
      if (scan) scheduleScan();
    }).observe(scr, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'aria-checked'] });
    let pr = null;
    scr.addEventListener('pointerdown', e => {
      const b = e.target.closest('.btn,.chip,.tab,.add-chip,.set-nav-item,.wd-tab');
      const tile = e.target.closest('.tile');
      pr = { b, lab: tile ? tile.querySelector('.tile-label') : null };
      if (b) morph(b, 3);
      if (pr.lab) morph(pr.lab, 3);
    });
    const rel = () => {
      if (!pr) return;
      const p = pr; pr = null;
      setTimeout(() => {
        if (p.b?.isConnected) morph(p.b, p.b.classList.contains('on') ? 3 : 0);
        if (p.lab?.isConnected) morph(p.lab, 0);
      }, 0);
    };
    window.addEventListener('pointerup', rel);
    window.addEventListener('pointercancel', rel);
    window.addEventListener('blur', rel);
    scanWeights();
  }

  /* ================= settings ================= */
  async function loadSettings() {
    const rows = await db.getAll('settings');
    S.settings = { ...db.defaults };
    rows.forEach(r => S.settings[r.key] = r.value);
    ['wifi','bluetooth','hfToken','keyboardLayout','aiModel','aiKey','aiConsent','aiSummary','summaryCache','creatorDraft','dnd','calcHistory','calcMemory','calcDeg','photosSeeded'].forEach(k => delete S.settings[k]);
    if (!['light', 'dark'].includes(S.settings.theme)) S.settings.theme = 'light';
    if (!S.settings.appVolumes || typeof S.settings.appVolumes !== 'object') S.settings.appVolumes = {};
    let l = cleanLayout(S.settings.homeLayout);
    if (!l.length) l = [...HOME_DEFAULT];
    if (!S.settings.layoutTouched) HOME_DEFAULT.forEach(id => { if (!l.includes(id)) l.push(id); });
    S.settings.homeLayout = l;
    ['showWidget','showQuick','realNotifications','fontMorph','pressRound'].forEach(k => { if (typeof S.settings[k] !== 'boolean') S.settings[k] = true; });
    if (typeof S.settings.gyroScroll !== 'boolean') S.settings.gyroScroll = false;
    if (typeof S.settings.gyroSens !== 'number') S.settings.gyroSens = 5;
    const c = S.settings.wallpaperCrop;
    S.settings.wallpaperCrop = (c && typeof c === 'object')
      ? { x: clamp(+c.x || 0, -50, 50), y: clamp(+c.y || 0, -50, 50), zoom: clamp(+c.zoom || 1, 1, 3) }
      : { x: 0, y: 0, zoom: 1 };
    S.settings.wallpaperBlur = clamp(+S.settings.wallpaperBlur || 0, 0, 24);
    S.settings.wallpaperDim = clamp(+S.settings.wallpaperDim || 0, 0, .7);
    if (!WP_NAMES[S.settings.wallpaper]) S.settings.wallpaper = 'livewall';
  }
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
  S.cropLimit = z => 50 * (z - 1) / z;
  S.appVolume = async (id, v) => { const m = { ...(S.settings.appVolumes || {}) }; m[id] = clamp(v, 0, 1); await S.set('appVolumes', m); };

  function applyTheme(v) {
    const t = v === 'dark' ? 'dark' : 'light';
    document.documentElement.dataset.theme = t;
    $('screen').dataset.theme = t;
    try { localStorage.setItem('shnuk-theme', t); } catch (e) {}
    const m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', t === 'dark' ? '#0b0d12' : '#ffffff');
  }
  function applyVisual(key, v) {
    switch (key) {
      case 'theme': applyTheme(v); renderHome(); renderDrawerGrid(); if (S.recentsOpen) renderRecents(); bus.emit('theme', v); break;
      case 'wallpaper': case 'wallpaperPhoto': renderWallpaper(); break;
      case 'wallpaperCrop': case 'wallpaperBlur': case 'wallpaperDim': applyWallpaperStyle(); break;
      case 'brightness': $('dim').style.opacity = (1 - v) * .72; break;
      case 'motion': $('screen').dataset.motion = v ? 'on' : 'off'; break;
      case 'blur': $('screen').dataset.blur = v ? 'on' : 'off'; break;
      case 'pressRound': $('screen').dataset.press = v ? 'on' : 'off'; break;
      case 'fontMorph': scheduleScan(); break;
      case 'showQuick': case 'showWidget': renderHome(); break;
      case 'sound': case 'volume': case 'appVolumes': ui.sound.sync(); renderStatus(); break;
      case 'gyroScroll': renderStatus(); break;
      case 'format24': case 'showSeconds': renderStatus(); tickClock(); break;
    }
  }
  function applyAll() { Object.entries(S.settings).forEach(([k, v]) => applyVisual(k, v)); }

  /* ================= quick note ================= */
  const emptyQuick = () => ({ id: null, title: 'Быстрая заметка', body: '', quick: true, createdAt: 0, updatedAt: 0 });
  async function ensureQuick() { const all = await db.getAll('notes'); S.quick = all.find(n => n.quick) || emptyQuick(); return S.quick; }
  S.ensureQuick = ensureQuick;
  let quickT = 0;
  S.saveQuick = (body, now = false) => {
    clearTimeout(quickT);
    const text = String(body ?? '');
    const write = async () => {
      const cur = S.quick || emptyQuick();
      const foot = $('home').querySelector('[data-qn-foot]');
      if (!text.trim()) {
        if (cur.id) await db.del('notes', cur.id);
        S.quick = emptyQuick();
        if (foot) foot.textContent = 'пусто';
        bus.emit('notes'); bus.emit('quicknote', S.quick); return;
      }
      const ts = Date.now();
      const rec = cur.id ? { ...cur, body: text, updatedAt: ts, title: cur.title || 'Быстрая заметка' }
        : { id: ui.uid(), title: 'Быстрая заметка', body: text, pinned: true, imp: false, quick: true, createdAt: ts, updatedAt: ts };
      await db.put('notes', rec);
      S.quick = rec;
      if (foot) foot.textContent = 'сохранено · ' + ui.timeAgo(rec.updatedAt);
      bus.emit('notes'); bus.emit('quicknote', rec);
    };
    if (now) return write();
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
    const w = $('home').querySelector('[data-qn]'); if (!w) return;
    const q = S.quick || emptyQuick();
    const f = w.querySelector('[data-qn-field]'), ft = w.querySelector('[data-qn-foot]');
    if (f && document.activeElement !== f && f.value !== (q.body || '')) f.value = q.body || '';
    if (ft) ft.textContent = q.body ? 'сохранено · ' + ui.timeAgo(q.updatedAt) : 'пусто';
  }

  /* ================= wallpaper ================= */
  function vwSrc() {
    const o = S.videoWallpaper.orient || $('screen').dataset.orient || 'portrait';
    return o === 'landscape' ? 'wall-horizontal.mp4' : 'wall.mp4';
  }
  let vwUnlocked = false;
  function vwUnlockOnce() {
    if (vwUnlocked) return; vwUnlocked = true;
    const go = () => { const v = S.videoWallpaper; if (document.hidden) return; if (v.cur) vwPlay(v.cur); if (v.fading && v.next) vwPlay(v.next); };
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
      const l = v.parentNode;
      if (l && !l.querySelector('.wp-vfallback')) { const f = document.createElement('div'); f.className = 'wp-vfallback'; f.style.display = 'block'; l.appendChild(f); }
      v.style.display = 'none';
    });
  }
  function vwTick(v) {
    const w = S.videoWallpaper;
    if (w.cur !== v || document.hidden) return;
    const d = v.duration; if (!isFinite(d) || d <= 0) return;
    const rem = d - v.currentTime;
    if (!w.next && rem <= 4.5) vwPrepare(v);
    if (w.next && !w.fading && rem <= 2) vwStartFade();
    if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(() => vwTick(v));
  }
  function vwPrepare(v) {
    const w = S.videoWallpaper; if (w.next) return;
    const l = v.parentNode; if (!l) return;
    const n = makeVideo(); n.src = vwSrc(); n.style.opacity = '0'; n.style.zIndex = '2'; v.style.zIndex = '1';
    l.appendChild(n); w.next = n; vwAttach(n);
  }
  function vwStartFade() {
    const w = S.videoWallpaper, n = w.next; if (!n || w.fading) return;
    w.fading = true; n.style.transition = 'opacity 2s linear'; vwPlay(n);
    requestAnimationFrame(() => requestAnimationFrame(() => { n.style.opacity = '1'; }));
  }
  function vwEnded(v) {
    const w = S.videoWallpaper; if (w.cur !== v) return;
    v.pause();
    let n = w.next;
    if (!n) {
      const l = v.parentNode; if (!l) return;
      n = makeVideo(); n.src = vwSrc(); n.style.opacity = '0'; n.style.zIndex = '2';
      l.appendChild(n); w.next = n; vwAttach(n);
      n.style.transition = 'opacity .6s linear'; vwPlay(n);
      requestAnimationFrame(() => requestAnimationFrame(() => { n.style.opacity = '1'; }));
    }
    let done = false;
    const fin = () => {
      if (done) return; done = true;
      n.style.transition = 'none'; n.style.opacity = '1'; n.style.zIndex = '';
      w.cur = n; w.next = null; w.fading = false;
      requestAnimationFrame(() => { try { v.pause(); v.removeAttribute('src'); v.load(); v.remove(); } catch (e) {} vwTick(n); });
    };
    n.addEventListener('transitionend', fin, { once: true });
    setTimeout(fin, 2300);
  }
  function stopVideoWallpaper() {
    const w = S.videoWallpaper; w.cur = null; w.next = null; w.fading = false;
    const h = $('wallpaper'); if (!h) return;
    h.querySelectorAll('video').forEach(v => { try { v.pause(); v.removeAttribute('src'); v.load(); v.remove(); } catch (e) {} });
  }
  function vwVisibility() {
    const w = S.videoWallpaper; if (S.settings.wallpaper !== 'livewall') return;
    if (document.hidden) { w.cur?.pause(); w.next?.pause(); }
    else { if (w.cur) vwPlay(w.cur); if (w.fading && w.next) vwPlay(w.next); }
  }
  let wpCache = { id: null, url: null };
  async function renderWallpaper() {
    const h = $('wallpaper'); if (!h) return;
    if (S.settings.wallpaper === 'photo' && S.settings.wallpaperPhoto) {
      const id = S.settings.wallpaperPhoto;
      if (wpCache.id !== id) {
        const f = await db.get('files', id);
        if (wpCache.url) URL.revokeObjectURL(wpCache.url);
        wpCache = f && f.blob ? { id, url: URL.createObjectURL(f.blob) } : { id: null, url: null };
      }
      if (wpCache.url) {
        stopVideoWallpaper();
        h.innerHTML = `<div class="wp-layer"><img class="wp-photo" src="${wpCache.url}" alt=""></div><div class="wp-shade"></div>`;
        applyWallpaperStyle(); return;
      }
    }
    stopVideoWallpaper();
    h.innerHTML = `<div class="wp-layer"></div><div class="wp-shade"></div>`;
    const l = h.querySelector('.wp-layer'), cur = makeVideo();
    cur.src = vwSrc(); cur.style.zIndex = '1'; l.appendChild(cur);
    S.videoWallpaper.cur = cur; vwAttach(cur); vwPlay(cur);
    if (cur.requestVideoFrameCallback) cur.requestVideoFrameCallback(() => vwTick(cur));
    applyWallpaperStyle();
  }
  function applyWallpaperStyle() {
    const h = $('wallpaper'), l = h.querySelector('.wp-layer'), sh = h.querySelector('.wp-shade');
    if (!l) return;
    const c = S.settings.wallpaperCrop || { x: 0, y: 0, zoom: 1 };
    const b = +S.settings.wallpaperBlur || 0, d = +S.settings.wallpaperDim || 0;
    l.style.filter = b ? `blur(${b}px)` : 'none';
    l.style.transform = b ? `scale(${(1 + b / 45).toFixed(3)})` : 'none';
    const img = l.querySelector('img.wp-photo');
    if (img) img.style.transform = `translate(${c.x}%, ${c.y}%) scale(${c.zoom})`;
    if (sh) sh.style.opacity = d;
  }
  S.renderWallpaper = renderWallpaper;
  S.applyWallpaperStyle = applyWallpaperStyle;

  /* ================= notifications ================= */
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
  async function refreshUnread() {
    const all = await db.getAll('notifications');
    S._unread = all.filter(n => !n.read).length;
    const d = $('sb-dot');
    if (d) { d.classList.toggle('hidden', !S._unread); d.setAttribute('aria-label', `уведомления: ${S._unread}`); }
  }
  function notifHTML(n) {
    const a = R[n.app];
    return `<div class="nt-swipe"><button class="notif" data-id="${n.id}">
      <span class="nt-ic">${ui.icon(a ? (a.icon || 'files') : 'info')}</span>
      <span class="nt-main"><span class="nt-t">${n.read ? '' : '<i></i>'}${ui.esc(n.title)}</span>
      <span class="nt-b">${ui.esc(n.body)}</span>
      <span class="nt-time">${ui.esc(a ? a.name : 'система')} · ${ui.timeAgo(n.createdAt)}</span></span></button></div>`;
  }
  function bindNotifSwipe(box, onDismiss) {
    box.querySelectorAll('.nt-swipe').forEach(w => {
      const c = w.querySelector('.notif');
      let sx = null, sy = 0, hor = false;
      c.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; hor = false; });
      c.addEventListener('pointermove', e => {
        if (sx === null) return;
        const dx = e.clientX - sx, dy = e.clientY - sy;
        if (!hor) {
          if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.3) { hor = true; c.classList.add('dragging'); try { c.setPointerCapture(e.pointerId); } catch (err) {} }
          else if (Math.abs(dy) > 10) { sx = null; return; }
          else return;
        }
        if (e.cancelable) e.preventDefault();
        c.style.transform = `translateX(${dx}px)`;
        c.style.opacity = 1 - Math.min(.6, Math.abs(dx) / 220);
      });
      const end = e => {
        if (sx === null) return;
        const dx = (e.clientX ?? sx) - sx; sx = null;
        c.classList.remove('dragging');
        if (hor && Math.abs(dx) > 80) {
          c._suppress = true;
          c.style.transform = `translateX(${dx > 0 ? 120 : -120}%)`; c.style.opacity = 0;
          w.style.height = w.offsetHeight + 'px'; void w.offsetWidth;
          setTimeout(() => w.classList.add('removing'), 160);
          setTimeout(() => onDismiss(c.dataset.id), 400);
          ui.sound.play('swipe'); ui.haptic(8);
        } else { c.style.transform = ''; c.style.opacity = ''; }
      };
      c.addEventListener('pointerup', end);
      c.addEventListener('pointercancel', () => { sx = null; c.classList.remove('dragging'); c.style.transform = ''; c.style.opacity = ''; });
    });
  }
  async function dismissNotif(id) { await db.del('notifications', id); bus.emit('notifications'); }

  /* ================= status bar ================= */
  function renderStatus() {
    const st = S.settings;
    $('statusbar').innerHTML = `
      <div class="sb-left">
        <button class="sb-time" id="sb-time" aria-label="открыть часы"></button>
        <button class="sb-chip hidden" id="sb-timer" aria-label="таймер">${ui.icon('timer')}<span></span></button>
        <button class="sb-dot ${S._unread ? '' : 'hidden'}" id="sb-dot" aria-label="уведомления"><i></i></button>
      </div>
      <div class="sb-right">
        ${st.gyroScroll ? `<span class="sb-btn">${ui.icon('gyro')}</span>` : ''}
        <span class="sb-pull" aria-hidden="true">${ui.icon('chevD')}</span>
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
  function initBattery() {
    if (navigator.getBattery) navigator.getBattery().then(b => {
      const up = () => { S._bat = { level: b.level, charging: b.charging }; renderStatus(); };
      up(); b.addEventListener('levelchange', up); b.addEventListener('chargingchange', up);
    }).catch(() => {});
  }

  /* ================= home ================= */
  function tileHTML(id, i, edit = false) {
    const a = R[id]; if (!a) return '';
    return `<button class="tile ${edit ? '' : 'stagger'}" style="--i:${i}" data-app="${id}" aria-label="${ui.esc(a.name)}">
      <span class="tile-shell"><span class="tile-ic">${ui.appIcon(a.icon, a.iconData)}</span>
      ${edit ? `<span class="tile-badge" data-remove="${id}" aria-label="убрать">${ui.icon('minus')}</span><span class="tile-grip">${ui.icon('grip')}</span>` : ''}</span>
      <span class="tile-label">${ui.esc(a.name)}</span></button>`;
  }
  function buildHome() {
    const t = makeTrack('home', $('home'),
      `<div class="home-inner" data-inner></div>`,
      { icon: 'chevD', title: 'шторка', sub: 'тяните вниз' },
      { icon: 'arrowUp', title: 'меню приложений', sub: 'тяните вверх' });
    t.top.dataset.sub = 'тяните вниз';
    t.bot.dataset.sub = 'тяните вверх';
    $('home').insertAdjacentHTML('beforeend',
      `<div class="home-veil" aria-hidden="true"></div>
       <div class="rail" aria-hidden="true"><i class="rail-t"></i><i class="rail-b"></i></div>
       <div class="home-hint" aria-hidden="true"><span>${ui.icon('chevD')}шторка</span><span>меню${ui.icon('arrowUp')}</span></div>`);
    const page = t.page;
    page.addEventListener('pointerdown', onHomeDown);
    page.addEventListener('click', onHomeClick);
    page.addEventListener('input', e => { if (e.target.matches('[data-qn-field]')) S.saveQuick(e.target.value); });
    page.addEventListener('focusout', e => { if (e.target.matches('[data-qn-field]')) S.saveQuick(e.target.value, true); });
    window.addEventListener('pointermove', onHomeMove, { passive: false });
    window.addEventListener('pointerup', onHomeUp);
    window.addEventListener('pointercancel', onHomeUp);
  }
  function renderHome() {
    const t = TR.home; if (!t) return;
    const inner = t.page.querySelector('[data-inner]');
    const layout = S.editing ? S._editOrder : S.settings.homeLayout;
    const rest = Object.values(R).filter(a => !layout.includes(a.id));
    $('screen').dataset.edit = S.editing ? 'on' : 'off';
    inner.innerHTML = `
      ${S.editing ? `
        <div class="edit-bar"><span class="edit-title">редактирование</span>
          <button class="btn small ghost" data-edit-reset>сбросить</button>
          <button class="btn small" data-edit-done>готово</button></div>
        <p class="edit-sub">перетаскивайте значки. минус убирает приложение со стола — оно останется в меню.</p>
        <div class="group edit-widget"><div class="row"><span class="row-ic">${ui.icon('clock')}</span>
          <div class="row-main"><div class="row-label">виджет часов</div><div class="row-sub">время и дата на столе</div></div>
          <button class="switch" role="switch" aria-checked="${S.settings.showWidget}" data-widget-switch><span class="knob"></span></button></div></div>
        <div class="group edit-widget"><div class="row"><span class="row-ic">${ui.icon('edit')}</span>
          <div class="row-main"><div class="row-label">быстрая заметка</div><div class="row-sub">Виджет заметки с правкой прямо на экране</div></div>
          <button class="switch" role="switch" aria-checked="${S.settings.showQuick}" data-quick-switch><span class="knob"></span></button></div></div>` : ''}
      ${S.settings.showWidget ? `<div class="widget"><div class="w-time" id="w-time"></div><div class="w-date" id="w-date"></div></div>` : ''}
      ${S.settings.showQuick && !S.editing ? quickHTML() : ''}
      <div class="app-grid">${layout.map((id, i) => tileHTML(id, i + 1, S.editing)).join('')}</div>
      ${!layout.length && !S.editing ? `<div class="home-empty">${ui.icon('grid')}<div class="home-empty-t">рабочий стол пуст</div><div class="home-empty-s">удерживайте фон стола, чтобы добавить приложения</div></div>` : ''}
      ${S.editing ? `<div class="edit-tray"><div class="sec">добавить на стол</div>
        ${rest.length ? `<div class="edit-tray-grid">${rest.map(a => `<button class="add-chip" data-add="${a.id}">${ui.appIcon(a.icon, a.iconData)}${ui.esc(a.name)}<span class="plus">${ui.icon('plus')}</span></button>`).join('')}</div>` : '<div class="edit-tray-empty">все приложения уже на столе</div>'}</div>` : ''}`;
    $('home').classList.toggle('editing', S.editing);
    tickClock();
    updateLocks();
    requestAnimationFrame(fitHome);
    scheduleScan();
  }
  function fitHome() {
    const t = TR.home; if (!t) return;
    const inner = t.page.querySelector('[data-inner]');
    const grid = t.page.querySelector('.app-grid');
    if (!inner || !grid) return;
    const cols = S.editing ? 4 : (S.settings.homeLayout.length > 28 ? 6 : S.settings.homeLayout.length > 16 ? 5 : 4);
    inner.style.setProperty('--cols', String(cols));
    inner.style.setProperty('--tscale', '1');
    if (S.editing) return;
    for (let i = 0; i < 5; i++) {
      const pr = t.page.getBoundingClientRect(), gr = grid.getBoundingClientRect();
      const avail = pr.bottom - gr.top - 12;
      if (gr.height <= avail || avail < 90) break;
      const cur = parseFloat(inner.style.getPropertyValue('--tscale')) || 1;
      const next = Math.max(.68, cur * Math.max(.7, avail / gr.height) * .97);
      if (next >= cur - .003) break;
      inner.style.setProperty('--tscale', next.toFixed(3));
    }
  }
  S.fitHome = fitHome;

  let hs = null, suppress = false, ghost = null;
  function killGhost() { ghost?.remove(); ghost = null; }
  function moveGhost(e) {
    if (!ghost) return;
    const r = $('screen').getBoundingClientRect();
    ghost.style.left = (e.clientX - r.left) + 'px';
    ghost.style.top = (e.clientY - r.top) + 'px';
  }
  function reorderAt(e) {
    const grid = TR.home.page.querySelector('.app-grid');
    if (!grid || !hs?.ph) return;
    const r = grid.getBoundingClientRect();
    const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').length || 4;
    const rows = Math.max(1, Math.ceil(S._editOrder.length / cols));
    const col = clamp(Math.floor((e.clientX - r.left) / (r.width / cols)), 0, cols - 1);
    const row = clamp(Math.floor((e.clientY - r.top) / (r.height / rows)), 0, rows - 1);
    const idx = clamp(row * cols + col, 0, S._editOrder.length - 1);
    const kids = [...grid.children], cur = kids.indexOf(hs.ph);
    if (idx === cur || cur < 0) return;
    const ph = hs.ph;
    const before = kids.map(k => k.getBoundingClientRect());
    grid.insertBefore(ph, (idx > cur ? kids[idx + 1] : kids[idx]) || null);
    S._editOrder = [...grid.children].map(c => c.dataset.app);
    [...grid.children].forEach(k => {
      const i = kids.indexOf(k); if (i < 0) return;
      const b = before[i], a = k.getBoundingClientRect();
      const dx = b.left - a.left, dy = b.top - a.top;
      if (dx || dy) {
        k.style.transition = 'none'; k.style.transform = `translate(${dx}px,${dy}px)`;
        requestAnimationFrame(() => { k.style.transition = ''; k.style.transform = ''; });
      }
    });
    ui.haptic(4);
  }
  function onHomeDown(e) {
    if (S.locked || S.active || S.ccOpen || S.drawerOpen || S.recentsOpen) return;
    if (e.target.closest('[data-qn]')) return;
    const tile = e.target.closest('.tile[data-app]');
    const badge = !!e.target.closest('[data-remove]');
    hs = { pid: e.pointerId, x: e.clientX, y: e.clientY, moved: false, drag: false, lp: 0, fired: false, ph: null, id: null };
    if (S.editing) {
      if (tile && !badge) {
        hs.drag = true; hs.id = tile.dataset.app; hs.ph = tile;
        TR.home.page.style.touchAction = 'none';
        if (e.cancelable) e.preventDefault();
      }
      return;
    }
    if (tile) hs.lp = setTimeout(() => { if (hs && !hs.moved) { hs.fired = true; suppress = true; ui.haptic(12); appInfo(R[tile.dataset.app]); } }, 500);
    else if (!e.target.closest('button,input,textarea')) hs.lp = setTimeout(() => { if (hs && !hs.moved) { hs = null; enterEdit(); } }, 560);
  }
  function onHomeMove(e) {
    if (!hs || e.pointerId !== hs.pid) return;
    const dx = e.clientX - hs.x, dy = e.clientY - hs.y;
    if (!hs.moved && Math.hypot(dx, dy) > 8) {
      hs.moved = true; clearTimeout(hs.lp);
      if (hs.drag && hs.ph) {
        hs.ph.classList.add('drag-slot');
        killGhost();
        ghost = document.createElement('div');
        ghost.className = 'drag-ghost';
        ghost.innerHTML = `<span class="tile-shell"><span class="tile-ic">${ui.appIcon(R[hs.id].icon, R[hs.id].iconData)}</span></span><span class="tile-label">${ui.esc(R[hs.id].name)}</span>`;
        $('screen').appendChild(ghost);
        moveGhost(e); ui.haptic(8);
      }
    }
    if (hs.drag && ghost) { if (e.cancelable) e.preventDefault(); moveGhost(e); reorderAt(e); }
  }
  function onHomeUp() {
    if (!hs) return;
    clearTimeout(hs.lp);
    const s = hs; hs = null;
    TR.home.page.style.touchAction = '';
    if (s.drag) {
      killGhost(); s.ph?.classList.remove('drag-slot');
      if (s.moved) { S.set('homeLayout', [...S._editOrder]); suppress = true; ui.sound.play('tap'); ui.haptic(8); }
    }
  }
  async function onHomeClick(e) {
    if (e.target.closest('[data-qn-open]')) { suppress = false; S.openApp('notes', { id: S.quick?.id || null, quick: true }); return; }
    if (e.target.closest('[data-qn]')) { suppress = false; return; }
    if (suppress) { suppress = false; return; }
    if (S.editing) {
      const rm = e.target.closest('[data-remove]');
      if (rm) {
        S._editOrder = S._editOrder.filter(x => x !== rm.dataset.remove);
        await S.set('homeLayout', [...S._editOrder]); renderHome(); ui.haptic(6); return;
      }
      const add = e.target.closest('[data-add]');
      if (add) { S._editOrder.push(add.dataset.add); await S.set('homeLayout', [...S._editOrder]); renderHome(); ui.sound.play('tap'); return; }
      if (e.target.closest('[data-edit-done]')) return exitEdit();
      if (e.target.closest('[data-edit-reset]')) return ui.confirm('сброс рабочего стола', 'Вернуть стандартный порядок приложений и оба виджета.', 'сбросить', async () => {
        await S.set('homeLayout', S.homeDefault());
        await S.set('showWidget', true); await S.set('showQuick', true);
        S._editOrder = [...S.settings.homeLayout]; renderHome();
      });
      if (e.target.closest('[data-widget-switch]')) { await S.set('showWidget', !S.settings.showWidget); renderHome(); ui.sound.play('tap'); return; }
      if (e.target.closest('[data-quick-switch]')) { await S.set('showQuick', !S.settings.showQuick); renderHome(); ui.sound.play('tap'); return; }
      return;
    }
    const tile = e.target.closest('.tile[data-app]');
    if (tile) S.openApp(tile.dataset.app);
  }
  function enterEdit() {
    if (S.locked || S.active || S.editing) return;
    closeDrawer(); closeRecents(); closeCC();
    S.editing = true; S._editOrder = [...S.settings.homeLayout];
    renderHome();
    $('home').classList.add('edit-enter');
    setTimeout(() => $('home').classList.remove('edit-enter'), 640);
    ui.sound.play('window'); ui.haptic(12);
  }
  function exitEdit() {
    if (!S.editing) return;
    S.editing = false; S._editOrder = null;
    renderHome(); ui.sound.play('swipe'); ui.haptic(6);
  }
  S.exitEdit = exitEdit;

  /* ================= drawer ================= */
  function buildDrawer() {
    const t = makeTrack('drawer', $('drawer'),
      `<div class="pn-col">
        <div class="dr-head">
          <div class="dr-title-row"><span class="dr-title">меню приложений</span>
            <button class="hact" data-close aria-label="закрыть">${ui.icon('chevD')}</button></div>
          <div class="search-box">${ui.icon('search')}<input type="text" placeholder="поиск приложений" aria-label="поиск приложений"></div>
        </div>
        <div class="dr-body chain" data-grid-wrap><div class="dr-grid" data-grid></div><div class="dr-none hidden">ничего не найдено</div></div>
        <div class="pn-foot">тяните вниз, чтобы закрыть</div>
      </div>`,
      { icon: 'chevD', title: 'закрыть меню', sub: 'тяните вниз' }, null);
    t.top.dataset.sub = 'тяните вниз';
    const host = $('drawer');
    host.querySelector('[data-close]').addEventListener('click', closeDrawer);
    const input = host.querySelector('input');
    input.addEventListener('input', () => {
      const q = input.value.trim().toLowerCase();
      host.querySelectorAll('[data-grid] .tile').forEach(x => x.classList.toggle('hidden', q && !R[x.dataset.app].name.toLowerCase().includes(q)));
      const any = [...host.querySelectorAll('[data-grid] .tile')].some(x => !x.classList.contains('hidden'));
      host.querySelector('.dr-none').classList.toggle('hidden', any);
    });
    let lp = 0, fired = false, sx = 0, sy = 0;
    host.addEventListener('pointerdown', e => {
      const tile = e.target.closest('.tile[data-app]'); if (!tile) return;
      fired = false; sx = e.clientX; sy = e.clientY;
      clearTimeout(lp);
      lp = setTimeout(() => { fired = true; ui.haptic(12); appInfo(R[tile.dataset.app]); }, 520);
    });
    host.addEventListener('pointermove', e => { if (Math.hypot(e.clientX - sx, e.clientY - sy) > 10) clearTimeout(lp); });
    host.addEventListener('pointerup', () => clearTimeout(lp));
    host.addEventListener('pointercancel', () => clearTimeout(lp));
    host.addEventListener('click', e => {
      const tile = e.target.closest('.tile[data-app]'); if (!tile) return;
      if (fired) { fired = false; return; }
      S.openApp(tile.dataset.app);
    });
  }
  function renderDrawerGrid() {
    const g = $('drawer').querySelector('[data-grid]'); if (!g) return;
    const sorted = Object.values(R).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
    g.innerHTML = sorted.map((a, i) => tileHTML(a.id, i)).join('');
    g.querySelectorAll('.tile-label').forEach(l => l.style.color = 'var(--ink)');
  }
  function openDrawer() {
    if (S.locked || S.drawerOpen) return;
    if (S.editing) exitEdit();
    closeCC(); closeRecents();
    S.drawerOpen = true;
    const el = $('drawer');
    el.classList.remove('pulling', 'closing');
    el.style.visibility = ''; el.style.transform = ''; el.style.opacity = '';
    el.classList.add('open'); el.setAttribute('aria-hidden', 'false');
    const t = TR.drawer; t.open = true;
    renderDrawerGrid();
    updateLocks();
    sizeTrack('drawer'); quietSet(t, t.rest);
    clearPaint('drawer');
    updateChrome(); scheduleScan();
    ui.sound.play('window'); ui.haptic(8);
  }
  function closeDrawer() {
    if (!S.drawerOpen) return;
    S.drawerOpen = false;
    const el = $('drawer'), t = TR.drawer;
    t.open = false;
    el.classList.remove('open', 'pulling');
    el.style.transform = ''; el.style.opacity = '';
    el.classList.add('closing');
    el.setAttribute('aria-hidden', 'true');
    clearPaint('drawer');
    setTimeout(() => { el.classList.remove('closing'); el.style.visibility = ''; }, 440);
    updateLocks(); updateChrome();
    ui.sound.play('swipe');
  }

  /* ================= control center ================= */
  function buildCC() {
    const t = makeTrack('cc', $('cc'),
      `<div class="pn-col">
        <div class="cc-top"><span class="cc-grip" aria-hidden="true"></span>
          <button class="hact" data-close aria-label="закрыть шторку">${ui.icon('close')}</button></div>
        <div class="cc-sl">${ui.icon('sun')}${ui.sliderHTML('brightness', 35, 100, 1, 100)}<span class="sl-val" data-cc-b>100%</span></div>
        <div class="cc-sl">${ui.icon('speaker')}${ui.sliderHTML('volume', 0, 100, 1, 70)}<span class="sl-val" data-cc-v>70%</span></div>
        <div class="cc-quick">
          <button class="btn" data-cc-theme>${ui.icon('moon')}<span data-cc-theme-t>тёмная тема</span></button>
          <button class="btn" data-cc-lock>${ui.icon('lock')}блокировка</button>
        </div>
        <div class="nt-list chain" data-nt></div>
        <div class="pn-foot">
          <button class="btn ghost block" data-nt-clear>${ui.icon('trash')}очистить уведомления</button>
          <span class="pn-hint">тяните вверх, чтобы закрыть</span>
        </div>
      </div>`,
      null, { icon: 'arrowUp', title: 'закрыть шторку', sub: 'тяните вверх' });
    t.bot.dataset.sub = 'тяните вверх';
    const cc = $('cc');
    cc.querySelector('[data-close]').addEventListener('click', closeCC);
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
        await db.clear('notifications'); bus.emit('notifications'); renderNotifs();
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
    bus.on('setting', syncCC);
    bus.on('notifications', () => { refreshUnread(); if (S.ccOpen) renderNotifs(); if (S.locked) renderLockNotifs(); });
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
    box.innerHTML = list.length ? list.map(notifHTML).join('') : '<div class="nt-empty">уведомлений нет</div>';
    bindNotifSwipe(box, dismissNotif);
    scheduleScan();
  }
  function openCC() {
    if (S.locked || S.ccOpen) return;
    if (S.editing) exitEdit();
    closeDrawer(); closeRecents();
    S.ccOpen = true;
    const el = $('cc');
    el.classList.remove('pulling', 'closing');
    el.style.visibility = ''; el.style.transform = ''; el.style.opacity = '';
    el.classList.add('open'); el.setAttribute('aria-hidden', 'false');
    TR.cc.open = true;
    syncCC(); renderNotifs();
    updateLocks();
    sizeTrack('cc'); quietSet(TR.cc, 0);
    clearPaint('cc');
    scheduleScan();
    ui.sound.play('window'); ui.haptic(8);
  }
  function closeCC() {
    if (!S.ccOpen) return;
    S.ccOpen = false;
    const el = $('cc'), t = TR.cc;
    t.open = false;
    el.classList.remove('open', 'pulling');
    el.style.transform = ''; el.style.opacity = '';
    el.classList.add('closing');
    el.setAttribute('aria-hidden', 'true');
    clearPaint('cc');
    setTimeout(() => { el.classList.remove('closing'); el.style.visibility = ''; }, 440);
    updateLocks();
    ui.sound.play('swipe');
  }
  S.openCC = openCC;

  /* ================= recents ================= */
  let recSup = false;
  const recList = () => $('recents').querySelector('.rc-list');
  function buildRecents() {
    const box = $('recents');
    let g = null;
    box.addEventListener('pointerdown', e => {
      if (!S.recentsOpen || e.button > 0 || e.target.closest('.rc-close')) return;
      g = { pid: e.pointerId, x: e.clientX, y: e.clientY, card: e.target.closest('.rc'), mode: null };
    });
    const mv = e => {
      if (!g || e.pointerId !== g.pid) return;
      const dx = e.clientX - g.x, dy = e.clientY - g.y;
      if (!g.mode) {
        if (Math.hypot(dx, dy) < 9) return;
        g.mode = (Math.abs(dy) > Math.abs(dx) && g.card && dy < 0) ? 'close' : 'idle';
        if (g.mode === 'close') g.card.classList.add('dragging');
      }
      if (g.mode === 'close') {
        if (e.cancelable) e.preventDefault();
        g.card.style.transform = `translateY(${dy}px)`;
        g.card.style.opacity = Math.max(.2, 1 + dy / 240);
        recSup = true;
      }
    };
    const up = e => {
      if (!g || (e.pointerId !== undefined && e.pointerId !== g.pid)) return;
      const s = g; g = null;
      const dy = (e.clientY ?? s.y) - s.y;
      if (s.mode === 'close' && s.card) {
        s.card.classList.remove('dragging');
        s.card.style.transform = ''; s.card.style.opacity = '';
        ui.sound.play('swipe');
        if (dy < -90) S.closeApp(s.card.dataset.id);
      }
      setTimeout(() => { recSup = false; }, 0);
    };
    window.addEventListener('pointermove', mv, { passive: false });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    $('recents-scrim').addEventListener('click', closeRecents);
  }
  function makePreview(rec, scale, w, h) {
    const c = rec.el.cloneNode(true);
    c.classList.remove('pre', 'hidden', 'leave', 'dragging', 'rounded-entry');
    c.removeAttribute('id'); c.removeAttribute('data-app');
    c.querySelectorAll('[id]').forEach(n => n.removeAttribute('id'));
    c.querySelectorAll('video').forEach(v => { v.removeAttribute('src'); v.srcObject = null; });
    c.querySelectorAll('iframe').forEach(f => f.remove());
    c.style.cssText = `position:absolute;left:0;top:0;width:${w}px;height:${h}px;transform:scale(${scale});transform-origin:0 0;transition:none;pointer-events:none;opacity:1;filter:none;padding-top:var(--sb);padding-bottom:var(--nav);background:var(--bg);`;
    return c;
  }
  function renderRecents() {
    const box = $('recents');
    const ids = [...S.order].reverse();
    if (!ids.length) {
      box.innerHTML = `<div class="rc-empty">${ui.icon('grid')}<p>нет открытых приложений</p><span class="rc-empty-s">откройте приложение — оно появится здесь</span></div>`;
      return;
    }
    box.innerHTML = `<div class="rc-list"></div><div class="rc-edge">${ui.icon('chevR')}</div>`;
    const list = box.querySelector('.rc-list'), edge = box.querySelector('.rc-edge');
    const aw = $('apps').clientWidth || 390, ah = $('apps').clientHeight || 700;
    const lw = box.clientWidth || 390, lh = box.clientHeight || 600;
    const peek = 22, gap = compact() ? 10 : 14, barH = compact() ? 30 : 36;
    let ch = Math.max(150, lh - (compact() ? 16 : 24));
    let ph = ch - barH - 24, sc = ph / ah, cw = aw * sc;
    const maxW = Math.max(140, lw - 2 * (peek + gap));
    if (cw > maxW) { cw = maxW; sc = cw / aw; ph = ah * sc; ch = ph + barH + 24; }
    list.style.gap = gap + 'px';
    const pad = Math.max(peek + gap, (lw - cw) / 2);
    list.style.paddingLeft = list.style.paddingRight = pad + 'px';
    ids.forEach(id => {
      const r = S.open.get(id);
      const card = document.createElement('div');
      card.className = 'rc'; card.dataset.id = id;
      card.style.width = cw + 'px'; card.style.height = ch + 'px';
      card.innerHTML = `<div class="rc-prev" style="height:${Math.round(ph)}px"></div>
        <div class="rc-bar"><span class="rc-ic">${ui.appIcon(r.def.icon, r.def.iconData)}</span>
        <div class="rc-main"><div class="rc-name">${ui.esc(r.def.name)}</div><div class="rc-sub">открыто · ${ui.timeAgo(r.last)}</div></div>
        <button class="rc-close" data-kill aria-label="закрыть">${ui.icon('close')}</button></div>`;
      card.querySelector('.rc-prev').appendChild(makePreview(r, sc, aw, ah));
      list.appendChild(card);
    });
    const all = document.createElement('button');
    all.className = 'rc-all';
    all.style.width = cw + 'px'; all.style.height = ch + 'px';
    all.innerHTML = `${ui.icon('trash')}<span class="rc-all-t">закрыть все</span><span class="rc-all-s">${ids.length} ${ui.plural(ids.length, ['приложение','приложения','приложений'])} в памяти</span>`;
    all.addEventListener('click', () => { if (recSup) return; S.closeAll(); closeRecents(); });
    list.appendChild(all);
    const upd = () => { const m = Math.max(0, list.scrollWidth - list.clientWidth); edge.style.opacity = String(clamp((m - list.scrollLeft) / (cw + gap), 0, 1)); };
    list.addEventListener('scroll', upd, { passive: true });
    list.addEventListener('click', e => {
      if (recSup) return;
      const card = e.target.closest('.rc'); if (!card) return;
      if (e.target.closest('[data-kill]')) { S.closeApp(card.dataset.id); return; }
      if (card.classList.contains('launching')) return;
      card.classList.add('launching');
      ui.sound.play('tap'); ui.haptic(12);
      const id = card.dataset.id;
      requestAnimationFrame(() => { closeRecents(); S.openApp(id, { fromRecents: true }); });
    });
    requestAnimationFrame(() => { list.scrollLeft = 0; upd(); });
    scheduleScan();
  }
  function openRecents() {
    if (S.locked || S.recentsOpen) return;
    if (S.editing) exitEdit();
    closeDrawer(); closeCC();
    S.recentsOpen = true;
    $('recents').classList.add('open'); $('recents').setAttribute('aria-hidden', 'false');
    $('recents-scrim').classList.add('show');
    renderRecents(); updateVeil(); updateLocks(); refreshEdges();
    ui.sound.play('window');
  }
  function closeRecents() {
    if (!S.recentsOpen) return;
    S.recentsOpen = false;
    $('recents').classList.remove('open'); $('recents').setAttribute('aria-hidden', 'true');
    $('recents-scrim').classList.remove('show');
    updateVeil(); updateLocks(); refreshEdges();
  }

  /* ================= apps ================= */
  function refreshEdges() {
    const show = !S.locked && (!!S.active || S.recentsOpen || S.drawerOpen);
    ['edge-left', 'edge-right'].forEach(id => { const e = $(id); if (e) e.style.display = show ? 'block' : 'none'; });
  }
  function makeCtx(el, id) {
    const disp = [];
    return {
      root: el, id, db, ui, sys: S, bus,
      close: () => S.closeApp(id), home: () => S.goHome(), open: (o, p) => S.openApp(o, p),
      toast: ui.toast, sheet: ui.sheet, sound: n => ui.sound.play(n, id),
      notify: n => S.notify({ app: id, ...n }),
      setInterval(f, ms) { const t = setInterval(f, ms); disp.push(() => clearInterval(t)); return t; },
      raf(fn) {
        let rid = 0, live = true;
        const step = t => { if (!live) return; try { fn(t); } catch (e) {} rid = requestAnimationFrame(step); };
        rid = requestAnimationFrame(step);
        const c = { stop() { live = false; cancelAnimationFrame(rid); } };
        disp.push(c.stop); return c;
      },
      on(e, f) { const off = bus.on(e, f); disp.push(off); return off; },
      cleanup(f) { disp.push(f); },
      dispose() { disp.forEach(f => { try { f(); } catch (e) {} }); }
    };
  }
  S.openApp = (id, params) => {
    if (S.locked) return;
    const def = R[id]; if (!def) return;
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
        ui.sheet({ title: 'приложение не открылось', body: `<p class="sheet-text">${ui.esc(def.name)} · ${ui.esc(err && err.message || 'ошибка')}</p>`, actions: [{ label: 'понятно' }] });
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
    updateLocks(); refreshEdges(); scheduleScan();
    S.set('recentApps', [id, ...(S.settings.recentApps || []).filter(x => x !== id)].slice(0, 5));
    ui.sound.play('window', id); ui.haptic(10);
  };
  function pauseWindow(id) {
    const r = S.open.get(id); if (!r) return;
    r.def.onPause?.(r.inst);
    r.el.classList.add('leave');
    setTimeout(() => { if (S.active !== id) { r.el.classList.add('hidden'); r.el.classList.remove('leave', 'rounded-entry'); } }, 330);
  }
  S.goHome = () => {
    closeDrawer(); closeRecents();
    if (!S.active) { refreshEdges(); updateLocks(); return; }
    const id = S.active; S.active = null;
    pauseWindow(id);
    $('home').classList.remove('dim');
    $('screen').classList.remove('app-open');
    updateLocks(); refreshEdges();
    requestAnimationFrame(fitHome);
    ui.sound.play('swipe');
  };
  S.closeApp = id => {
    const r = S.open.get(id); if (!r) return;
    try { r.def.onUnmount?.(r.inst); } catch (e) {}
    r.ctx.dispose();
    S.open.delete(id);
    S.order = S.order.filter(x => x !== id);
    r.el.classList.add('leave');
    setTimeout(() => r.el.remove(), 340);
    if (S.active === id) {
      S.active = null;
      $('home').classList.remove('dim');
      $('screen').classList.remove('app-open');
    }
    if (S.recentsOpen) renderRecents();
    updateLocks(); refreshEdges(); ui.sound.play('swipe');
  };
  S.closeAll = () => [...S.open.keys()].forEach(S.closeApp);
  function appInfo(def) {
    const running = S.open.has(def.id);
    const body = document.createElement('div');
    body.innerHTML = `<div class="info-head"><span class="info-ic">${ui.appIcon(def.icon, def.iconData)}</span>
      <div><div class="info-name">${ui.esc(def.name)}</div><div class="info-status"><span class="chip-ok">установлено</span></div></div></div>
      <p class="sheet-text">${ui.esc(def.desc || '')}</p>
      ${def.user ? `<p class="sheet-text" style="margin-top:10px">Программа · ${ui.esc(def.kind || 'html')}. Открывается на весь экран: домой — касание нижней панели, назад — свайп от края экрана.</p>` : ''}`;
    const actions = [{ label: 'открыть', onClick: c => { c(); S.openApp(def.id); } },
      ...(def.user ? [
        { label: 'перезапустить', kind: 'ghost', onClick: c => { c(); const r = S.open.get(def.id); if (r?.inst?.reload) r.inst.reload(); else S.openApp(def.id); } },
        { label: 'удалить', kind: 'ghost', onClick: c => { c(); ui.confirm('удалить программу', `«${def.name}» будет удалена из системы.`, 'удалить', () => S.removeApp(def.id)); } }
      ] : running ? [{ label: 'завершить', kind: 'ghost', onClick: c => { c(); S.closeApp(def.id); } }] : [])];
    ui.sheet({ title: 'о приложении', body, actions });
  }
  S.appInfo = appInfo;

  /* ================= user apps ================= */
  const slug = s => String(s || 'app').toLowerCase().replace(/[^a-z0-9а-яё]+/gi, '-').replace(/^-|-$/g, '').slice(0, 28) || 'app';
  S.slug = slug;
  async function hashCode(code) {
    try {
      const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(code || '')));
      return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 16);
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
      const key = 'uapp:' + rec.id;
      let store = {};
      db.get('settings', key).then(r => { if (r?.value && typeof r.value === 'object') store = r.value; }).catch(() => {});
      const onMsg = async ev => {
        if (ev.source !== frame.contentWindow) return;
        const d = ev.data || {};
        if (d.shnuk !== 'app' || d.token !== token) return;
        const reply = (ok, value, error) => { try { frame.contentWindow.postMessage({ shnuk: 'app-reply', token, id: d.id, ok, value, error }, '*'); } catch (e) {} };
        try {
          if (d.method === 'notify') { await S.notify({ app: rec.id, title: String(d.params?.title || rec.name).slice(0, 80), body: String(d.params?.body || '').slice(0, 240) }); reply(true, true); }
          else if (d.method === 'get') reply(true, store[d.params?.key] ?? null);
          else if (d.method === 'set') { store[d.params?.key] = d.params?.value; await db.put('settings', { key, value: store }); reply(true, true); }
          else if (d.method === 'close') { reply(true, true); S.goHome(); }
          else reply(false, null, 'неизвестный метод');
        } catch (e) { reply(false, null, String(e.message || e)); }
      };
      window.addEventListener('message', onMsg);
      const build = () => { frame.srcdoc = userDoc(rec, token, S.settings.theme); };
      build();
      ctx.cleanup(() => window.removeEventListener('message', onMsg));
      return { back() { S.goHome(); return true; }, reload() { build(); ui.sound.play('tap', rec.id); } };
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
html,body{margin:0;height:100%;font-family:"Segoe UI",system-ui,sans-serif;background:${theme === 'dark' ? '#12151b;color:#eef2f7' : '#fff;color:#111'}}
body{padding:14px;box-sizing:border-box}button{font:inherit;padding:9px 15px;background:#e10600;color:#fff;border:0;cursor:pointer}
input,textarea{font:inherit;padding:8px;border:1px solid rgba(128,128,128,.4);background:transparent;color:inherit}
</style>`;
    const code = String(rec.code || '');
    if (rec.kind === 'html') {
      if (/<html[\s>]/i.test(code)) {
        return /<head[^>]*>/i.test(code)
          ? code.replace(/<head([^>]*)>/i, `<head$1>${base}${bridge}`)
          : code.replace(/<html([^>]*)>/i, `<html$1><head>${base}${bridge}</head>`);
      }
      return `<!doctype html><html data-theme="${theme}"><head>${base}${bridge}</head><body>${code}</body></html>`;
    }
    if (rec.kind === 'react') return `<!doctype html><html><head>${base}${bridge}
<script crossorigin src="https://unpkg.com/react@18/umd/react.production.min.js"><\/script>
<script crossorigin src="https://unpkg.com/react-dom@18/umd/react-dom.production.min.js"><\/script>
<script src="https://unpkg.com/@babel/standalone/babel.min.js"><\/script></head><body><div id="root"></div>
<script type="text/babel" data-presets="react">${code}
try{const C=typeof App!=='undefined'?App:(typeof Main!=='undefined'?Main:null);if(C)ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(C));}catch(e){document.getElementById('root').textContent='Ошибка: '+e.message}
<\/script></body></html>`;
    if (rec.kind === 'python') return `<!doctype html><html><head>${base}${bridge}
<script src="https://cdn.jsdelivr.net/pyodide/v0.26.2/full/pyodide.js"><\/script></head><body><div id="out">Загрузка Python…</div><script>
(async function(){var o=document.getElementById('out');try{var py=await loadPyodide();py.globals.set('shnuk_notify',function(t,b){window.Shnuk.notify({title:String(t),body:String(b||'')})});py.setStdout({batched:function(s){o.textContent+=s+'\\n'}});o.textContent='';await py.runAsync(${JSON.stringify(code)});}catch(e){o.textContent='Ошибка: '+(e.message||e)}})();
<\/script></body></html>`;
    return `<!doctype html><html><head>${base}${bridge}</head><body><div id="app"></div><div id="out"></div><script>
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
    renderHome();
    if (!opts.quiet) await S.notify({ app: 'world', title: same ? 'Программа обновлена' : 'Программа установлена', body: name + ' · версия ' + rec.version, silent: true });
    return { app: rec, updated: !!same, sameCode: same ? same.hash === hash : false };
  };
  S.removeApp = async id => {
    const rec = await db.get('apps', id); if (!rec) return false;
    if (S.open.has(id)) S.closeApp(id);
    await db.del('apps', id);
    await S.set('homeLayout', (S.settings.homeLayout || []).filter(x => x !== id));
    await loadUserApps(); renderHome();
    return rec;
  };
  S.exportApp = async id => {
    const r = await db.get('apps', id); if (!r) return false;
    ui.download(slug(r.name) + '.shnuk', JSON.stringify({ shnuk: 'app', format: 1, exportedAt: new Date().toISOString(), app: { id: r.id, name: r.name, kind: r.kind, code: r.code, hash: r.hash, iconData: r.iconData, desc: r.desc, version: r.version } }, null, 2), 'application/x-shnuk-app');
    return true;
  };
  S.parseShnuk = async text => {
    let d; try { d = JSON.parse(text); } catch (e) { throw new Error('файл повреждён: это не JSON'); }
    if (d?.shnuk !== 'app' || !d.app) throw new Error('это не пакет программы Shnuk');
    if (!d.app.name || typeof d.app.code !== 'string') throw new Error('в пакете нет названия или кода');
    return d.app;
  };

  S.offerUpdate = async () => {
    const b = window.ShnukBoot;
    if (!b || b.info.mode !== 'update' || S._updateShown) return;
    S._updateShown = true;
    let info = window.ShnukUpdate || { title: 'Доступно обновление', description: 'Установленная сборка отличается от веб-версии.', banner: 'update-banner.png' };
    try {
      const res = await fetch('update-window.js?shnuk=' + Date.now(), { cache: 'no-store' });
      if (res.ok) { const t = await res.text(); const prev = window.ShnukUpdate; try { (new Function(t))(); if (window.ShnukUpdate) info = window.ShnukUpdate; } catch (e) { window.ShnukUpdate = prev; } }
    } catch (e) {}
    const body = document.createElement('div');
    body.innerHTML = `<img class="upd-banner" src="${ui.esc(info.banner)}" alt="" onerror="this.style.display='none'">
      <div class="upd-title">${ui.esc(info.title)}</div><div class="upd-desc">${ui.esc(info.description)}</div>
      <p class="sheet-text">Установленная в память сборка отличается от веб-версии. Обновление перезапустит систему.</p>`;
    ui.sheet({ title: 'обновление системы', body, actions: [{ label: 'не сейчас', kind: 'ghost' }, { label: 'обновить', onClick: async c => { c(); await b.applyUpdate(); } }] });
  };

  /* ================= lock ================= */
  let lkSup = false;
  function renderLock() {
    $('lock').innerHTML = `<div class="lk-top"><span class="lk-lock">${ui.icon('lock')}</span>
      <div class="lk-time" id="lk-time"></div><div class="lk-date" id="lk-date"></div></div>
      <div class="lk-notifs chain" id="lk-notifs"></div>
      <div class="lk-bottom"><button class="lk-hintbtn" data-lk-unlock>свайп вверх в любом месте, чтобы разблокировать</button></div>`;
    tickClock(); renderLockNotifs();
    $('lock').querySelectorAll('[data-lk-unlock]').forEach(b => b.addEventListener('click', () => { if (lkSup) { lkSup = false; return; } unlock(); }));
  }
  async function renderLockNotifs() {
    const box = $('lk-notifs'); if (!box) return;
    const list = (await db.getAll('notifications')).filter(n => !n.read).sort((a, b) => b.createdAt - a.createdAt).slice(0, compact() ? 2 : 3);
    if (!S.locked) return;
    box.innerHTML = list.length ? `<div class="lk-nt-title">уведомления · ${list.length}</div>` + list.map(notifHTML).join('') : '<div class="lk-quiet">нет новых уведомлений<br>система спит спокойно</div>';
    bindNotifSwipe(box, dismissNotif);
  }
  function bindLockShell() {
    const lock = $('lock');
    let st = null;
    lock.addEventListener('pointerdown', e => {
      if (!S.locked || S._unlocking) return;
      lkSup = false;
      st = { pid: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), p: 0, moved: false, onN: !!e.target.closest('.notif') };
    });
    const mv = e => {
      if (!st || e.pointerId !== st.pid) return;
      const dx = e.clientX - st.x, dy = e.clientY - st.y;
      if (!st.moved && Math.hypot(dx, dy) > 8) {
        if (st.onN && Math.abs(dx) > Math.abs(dy)) { st = null; return; }
        st.moved = true; lkSup = true;
      }
      if (!st.moved || dy > 0) return;
      if (e.cancelable) e.preventDefault();
      st.p = Math.min(1, -dy / 210);
      lock.classList.add('dragging');
      lock.style.filter = `blur(${st.p * 18}px)`;
      lock.style.opacity = String(1 - st.p * .85);
    };
    const up = e => {
      if (!st || (e.pointerId !== undefined && e.pointerId !== st.pid)) return;
      const s = st; st = null;
      const dy = (e.clientY ?? s.y) - s.y;
      lock.classList.remove('dragging');
      lock.style.filter = ''; lock.style.opacity = '';
      const quick = performance.now() - s.t < 300;
      if (s.moved && (s.p > .3 || (quick && dy < -50))) unlock();
      setTimeout(() => lkSup = false, 60);
    };
    window.addEventListener('pointermove', mv, { passive: false });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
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
    updateVeil(); updateLocks(); refreshEdges(); bus.emit('lock');
    if (!opts.silent) { ui.sound.play('swipe'); ui.haptic(8); }
  };
  function unlock(after) {
    if (!S.locked || S._unlocking) return;
    S._unlocking = true;
    if (typeof after === 'function') S._lockAfter = after;
    const l = $('lock'), home = $('home'), wT = $('w-time');
    let fly = null, sp = null, done = false;
    const lkT = $('lk-time');
    const sr = $('screen').getBoundingClientRect();
    const r1 = lkT ? lkT.getBoundingClientRect() : null;
    l.querySelectorAll('.lk-time').forEach(n => { n.style.visibility = 'hidden'; });
    $('screen').classList.remove('veil');
    if (!S.active && S.settings.showWidget && lkT && wT && r1) {
      const r2 = wT.getBoundingClientRect(), cs = getComputedStyle(lkT);
      const f1 = parseFloat(cs.fontSize), f2 = parseFloat(getComputedStyle(wT).fontSize);
      if (r1.height > 0 && r2.height > 0 && f1 > 0) {
        sp = document.createElement('div');
        sp.style.cssText = `height:${r1.height}px;margin-top:${cs.marginTop};flex:none;`;
        lkT.parentNode.replaceChild(sp, lkT);
        lkT.className = 'clock-fly';
        lkT.style.cssText = `position:absolute;left:${r1.left - sr.left}px;top:${r1.top - sr.top}px;margin:0;font-size:${f1}px;visibility:visible;`;
        $('screen').appendChild(lkT);
        wT.style.visibility = 'hidden';
        fly = lkT;
        requestAnimationFrame(() => requestAnimationFrame(() => { if (fly) fly.style.transform = `translate(${r2.left - r1.left}px,${r2.top - r1.top}px) scale(${f2 / f1})`; }));
      }
    }
    home.classList.add('enter');
    l.classList.remove('dragging');
    l.style.transform = ''; l.style.filter = ''; l.style.opacity = '';
    l.classList.add('away');
    ui.sound.play('swipe'); ui.haptic(10);
    const fin = () => {
      if (done) return; done = true;
      fly?.remove(); sp?.remove();
      if (wT) wT.style.visibility = '';
      l.classList.remove('open', 'away');
      l.style.filter = ''; l.style.opacity = '';
      l.setAttribute('aria-hidden', 'true');
      S.locked = false; S._unlocking = false;
      updateVeil(); updateLocks(); refreshEdges(); bus.emit('unlock');
      requestAnimationFrame(fitHome);
      const f = S._lockAfter; S._lockAfter = null; if (f) f();
    };
    if (fly) { fly.addEventListener('transitionend', e => { if (e.propertyName === 'transform') fin(); }, { once: true }); setTimeout(fin, 780); }
    else setTimeout(fin, 470);
  }
  S.unlock = unlock;

  /* ================= alarm & timer ================= */
  let ringIv = 0;
  function stopRing() { clearInterval(ringIv); ringIv = 0; $('alarm').classList.remove('open'); $('alarm').setAttribute('aria-hidden', 'true'); }
  const ringSVG = c => `<svg class="al-ring ${c}" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="48" fill="none" stroke="var(--red)" stroke-width="1.4"/></svg>`;
  function showAlarm({ title, sub, time, snooze, onDismiss, onSnooze, repeatLabel, onRepeat }) {
    const box = $('alarm');
    box.innerHTML = `<div class="al-box"><div class="al-rings">${ringSVG('')}${ringSVG('r2')}</div>
      <div class="al-time">${ui.digits(time)}</div><div class="al-label">${ui.esc(title)}</div><div class="al-sub">${ui.esc(sub)}</div>
      <div class="al-actions">${snooze ? '<button class="btn ghost" data-snooze>отложить 5 мин</button>' : ''}
      ${repeatLabel ? `<button class="btn ghost" data-repeat>${repeatLabel}</button>` : ''}
      <button class="btn" data-dismiss>${snooze ? 'выключить' : 'закрыть'}</button></div></div>`;
    box.classList.add('open'); box.setAttribute('aria-hidden', 'false');
    clearInterval(ringIv); ui.sound.play('window');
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
          const k = `${a.id}:${now.toDateString()}:${a.h}:${a.m}`;
          if (S._fired.has(k)) continue;
          S._fired.add(k); ringAlarm(a, now);
        }
      }
    }, 1000);
  }
  const T = S.timer;
  const emitTimer = () => bus.emit('timer', { ...T });
  T.set = s => { if (!T.running) { T.total = s; T.remain = s * 1000; emitTimer(); } };
  T.start = () => { if (T.remain > 0 && !T.running) { T.endAt = Date.now() + T.remain; T.running = true; emitTimer(); } };
  T.pause = () => { if (T.running) { T.remain = Math.max(0, T.endAt - Date.now()); T.running = false; emitTimer(); } };
  T.reset = () => { T.running = false; T.remain = T.total * 1000; emitTimer(); };
  function fmtTimer(ms) {
    const s = Math.ceil(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, sec = s % 60;
    return h ? `${h}:${ui.pad(m)}:${ui.pad(sec)}` : `${m}:${ui.pad(sec)}`;
  }
  S.fmtTimer = fmtTimer;
  function updateTimerChip() {
    const c = $('sb-timer'); if (!c) return;
    const show = T.total > 0 && (T.running || T.remain > 0);
    c.classList.toggle('hidden', !show);
    if (show) c.querySelector('span').textContent = fmtTimer(T.remain);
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

  /* ================= gyro ================= */
  let gH = null, gR = 0, gV = 0, gG = null;
  function gyroTarget() {
    if (S.locked) return $('lk-notifs');
    if (S.ccOpen) return $('cc').querySelector('[data-nt]');
    if (S.drawerOpen) return $('drawer').querySelector('.dr-body');
    if (S.recentsOpen) return recList();
    if (S.active) { const w = S.open.get(S.active)?.el; return w?.querySelector('.app-body.scroll') || w?.querySelector('.scroll'); }
    return TR.home?.page;
  }
  function gyroLoop() {
    gR = requestAnimationFrame(gyroLoop);
    const sens = S.settings.gyroSens || 5;
    let target = 0;
    if (gG != null && Math.abs(gG) > 6) target = Math.sign(gG) * Math.min(1, (Math.abs(gG) - 6) / 28) * (4 + sens * 2.2);
    gV += (target - gV) * .12;
    if (Math.abs(gV) < .05) return;
    const el = gyroTarget(); if (!el) return;
    if (el.classList.contains('rc-list')) el.scrollLeft += gV * 2;
    else el.scrollTop += gV;
  }
  S.setGyro = async on => {
    if (on) {
      try {
        if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
          if (await DeviceOrientationEvent.requestPermission() !== 'granted') return false;
        }
      } catch (e) { return false; }
      if (!gH) { gH = e => { if (typeof e.gamma === 'number') gG = e.gamma; }; window.addEventListener('deviceorientation', gH); }
      if (!gR) gyroLoop();
    } else {
      if (gH) { window.removeEventListener('deviceorientation', gH); gH = null; }
      cancelAnimationFrame(gR); gR = 0; gV = 0; gG = null;
    }
    await S.set('gyroScroll', on);
    return true;
  };

  /* ================= orientation ================= */
  function watchOrient() {
    const scr = $('screen');
    let lc = null, lo = null;
    const paint = () => {
      const w = scr.clientWidth, h = scr.clientHeight;
      const l = w > h, c = l && h <= 430;
      const o = l ? 'landscape' : 'portrait';
      if (lo !== null && lo !== o) { S.videoWallpaper.orient = o; if (S.settings.wallpaper === 'livewall') renderWallpaper(); }
      lo = o;
      scr.dataset.orient = o;
      scr.dataset.compact = c ? 'on' : 'off';
      if (lc !== null && lc !== c && S.ccOpen) closeCC();
      lc = c;
      if (S.ccOpen) syncCC();
      if (S.recentsOpen) renderRecents();
      if (S.locked) renderLockNotifs();
      sizeAll();
      bus.emit('resize'); scheduleScan();
    };
    paint();
    if (window.ResizeObserver) new ResizeObserver(paint).observe(scr);
    else window.addEventListener('resize', paint);
    window.addEventListener('orientationchange', () => setTimeout(paint, 240));
    if (screen.orientation?.addEventListener) screen.orientation.addEventListener('change', paint);
  }

  /* ================= chrome gestures ================= */
  function systemBack() {
    if (ui._sheet) { ui._sheet.close(); return; }
    if (S.ccOpen) { closeCC(); return; }
    if (S.recentsOpen) { closeRecents(); ui.sound.play('swipe'); return; }
    if (S.drawerOpen) { closeDrawer(); return; }
    if (S.editing) { exitEdit(); return; }
    if (S.active) { const r = S.open.get(S.active); if (!r?.def.onBack?.(r.inst)) S.goHome(); }
  }
  function bindNav() {
    const bar = $('navbar');
    let st = null;
    bar.addEventListener('pointerdown', e => {
      if (e.button > 0 || S.locked) return;
      st = { pid: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), moved: false, up: 0, lp: 0 };
      if (!S.recentsOpen) st.lp = setTimeout(() => { if (st && !st.moved) { st.lp = 0; st.fired = true; ui.haptic(12); openRecents(); } }, 190);
    });
    const mv = e => {
      if (!st || e.pointerId !== st.pid) return;
      const dx = e.clientX - st.x, dy = e.clientY - st.y;
      if (!st.moved && Math.hypot(dx, dy) > 8) { st.moved = true; clearTimeout(st.lp); }
      if (!st.moved) return;
      if (e.cancelable) e.preventDefault();
      st.up = -dy;
      const rec = S.active && S.open.get(S.active);
      if (rec && dy < 0) {
        const p = clamp(-dy / 220, 0, 1);
        rec.el.classList.add('dragging');
        rec.el.style.transform = `translateY(${dy * .35}px) scale(${1 - .14 * p})`;
        rec.el.style.filter = `blur(${10 * p}px)`;
        rec.el.style.opacity = 1 - .25 * p;
      } else if (!rec && !S.active && dy < 0 && !S.drawerOpen && !S.ccOpen) {
        const p = clamp(-dy / 180, 0, 1);
        const dr = $('drawer');
        dr.classList.add('pulling'); dr.style.visibility = 'visible';
        dr.style.transform = `translateY(${(1 - p) * 100}%)`; dr.style.opacity = String(.3 + p * .7);
      }
    };
    const up = e => {
      if (!st || (e.pointerId !== undefined && e.pointerId !== st.pid)) return;
      clearTimeout(st.lp);
      const s = st; st = null;
      const dy = (e.clientY ?? s.y) - s.y;
      const quick = performance.now() - s.t < 280;
      const rec = S.active && S.open.get(S.active);
      if (rec) { rec.el.classList.remove('dragging'); rec.el.style.transform = ''; rec.el.style.filter = ''; rec.el.style.opacity = ''; }
      if (!S.active) { const dr = $('drawer'); if (!S.drawerOpen) { dr.classList.remove('pulling'); dr.style.visibility = ''; dr.style.transform = ''; dr.style.opacity = ''; } }
      if (s.fired) return;
      if (!s.moved && quick) {
        if (S.ccOpen) closeCC();
        else if (S.drawerOpen) closeDrawer();
        else if (S.recentsOpen) { S.active ? S.goHome() : closeRecents(); }
        else if (S.active) S.goHome();
        else if (S.editing) exitEdit();
        else ui.sound.play('tap');
        return;
      }
      if (dy < -46 || (quick && dy < -26)) {
        ui.sound.play('swipe');
        if (S.ccOpen) closeCC();
        else if (S.drawerOpen) closeDrawer();
        else if (S.recentsOpen) { S.active ? S.goHome() : closeRecents(); }
        else if (S.active) S.goHome();
        else if (S.editing) exitEdit();
        else openDrawer();
      } else if (dy > 46 && !S.active && !S.drawerOpen) openCC();
    };
    window.addEventListener('pointermove', mv, { passive: false });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }
  function bindStatus() {
    const sb = $('statusbar');
    let st = null, sup = false;
    sb.addEventListener('pointerdown', e => {
      if (e.target.closest('button') || S.locked) return;
      st = { pid: e.pointerId, y: e.clientY, t: performance.now(), moved: false };
    });
    const mv = e => {
      if (!st || e.pointerId !== st.pid) return;
      const dy = e.clientY - st.y;
      if (!st.moved && dy > 7) { st.moved = true; sup = true; }
      if (!st.moved) return;
      if (e.cancelable) e.preventDefault();
      const cc = $('cc'), p = clamp(dy / 190, 0, 1);
      if (!S.ccOpen) { cc.classList.add('pulling'); cc.style.visibility = 'visible'; cc.style.transform = `translateY(${-(1 - p) * 100}%)`; cc.style.opacity = String(.3 + p * .7); }
    };
    const up = e => {
      if (!st || (e.pointerId !== undefined && e.pointerId !== st.pid)) return;
      const s = st; st = null;
      const dy = (e.clientY ?? s.y) - s.y;
      const cc = $('cc');
      if (!S.ccOpen) { cc.classList.remove('pulling'); cc.style.visibility = ''; cc.style.transform = ''; cc.style.opacity = ''; }
      if (s.moved) {
        ui.sound.play('swipe');
        if (dy > 56 || (performance.now() - s.t < 300 && dy > 26)) openCC();
        setTimeout(() => sup = false, 60);
      } else if (performance.now() - s.t < 320) { S.ccOpen ? closeCC() : openCC(); }
    };
    window.addEventListener('pointermove', mv, { passive: false });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    sb.addEventListener('click', e => {
      if (sup) { sup = false; return; }
      if (S.locked) return;
      if (e.target.closest('#sb-time')) return S.openApp('clock');
      if (e.target.closest('#sb-timer')) return S.openApp('clock', { tab: 'timer' });
      if (e.target.closest('#sb-dot')) return openCC();
      if (e.target.closest('#sb-mute')) { const v = !S.settings.sound; S.set('sound', v); if (v) ui.sound.play('tap'); }
    });
  }
  function bindEdges() {
    const scr = $('screen');
    let hint = null;
    const kill = (commit, dir) => {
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
        st = { pid: e.pointerId, x: e.clientX };
        kill(false, dir);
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
      const mv = e => {
        if (!st || e.pointerId !== st.pid) return;
        const el = target(); if (!el) return;
        if (e.cancelable) e.preventDefault();
        const dx = Math.max(0, (e.clientX - st.x) * dir);
        el.style.transition = 'none';
        el.style.transform = `translateX(${dir * Math.min(60, dx * .5)}px)`;
        el.style.filter = `blur(${Math.min(4, dx / 30)}px)`;
        if (hint) hint.style[dir > 0 ? 'left' : 'right'] = (4 + Math.min(26, dx * .35)) + 'px';
      };
      const up = e => {
        if (!st || (e.pointerId !== undefined && e.pointerId !== st.pid)) return;
        const dx = Math.max(0, ((e.clientX ?? st.x) - st.x) * dir); st = null;
        const el = target();
        if (el) { el.style.transition = ''; el.style.transform = ''; el.style.filter = ''; }
        const ok = dx > 62;
        kill(ok, dir);
        if (ok) { ui.sound.play('swipe'); systemBack(); ui.haptic(8); }
      };
      window.addEventListener('pointermove', mv, { passive: false });
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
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
      const it = all.find(x => x.id === n.dataset.id);
      if (it && !it.read) { it.read = true; await db.put('notifications', it); bus.emit('notifications'); }
      unlock(() => S.openApp(it && R[it.app] ? it.app : 'files'));
    });
    document.addEventListener('keydown', e => {
      const t = e.target;
      const typing = /^(input|textarea)$/i.test(t.tagName || '') || t.isContentEditable;
      if (S.locked) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); unlock(); } return; }
      if (typing) { if (e.key === 'Escape') t.blur(); return; }
      if (e.key === 'ArrowDown' && !S.active && !S.ccOpen && !S.drawerOpen) { e.preventDefault(); openCC(); return; }
      if (e.key === 'ArrowUp' && !S.active && !S.ccOpen && !S.drawerOpen) { e.preventDefault(); openDrawer(); return; }
      if ((e.key === 'l' || e.key === 'L')) { e.preventDefault(); S.lock(); return; }
      if (e.key !== 'Escape') return;
      if (ui._sheet) return ui._sheet.close();
      if ($('alarm').classList.contains('open')) return;
      systemBack();
    });
    bus.on('apps', () => { renderHome(); renderDrawerGrid(); });
    bus.on('notes', async () => {
      const all = await db.getAll('notes');
      S.quick = all.find(n => n.quick) || emptyQuick();
      paintQuick();
    });
  }

  /* ================= init ================= */
  S.init = async () => {
    await loadSettings();
    await loadUserApps();
    await ensureQuick();
    applyAll();
    renderStatus();
    buildHome(); buildDrawer(); buildCC(); buildRecents();
    measureZone();
    renderHome(); renderDrawerGrid();
    sizeAll();
    bindNav(); bindStatus(); bindEdges(); bindGlobal(); bindLockShell(); watchOrient(); bindTypeMotion();
    setInterval(tickClock, 1000);
    startAlarmService(); startTimerService();
    initBattery(); refreshUnread(); refreshEdges(); updateVeil(); updateChrome(); updateLocks();
    await renderWallpaper();
    requestAnimationFrame(() => { sizeAll(); fitHome(); });
    setTimeout(() => { sizeAll(); fitHome(); }, 420);
    if (S.settings.gyroScroll) S.setGyro(true).then(ok => { if (!ok) S.set('gyroScroll', false); });
  };
})();